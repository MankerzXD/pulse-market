import { getFreshCache, getStaleCache, setCache } from "@/lib/cache";
import { buildDemoQuotes, buildDemoSeries } from "@/lib/demo-data";
import { DEFAULT_SYMBOLS, EXTRA_CATALOG, getSymbolMeta } from "@/lib/symbols";
import type {
  QuoteItem,
  QuotesResponse,
  SeriesPoint,
  SeriesResponse,
  SymbolSearchResult,
  TimeframeKey,
} from "@/types/market";

const BASE_URL = "https://api.twelvedata.com";
const QUOTES_TTL_SECONDS = 25;

// Vamos guardando el historial intradía en memoria para dibujar las mini curvas sin gastar créditos extra
const globalHistory = globalThis as unknown as {
  __tdSparkHistory?: Map<string, number[]>;
};
const sparkHistory =
  globalHistory.__tdSparkHistory ??
  (globalHistory.__tdSparkHistory = new Map<string, number[]>());

function parseNum(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function parseNullableNum(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function updateSparkline(
  symbol: string,
  previousClose: number,
  open: number,
  low: number,
  high: number,
  close: number
): number[] {
  const existing = sparkHistory.get(symbol);
  if (!existing || existing.length < 2) {
    const seed = [previousClose, open, low, high, close].filter((n) => n > 0);
    const initial = seed.length >= 2 ? seed : [close, close];
    sparkHistory.set(symbol, initial);
    return initial;
  }

  const last = existing[existing.length - 1];
  const next = last === close ? existing : [...existing.slice(-11), close];
  sparkHistory.set(symbol, next);
  return next;
}

interface RawTwelveDataQuote {
  symbol?: string;
  name?: string;
  exchange?: string;
  currency?: string;
  datetime?: string;
  timestamp?: number;
  open?: string;
  high?: string;
  low?: string;
  close?: string;
  volume?: string;
  previous_close?: string;
  change?: string;
  percent_change?: string;
  is_market_open?: boolean;
  status?: string;
  code?: number;
  message?: string;
}

function normalizeQuote(symbol: string, raw: RawTwelveDataQuote): QuoteItem | null {
  if (!raw || raw.status === "error" || !raw.close) return null;

  const meta = getSymbolMeta(symbol);
  const price = parseNum(raw.close);
  const previousClose = parseNum(raw.previous_close, price);
  const open = parseNum(raw.open, previousClose);
  const high = parseNum(raw.high, Math.max(price, open));
  const low = parseNum(raw.low, Math.min(price, open));
  const change = parseNum(raw.change, price - previousClose);
  const percentChange = parseNum(
    raw.percent_change,
    previousClose > 0 ? ((price - previousClose) / previousClose) * 100 : 0
  );

  const quoteTimestamp = raw.timestamp
    ? new Date(raw.timestamp * 1000).toISOString()
    : raw.datetime
      ? raw.datetime
      : null;

  return {
    symbol: meta.symbol,
    name: raw.name || meta.name,
    category: meta.category,
    marketTag: meta.marketTag,
    exchange: raw.exchange || meta.exchange,
    currency: raw.currency || meta.currency,
    price,
    change,
    percentChange,
    open,
    high,
    low,
    previousClose,
    volume: parseNullableNum(raw.volume),
    isMarketOpen: typeof raw.is_market_open === "boolean" ? raw.is_market_open : true,
    sparkline: updateSparkline(meta.symbol, previousClose, open, low, high, price),
    quoteTimestamp,
  };
}

export async function fetchMarketQuotes(
  requestedSymbols?: string[],
  forceRefresh = false
): Promise<QuotesResponse> {
  const symbols = (
    requestedSymbols && requestedSymbols.length > 0
      ? requestedSymbols
      : DEFAULT_SYMBOLS.map((s) => s.symbol)
  )
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 12);

  const apiKey = process.env.TWELVEDATA_API_KEY?.trim();
  if (!apiKey) {
    return {
      quotes: buildDemoQuotes(symbols),
      receivedAt: new Date().toISOString(),
      source: "demo",
      cacheTtlSeconds: QUOTES_TTL_SECONDS,
      warning: "Mostrando datos de referencia en modo demostración.",
    };
  }

  const cacheKey = `td:quotes:${symbols.join(",")}`;
  if (!forceRefresh) {
    const fresh = getFreshCache<QuotesResponse>(cacheKey);
    if (fresh) {
      return {
        ...fresh.value,
        source: "cache",
      };
    }
  } else {
    // Cooldown de 10s para que si alguien toca "Actualizar" mil veces no queme los 8 créditos/min
    const recent = getStaleCache<QuotesResponse>(cacheKey);
    if (recent && Date.now() - recent.storedAt < 10_000) {
      return {
        ...recent.value,
        source: "cache",
      };
    }
  }

  try {
    const url = `${BASE_URL}/quote?symbol=${encodeURIComponent(symbols.join(","))}&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { cache: "no-store" });
    const data = (await res.json()) as Record<string, unknown>;

    if (!res.ok || data.status === "error") {
      const msg = typeof data.message === "string" ? data.message : `HTTP ${res.status}`;
      throw new Error(msg);
    }

    const receivedAt = new Date().toISOString();
    const quotes: QuoteItem[] = [];

    if (symbols.length === 1 && typeof data.symbol === "string") {
      const normalized = normalizeQuote(symbols[0], data as unknown as RawTwelveDataQuote);
      if (normalized) quotes.push(normalized);
    } else {
      for (const sym of symbols) {
        const entry = data[sym] as RawTwelveDataQuote | undefined;
        if (entry) {
          const normalized = normalizeQuote(sym, entry);
          if (normalized) quotes.push(normalized);
        }
      }
    }

    if (quotes.length === 0) {
      throw new Error("Twelve Data no devolvió cotizaciones válidas para los símbolos solicitados.");
    }

    const payload: QuotesResponse = {
      quotes,
      receivedAt,
      source: "live",
      cacheTtlSeconds: QUOTES_TTL_SECONDS,
    };

    setCache(cacheKey, payload, QUOTES_TTL_SECONDS * 1000);
    return payload;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al consultar Twelve Data";
    console.warn("[TwelveData quotes fallback]", message);
    const stale = getStaleCache<QuotesResponse>(cacheKey);
    if (stale) {
      return {
        ...stale.value,
        source: "cache",
        warning: "Actualización temporalmente no disponible.",
      };
    }

    return {
      quotes: buildDemoQuotes(symbols),
      receivedAt: new Date().toISOString(),
      source: "demo",
      cacheTtlSeconds: QUOTES_TTL_SECONDS,
      warning: "Actualización temporalmente no disponible. Mostrando datos de referencia.",
    };
  }
}

const TIMEFRAME_MAP: Record<TimeframeKey, { interval: string; outputsize: number; ttlMs: number }> = {
  "1D": { interval: "15min", outputsize: 26, ttlMs: 3 * 60 * 1000 },
  "1S": { interval: "1h", outputsize: 35, ttlMs: 5 * 60 * 1000 },
  "1M": { interval: "1day", outputsize: 24, ttlMs: 10 * 60 * 1000 },
  "6M": { interval: "1day", outputsize: 120, ttlMs: 15 * 60 * 1000 },
  "1A": { interval: "1week", outputsize: 52, ttlMs: 20 * 60 * 1000 },
};

function getTimeframeConfig(
  symbol: string,
  timeframe: TimeframeKey
): { interval: string; outputsize: number; ttlMs: number } {
  if (timeframe === "1S") {
    const { category } = getSymbolMeta(symbol);
    // Cripto y Forex operan 24/7, así que necesitamos 42 velas de 4h (= 168h) para cubrir los 7 días reales
    if (category === "cripto" || category === "divisas") {
      return { interval: "4h", outputsize: 42, ttlMs: 5 * 60 * 1000 };
    }
  }
  return TIMEFRAME_MAP[timeframe];
}

export async function fetchTimeSeries(
  symbol: string,
  timeframe: TimeframeKey
): Promise<SeriesResponse> {
  const upper = symbol.trim().toUpperCase();
  const tf: TimeframeKey = TIMEFRAME_MAP[timeframe] ? timeframe : "1D";
  const apiKey = process.env.TWELVEDATA_API_KEY?.trim();

  if (!apiKey) {
    return {
      symbol: upper,
      timeframe: tf,
      points: buildDemoSeries(upper, tf),
      receivedAt: new Date().toISOString(),
      source: "demo",
    };
  }

  const cacheKey = `td:series:utc:${upper}:${tf}`;
  const fresh = getFreshCache<SeriesResponse>(cacheKey);
  if (fresh) {
    return { ...fresh.value, source: "cache" };
  }

  const { interval, outputsize, ttlMs } = getTimeframeConfig(upper, tf);

  try {
    const url = `${BASE_URL}/time_series?symbol=${encodeURIComponent(upper)}&interval=${interval}&outputsize=${outputsize}&timezone=UTC&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { cache: "no-store" });
    const data = (await res.json()) as {
      status?: string;
      message?: string;
      values?: Array<{
        datetime: string;
        open?: string;
        high?: string;
        low?: string;
        close: string;
        volume?: string;
      }>;
    };

    if (!res.ok || data.status === "error" || !Array.isArray(data.values)) {
      throw new Error(data.message || `HTTP ${res.status}`);
    }

    const toUtcIsoIfIntraday = (dt: string) => {
      // Las velas intradía con timezone=UTC vienen tipo "YYYY-MM-DD HH:mm:ss", les pegamos la Z para ISO UTC
      if (dt.includes(":") && !dt.endsWith("Z")) {
        return `${dt.replace(" ", "T")}Z`;
      }
      // Las fechas diarias/semanales ("YYYY-MM-DD") las dejamos sin hora así no se corren un día en Argentina
      return dt;
    };

    const points: SeriesPoint[] = data.values
      .map((v) => ({
        datetime: toUtcIsoIfIntraday(v.datetime),
        close: parseNum(v.close),
        open: parseNum(v.open, parseNum(v.close)),
        high: parseNum(v.high, parseNum(v.close)),
        low: parseNum(v.low, parseNum(v.close)),
        volume: parseNullableNum(v.volume) ?? undefined,
      }))
      .filter((p) => p.close > 0)
      .reverse();

    if (points.length === 0) {
      throw new Error("Serie histórica vacía.");
    }

    const payload: SeriesResponse = {
      symbol: upper,
      timeframe: tf,
      points,
      receivedAt: new Date().toISOString(),
      source: "live",
    };

    setCache(cacheKey, payload, ttlMs);
    return payload;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error de serie histórica";
    console.warn("[TwelveData series fallback]", message);
    const stale = getStaleCache<SeriesResponse>(cacheKey);
    if (stale) {
      return {
        ...stale.value,
        source: "cache",
        warning: "Actualización temporalmente no disponible.",
      };
    }

    return {
      symbol: upper,
      timeframe: tf,
      points: buildDemoSeries(upper, tf),
      receivedAt: new Date().toISOString(),
      source: "demo",
      warning: "Actualización temporalmente no disponible.",
    };
  }
}

