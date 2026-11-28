import { defineChain } from "viem";

const chainIdValue = process.env.CHAIN_ID?.trim() || "31337";
const chainId = Number(chainIdValue);

if (!/^\d+$/.test(chainIdValue) || !Number.isSafeInteger(chainId) || chainId < 1) {
  throw new Error("CHAIN_ID must be a positive integer");
}

export const rpcUrl =
  process.env.RPC_URL?.trim() || "http://127.0.0.1:8545";
export const explorerUrl =
  process.env.EXPLORER_URL?.trim().replace(/\/+$/, "") || "";
export const isLocalChain = chainId === 31337;

export const configuredChain = defineChain({
  id: chainId,
  name:
    chainId === 31337
      ? "Hardhat Local"
      : chainId === 84532
        ? "Base Sepolia"
        : `EVM Chain ${chainId}`,
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: { http: [rpcUrl] },
  },
  ...(explorerUrl
    ? {
        blockExplorers: {
          default: {
            name: chainId === 84532 ? "Basescan" : "Explorer",
            url: explorerUrl,
          },
        },
      }
    : {}),
});

export function getExplorerTxUrl(txHash: string): string | null {
  if (isLocalChain || !explorerUrl) return null;
  return `${explorerUrl}/tx/${txHash}`;
}
