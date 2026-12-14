import type { NewsArticle, QuoteItem, SeriesPoint, TimeframeKey } from "@/types/market";
import { getSymbolMeta } from "@/lib/symbols";

interface SeedQuote {
  price: number;
  changePct: number;
  volume: number | null;
  spark: number[];
}

const DEMO_SEEDS: Record<string, SeedQuote> = {
  SPY: { price: 598.42, changePct: 0.84, volume: 48210000, spark: [586.2, 589.1, 587.8, 591.5, 594.0, 595.8, 598.42] },
  QQQ: { price: 514.85, changePct: 1.26, volume: 36450000, spark: [498.4, 501.8, 500.2, 505.6, 509.1, 511.9, 514.85] },
  AAPL: { price: 234.82, changePct: 1.80, volume: 52400000, spark: [226.4, 228.1, 227.5, 229.8, 231.0, 232.9, 234.82] },
  NVDA: { price: 146.30, changePct: 3.41, volume: 218700000, spark: [136.2, 138.0, 137.4, 140.1, 141.8, 143.9, 146.3] },
  MSFT: { price: 438.15, changePct: 0.72, volume: 19800000, spark: [429.5, 431.2, 430.8, 433.4, 434.9, 436.2, 438.15] },
  "BTC/USD": { price: 96420.0, changePct: 2.41, volume: 38900000, spark: [91200, 92400, 91800, 93500, 94100, 95300, 96420] },
  "ETH/USD": { price: 3618.4, changePct: 1.81, volume: 18200000, spark: [3410, 3445, 3430, 3490, 3520, 3570, 3618.4] },
  "EUR/USD": { price: 1.0542, changePct: -0.28, volume: null, spark: [1.061, 1.0595, 1.0588, 1.057, 1.0564, 1.0558, 1.0542] },
  GOOGL: { price: 182.45, changePct: -0.64, volume: 22100000, spark: [185.4, 184.9, 184.2, 183.7, 183.9, 183.1, 182.45] },
  AMZN: { price: 218.70, changePct: 1.15, volume: 34200000, spark: [211.0, 212.6, 213.4, 214.1, 215.9, 217.2, 218.7] },
  META: { price: 612.30, changePct: 1.54, volume: 14100000, spark: [592.0, 596.5, 599.2, 601.8, 605.4, 608.9, 612.3] },
  TSLA: { price: 352.90, changePct: -1.92, volume: 78500000, spark: [368.0, 365.4, 361.2, 363.5, 359.1, 356.8, 352.9] },
  MELI: { price: 1984.60, changePct: -1.41, volume: 612000, spark: [2042, 2035, 2028, 2019, 2022, 2005, 1984.6] },
  YPF: { price: 38.94, changePct: -2.06, volume: 3900000, spark: [40.8, 40.5, 40.1, 39.9, 40.0, 39.4, 38.94] },
  GGAL: { price: 64.15, changePct: 2.18, volume: 1420000, spark: [60.8, 61.2, 61.9, 62.4, 62.8, 63.5, 64.15] },
  DIA: { price: 446.12, changePct: 0.42, volume: 3200000, spark: [441.5, 442.2, 441.9, 443.4, 444.1, 445.0, 446.12] },
  GLD: { price: 244.65, changePct: 0.65, volume: 6400000, spark: [240.1, 241.0, 241.8, 242.5, 243.1, 243.9, 244.65] },
};

// Guardamos precios demo en memoria y los movemos un poquito en cada refresco para simular mercado vivo
const globalDemoState = globalThis as unknown as {
  __demoQuotesState?: Map<string, { price: number; changePct: number }>;
};
const demoState =
  globalDemoState.__demoQuotesState ??
  (globalDemoState.__demoQuotesState = new Map<string, { price: number; changePct: number }>());

function hashSeed(symbol: string): number {
  let h = 0;
  for (let i = 0; i < symbol.length; i++) {
    h = (h * 31 + symbol.charCodeAt(i)) % 10000;
  }
  return h;
}

