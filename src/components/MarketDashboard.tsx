"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  ChevronRight,
  Clock,
  LayoutGrid,
  LineChart,
  List,
  Moon,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { NewsPanel, type NewsFilterMode } from "@/components/NewsPanel";
import { PriceChart } from "@/components/PriceChart";
import { QuotePanels, type CategoryFilter, type ViewMode } from "@/components/QuotePanels";
import { Skeleton } from "@/components/Skeleton";
import { Sparkline } from "@/components/Sparkline";
import { formatClockTime, formatPrice, formatRelativeAge, formatSigned } from "@/lib/format";
import { loadLocalPreferences, saveLocalPreferences } from "@/lib/preferences";
import { DEFAULT_SYMBOLS } from "@/lib/symbols";
import type {
  DataSource,
  NewsArticle,
  NewsResponse,
  QuoteItem,
  QuotesResponse,
  SeriesPoint,
  SeriesResponse,
  SymbolSearchResult,
  TimeframeKey,
} from "@/types/market";
import styles from "./MarketDashboard.module.css";

const DEFAULT_SYMBOL_LIST = DEFAULT_SYMBOLS.map((s) => s.symbol);
const DEFAULT_SYMBOL_SET = new Set(DEFAULT_SYMBOL_LIST);
const AUTO_REFRESH_SECONDS = 60;

type MobileTab = "mercado" | "grafico" | "noticias";

