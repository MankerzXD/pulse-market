import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMarketQuotes, fetchTimeSeries } from "@/lib/twelvedata";
import { fetchFinancialNews } from "@/lib/marketaux";

function clearGlobalCache() {
  const g = globalThis as unknown as {
    __marketBoardCache?: Map<string, unknown>;
    __tdSparkHistory?: Map<string, unknown>;
  };
  g.__marketBoardCache?.clear();
  g.__tdSparkHistory?.clear();
}

describe("Twelve Data adapter", () => {
  const originalTdKey = process.env.TWELVEDATA_API_KEY;

  beforeEach(() => {
    clearGlobalCache();
    vi.restoreAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.TWELVEDATA_API_KEY = originalTdKey;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("devuelve modo demo con mensaje limpio en español cuando no hay API key", async () => {
    delete process.env.TWELVEDATA_API_KEY;
    const result = await fetchMarketQuotes(["AAPL", "SPY"]);

    expect(result.source).toBe("demo");
    expect(result.quotes).toHaveLength(2);
    expect(result.warning).toMatch(/demostración/i);
  });

  it("normaliza un batch exitoso de Twelve Data y sirve desde caché en la segunda consulta", async () => {
    process.env.TWELVEDATA_API_KEY = "test-key";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          AAPL: {
            symbol: "AAPL",
            name: "Apple Inc.",
            exchange: "NASDAQ",
            currency: "USD",
            open: "350.00",
            high: "355.00",
            low: "349.00",
            close: "354.05",
            previous_close: "349.46",
            change: "4.59",
            percent_change: "1.31",
            volume: "38000000",
            is_market_open: true,
            timestamp: 1796740200,
          },
          SPY: {
            symbol: "SPY",
            name: "SPDR S&P 500 ETF",
            exchange: "NYSE Arca",
            currency: "USD",
            open: "722.00",
            high: "726.00",
            low: "720.00",
            close: "724.36",
            previous_close: "721.14",
            change: "3.22",
            percent_change: "0.45",
            volume: "33000000",
            is_market_open: false,
            timestamp: 1796740200,
          },
        }),
        { status: 200 }
      )
    );

    const live = await fetchMarketQuotes(["AAPL", "SPY"]);
    expect(live.source).toBe("live");
    expect(live.quotes).toHaveLength(2);
    expect(live.quotes[0].price).toBe(354.05);
    expect(live.quotes[1].isMarketOpen).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const cached = await fetchMarketQuotes(["AAPL", "SPY"]);
    expect(cached.source).toBe("cache");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("degrada a caché stale sin exponer el error crudo en inglés cuando Twelve Data devuelve 429", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));
    process.env.TWELVEDATA_API_KEY = "test-key";

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            symbol: "AAPL",
            name: "Apple Inc.",
            close: "354.05",
            previous_close: "349.46",
            open: "350.00",
            high: "355.00",
            low: "349.00",
            change: "4.59",
            percent_change: "1.31",
            is_market_open: true,
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 429,
            status: "error",
            message: "You have run out of API credits for the current minute.",
          }),
          { status: 429 }
        )
      );

    const first = await fetchMarketQuotes(["AAPL"]);
    expect(first.source).toBe("live");

    // Hacemos vencer el TTL de caché (25s) y simulamos un 429 de límite de cuota
    vi.advanceTimersByTime(30_000);
    const degraded = await fetchMarketQuotes(["AAPL"]);

    expect(degraded.source).toBe("cache");
    expect(degraded.quotes[0].price).toBe(354.05);
    expect(degraded.warning).toBe("Actualización temporalmente no disponible.");
    expect(degraded.warning).not.toMatch(/credits|account|limit/i);
  });

  it("ordena cronológicamente las series históricas y agrega sufijo UTC Z a velas intradía", async () => {
    process.env.TWELVEDATA_API_KEY = "test-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "ok",
          values: [
            { datetime: "2026-12-08 20:45:00", close: "354.05" },
            { datetime: "2026-12-08 20:30:00", close: "352.10" },
          ],
        }),
        { status: 200 }
      )
    );

    const series = await fetchTimeSeries("AAPL", "1D");
    expect(series.source).toBe("live");
    expect(series.points).toHaveLength(2);
    expect(series.points[0].datetime).toBe("2026-12-08T20:30:00Z");
    expect(series.points[1].datetime).toBe("2026-12-08T20:45:00Z");
    expect(series.points[1].close).toBe(354.05);
  });

  it("usa velas de 4h (42 velas = 7 días reales) para 1S en cripto 24/7 y 1h en acciones", async () => {
    process.env.TWELVEDATA_API_KEY = "test-key";
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "ok",
            values: [{ datetime: "2026-12-14 12:00:00", close: "46800.00" }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "ok",
            values: [{ datetime: "2026-12-14 15:00:00", close: "354.05" }],
          }),
          { status: 200 }
        )
      );

    await fetchTimeSeries("BTC/USD", "1S");
    await fetchTimeSeries("AAPL", "1S");

    const btcUrl = String(fetchMock.mock.calls[0][0]);
    const aaplUrl = String(fetchMock.mock.calls[1][0]);

    expect(btcUrl).toContain("interval=4h");
    expect(btcUrl).toContain("outputsize=42");
    expect(aaplUrl).toContain("interval=1h");
    expect(aaplUrl).toContain("outputsize=35");
  });
});

