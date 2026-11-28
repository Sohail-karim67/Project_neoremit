import "server-only";

export const FALLBACK_PKR_PER_USD = BigInt(280);
export const PLATFORM_FEE_BPS = BigInt(100);

export type FiatCurrency = "USD" | "PKR";

export interface FxQuote {
  currency: FiatCurrency;
  fxRate: string;
  grossFiatMinor: bigint;
  grossUsdMinor: bigint;
  feeUsdMinor: bigint;
  netUsdMinor: bigint;
  netUsdcBaseUnits: bigint;
  source: "live" | "fallback";
}

export function formatMinorUnits(amount: bigint): string {
  const whole = amount / BigInt(100);
  const fraction = (amount % BigInt(100)).toString().padStart(2, "0");
  return `${whole.toString()}.${fraction}`;
}

function parseMinorUnits(value: unknown, currency: FiatCurrency): bigint {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error("Amount is required");
  }
  const normalized =
    typeof value === "number" ? value.toString() : value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Amount must have at most two decimal places");
  }

  const [whole, fraction = ""] = normalized.split(".");
  const minor =
    BigInt(whole) * BigInt(100) +
    BigInt(fraction.padEnd(2, "0"));
  if (minor <= BigInt(0)) throw new Error("Amount must be greater than zero");
  return minor;
}

async function fetchLivePkrPerUsd(): Promise<bigint | null> {
  if (!process.env.FX_API_URL) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);

  try {
    const response = await fetch(process.env.FX_API_URL, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as
      | { result?: string }
      | { conversion_rates?: { PKR?: number } }
      | { rates?: { PKR?: number } };

    let pkr: number | undefined;
    if ("conversion_rates" in data) pkr = data.conversion_rates?.PKR;
    else if ("rates" in data) pkr = data.rates?.PKR;
    else if ("result" in data && data.result) pkr = Number(data.result);

    if (!pkr || !Number.isFinite(pkr) || pkr <= 0) return null;
    return BigInt(Math.round(pkr * 100));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function quoteDeposit(
  amount: unknown,
  currency: FiatCurrency,
): Promise<FxQuote> {
  const grossFiatMinor = parseMinorUnits(amount, currency);
  const livePkrPerUsd = await fetchLivePkrPerUsd();
  const pkrPerUsd =
    livePkrPerUsd ?? FALLBACK_PKR_PER_USD * BigInt(100);

  const grossUsdMinor =
    currency === "USD"
      ? grossFiatMinor
      : (grossFiatMinor * BigInt(100)) / pkrPerUsd;

  const feeUsdMinor =
    (grossUsdMinor * PLATFORM_FEE_BPS) / BigInt(10000);
  const netUsdMinor = grossUsdMinor - feeUsdMinor;
  if (netUsdMinor <= BigInt(0)) {
    throw new Error("Deposit amount is too small after the platform fee");
  }

  return {
    currency,
    fxRate: livePkrPerUsd
      ? (pkrPerUsd / BigInt(100)).toString()
      : FALLBACK_PKR_PER_USD.toString(),
    grossFiatMinor,
    grossUsdMinor,
    feeUsdMinor,
    netUsdMinor,
    netUsdcBaseUnits: netUsdMinor * BigInt(10000),
    source: livePkrPerUsd ? "live" : "fallback",
  };
}
