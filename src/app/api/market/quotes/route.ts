import { NextRequest, NextResponse } from "next/server";
import { fetchMarketQuotes } from "@/lib/twelvedata";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const symbolsParam = request.nextUrl.searchParams.get("symbols");
  const force = request.nextUrl.searchParams.get("force") === "1";

  const symbols = symbolsParam
    ? symbolsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const result = await fetchMarketQuotes(symbols, force);
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
