import "server-only";

export interface FeeEstimate {
  amountUsdMinor: bigint;
  neoRemitFeeMinor: bigint;
  estimatedGasMinor: bigint;
  neoRemitCostMinor: bigint;
  traditionalLowMinor: bigint;
  traditionalHighMinor: bigint;
  traditionalLowAssumptionBps: bigint;
  traditionalHighAssumptionBps: bigint;
  worseFxSpreadBps: bigint;
  youSavedLowMinor: bigint;
  youSavedHighMinor: bigint;
  disclaimer: string;
}

const PLATFORM_FEE_BPS = BigInt(100);
const ESTIMATED_GAS_MINOR = BigInt(2);
const TRADITIONAL_LOW_BPS = BigInt(400);
const TRADITIONAL_HIGH_BPS = BigInt(700);
const WORSE_FX_SPREAD_BPS = BigInt(150);

export function parseUsdAmount(amount: unknown): bigint {
  if (typeof amount !== "string" && typeof amount !== "number") {
    throw new Error("amount is required");
  }
  const normalized =
    typeof amount === "number" ? amount.toString() : amount.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("amount must have at most two decimal places");
  }

  const [whole, fraction = ""] = normalized.split(".");
  const minor =
    BigInt(whole) * BigInt(100) +
    BigInt(fraction.padEnd(2, "0"));
  if (minor <= BigInt(0)) {
    throw new Error("amount must be greater than zero");
  }
  return minor;
}

export function estimateFees(amountUsdMinor: bigint): FeeEstimate {
  if (amountUsdMinor <= BigInt(0)) {
    throw new Error("amount must be greater than zero");
  }

  const neoRemitFeeMinor =
    (amountUsdMinor * PLATFORM_FEE_BPS) / BigInt(10000);
  const neoRemitCostMinor =
    neoRemitFeeMinor + ESTIMATED_GAS_MINOR;

  const traditionalLowMinor =
    (amountUsdMinor * (TRADITIONAL_LOW_BPS + WORSE_FX_SPREAD_BPS)) /
    BigInt(10000);
  const traditionalHighMinor =
    (amountUsdMinor * (TRADITIONAL_HIGH_BPS + WORSE_FX_SPREAD_BPS)) /
    BigInt(10000);

  return {
    amountUsdMinor,
    neoRemitFeeMinor,
    estimatedGasMinor: ESTIMATED_GAS_MINOR,
    neoRemitCostMinor,
    traditionalLowMinor,
    traditionalHighMinor,
    traditionalLowAssumptionBps: TRADITIONAL_LOW_BPS,
    traditionalHighAssumptionBps: TRADITIONAL_HIGH_BPS,
    worseFxSpreadBps: WORSE_FX_SPREAD_BPS,
    youSavedLowMinor: traditionalLowMinor - neoRemitCostMinor,
    youSavedHighMinor: traditionalHighMinor - neoRemitCostMinor,
    disclaimer:
      "Illustrative assumption: traditional providers charge 4–7% plus a worse FX spread.",
  };
}
