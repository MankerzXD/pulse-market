import type { MarketCategory } from "@/types/market";

export interface SymbolMeta {
  symbol: string;
  name: string;
  category: MarketCategory;
  marketTag: string;
  exchange: string;
  currency: string;
}

/**
 * 6 instrumentos iniciales elegidos para entrar en 1 solo batch (6 créditos)
 * y dejar margen dentro del límite gratuito de Twelve Data (8 créditos / minuto)
 * para cargar también la serie histórica del gráfico al abrir el tablero.
 */
export const DEFAULT_SYMBOLS: SymbolMeta[] = [
  {
    symbol: "SPY",
    name: "SPDR S&P 500 ETF",
    category: "indices",
    marketTag: "ETF",
    exchange: "NYSE Arca",
    currency: "USD",
  },
  {
    symbol: "QQQ",
    name: "Invesco QQQ (Nasdaq 100)",
    category: "indices",
    marketTag: "ETF",
    exchange: "NASDAQ",
    currency: "USD",
  },
  {
    symbol: "AAPL",
    name: "Apple Inc.",
    category: "acciones",
    marketTag: "EEUU",
    exchange: "NASDAQ",
    currency: "USD",
  },
  {
    symbol: "NVDA",
    name: "NVIDIA Corp.",
    category: "acciones",
    marketTag: "EEUU",
    exchange: "NASDAQ",
    currency: "USD",
  },
  {
    symbol: "BTC/USD",
    name: "Bitcoin / USD",
    category: "cripto",
    marketTag: "CRIPTO",
    exchange: "24/7 Spot",
    currency: "USD",
  },
  {
    symbol: "EUR/USD",
    name: "Euro / Dólar",
    category: "divisas",
    marketTag: "FX",
    exchange: "Forex",
    currency: "USD",
  },
];

export const EXTRA_CATALOG: SymbolMeta[] = [
  { symbol: "MSFT", name: "Microsoft Corp.", category: "acciones", marketTag: "EEUU", exchange: "NASDAQ", currency: "USD" },
  { symbol: "ETH/USD", name: "Ethereum / USD", category: "cripto", marketTag: "CRIPTO", exchange: "24/7 Spot", currency: "USD" },
  { symbol: "GOOGL", name: "Alphabet Inc.", category: "acciones", marketTag: "EEUU", exchange: "NASDAQ", currency: "USD" },
  { symbol: "AMZN", name: "Amazon.com Inc.", category: "acciones", marketTag: "EEUU", exchange: "NASDAQ", currency: "USD" },
  { symbol: "META", name: "Meta Platforms", category: "acciones", marketTag: "EEUU", exchange: "NASDAQ", currency: "USD" },
  { symbol: "TSLA", name: "Tesla Inc.", category: "acciones", marketTag: "EEUU", exchange: "NASDAQ", currency: "USD" },
  { symbol: "MELI", name: "MercadoLibre Inc.", category: "acciones", marketTag: "LATAM", exchange: "NASDAQ", currency: "USD" },
  { symbol: "YPF", name: "YPF S.A. (ADR)", category: "acciones", marketTag: "ARG", exchange: "NYSE", currency: "USD" },
  { symbol: "GGAL", name: "Grupo Galicia (ADR)", category: "acciones", marketTag: "ARG", exchange: "NASDAQ", currency: "USD" },
  { symbol: "DIA", name: "SPDR Dow Jones ETF", category: "indices", marketTag: "ETF", exchange: "NYSE Arca", currency: "USD" },
  { symbol: "GLD", name: "SPDR Gold Shares", category: "indices", marketTag: "ORO", exchange: "NYSE Arca", currency: "USD" },
  { symbol: "SOL/USD", name: "Solana / USD", category: "cripto", marketTag: "CRIPTO", exchange: "24/7 Spot", currency: "USD" },
  { symbol: "GBP/USD", name: "Libra / Dólar", category: "divisas", marketTag: "FX", exchange: "Forex", currency: "USD" },
  { symbol: "USD/JPY", name: "Dólar / Yen", category: "divisas", marketTag: "FX", exchange: "Forex", currency: "JPY" },
];

const KNOWN_MAP = new Map<string, SymbolMeta>(
  [...DEFAULT_SYMBOLS, ...EXTRA_CATALOG].map((item) => [item.symbol.toUpperCase(), item])
);

export function getSymbolMeta(symbol: string): SymbolMeta {
  const upper = symbol.trim().toUpperCase();
  const known = KNOWN_MAP.get(upper);
  if (known) return known;

  if (upper.includes("/")) {
    const [base] = upper.split("/");
    const cryptoBases = new Set(["BTC", "ETH", "SOL", "ADA", "XRP", "DOGE", "BNB", "AVAX"]);
    if (cryptoBases.has(base)) {
      return {
        symbol: upper,
        name: `${base} / USD`,
        category: "cripto",
        marketTag: "CRIPTO",
        exchange: "24/7 Spot",
        currency: "USD",
      };
    }
    return {
      symbol: upper,
      name: upper,
      category: "divisas",
      marketTag: "FX",
      exchange: "Forex",
      currency: upper.split("/")[1] || "USD",
    };
  }

  return {
    symbol: upper,
    name: upper,
    category: "acciones",
    marketTag: "EEUU",
    exchange: "US",
    currency: "USD",
  };
}

export const CATEGORY_LABELS: Record<MarketCategory, string> = {
  indices: "Índices y ETFs",
  acciones: "Acciones Líderes",
  cripto: "Criptomonedas",
  divisas: "Divisas (FX)",
};
