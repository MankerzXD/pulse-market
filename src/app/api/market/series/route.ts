import { NextRequest, NextResponse } from "next/server";
import { fetchTimeSeries } from "@/lib/twelvedata";
import type { TimeframeKey } from "@/types/market";

export const dynamic = "force-dynamic";

const ALLOWED_TF = new Set<TimeframeKey>(["1D", "1S", "1M", "6M", "1A"]);

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get("symbol") || "AAPL";
  const tfParam = (request.nextUrl.searchParams.get("timeframe") || "1D").toUpperCase() as TimeframeKey;
  const timeframe: TimeframeKey = ALLOWED_TF.has(tfParam) ? tfParam : "1D";

  const result = await fetchTimeSeries(symbol, timeframe);
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
