import type { MeshkitPptNetwork } from './types.js';

export interface PptNetworkPreset {
  chainId: number;
  /** PPT ERC-20 address for this network. */
  tokenAddress: `0x${string}` | undefined;
  rpcUrl: string;
}

/**
 * Canonical PPT network presets.
 * Arbitrum Sepolia ships with the live testnet PPT contract.
 * Arbitrum One uses the mainnet address supplied for this deployment.
 */
export const PPT_NETWORKS: Record<MeshkitPptNetwork, PptNetworkPreset> = {
  arbitrumSepolia: {
    chainId: 421614,
    tokenAddress: '0x38c505EE3FDf02C0A041B08611aDB2F1d92DF410',
    rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
  },
  arbitrumOne: {
    chainId: 42161,
    tokenAddress: '0x6f0f27926136e23c5e964c60fa79222b8c858d0e',
    rpcUrl: 'https://arb1.arbitrum.io/rpc',
  },
};

export const DEFAULT_PPT_NETWORK: MeshkitPptNetwork = 'arbitrumOne';