describe("Marketaux adapter", () => {
  const originalMxKey = process.env.MARKETAUX_API_KEY;

  beforeEach(() => {
    clearGlobalCache();
    vi.restoreAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.MARKETAUX_API_KEY = originalMxKey;
    vi.restoreAllMocks();
  });

  it("deduplica páginas de Marketaux y clasifica sentimiento positivo/negativo/neutral", async () => {
    process.env.MARKETAUX_API_KEY = "mx-test-token";

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                uuid: "a1",
                title: "Apple supera expectativas",
                description: "Resumen 1",
                url: "https://example.com/1",
                source: "Reuters",
                published_at: "2026-12-10T10:00:00Z",
                entities: [{ symbol: "AAPL", sentiment_score: 0.65 }],
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                uuid: "a1", // duplicada intencional
                title: "Apple supera expectativas",
                description: "Resumen 1",
                url: "https://example.com/1",
                source: "Reuters",
                published_at: "2026-12-10T10:00:00Z",
                entities: [{ symbol: "AAPL", sentiment_score: 0.65 }],
              },
              {
                uuid: "a2",
                title: "Presión en semiconductores",
                description: "Resumen 2",
                url: "https://example.com/2",
                source: "Bloomberg",
                published_at: "2026-12-10T09:30:00Z",
                entities: [{ symbol: "NVDA", sentiment_score: -0.45 }],
              },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await fetchFinancialNews(["AAPL", "NVDA"]);
    expect(res.source).toBe("live");
    expect(res.articles).toHaveLength(2);
    expect(res.articles[0].sentiment).toBe("positive");
    expect(res.articles[1].sentiment).toBe("negative");
    expect(res.articles[1].tickers).toEqual(["NVDA"]);
  });

  it("oculta errores crudos de límite de cuenta de Marketaux y devuelve fallback limpio en español", async () => {
    process.env.MARKETAUX_API_KEY = "mx-test-token";

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "usage_limit_reached",
            message: "The usage limit for this account has been reached.",
          },
        }),
        { status: 402 }
      )
    );

    const res = await fetchFinancialNews(["AAPL"]);
    expect(res.source).toBe("demo");
    expect(res.articles.length).toBeGreaterThan(0);
    expect(res.warning).toBe(
      "Actualización temporalmente no disponible. Mostrando noticias de referencia."
    );
    expect(res.warning).not.toMatch(/usage limit|account/i);
  });
});
