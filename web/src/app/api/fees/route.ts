import { NextRequest, NextResponse } from "next/server";

import { estimateFees, parseUsdAmount } from "@/lib/fees";

function serializeMinor(minor: bigint): string {
  const whole = minor / BigInt(100);
  const fraction = (minor % BigInt(100)).toString().padStart(2, "0");
  return `${whole.toString()}.${fraction}`;
}

export async function GET(request: NextRequest) {
  try {
    const amount = request.nextUrl.searchParams.get("amount");
    if (!amount) {
      return NextResponse.json(
        { error: "amount query parameter is required" },
        { status: 400 },
      );
    }

    const estimate = estimateFees(parseUsdAmount(amount));
    return NextResponse.json({
      amountUsd: serializeMinor(estimate.amountUsdMinor),
      neoRemitFeeUsd: serializeMinor(estimate.neoRemitFeeMinor),
      estimatedGasUsd: serializeMinor(estimate.estimatedGasMinor),
      neoRemitCostUsd: serializeMinor(estimate.neoRemitCostMinor),
      traditionalCostRangeUsd: {
        low: serializeMinor(estimate.traditionalLowMinor),
        high: serializeMinor(estimate.traditionalHighMinor),
      },
      youSaved: {
        low: serializeMinor(
          estimate.youSavedLowMinor > BigInt(0)
            ? estimate.youSavedLowMinor
            : BigInt(0),
        ),
        high: serializeMinor(
          estimate.youSavedHighMinor > BigInt(0)
            ? estimate.youSavedHighMinor
            : BigInt(0),
        ),
      },
      assumptions: {
        traditionalFeeRangePercent: "4–7%",
        worseFxSpreadPercent: "1.5%",
        estimatedGasUsd: serializeMinor(estimate.estimatedGasMinor),
      },
      disclaimer: estimate.disclaimer,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to estimate fees" },
      { status: 400 },
    );
  }
}