export function buildDemoQuotes(symbols: string[]): QuoteItem[] {
  const nowIso = new Date().toISOString();

  return symbols.map((raw) => {
    const symbol = raw.trim().toUpperCase();
    const meta = getSymbolMeta(symbol);
    const seed = DEMO_SEEDS[symbol] ?? {
      price: 50 + (hashSeed(symbol) % 350),
      changePct: ((hashSeed(symbol) % 600) - 300) / 100,
      volume: 1250000,
      spark: [96, 97, 96.5, 98, 99, 99.5, 100],
    };

    const prev = demoState.get(symbol);
    const isFx = meta.category === "divisas";
    const decimals = isFx ? 4 : 2;
    const volatility = isFx ? 0.0005 : meta.category === "cripto" ? 0.0028 : 0.0016;
    const step = prev ? (Math.random() - 0.49) * volatility : 0;

    const basePrice = prev ? prev.price : seed.price;
    const price = Number((basePrice * (1 + step)).toFixed(decimals));
    const changePct = Number(((prev ? prev.changePct : seed.changePct) + step * 100).toFixed(2));
    demoState.set(symbol, { price, changePct });

    const previousClose = Number((price / (1 + changePct / 100)).toFixed(decimals));
    const change = Number((price - previousClose).toFixed(decimals));
    const open = Number((previousClose * (1 + (changePct > 0 ? 0.002 : -0.002))).toFixed(decimals));
    const high = Number((Math.max(price, open) * (1 + (isFx ? 0.002 : 0.008))).toFixed(decimals));
    const low = Number((Math.min(price, open) * (1 - (isFx ? 0.002 : 0.008))).toFixed(decimals));

    const ratio = price / seed.price;
    const sparkline = seed.spark.map((v, idx) =>
      idx === seed.spark.length - 1 ? price : Number((v * ratio).toFixed(decimals))
    );

    return {
      symbol,
      name: meta.name,
      category: meta.category,
      marketTag: meta.marketTag,
      exchange: meta.exchange,
      currency: meta.currency,
      price,
      change,
      percentChange: changePct,
      open,
      high,
      low,
      previousClose,
      volume: seed.volume,
      isMarketOpen: true,
      sparkline,
      quoteTimestamp: nowIso,
    };
  });
}

export function buildDemoSeries(symbol: string, timeframe: TimeframeKey): SeriesPoint[] {
  const upper = symbol.trim().toUpperCase();
  const meta = getSymbolMeta(upper);
  const current = demoState.get(upper)?.price ?? DEMO_SEEDS[upper]?.price ?? 120;
  const isFx = meta.category === "divisas";
  const decimals = isFx ? 4 : 2;

  const config: Record<TimeframeKey, { count: number; stepMs: number; drift: number; amp: number }> = {
    "1D": { count: 26, stepMs: 15 * 60 * 1000, drift: 0.012, amp: 0.004 },
    "1S": { count: 28, stepMs: 6 * 60 * 60 * 1000, drift: 0.028, amp: 0.009 },
    "1M": { count: 24, stepMs: 24 * 60 * 60 * 1000, drift: 0.055, amp: 0.015 },
    "6M": { count: 30, stepMs: 6 * 24 * 60 * 60 * 1000, drift: 0.14, amp: 0.025 },
    "1A": { count: 36, stepMs: 10 * 24 * 60 * 60 * 1000, drift: 0.24, amp: 0.035 },
  };

  const { count, stepMs, drift, amp } = config[timeframe];
  const seedNum = hashSeed(upper + timeframe);
  const direction = (DEMO_SEEDS[upper]?.changePct ?? 0.5) >= 0 ? 1 : -1;
  const startPrice = current / (1 + direction * (isFx ? drift * 0.25 : drift));
  const now = Date.now();
  const points: SeriesPoint[] = [];

  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const wave =
      Math.sin((i + (seedNum % 7)) * 0.65) * (isFx ? amp * 0.2 : amp) +
      Math.cos((i + (seedNum % 11)) * 0.35) * (isFx ? amp * 0.1 : amp * 0.5);
    const raw =
      i === count - 1 ? current : startPrice + (current - startPrice) * t + current * wave * (1 - t * 0.6);
    const close = Number(Math.max(0.0001, raw).toFixed(decimals));
    const dt = new Date(now - (count - 1 - i) * stepMs);

    points.push({
      datetime: dt.toISOString(),
      close,
    });
  }

  return points;
}

