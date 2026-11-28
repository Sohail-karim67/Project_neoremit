export function formatUsdc(baseUnits: string | number | bigint): string {
  const amount = BigInt(baseUnits);
  const negative = amount < BigInt(0);
  const absolute = negative ? -amount : amount;
  const whole = absolute / BigInt(1000000);
  const fraction = (absolute % BigInt(1000000))
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "");
  const formattedWhole = new Intl.NumberFormat("en-US").format(whole);
  return `${negative ? "-" : ""}${formattedWhole}${fraction ? `.${fraction}` : ""}`;
}

export function formatUsdAmount(baseUnits: string | number | bigint): string {
  const amount = BigInt(baseUnits);
  const negative = amount < BigInt(0);
  const absolute = negative ? -amount : amount;
  const whole = absolute / BigInt(1000000);
  const fraction = (absolute % BigInt(1000000) / BigInt(10000))
    .toString()
    .padStart(2, "0");
  return `${negative ? "-" : ""}$${new Intl.NumberFormat("en-US").format(whole)}.${fraction}`;
}

export function formatPkrAmount(pkr: string | number | bigint): string {
  const amount = typeof pkr === "bigint" ? pkr : BigInt(pkr);
  return new Intl.NumberFormat("en-PK", {
    maximumFractionDigits: 0,
  }).format(amount);
}
