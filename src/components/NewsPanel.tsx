"use client";

import { useState } from "react";
import { AlertCircle, ArrowUpRight, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import { formatClockTime, formatPrice, formatRelativeAge, formatSigned } from "@/lib/format";
import type { DataSource, NewsArticle, QuoteItem } from "@/types/market";
import styles from "./NewsPanel.module.css";

export type NewsFilterMode = "all" | "selected" | "positive" | "negative";

interface NewsPanelProps {
  articles: NewsArticle[];
  receivedAt: string | null;
  source: DataSource;
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  searchQuery: string;
  nowMs: number;
  quotes: QuoteItem[];
  externalFilterMode?: NewsFilterMode;
  onExternalFilterConsumed?: () => void;
}

export function NewsPanel({
  articles,
  receivedAt,
  source,
  loading,
  error = null,
  onRefresh,
  selectedSymbol,
  onSelectSymbol,
  searchQuery,
  nowMs,
  quotes,
  externalFilterMode,
  onExternalFilterConsumed,
}: NewsPanelProps) {
  const [filterMode, setFilterMode] = useState<NewsFilterMode>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [moversTab, setMoversTab] = useState<"gainers" | "losers">("gainers");

  const activeFilter = externalFilterMode ?? filterMode;
  const handleFilterChange = (next: NewsFilterMode) => {
    setFilterMode(next);
    if (externalFilterMode && onExternalFilterConsumed) {
      onExternalFilterConsumed();
    }
  };

  const cleanSelected = selectedSymbol.toUpperCase();
  const baseSelected = cleanSelected.includes("/")
    ? cleanSelected.split("/")[0]
    : cleanSelected;

  const q = searchQuery.trim().toLowerCase();

  const filtered = articles.filter((article) => {
    const modeOk =
      activeFilter === "all" ||
      (activeFilter === "selected" &&
        article.tickers.some(
          (t) =>
            t.toUpperCase() === cleanSelected ||
            t.toUpperCase() === baseSelected ||
            t.toUpperCase().startsWith(`${baseSelected}/`)
        )) ||
      (activeFilter === "positive" && article.sentiment === "positive") ||
      (activeFilter === "negative" && article.sentiment === "negative");

    const searchOk =
      !q ||
      article.title.toLowerCase().includes(q) ||
      article.description.toLowerCase().includes(q) ||
      article.source.toLowerCase().includes(q) ||
      article.tickers.some((t) => t.toLowerCase().includes(q));

    return modeOk && searchOk;
  });

  const sortedMovers = quotes
    .filter((item) =>
      moversTab === "gainers" ? item.percentChange > 0 : item.percentChange < 0
    )
    .sort((a, b) =>
      moversTab === "gainers"
        ? b.percentChange - a.percentChange
        : a.percentChange - b.percentChange
    )
    .slice(0, 3);

  const formatSnippet = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return "";
    return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}…`;
  };

  const filterButtons: Array<{ key: NewsFilterMode; label: string }> = [
    { key: "all", label: "Todas" },
    { key: "selected", label: cleanSelected },
    { key: "positive", label: "Positivas" },
    { key: "negative", label: "Negativas" },
  ];

  return (
    <aside className={styles.aside}>
      <section className={styles.card}>
        <div className={styles.header}>
          <div className={styles.headerTop}>
            <div style={{ minWidth: 0 }}>
              <div className={styles.titleRow}>
                <h2 className={styles.title}>Noticias</h2>
                <span className={`${styles.count} tabular-nums`}>{filtered.length}</span>
              </div>
              <p className={`${styles.subtitle} tabular-nums`}>
                {source === "live" ? "Live" : source === "cache" ? "Caché" : "Demo"} ·{" "}
                {formatClockTime(receivedAt)} ({formatRelativeAge(receivedAt, nowMs)})
              </p>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className={styles.iconBtn}
              title="Actualizar noticias"
              aria-label="Actualizar noticias"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className={`${styles.filterStrip} no-scrollbar`}>
            {filterButtons.map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => handleFilterChange(btn.key)}
                className={`${styles.filterBtn} ${
                  activeFilter === btn.key ? styles.filterBtnActive : ""
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {loading && articles.length === 0 ? (
          <div className={styles.feed}>
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className={styles.article}>
                <div className={styles.metaRow}>
                  <Skeleton width={130} height={11} />
                  <Skeleton width={62} height={11} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <Skeleton width="96%" height={14} />
                  <Skeleton width="74%" height={14} />
                </div>
                <div className={styles.articleFooter}>
                  <div className={styles.tickerList}>
                    <Skeleton width={40} height={18} />
                    <Skeleton width={40} height={18} />
                  </div>
                  <Skeleton width={54} height={12} />
                </div>
              </div>
            ))}
          </div>
        ) : error && articles.length === 0 ? (
          <div className={styles.errorState} role="alert">
            <AlertCircle className={`w-5 h-5 ${styles.errorIcon}`} />
            <p className={styles.errorTitle}>No se pudieron cargar las noticias</p>
            <p className={styles.errorText}>{error}</p>
            <button type="button" onClick={onRefresh} className={styles.retryBtn}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reintentar</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyState}>
            <span>Sin noticias recientes para este filtro.</span>
            {activeFilter !== "all" && (
              <button
                type="button"
                onClick={() => handleFilterChange("all")}
                className={styles.resetLink}
              >
                Ver todas
              </button>
            )}
          </div>
        ) : (
          <div className={styles.feed}>
            {filtered.map((article) => {
              const isExpanded = expandedId === article.id;
              const sentimentLabel =
                article.sentiment === "positive"
                  ? "Positivo"
                  : article.sentiment === "negative"
                    ? "Negativo"
                    : "Neutral";
              const sentimentColor =
                article.sentiment === "positive"
                  ? "var(--success)"
                  : article.sentiment === "negative"
                    ? "var(--error)"
                    : "var(--muted)";

              return (
                <article key={article.id} className={styles.article}>
                  <div className={styles.metaRow}>
                    <span className="truncate">
                      <span className={styles.source}>{article.source}</span>
                      {" · "}
                      {formatRelativeAge(article.publishedAt, nowMs)}
                    </span>
                    <span className={styles.sentiment} style={{ color: sentimentColor }}>
                      <span
                        className={styles.sentimentDot}
                        style={{ backgroundColor: sentimentColor }}
                      />
                      {sentimentLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : article.id)}
                    className={styles.headlineBtn}
                  >
                    <h3 className={styles.headline}>{article.title}</h3>
                  </button>

                  {isExpanded && article.description && (
                    <div className={styles.summaryBlock}>
                      <p className={styles.description}>{formatSnippet(article.description)}</p>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.externalLink}
                      >
                        Leer nota completa
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}

                  <div className={styles.articleFooter}>
                    <div className={styles.tickerList}>
                      {article.tickers.map((ticker) => {
                        const isMatch =
                          ticker.toUpperCase() === cleanSelected ||
                          ticker.toUpperCase() === baseSelected;
                        return (
                          <button
                            key={ticker}
                            type="button"
                            onClick={() => onSelectSymbol(ticker)}
                            className={`${styles.tickerChip} ${
                              isMatch ? styles.tickerChipActive : ""
                            } tabular-nums`}
                          >
                            {ticker}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : article.id)}
                      className={styles.expandBtn}
                    >
                      {isExpanded ? "Menos" : "Resumen"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.moversHeader}>
          <h2 className={styles.moversTitle}>Destacados</h2>
          <div className={styles.moversTabs}>
            <button
              type="button"
              onClick={() => setMoversTab("gainers")}
              className={`${styles.moversTab} ${
                moversTab === "gainers" ? styles.moversTabActive : ""
              }`}
            >
              Alzas
            </button>
            <button
              type="button"
              onClick={() => setMoversTab("losers")}
              className={`${styles.moversTab} ${
                moversTab === "losers" ? styles.moversTabActive : ""
              }`}
            >
              Bajas
            </button>
          </div>
        </div>

        <div>
          {quotes.length === 0 ? (
            [0, 1, 2].map((idx) => (
              <div key={idx} className={styles.moverRow}>
                <div className={styles.moverLeft} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <Skeleton width={48} height={12} />
                  <Skeleton width={110} height={11} />
                </div>
                <div className={styles.moverRight} style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                  <Skeleton width={58} height={12} />
                  <Skeleton width={42} height={11} />
                </div>
              </div>
            ))
          ) : sortedMovers.length === 0 ? (
            <div className={styles.emptyState}>
              <span>
                {moversTab === "gainers"
                  ? "Sin alzas entre los activos seguidos."
                  : "Sin bajas entre los activos seguidos."}
              </span>
            </div>
          ) : (
            sortedMovers.map((item) => {
              const up = item.percentChange >= 0;
              const color = up ? "var(--success)" : "var(--error)";
              return (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => onSelectSymbol(item.symbol)}
                  className={styles.moverRow}
                >
                  <div className={styles.moverLeft}>
                    <div className={`${styles.moverSymbol} tabular-nums`}>{item.symbol}</div>
                    <div className={styles.moverName}>{item.name}</div>
                  </div>
                  <div className={styles.moverRight}>
                    <div className={`${styles.moverPrice} tabular-nums`}>
                      {formatPrice(item.price, item.currency, item.category)}
                    </div>
                    <div className={`${styles.moverPct} tabular-nums`} style={{ color }}>
                      {formatSigned(item.percentChange, 2, "%")}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>
    </aside>
  );
}
