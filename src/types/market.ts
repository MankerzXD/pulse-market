export type MarketCategory = "indices" | "acciones" | "cripto" | "divisas";

export type TimeframeKey = "1D" | "1S" | "1M" | "6M" | "1A";

export type DataSource = "live" | "cache" | "demo";

export interface QuoteItem {
  symbol: string;
  name: string;
  category: MarketCategory;
  marketTag: string;
  exchange: string;
  currency: string;
  price: number;
  change: number;
  percentChange: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  volume: number | null;
  isMarketOpen: boolean;
  sparkline: number[];
  quoteTimestamp: string | null;
}

export interface QuotesResponse {
  quotes: QuoteItem[];
  receivedAt: string;
  source: DataSource;
  cacheTtlSeconds: number;
  warning?: string;
}

export interface SeriesPoint {
  datetime: string;
  close: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
}

export interface SeriesResponse {
  symbol: string;
  timeframe: TimeframeKey;
  points: SeriesPoint[];
  receivedAt: string;
  source: DataSource;
  warning?: string;
}

export type NewsSentiment = "positive" | "negative" | "neutral";

export interface NewsArticle {
  id: string;
  title: string;
  description: string;
  url: string;
  source: string;
  publishedAt: string;
  sentiment: NewsSentiment;
  sentimentScore: number | null;
  tickers: string[];
}

export interface NewsResponse {
  articles: NewsArticle[];
  receivedAt: string;
  source: DataSource;
  cacheTtlSeconds: number;
  warning?: string;
}

export interface SymbolSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  country: string;
}