export function MarketDashboard() {
  const [symbols, setSymbols] = useState<string[]>(DEFAULT_SYMBOL_LIST);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("AAPL");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("1D");
  const [favorites, setFavorites] = useState<Set<string>>(
    () => new Set(["SPY", "AAPL", "NVDA", "BTC/USD"])
  );

  // Cotizaciones
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [quotesReceivedAt, setQuotesReceivedAt] = useState<string | null>(null);
  const [quotesSource, setQuotesSource] = useState<DataSource>("demo");
  const [quotesWarning, setQuotesWarning] = useState<string | null>(null);
  const [quotesError, setQuotesError] = useState<string | null>(null);
  const [quotesLoading, setQuotesLoading] = useState<boolean>(true);
  const [flashMap, setFlashMap] = useState<Record<string, "up" | "down">>({});
  const prevPricesRef = useRef<Map<string, number>>(new Map());

  // Serie del gráfico
  const [seriesPoints, setSeriesPoints] = useState<SeriesPoint[]>([]);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [seriesLoading, setSeriesLoading] = useState<boolean>(false);

  // Noticias
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [newsReceivedAt, setNewsReceivedAt] = useState<string | null>(null);
  const [newsSource, setNewsSource] = useState<DataSource>("demo");
  const [newsWarning, setNewsWarning] = useState<string | null>(null);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [newsLoading, setNewsLoading] = useState<boolean>(true);
  const [newsJumpFilter, setNewsJumpFilter] = useState<NewsFilterMode | undefined>(undefined);

  // Refresco automático y reloj en vivo
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(true);
  const [countdown, setCountdown] = useState<number>(AUTO_REFRESH_SECONDS);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const autoRefreshRef = useRef<boolean>(true);
  const lastQuotesFetchAtRef = useRef<number>(0);

  // Estado visual del tablero
  const [viewMode, setViewMode] = useState<ViewMode>("terminal");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  // Pestañas y menús para mobile
  const [mobileTab, setMobileTab] = useState<MobileTab>("mercado");
  const [mobileSearchOpen, setMobileSearchOpen] = useState<boolean>(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState<boolean>(false);
  const [dismissedNoticeKey, setDismissedNoticeKey] = useState<string | null>(null);

  // Buscador de tickers
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<SymbolSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [prefsReady, setPrefsReady] = useState<boolean>(false);
  const quotesRef = useRef<QuoteItem[]>([]);
  const quotesSourceRef = useRef<DataSource>("demo");

  // Cargamos las preferencias guardadas ANTES de llamar a las APIs para no hacer fetches duplicados
  useEffect(() => {
    const saved = loadLocalPreferences();
    if (saved) {
      if (Array.isArray(saved.symbols) && saved.symbols.length > 0) {
        setSymbols(saved.symbols);
      }
      if (Array.isArray(saved.favorites)) {
        setFavorites(new Set(saved.favorites));
      }
      if (typeof saved.selectedSymbol === "string" && saved.selectedSymbol) {
        setSelectedSymbol(saved.selectedSymbol);
      }
      if (saved.viewMode === "terminal" || saved.viewMode === "ejecutiva") {
        setViewMode(saved.viewMode);
      }
      if (saved.theme === "dark" || saved.theme === "light") {
        setTheme(saved.theme);
      }
      if (typeof saved.autoRefresh === "boolean") {
        setAutoRefresh(saved.autoRefresh);
        setCountdown(saved.autoRefresh ? AUTO_REFRESH_SECONDS : 0);
      }
    }
    setPrefsReady(true);
  }, []);

  useEffect(() => {
    if (!prefsReady) return;
    saveLocalPreferences({
      symbols,
      favorites: Array.from(favorites),
      selectedSymbol,
      viewMode,
      theme,
      autoRefresh,
    });
  }, [prefsReady, symbols, favorites, selectedSymbol, viewMode, theme, autoRefresh]);

  useEffect(() => {
    autoRefreshRef.current = autoRefresh;
  }, [autoRefresh]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!isTabVisible) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
      setCountdown((prev) => {
        if (!autoRefresh) return 0;
        return prev > 1 ? prev - 1 : AUTO_REFRESH_SECONDS;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [autoRefresh, isTabVisible]);

  const loadQuotes = useCallback(
    async (force = false) => {
      setQuotesLoading(true);
      try {
        const params = new URLSearchParams({ symbols: symbols.join(",") });
        if (force) params.set("force", "1");

        const res = await fetch(`/api/market/quotes?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as QuotesResponse;

        // Si ya tenemos precios reales, no los pisamos con datos demo por un corte temporal de cuota
        if (
          data.source === "demo" &&
          quotesRef.current.length > 0 &&
          quotesSourceRef.current !== "demo"
        ) {
          setQuotesSource("cache");
          quotesSourceRef.current = "cache";
          setQuotesWarning("Actualización temporalmente no disponible.");
          setQuotesError(null);
          setCountdown(autoRefreshRef.current ? AUTO_REFRESH_SECONDS : 0);
          return;
        }

        const nextFlashes: Record<string, "up" | "down"> = {};
        for (const item of data.quotes) {
          const prev = prevPricesRef.current.get(item.symbol);
          if (prev !== undefined && prev !== item.price) {
            nextFlashes[item.symbol] = item.price > prev ? "up" : "down";
          }
          prevPricesRef.current.set(item.symbol, item.price);
        }

        if (Object.keys(nextFlashes).length > 0) {
          setFlashMap(nextFlashes);
          setTimeout(() => setFlashMap({}), 1000);
        }

        lastQuotesFetchAtRef.current = Date.now();
        quotesRef.current = data.quotes;
        quotesSourceRef.current = data.source;
        setQuotes(data.quotes);
        setQuotesReceivedAt(data.receivedAt);
        setQuotesSource(data.source);
        setQuotesWarning(data.warning ?? null);
        setQuotesError(null);
        setCountdown(autoRefreshRef.current ? AUTO_REFRESH_SECONDS : 0);
      } catch {
        setQuotesError("No pudimos conectar con el servicio de cotizaciones. Verificá tu conexión o intentá nuevamente.");
        setQuotesWarning("Actualización temporalmente no disponible.");
      } finally {
        setQuotesLoading(false);
      }
    },
    [symbols]
  );

  // Si cambian de pestaña o minimizan, pausamos el polling para no quemar créditos al pedo
  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = document.visibilityState === "visible";
      setIsTabVisible(visible);
      if (visible) {
        setNowMs(Date.now());
        const elapsedMs = Date.now() - lastQuotesFetchAtRef.current;
        if (autoRefreshRef.current && elapsedMs >= AUTO_REFRESH_SECONDS * 1000) {
          loadQuotes(false);
        }
      }
    };

    setIsTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [loadQuotes]);

  const loadSeries = useCallback(async (sym: string, tf: TimeframeKey) => {
    setSeriesLoading(true);
    try {
      const res = await fetch(
        `/api/market/series?symbol=${encodeURIComponent(sym)}&timeframe=${tf}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as SeriesResponse;
      // No dibujamos una curva trucha de demo debajo de un precio real en vivo
      if (data.source === "demo" && quotesSourceRef.current !== "demo") {
        setSeriesPoints([]);
        setSeriesError(
          "Serie histórica temporalmente no disponible por límite de consultas. Intentá nuevamente en unos segundos."
        );
        return;
      }
      setSeriesPoints(data.points);
      setSeriesError(null);
    } catch {
      setSeriesPoints([]);
      setSeriesError("No pudimos obtener la serie histórica en este momento.");
    } finally {
      setSeriesLoading(false);
    }
  }, []);

  const loadNews = useCallback(
    async (force = false) => {
      setNewsLoading(true);
      try {
        const params = new URLSearchParams({ symbols: symbols.join(",") });
        if (force) params.set("force", "1");

        const res = await fetch(`/api/news?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as NewsResponse;
        setArticles(data.articles);
        setNewsReceivedAt(data.receivedAt);
        setNewsSource(data.source);
        setNewsWarning(data.warning ?? null);
        setNewsError(null);
      } catch {
        setNewsError("No pudimos conectar con el servicio de noticias. Verificá tu conexión o intentá nuevamente.");
        setNewsWarning("Actualización temporalmente no disponible.");
      } finally {
        setNewsLoading(false);
      }
    },
    [symbols]
  );

  useEffect(() => {
    if (!prefsReady) return;
    loadQuotes(false);
  }, [prefsReady, loadQuotes]);

  useEffect(() => {
    if (!prefsReady || !autoRefresh || !isTabVisible) return;
    setCountdown(AUTO_REFRESH_SECONDS);
    const id = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadQuotes(false);
      }
    }, AUTO_REFRESH_SECONDS * 1000);
    return () => clearInterval(id);
  }, [prefsReady, autoRefresh, isTabVisible, loadQuotes]);

  useEffect(() => {
    if (!prefsReady) return;
    loadSeries(selectedSymbol, timeframe);
  }, [prefsReady, selectedSymbol, timeframe, loadSeries]);

  useEffect(() => {
    if (!prefsReady) return;
    loadNews(false);
    const id = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadNews(false);
      }
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [prefsReady, loadNews]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(trimmed)}`);
        const data = (await res.json()) as { results?: SymbolSearchResult[] };
        setSearchResults(data.results ?? []);
      } catch {
        setSearchResults([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const activeAsset = useMemo(
    () => quotes.find((q) => q.symbol === selectedSymbol) ?? quotes[0] ?? null,
    [quotes, selectedSymbol]
  );

  const macroCards = useMemo(() => {
    const preferred = ["SPY", "QQQ", "BTC/USD", "EUR/USD"];
    const picked = preferred
      .map((s) => quotes.find((q) => q.symbol === s))
      .filter((q): q is QuoteItem => Boolean(q));
    return picked.length >= 4 ? picked : quotes.slice(0, 4);
  }, [quotes]);

  const handleToggleFavorite = (symbol: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return next;
    });
  };

  const handleSelectOrAddSymbol = (rawSymbol: string, openChartOnMobile = false) => {
    const upper = rawSymbol.trim().toUpperCase();
    if (!upper) return;
    if (!symbols.includes(upper)) {
      setSymbols((prev) => [...prev, upper]);
    }
    setSelectedSymbol(upper);
    setSearchQuery("");
    setSearchResults([]);
    setSearchOpen(false);
    setMobileSearchOpen(false);
    if (openChartOnMobile) {
      setMobileTab("grafico");
    }
  };

  const handleRemoveSymbol = (symbol: string) => {
    setSymbols((prev) => {
      const next = prev.filter((s) => s !== symbol);
      if (selectedSymbol === symbol && next.length > 0) {
        setSelectedSymbol(next[0]);
      }
      return next;
    });
  };

  const noticeKey =
    quotesWarning || newsWarning
      ? `${quotesWarning ?? ""}|${newsWarning ?? ""}`
      : null;

  useEffect(() => {
    if (!noticeKey) setDismissedNoticeKey(null);
  }, [noticeKey]);

  const showNotice = Boolean(noticeKey && dismissedNoticeKey !== noticeKey);

  const handleRetryNotice = () => {
    if (quotesWarning || quotesError) {
      loadQuotes(true);
    }
    if (newsWarning || newsError) {
      loadNews(true);
    }
  };

  const isRetryingNotice =
    ((Boolean(quotesWarning) || Boolean(quotesError)) && quotesLoading) ||
    ((Boolean(newsWarning) || Boolean(newsError)) && newsLoading);

  const statusColor =
    quotesSource === "live"
      ? "var(--success)"
      : quotesSource === "cache"
        ? "var(--muted)"
        : "var(--warning)";

  const renderSearchDropdown = () =>
    searchOpen && searchResults.length > 0 ? (
      <div className={styles.dropdown}>
        <div className={styles.dropdownHeader}>Agregar instrumento</div>
        <div className={styles.dropdownList}>
          {searchResults.map((r) => {
            const already = symbols.includes(r.symbol.toUpperCase());
            return (
              <button
                key={`${r.symbol}-${r.exchange}`}
                type="button"
                onMouseDown={() => handleSelectOrAddSymbol(r.symbol, true)}
                className={styles.dropdownItem}
              >
                <div style={{ minWidth: 0 }}>
                  <div className={`${styles.dropdownSymbol} tabular-nums`}>{r.symbol}</div>
                  <div className={styles.dropdownMeta}>
                    {r.name} · {r.exchange}
                  </div>
                </div>
                <span className={styles.dropdownAction}>
                  {already ? (
                    "Ver"
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" /> Sumar
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.topBar}>
            <div className={styles.brandGroup}>
              <span className={styles.brand}>Pulse Market</span>
              <span className={styles.statusBadge}>
                <span className={styles.statusDot} style={{ backgroundColor: statusColor }} />
                <span className={styles.statusTextDesktop}>
                  {quotesSource === "live"
                    ? "Live"
                    : quotesSource === "cache"
                      ? "Caché"
                      : "Demo"}
                </span>
              </span>

              <span className={`${styles.desktopTimestamp} tabular-nums`}>
                Recibido {formatClockTime(quotesReceivedAt)} (
                {formatRelativeAge(quotesReceivedAt, nowMs)})
                {autoRefresh ? ` · próx. ${countdown}s` : " · pausado"}
              </span>
            </div>

            {/* Controles desktop */}
            <div className={styles.desktopControls}>
              <div className={styles.searchWrap}>
                <Search className={`w-3.5 h-3.5 ${styles.searchIcon}`} />
                <input
                  id="ticker-search-desktop"
                  name="ticker-search"
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Buscar o sumar ticker..."
                  aria-label="Buscar o sumar ticker"
                  className={styles.searchInput}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                    }}
                    className={styles.searchClear}
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {renderSearchDropdown()}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoRefresh}
                onClick={() => {
                  setAutoRefresh((prev) => {
                    const next = !prev;
                    setCountdown(next ? AUTO_REFRESH_SECONDS : 0);
                    return next;
                  });
                }}
                className={`${styles.autoToggle} ${autoRefresh ? styles.autoToggleOn : ""}`}
                title={
                  autoRefresh
                    ? "Auto-actualización activa (cada 60s)"
                    : "Activar auto-actualización"
                }
              >
                <span>Auto</span>
                <span
                  className={`${styles.switchTrack} ${autoRefresh ? styles.switchTrackOn : ""}`}
                >
                  <span
                    className={`${styles.switchThumb} ${autoRefresh ? styles.switchThumbOn : ""}`}
                  />
                </span>
              </button>

              <div className={styles.segGroup}>
                <button
                  type="button"
                  onClick={() => setViewMode("terminal")}
                  className={`${styles.segIconBtn} ${viewMode === "terminal" ? styles.segIconBtnActive : ""
                    }`}
                  title="Vista Terminal (bloques)"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("ejecutiva")}
                  className={`${styles.segIconBtn} ${viewMode === "ejecutiva" ? styles.segIconBtnActive : ""
                    }`}
                  title="Vista Ejecutiva (lista)"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => loadQuotes(true)}
                disabled={quotesLoading}
                className={styles.controlBtn}
                title="Actualizar cotizaciones ahora"
                aria-label="Actualizar cotizaciones"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${quotesLoading ? "animate-spin" : ""}`} />
              </button>

              <button
                type="button"
                onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                className={styles.controlBtn}
                title="Cambiar tema"
                aria-label="Cambiar tema"
              >
                {theme === "dark" ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Iconos compactos en mobile */}
            <div className={styles.mobileActions}>
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen((v) => !v);
                  setMobileSettingsOpen(false);
                }}
                className={`${styles.mobileIconBtn} ${mobileSearchOpen ? styles.mobileIconBtnActive : ""
                  }`}
                aria-label="Buscar"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => loadQuotes(true)}
                disabled={quotesLoading}
                className={styles.mobileIconBtn}
                aria-label="Actualizar"
              >
                <RefreshCw className={`w-4 h-4 ${quotesLoading ? "animate-spin" : ""}`} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileSettingsOpen((v) => !v);
                  setMobileSearchOpen(false);
                }}
                className={`${styles.mobileIconBtn} ${mobileSettingsOpen ? styles.mobileIconBtnActive : ""
                  }`}
                aria-label="Preferencias"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                className={styles.mobileIconBtn}
                aria-label="Cambiar tema"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className={`${styles.subTimestampBar} tabular-nums`}>
            <span>
              Recibido {formatClockTime(quotesReceivedAt)} (
              {formatRelativeAge(quotesReceivedAt, nowMs)})
            </span>
            <span>
              {autoRefresh ? `Auto · próx. ${countdown}s` : "Auto en pausa"}
            </span>
          </div>

          {mobileSearchOpen && (
            <div className={styles.mobileDrawer}>
              <div style={{ position: "relative" }}>
                <Search className={`w-3.5 h-3.5 ${styles.searchIcon}`} />
                <input
                  id="ticker-search-mobile"
                  name="ticker-search-mobile"
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Filtrar o agregar ticker (TSLA, MELI...)"
                  aria-label="Filtrar o agregar ticker"
                  className={styles.mobileSearchInput}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                    }}
                    className={styles.searchClear}
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                {renderSearchDropdown()}
              </div>
            </div>
          )}

          {mobileSettingsOpen && (
            <div className={styles.mobileSettings}>
              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>Auto-actualización</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoRefresh}
                  onClick={() => {
                    setAutoRefresh((prev) => {
                      const next = !prev;
                      setCountdown(next ? AUTO_REFRESH_SECONDS : 0);
                      return next;
                    });
                  }}
                  className={`${styles.autoToggle} ${autoRefresh ? styles.autoToggleOn : ""}`}
                >
                  <span>{autoRefresh ? "Activa" : "Pausada"}</span>
                  <span
                    className={`${styles.switchTrack} ${autoRefresh ? styles.switchTrackOn : ""}`}
                  >
                    <span
                      className={`${styles.switchThumb} ${autoRefresh ? styles.switchThumbOn : ""}`}
                    />
                  </span>
                </button>
              </div>

              <div className={styles.settingRow}>
                <span className={styles.settingLabel}>Vista cotizaciones</span>
                <div className={styles.pillGroup}>
                  <button
                    type="button"
                    onClick={() => setViewMode("terminal")}
                    className={`${styles.pillBtn} ${viewMode === "terminal" ? styles.pillBtnActive : ""
                      }`}
                  >
                    Bloques
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("ejecutiva")}
                    className={`${styles.pillBtn} ${viewMode === "ejecutiva" ? styles.pillBtnActive : ""
                      }`}
                  >
                    Lista
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className={styles.container}>
        {showNotice && (
          <div className={styles.noticeCard} role="status">
            <div className={styles.noticeLeft}>
              <Clock className={`w-3.5 h-3.5 ${styles.noticeIcon}`} />
              <span className={styles.noticeTitle}>
                {quotesWarning && quotesSource === "demo"
                  ? "Datos de referencia (Demo)"
                  : newsWarning && newsSource === "demo" && !quotesWarning
                    ? "Noticias de referencia (Demo)"
                    : quotesWarning && newsWarning
                      ? "Datos guardados"
                      : quotesWarning
                        ? "Cotizaciones guardadas"
                        : "Noticias guardadas"}
              </span>
              <span className={styles.noticeSep}>·</span>
              <span className={styles.noticeText}>{quotesWarning || newsWarning}</span>
            </div>
            <div className={styles.noticeRight}>
              <span className={`${styles.noticeMeta} tabular-nums`}>
                Última actualización:{" "}
                {formatRelativeAge(quotesWarning ? quotesReceivedAt : newsReceivedAt, nowMs)}
              </span>
              <button
                type="button"
                onClick={handleRetryNotice}
                disabled={isRetryingNotice}
                className={styles.noticeRetryBtn}
              >
                <RefreshCw className={`w-3 h-3 ${isRetryingNotice ? "animate-spin" : ""}`} />
                <span>Reintentar</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedNoticeKey(noticeKey)}
                className={styles.noticeCloseBtn}
                title="Ocultar aviso"
                aria-label="Ocultar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {viewMode === "ejecutiva" && macroCards.length > 0 && (
          <section className={styles.macroStrip}>
            {macroCards.map((item) => {
              const up = item.percentChange >= 0;
              const active = item.symbol === selectedSymbol;
              const color = up ? "var(--success)" : "var(--error)";
              return (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => setSelectedSymbol(item.symbol)}
                  className={`${styles.macroCard} ${active ? styles.macroCardActive : ""}`}
                >
                  <div className={styles.macroTop}>
                    <div style={{ minWidth: 0 }}>
                      <div className={styles.macroName}>{item.name}</div>
                      <div className={`${styles.macroPrice} tabular-nums`}>
                        {formatPrice(item.price, item.currency, item.category)}
                      </div>
                    </div>
                    <div style={{ paddingTop: 4, flexShrink: 0 }}>
                      <Sparkline points={item.sparkline} isPositive={up} width={54} height={20} />
                    </div>
                  </div>
                  <div className={styles.macroBottom}>
                    <span className="tabular-nums" style={{ color, fontWeight: 500 }}>
                      {formatSigned(item.percentChange, 2, "%")}
                    </span>
                    <span className="tabular-nums" style={{ color: "var(--muted)" }}>
                      {item.symbol}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        )}

        {/* Vista mobile */}
        <div className={styles.mobileView}>
          {mobileTab === "mercado" && (
            <>
              {quotesLoading && !activeAsset ? (
                <div className={styles.mobilePeekCard}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <Skeleton width={140} height={12} />
                    <div style={{ display: "flex", gap: 10 }}>
                      <Skeleton width={52} height={18} />
                      <Skeleton width={76} height={18} />
                    </div>
                  </div>
                  <Skeleton width={56} height={20} />
                </div>
              ) : (
                activeAsset && (
                  <button
                    type="button"
                    onClick={() => setMobileTab("grafico")}
                    className={styles.mobilePeekCard}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className={styles.peekSub}>
                        Activo en foco · {activeAsset.name}
                      </div>
                      <div className={styles.peekValues}>
                        <span className={`${styles.peekSymbol} tabular-nums`}>
                          {activeAsset.symbol}
                        </span>
                        <span className={`${styles.peekPrice} tabular-nums`}>
                          {formatPrice(activeAsset.price, activeAsset.currency, activeAsset.category)}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                            color:
                              activeAsset.percentChange >= 0 ? "var(--success)" : "var(--error)",
                          }}
                        >
                          {formatSigned(activeAsset.percentChange, 2, "%")}
                        </span>
                      </div>
                    </div>
                    <div className={styles.peekRight}>
                      <Sparkline
                        points={activeAsset.sparkline}
                        isPositive={activeAsset.percentChange >= 0}
                        width={52}
                        height={20}
                      />
                      <ChevronRight className="w-4 h-4" style={{ color: "var(--muted)" }} />
                    </div>
                  </button>
                )
              )}

              <QuotePanels
                quotes={quotes}
                loading={quotesLoading}
                error={quotesError}
                onRetry={() => loadQuotes(true)}
                selectedSymbol={selectedSymbol}
                onSelectSymbol={(sym) => handleSelectOrAddSymbol(sym, true)}
                favorites={favorites}
                onToggleFavorite={handleToggleFavorite}
                onRemoveSymbol={handleRemoveSymbol}
                defaultSymbols={DEFAULT_SYMBOL_SET}
                viewMode={viewMode}
                categoryFilter={categoryFilter}
                onCategoryFilterChange={setCategoryFilter}
                searchQuery={searchQuery}
                receivedAt={quotesReceivedAt}
                flashMap={flashMap}
              />
            </>
          )}

          {mobileTab === "grafico" && (
            <>
              <div className={`${styles.tickerStrip} no-scrollbar`}>
                {quotesLoading && quotes.length === 0
                  ? [0, 1, 2, 3, 4].map((idx) => (
                    <Skeleton key={idx} width={86} height={30} radius="md" />
                  ))
                  : quotes.map((item) => {
                    const active = item.symbol === selectedSymbol;
                    const up = item.percentChange >= 0;
                    return (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => setSelectedSymbol(item.symbol)}
                        className={`${styles.tickerStripBtn} ${active ? styles.tickerStripBtnActive : ""
                          }`}
                      >
                        <span className="tabular-nums" style={{ fontWeight: 600 }}>
                          {item.symbol}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: 11,
                            color: active
                              ? "var(--accent-fg)"
                              : up
                                ? "var(--success)"
                                : "var(--error)",
                            opacity: active ? 0.85 : 1,
                          }}
                        >
                          {formatSigned(item.percentChange, 2, "%")}
                        </span>
                      </button>
                    );
                  })}
              </div>

              <PriceChart
                asset={activeAsset}
                points={seriesPoints}
                timeframe={timeframe}
                onTimeframeChange={setTimeframe}
                loading={seriesLoading}
                initialLoading={quotesLoading && !activeAsset}
                error={!activeAsset ? quotesError : seriesError}
                onRetry={() =>
                  !activeAsset ? loadQuotes(true) : loadSeries(selectedSymbol, timeframe)
                }
                isFavorite={activeAsset ? favorites.has(activeAsset.symbol) : false}
                onToggleFavorite={handleToggleFavorite}
              />

              {activeAsset && (
                <button
                  type="button"
                  onClick={() => {
                    setNewsJumpFilter("selected");
                    setMobileTab("noticias");
                  }}
                  className={styles.newsShortcutBtn}
                >
                  <span>Ver noticias relacionadas con {activeAsset.symbol}</span>
                  <ChevronRight className="w-4 h-4" style={{ color: "var(--muted)" }} />
                </button>
              )}
            </>
          )}

          {mobileTab === "noticias" && (
            <NewsPanel
              articles={articles}
              receivedAt={newsReceivedAt}
              source={newsSource}
              loading={newsLoading}
              error={newsError}
              onRefresh={() => loadNews(true)}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={(sym) => handleSelectOrAddSymbol(sym, true)}
              searchQuery={searchQuery}
              nowMs={nowMs}
              quotes={quotes}
              externalFilterMode={newsJumpFilter}
              onExternalFilterConsumed={() => setNewsJumpFilter(undefined)}
            />
          )}
        </div>

        {/* Vista desktop (68% / 32%) */}
        <main className={styles.desktopGrid}>
          <div className={styles.desktopMainCol}>
            <PriceChart
              asset={activeAsset}
              points={seriesPoints}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              loading={seriesLoading}
              initialLoading={quotesLoading && !activeAsset}
              error={!activeAsset ? quotesError : seriesError}
              onRetry={() =>
                !activeAsset ? loadQuotes(true) : loadSeries(selectedSymbol, timeframe)
              }
              isFavorite={activeAsset ? favorites.has(activeAsset.symbol) : false}
              onToggleFavorite={handleToggleFavorite}
            />

            <QuotePanels
              quotes={quotes}
              loading={quotesLoading}
              error={quotesError}
              onRetry={() => loadQuotes(true)}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onRemoveSymbol={handleRemoveSymbol}
              defaultSymbols={DEFAULT_SYMBOL_SET}
              viewMode={viewMode}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              searchQuery={searchQuery}
              receivedAt={quotesReceivedAt}
              flashMap={flashMap}
            />
          </div>

          <div className={styles.desktopSideCol}>
            <NewsPanel
              articles={articles}
              receivedAt={newsReceivedAt}
              source={newsSource}
              loading={newsLoading}
              error={newsError}
              onRefresh={() => loadNews(true)}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={(sym) => handleSelectOrAddSymbol(sym, false)}
              searchQuery={searchQuery}
              nowMs={nowMs}
              quotes={quotes}
            />
          </div>
        </main>

        <footer className={styles.footer}>
          <p className={styles.footerText}>
            Datos provistos por Twelve Data y Marketaux con posibles demoras. Solo con fines
            informativos; no constituye recomendación de inversión.
          </p>
          <span className="tabular-nums">Pulse Market</span>
        </footer>
      </div>

      {/* Barra fija abajo para mobile */}
      <nav aria-label="Navegación móvil" className={styles.bottomNav}>
        <div className={styles.bottomNavGrid}>
          <button
            type="button"
            onClick={() => setMobileTab("mercado")}
            className={`${styles.bottomNavBtn} ${mobileTab === "mercado" ? styles.bottomNavBtnActive : ""
              }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Mercado</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("grafico")}
            className={`${styles.bottomNavBtn} ${mobileTab === "grafico" ? styles.bottomNavBtnActive : ""
              }`}
          >
            <LineChart className="w-4 h-4" />
            <span>Gráfico</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("noticias")}
            className={`${styles.bottomNavBtn} ${mobileTab === "noticias" ? styles.bottomNavBtnActive : ""
              }`}
          >
            <Newspaper className="w-4 h-4" />
            <span>Noticias</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
