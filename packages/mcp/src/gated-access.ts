import {
  PPT_NETWORKS,
  type MeshkitGatedAccessConfig,
} from '@ipfs-meshkit/meshkit';
import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { arbitrum, arbitrumSepolia } from 'viem/chains';
import type { McpGatedAccessConfig } from './config.js';

const pptAbi = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
]);

export function createGatedAccess(
  config: McpGatedAccessConfig,
): MeshkitGatedAccessConfig {
  const preset = PPT_NETWORKS[config.network];
  const chain = config.network === 'arbitrumOne' ? arbitrum : arbitrumSepolia;
  const rpcUrl = config.rpcUrl ?? preset.rpcUrl;
  const account = privateKeyToAccount(config.privateKey as Hex);
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });
  const walletClient = createWalletClient({ account, chain, transport: http(rpcUrl) });

  return {
    recipientAddress: config.recipientAddress,
    feeAmount: config.feeAmount,
    network: config.network,
    rpcUrl,
    ...(config.fees !== undefined ? { fees: config.fees } : {}),
    wallet: {
      address: account.address,
      getChainId: () => publicClient.getChainId(),
      async getTokenBalance(tokenAddress) {
        return publicClient.readContract({
          address: tokenAddress as Address,
          abi: pptAbi,
          functionName: 'balanceOf',
          args: [account.address],
        });
      },
      async transferToken({ chainId, tokenAddress, to, amount }) {
        if (chainId !== preset.chainId) {
          throw new Error(`Refusing PPT transfer on unexpected chain ${chainId}`);
        }
        const { request } = await publicClient.simulateContract({
          account,
          address: tokenAddress as Address,
          abi: pptAbi,
          functionName: 'transfer',
          args: [to as Address, amount],
        });
        return walletClient.writeContract(request);
      },
      async waitForTransaction(txHash, chainId) {
        if (chainId !== preset.chainId) {
          throw new Error(`Refusing to confirm a transaction on unexpected chain ${chainId}`);
        }
        const receipt = await publicClient.waitForTransactionReceipt({
          hash: txHash as Hex,
        });
        if (receipt.status !== 'success') {
          throw new Error(`PPT transfer transaction reverted: ${txHash}`);
        }
      },
    },
  };
}
