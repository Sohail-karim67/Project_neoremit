import { getAddress, type Address } from "viem";

export const CONTRACTS_NOT_CONFIGURED_MESSAGE =
  "Contracts not configured. Deploy MockUSDC and CashoutVault, then set MOCK_USDC_ADDRESS and CASHOUT_VAULT_ADDRESS.";

export function getConfiguredContractAddress(
  value: string | undefined,
): Address {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new Error(CONTRACTS_NOT_CONFIGURED_MESSAGE);
  }

  try {
    return getAddress(value);
  } catch {
    throw new Error(CONTRACTS_NOT_CONFIGURED_MESSAGE);
  }
}
