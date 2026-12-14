import { NextRequest, NextResponse } from "next/server";
import { searchMarketSymbols } from "@/lib/twelvedata";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") || "";
  const results = await searchMarketSymbols(q);
  return NextResponse.json({ results });
}