export async function searchMarketSymbols(query: string): Promise<SymbolSearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const localPool = [...DEFAULT_SYMBOLS, ...EXTRA_CATALOG];
  const localMatches: SymbolSearchResult[] = localPool
    .filter(
      (item) =>
        item.symbol.toLowerCase().includes(clean.toLowerCase()) ||
        item.name.toLowerCase().includes(clean.toLowerCase())
    )
    .slice(0, 8)
    .map((item) => ({
      symbol: item.symbol,
      name: item.name,
      exchange: item.exchange,
      type: item.marketTag,
      country: item.currency,
    }));

  const apiKey = process.env.TWELVEDATA_API_KEY?.trim();
  if (!apiKey) {
    return localMatches;
  }

  try {
    const url = `${BASE_URL}/symbol_search?symbol=${encodeURIComponent(clean)}&outputsize=8&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { cache: "no-store" });
    const data = (await res.json()) as {
      data?: Array<{
        symbol: string;
        instrument_name: string;
        exchange: string;
        instrument_type: string;
        country: string;
      }>;
    };

    if (!res.ok || !Array.isArray(data.data)) {
      return localMatches;
    }

    const dedup = new Map<string, SymbolSearchResult>();
    for (const item of data.data) {
      if (!dedup.has(item.symbol)) {
        dedup.set(item.symbol, {
          symbol: item.symbol,
          name: item.instrument_name,
          exchange: item.exchange,
          type: item.instrument_type,
          country: item.country,
        });
      }
    }
    return Array.from(dedup.values()).slice(0, 8);
  } catch {
    return localMatches;
  }
}