export function buildDemoNews(filterSymbol?: string): NewsArticle[] {
  const now = Date.now();
  const articles: NewsArticle[] = [
    {
      id: "demo-n1",
      title: "Apple acelera adopción de funciones IA y eleva ingresos recurrentes de servicios",
      description:
        "El crecimiento del segmento de servicios compensa la estacionalidad en hardware y mejora las estimaciones de margen bruto para el trimestre.",
      url: "https://www.marketaux.com/",
      source: "Bloomberg",
      publishedAt: new Date(now - 14 * 60 * 1000).toISOString(),
      sentiment: "positive",
      sentimentScore: 0.68,
      tickers: ["AAPL", "QQQ"],
    },
    {
      id: "demo-n2",
      title: "NVIDIA lidera el impulso en semiconductores tras nueva guía de demanda en centros de datos",
      description:
        "Proveedores clave reportaron pedidos por encima del consenso para infraestructura de inteligencia artificial, fortaleciendo al Nasdaq 100.",
      url: "https://www.marketaux.com/",
      source: "Reuters",
      publishedAt: new Date(now - 31 * 60 * 1000).toISOString(),
      sentiment: "positive",
      sentimentScore: 0.74,
      tickers: ["NVDA", "QQQ", "SPY"],
    },
    {
      id: "demo-n3",
      title: "S&P 500 y Nasdaq operan firmes a la espera del dato de inflación núcleo en EE.UU.",
      description:
        "Los rendimientos de bonos del Tesoro se estabilizan mientras el mercado descuenta una pausa gradual en tasas de referencia.",
      url: "https://www.marketaux.com/",
      source: "Financial Times",
      publishedAt: new Date(now - 56 * 60 * 1000).toISOString(),
      sentiment: "neutral",
      sentimentScore: 0.08,
      tickers: ["SPY", "QQQ", "MSFT"],
    },
    {
      id: "demo-n4",
      title: "Flujos institucionales hacia ETFs spot consolidan a Bitcoin por encima de USD 96.000",
      description:
        "Cinco jornadas consecutivas de entradas netas sostienen el volumen diario en criptoactivos principales como BTC y ETH.",
      url: "https://www.marketaux.com/",
      source: "CoinDesk",
      publishedAt: new Date(now - 95 * 60 * 1000).toISOString(),
      sentiment: "positive",
      sentimentScore: 0.59,
      tickers: ["BTC/USD", "ETH/USD"],
    },
    {
      id: "demo-n5",
      title: "El euro cede terreno frente al dólar tras señales cautelosas del Banco Central Europeo",
      description:
        "Operadores de divisas ajustan posiciones ante diferenciales de tasas entre la zona euro y Estados Unidos.",
      url: "https://www.marketaux.com/",
      source: "WSJ Markets",
      publishedAt: new Date(now - 130 * 60 * 1000).toISOString(),
      sentiment: "negative",
      sentimentScore: -0.42,
      tickers: ["EUR/USD", "SPY"],
    },
    {
      id: "demo-n6",
      title: "Microsoft amplía inversión en capacidad cloud corporativa para sostener demanda de Azure",
      description:
        "La compañía proyecta crecimiento de doble dígito en servicios empresariales en la nube durante el próximo ejercicio fiscal.",
      url: "https://www.marketaux.com/",
      source: "CNBC",
      publishedAt: new Date(now - 175 * 60 * 1000).toISOString(),
      sentiment: "positive",
      sentimentScore: 0.51,
      tickers: ["MSFT", "QQQ"],
    },
  ];

  if (filterSymbol) {
    const clean = filterSymbol.trim().toUpperCase();
    const matched = articles.filter((a) =>
      a.tickers.some((t) => t === clean || t.startsWith(`${clean}/`) || clean.startsWith(`${t}/`))
    );
    return matched;
  }

  return articles;
}
