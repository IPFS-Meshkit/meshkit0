import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  publicClient: {
    getChainId: vi.fn(),
    readContract: vi.fn(),
    simulateContract: vi.fn(),
    waitForTransactionReceipt: vi.fn(),
  },
  walletClient: { writeContract: vi.fn() },
}));

vi.mock('viem', () => ({
  createPublicClient: vi.fn(() => mocks.publicClient),
  createWalletClient: vi.fn(() => mocks.walletClient),
  http: vi.fn((url: string) => ({ url })),
  parseAbi: vi.fn(() => []),
}));

vi.mock('viem/accounts', () => ({
  privateKeyToAccount: vi.fn(() => ({
    address: '0x0000000000000000000000000000000000000002',
  })),
}));

vi.mock('viem/chains', () => ({
  arbitrum: { id: 42161 },
  arbitrumSepolia: { id: 421614 },
}));

import { PPT_NETWORKS } from '@ipfs-meshkit/meshkit';
import { createGatedAccess } from '../src/gated-access.js';

describe('createGatedAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.publicClient.getChainId.mockResolvedValue(42161);
    mocks.publicClient.readContract.mockResolvedValue(25n);
    mocks.publicClient.simulateContract.mockResolvedValue({ request: { to: 'token' } });
    mocks.publicClient.waitForTransactionReceipt.mockResolvedValue({ status: 'success' });
    mocks.walletClient.writeContract.mockResolvedValue(`0x${'a'.repeat(64)}`);
  });

  it('uses the SDK network preset and builds a fee wallet adapter', async () => {
    const gatedAccess = createGatedAccess({
      privateKey: `0x${'1'.repeat(64)}`,
      recipientAddress: '0x0000000000000000000000000000000000000001',
      feeAmount: 10n,
      network: 'arbitrumOne',
    });

    expect(gatedAccess.network).toBe('arbitrumOne');
    expect(gatedAccess.rpcUrl).toBe(PPT_NETWORKS.arbitrumOne.rpcUrl);
    expect(gatedAccess.wallet.address).toBe('0x0000000000000000000000000000000000000002');
    await expect(gatedAccess.wallet.getChainId()).resolves.toBe(42161);
    await expect(
      gatedAccess.wallet.getTokenBalance(PPT_NETWORKS.arbitrumOne.tokenAddress!),
    ).resolves.toBe(25n);
  });

  it('simulates and submits the exact requested transfer', async () => {
    const gatedAccess = createGatedAccess({
      privateKey: `0x${'1'.repeat(64)}`,
      recipientAddress: '0x0000000000000000000000000000000000000001',
      feeAmount: 10n,
      network: 'arbitrumOne',
    });
    const tokenAddress = PPT_NETWORKS.arbitrumOne.tokenAddress!;
    const recipient = '0x0000000000000000000000000000000000000003';

    await expect(
      gatedAccess.wallet.transferToken({
        chainId: 42161,
        tokenAddress,
        to: recipient,
        amount: 10n,
      }),
    ).resolves.toBe(`0x${'a'.repeat(64)}`);

    expect(mocks.publicClient.simulateContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: tokenAddress, functionName: 'transfer', args: [recipient, 10n] }),
    );
    expect(mocks.walletClient.writeContract).toHaveBeenCalledWith({ to: 'token' });
  });

  it('refuses a transfer or receipt check on a different chain', async () => {
    const gatedAccess = createGatedAccess({
      privateKey: `0x${'1'.repeat(64)}`,
      recipientAddress: '0x0000000000000000000000000000000000000001',
      feeAmount: 10n,
      network: 'arbitrumOne',
    });

    await expect(
      gatedAccess.wallet.transferToken({
        chainId: 421614,
        tokenAddress: PPT_NETWORKS.arbitrumOne.tokenAddress!,
        to: '0x0000000000000000000000000000000000000003',
        amount: 10n,
      }),
    ).rejects.toThrow(/unexpected chain/i);
    await expect(gatedAccess.wallet.waitForTransaction(`0x${'b'.repeat(64)}`, 421614)).rejects.toThrow(/unexpected chain/i);
    expect(mocks.publicClient.simulateContract).not.toHaveBeenCalled();
  });

  it('rejects a reverted fee transaction', async () => {
    mocks.publicClient.waitForTransactionReceipt.mockResolvedValue({ status: 'reverted' });
    const gatedAccess = createGatedAccess({
      privateKey: `0x${'1'.repeat(64)}`,
      recipientAddress: '0x0000000000000000000000000000000000000001',
      feeAmount: 10n,
      network: 'arbitrumSepolia',
    });

    await expect(gatedAccess.wallet.waitForTransaction(`0x${'b'.repeat(64)}`, 421614)).rejects.toThrow(/reverted/i);
  });
});
