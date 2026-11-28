import { defineChain } from "viem";
import { avalancheFuji } from "viem/chains";

const chainIdValue = process.env.CHAIN_ID?.trim() || "31337";
const chainId = Number(chainIdValue);

if (!/^\d+$/.test(chainIdValue) || !Number.isSafeInteger(chainId)) {
  throw new Error("CHAIN_ID must be a positive integer");
}
if (chainId !== 31337 && chainId !== avalancheFuji.id) {
  throw new Error("CHAIN_ID must be 31337 (local) or 43113 (Avalanche Fuji)");
}

export const isLocalChain = chainId === 31337;
export const isAvalancheFuji = chainId === avalancheFuji.id;
export const rpcUrl =
  process.env.RPC_URL?.trim() ||
  (isAvalancheFuji
    ? avalancheFuji.rpcUrls.default.http[0]
    : "http://127.0.0.1:8545");
export const explorerUrl =
  process.env.EXPLORER_URL?.trim().replace(/\/+$/, "") ||
  (isAvalancheFuji ? "https://testnet.snowtrace.io" : "");

const localChain = defineChain({
  id: 31337,
  name: "Local test chain",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: { http: [rpcUrl] },
  },
});

export const configuredChain = isAvalancheFuji
  ? {
      ...avalancheFuji,
      rpcUrls: {
        ...avalancheFuji.rpcUrls,
        default: { http: [rpcUrl] },
      },
      blockExplorers: {
        ...avalancheFuji.blockExplorers,
        default: { name: "Snowtrace", url: explorerUrl },
      },
    }
  : localChain;

export function getExplorerTxUrl(txHash: string): string | null {
  if (isLocalChain || !explorerUrl) return null;
  return `${explorerUrl}/tx/${txHash}`;
}
