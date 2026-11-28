import { GatedAccessError } from './errors.js';
import { DEFAULT_PPT_NETWORK, PPT_NETWORKS } from './networks.js';
import type {
  MeshkitGatedAccessConfig,
  ResolvedGatedAccess,
} from './types.js';

/**
 * Merge explicit config overrides with the selected PPT network preset.
 * Throws {@link GatedAccessError} with code `CONFIG` if no PPT token address is available.
 */
export function resolveGatedAccess(
  config: MeshkitGatedAccessConfig,
): ResolvedGatedAccess {
  const network = config.network ?? DEFAULT_PPT_NETWORK;
  const preset = PPT_NETWORKS[network];

  const tokenAddress = config.tokenAddress ?? preset.tokenAddress;
  const chainId = config.chainId ?? preset.chainId;
  const rpcUrl = config.rpcUrl ?? preset.rpcUrl;

  const addressPattern = /^0x[0-9a-fA-F]{40}$/;
  const validFees = [config.feeAmount, ...Object.values(config.fees ?? {})]
    .every((amount) => typeof amount === 'bigint' && amount > 0n);
  const invalidConfiguration =
    !addressPattern.test(config.recipientAddress) ||
    !addressPattern.test(config.wallet.address) ||
    (tokenAddress !== undefined && !addressPattern.test(tokenAddress)) ||
    !Number.isSafeInteger(chainId) ||
    chainId <= 0 ||
    !validFees;

  if (invalidConfiguration) {
    throw new GatedAccessError(
      'Invalid gated access configuration: addresses must be EVM addresses, chainId must be positive, and all fees must be positive bigint values.',
      {
        code: 'CONFIG',
        feeAmount: typeof config.feeAmount === 'bigint' ? config.feeAmount : 0n,
        recipientAddress: config.recipientAddress,
        tokenAddress: tokenAddress ?? '0x0000000000000000000000000000000000000000',
        chainId,
      },
    );
  }

  if (!tokenAddress) {
    throw new GatedAccessError(
      `No PPT token address for network "${network}". Pass tokenAddress or select a supported network.`,
      {
        code: 'CONFIG',
        feeAmount: config.feeAmount,
        recipientAddress: config.recipientAddress,
        tokenAddress: '0x0000000000000000000000000000000000000000',
        chainId,
      },
    );
  }

  return {
    recipientAddress: config.recipientAddress,
    tokenAddress,
    chainId,
    rpcUrl,
    feeAmount: config.feeAmount,
    fees: config.fees,
    wallet: config.wallet,
    network,
  };
}

export function resolveFee(
  resolved: ResolvedGatedAccess,
  operation: keyof NonNullable<ResolvedGatedAccess['fees']>,
): bigint {
  return resolved.fees?.[operation] ?? resolved.feeAmount;
}
