import { getFreshCache, getStaleCache, setCache } from "@/lib/cache";
import { buildDemoNews } from "@/lib/demo-data";
import type { NewsArticle, NewsResponse, NewsSentiment } from "@/types/market";

const MARKETAUX_URL = "https://api.marketaux.com/v1/news/all";
const NEWS_TTL_SECONDS = 300; // 5 min de caché para cuidar los 100 requests/día del plan free

interface RawMarketauxEntity {
  symbol?: string;
  name?: string;
  sentiment_score?: number | null;
}

interface RawMarketauxArticle {
  uuid?: string;
  title?: string;
  description?: string;
  snippet?: string;
  url?: string;
  source?: string;
  published_at?: string;
  entities?: RawMarketauxEntity[];
}

function classifySentiment(score: number | null): NewsSentiment {
  if (score === null) return "neutral";
  if (score >= 0.15) return "positive";
  if (score <= -0.15) return "negative";
  return "neutral";
}

function normalizeMarketauxSymbols(symbols?: string[]): string[] {
  if (!symbols || symbols.length === 0) return [];
  // Marketaux anda mejor con tickers de acciones/ETFs; limpiamos pares con barra tipo EUR/USD o pasamos BTC/USD -> BTC
  return Array.from(
    new Set(
      symbols
        .map((s) => s.trim().toUpperCase())
        .map((s) => (s.includes("/") ? s.split("/")[0] : s))
        .filter((s) => s.length >= 2 && s.length <= 6 && s !== "EUR" && s !== "USD")
    )
  ).slice(0, 6);
}

export async function fetchFinancialNews(
  symbols?: string[],
  forceRefresh = false
): Promise<NewsResponse> {
  const apiKey = process.env.MARKETAUX_API_KEY?.trim();
  const normalizedSymbols = normalizeMarketauxSymbols(symbols);
  const singleFilter = symbols && symbols.length === 1 ? symbols[0] : undefined;

  if (!apiKey) {
    return {
      articles: buildDemoNews(singleFilter),
      receivedAt: new Date().toISOString(),
      source: "demo",
      cacheTtlSeconds: NEWS_TTL_SECONDS,
      warning: "Mostrando noticias de referencia en modo demostración.",
    };
  }

  const cacheKey = `mx:news:${normalizedSymbols.join(",") || "general"}`;

  if (!forceRefresh) {
    const fresh = getFreshCache<NewsResponse>(cacheKey);
    if (fresh) {
      return { ...fresh.value, source: "cache" };
    }
  } else {
    const recent = getStaleCache<NewsResponse>(cacheKey);
    if (recent && Date.now() - recent.storedAt < 15_000) {
      return { ...recent.value, source: "cache" };
    }
  }

  try {
    const fetchPage = async (page: number) => {
      const params = new URLSearchParams({
        api_token: apiKey,
        filter_entities: "true",
        language: "en,es",
        limit: "3",
        page: String(page),
      });

      if (normalizedSymbols.length > 0) {
        params.set("symbols", normalizedSymbols.join(","));
      }

      const res = await fetch(`${MARKETAUX_URL}?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        data?: RawMarketauxArticle[];
        error?: { message?: string };
      };

      if (!res.ok || data.error) {
        throw new Error(data.error?.message || `HTTP ${res.status}`);
      }
      return Array.isArray(data.data) ? data.data : [];
    };

    const [page1, page2] = await Promise.all([
      fetchPage(1),
      fetchPage(2).catch(() => [] as RawMarketauxArticle[]),
    ]);

    const seen = new Set<string>();
    const rawItems = [...page1, ...page2].filter((item) => {
      const key = item.uuid || item.title || "";
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const articles: NewsArticle[] = rawItems.map((item, index) => {
      const entities = Array.isArray(item.entities) ? item.entities : [];
      const scores = entities
        .map((e) => e.sentiment_score)
        .filter((s): s is number => typeof s === "number" && Number.isFinite(s));

      const avgScore =
        scores.length > 0
          ? Number((scores.reduce((acc, s) => acc + s, 0) / scores.length).toFixed(2))
          : null;

      const tickers = Array.from(
        new Set(
          entities
            .map((e) => e.symbol?.trim().toUpperCase())
            .filter((t): t is string => Boolean(t))
        )
      ).slice(0, 4);

      return {
        id: item.uuid || `mx-${index}-${Date.now()}`,
        title: item.title || "Noticia financiera sin título",
        description: item.description || item.snippet || "",
        url: item.url || "https://www.marketaux.com/",
        source: item.source || "Marketaux",
        publishedAt: item.published_at || new Date().toISOString(),
        sentiment: classifySentiment(avgScore),
        sentimentScore: avgScore,
        tickers,
      };
    });

    const payload: NewsResponse = {
      articles,
      receivedAt: new Date().toISOString(),
      source: "live",
      cacheTtlSeconds: NEWS_TTL_SECONDS,
    };

    setCache(cacheKey, payload, NEWS_TTL_SECONDS * 1000);
    return payload;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al consultar Marketaux";
    console.warn("[Marketaux news fallback]", message);
    const stale = getStaleCache<NewsResponse>(cacheKey);
    if (stale) {
      return {
        ...stale.value,
        source: "cache",
        warning: "Actualización temporalmente no disponible.",
      };
    }

    return {
      articles: buildDemoNews(singleFilter),
      receivedAt: new Date().toISOString(),
      source: "demo",
      cacheTtlSeconds: NEWS_TTL_SECONDS,
      warning: "Actualización temporalmente no disponible. Mostrando noticias de referencia.",
    };
  }
}
