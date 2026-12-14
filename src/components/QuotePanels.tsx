"use client";

import { AlertCircle, ChevronRight, RefreshCw, Star, X } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import { Sparkline } from "@/components/Sparkline";
import { formatClockTime, formatPrice, formatSigned, formatVolume } from "@/lib/format";
import { CATEGORY_LABELS } from "@/lib/symbols";
import type { MarketCategory, QuoteItem } from "@/types/market";
import styles from "./QuotePanels.module.css";

export type ViewMode = "terminal" | "ejecutiva";
export type CategoryFilter = "all" | "favorites" | MarketCategory;

interface QuotePanelsProps {
  quotes: QuoteItem[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  favorites: Set<string>;
  onToggleFavorite: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => void;
  defaultSymbols: Set<string>;
  viewMode: ViewMode;
  categoryFilter: CategoryFilter;
  onCategoryFilterChange: (cat: CategoryFilter) => void;
  searchQuery: string;
  receivedAt: string | null;
  flashMap: Record<string, "up" | "down">;
}

const CATEGORY_ORDER: MarketCategory[] = ["indices", "acciones", "cripto", "divisas"];

export function QuotePanels({
  quotes,
  loading = false,
  error = null,
  onRetry,
  selectedSymbol,
  onSelectSymbol,
  favorites,
  onToggleFavorite,
  onRemoveSymbol,
  defaultSymbols,
  viewMode,
  categoryFilter,
  onCategoryFilterChange,
  searchQuery,
  receivedAt,
  flashMap,
}: QuotePanelsProps) {
  // Initial Skeleton matching exact layout so F5 never shifts
  if (loading && quotes.length === 0) {
    if (viewMode === "terminal") {
      return (
        <section className={styles.terminalGrid}>
          {CATEGORY_ORDER.map((cat, panelIdx) => {
            const rows = panelIdx < 2 ? 2 : 1;
            return (
              <div key={cat} className={styles.panel}>
                <div className={styles.panelHeader}>
                  <h3 className={styles.panelTitle}>{CATEGORY_LABELS[cat]}</h3>
                  <Skeleton width={48} height={11} />
                </div>
                <div className={styles.list}>
                  {Array.from({ length: rows }).map((_, rowIdx) => (
                    <div
                      key={rowIdx}
                      className={styles.row}
                      style={{ cursor: "default" }}
                    >
                      <div className={styles.rowLeft}>
                        <Skeleton width={14} height={14} radius="full" />
                        <div className={styles.assetInfo} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                          <Skeleton width={54} height={14} />
                          <Skeleton width={118} height={11} />
                        </div>
                      </div>
                      <div className={styles.sparkWrap}>
                        <Skeleton width={54} height={18} />
                      </div>
                      <div className={styles.rowRight}>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                          <Skeleton width={64} height={14} />
                          <Skeleton width={44} height={11} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      );
    }

    return (
      <section className={styles.panel}>
        <div className={styles.execHeader}>
          <div className={styles.execTitleGroup}>
            <h2 className={styles.execTitle}>Cotizaciones</h2>
            <Skeleton width={52} height={12} />
          </div>
          <div className={styles.filterStrip}>
            {[60, 72, 58, 66, 52].map((w, i) => (
              <Skeleton key={i} width={w} height={24} radius="md" />
            ))}
          </div>
        </div>
        <div className={styles.list}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className={styles.execRow} style={{ cursor: "default" }}>
              <div className={styles.execColAsset}>
                <Skeleton width={14} height={14} radius="full" />
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <Skeleton width={56} height={14} />
                  <Skeleton width={120} height={11} />
                </div>
              </div>
              <div className={styles.execColSpark}>
                <Skeleton width={64} height={18} />
              </div>
              <div className={styles.execColPrice} style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
                <Skeleton width={68} height={14} />
                <Skeleton width={46} height={11} />
              </div>
              <div className={styles.execColVol}>
                <Skeleton width={42} height={12} />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error && quotes.length === 0) {
    return (
      <section className={styles.errorCard} role="alert">
        <AlertCircle className={`w-5 h-5 ${styles.errorIcon}`} />
        <p className={styles.errorTitle}>No se pudieron cargar las cotizaciones</p>
        <p className={styles.errorText}>{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className={styles.retryBtn}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reintentar</span>
          </button>
        )}
      </section>
    );
  }

  const q = searchQuery.trim().toLowerCase();

  const matchesSearch = (item: QuoteItem) =>
    !q ||
    item.symbol.toLowerCase().includes(q) ||
    item.name.toLowerCase().includes(q) ||
    item.marketTag.toLowerCase().includes(q);

  if (viewMode === "terminal") {
    const groups = CATEGORY_ORDER.map((cat) => ({
      category: cat,
      title: CATEGORY_LABELS[cat],
      items: quotes.filter((item) => item.category === cat && matchesSearch(item)),
    })).filter((g) => g.items.length > 0);

    if (groups.length === 0) {
      return (
        <section className={styles.emptyCard}>
          Sin cotizaciones para &ldquo;{searchQuery}&rdquo;.
        </section>
      );
    }

    return (
      <section className={styles.terminalGrid}>
        {groups.map((group) => (
          <div key={group.category} className={styles.panel}>
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitle}>{group.title}</h3>
              <span className={`${styles.panelTime} tabular-nums`}>
                {formatClockTime(receivedAt)}
              </span>
            </div>

            <div className={styles.list}>
              {group.items.map((item) => {
                const up = item.percentChange >= 0;
                const selected = item.symbol === selectedSymbol;
                const isFav = favorites.has(item.symbol);
                const flash = flashMap[item.symbol];
                const color = up ? "var(--success)" : "var(--error)";
                const flashClass =
                  flash === "up"
                    ? styles.tickFlashUp
                    : flash === "down"
                      ? styles.tickFlashDown
                      : "";

                return (
                  <div
                    key={item.symbol}
                    onClick={() => onSelectSymbol(item.symbol)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectSymbol(item.symbol);
                      }
                    }}
                    className={`${styles.row} ${selected ? styles.rowSelected : ""} ${flashClass}`}
                  >
                    <div className={styles.rowLeft}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.symbol);
                        }}
                        className={`${styles.favBtn} ${isFav ? styles.favBtnActive : ""}`}
                        aria-label={`Favorito ${item.symbol}`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? "fill-current" : ""}`} />
                      </button>

                      <div className={styles.assetInfo}>
                        <div className={styles.symbolRow}>
                          <span className={`${styles.symbol} tabular-nums`}>
                            {item.symbol}
                          </span>
                          {!defaultSymbols.has(item.symbol) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveSymbol(item.symbol);
                              }}
                              className={styles.removeBtn}
                              title={`Quitar ${item.symbol}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className={styles.assetName}>{item.name}</div>
                      </div>
                    </div>

                    <div className={styles.sparkWrap}>
                      <Sparkline points={item.sparkline} isPositive={up} width={54} height={18} />
                    </div>

                    <div className={styles.rowRight}>
                      <div>
                        <div className={`${styles.price} tabular-nums`}>
                          {formatPrice(item.price, item.currency, item.category)}
                        </div>
                        <div className={`${styles.changePct} tabular-nums`} style={{ color }}>
                          {formatSigned(item.percentChange, 2, "%")}
                        </div>
                      </div>
                      <ChevronRight className={`w-3.5 h-3.5 ${styles.mobileChevron}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    );
  }

  // Ejecutiva mode
  const filterTabs: Array<{ key: CategoryFilter; label: string }> = [
    { key: "all", label: "Todos" },
    { key: "favorites", label: "Siguiendo" },
    { key: "indices", label: "Índices" },
    { key: "acciones", label: "Acciones" },
    { key: "cripto", label: "Cripto" },
    { key: "divisas", label: "Divisas" },
  ];

  const filtered = quotes.filter((item) => {
    const catOk =
      categoryFilter === "all" ||
      (categoryFilter === "favorites" && favorites.has(item.symbol)) ||
      item.category === categoryFilter;
    return catOk && matchesSearch(item);
  });

  return (
    <section className={styles.panel}>
      <div className={styles.execHeader}>
        <div className={styles.execTitleGroup}>
          <h2 className={styles.execTitle}>Cotizaciones</h2>
          <span className={`${styles.panelTime} tabular-nums`}>
            {formatClockTime(receivedAt)}
          </span>
        </div>

        <div className={`${styles.filterStrip} no-scrollbar`}>
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onCategoryFilterChange(tab.key)}
              className={`${styles.filterBtn} ${
                categoryFilter === tab.key ? styles.filterBtnActive : ""
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyCard} style={{ border: "none" }}>
          No hay activos para este filtro.
        </div>
      ) : (
        <div className={styles.list}>
          {filtered.map((item) => {
            const up = item.percentChange >= 0;
            const selected = item.symbol === selectedSymbol;
            const isFav = favorites.has(item.symbol);
            const flash = flashMap[item.symbol];
            const color = up ? "var(--success)" : "var(--error)";
            const flashClass =
              flash === "up"
                ? styles.tickFlashUp
                : flash === "down"
                  ? styles.tickFlashDown
                  : "";

            return (
              <div
                key={item.symbol}
                onClick={() => onSelectSymbol(item.symbol)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectSymbol(item.symbol);
                  }
                }}
                className={`${styles.execRow} ${selected ? styles.rowSelected : ""} ${flashClass}`}
              >
                <div className={styles.execColAsset}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(item.symbol);
                    }}
                    className={`${styles.favBtn} ${isFav ? styles.favBtnActive : ""}`}
                    aria-label={`Favorito ${item.symbol}`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isFav ? "fill-current" : ""}`} />
                  </button>
                  <div className={styles.assetInfo}>
                    <div className={styles.symbolRow}>
                      <span className={`${styles.symbol} tabular-nums`}>{item.symbol}</span>
                      {!defaultSymbols.has(item.symbol) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveSymbol(item.symbol);
                          }}
                          className={styles.removeBtn}
                          title={`Quitar ${item.symbol}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className={styles.assetName}>{item.name}</div>
                  </div>
                </div>

                <div className={styles.execColSpark}>
                  <Sparkline points={item.sparkline} isPositive={up} width={64} height={20} />
                </div>

                <div className={styles.execColPrice}>
                  <div className={`${styles.price} tabular-nums`}>
                    {formatPrice(item.price, item.currency, item.category)}
                  </div>
                  <div className={`${styles.changePct} tabular-nums`} style={{ color }}>
                    {formatSigned(item.percentChange, 2, "%")}
                  </div>
                </div>

                <div className={`${styles.execColVol} tabular-nums`}>
                  <span className={styles.volDesktop}>{formatVolume(item.volume)}</span>
                  <ChevronRight className={`w-4 h-4 ${styles.chevronSmOnly}`} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
