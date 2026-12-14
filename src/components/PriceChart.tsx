"use client";

import { useState } from "react";
import { AlertCircle, RefreshCw, Star } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import {
  formatMarketDateTime,
  formatPrice,
  formatSeriesDate,
  formatSigned,
  formatVolume,
} from "@/lib/format";
import type { QuoteItem, SeriesPoint, TimeframeKey } from "@/types/market";
import styles from "./PriceChart.module.css";

const TIMEFRAMES: Array<{ key: TimeframeKey; label: string; hint: string }> = [
  { key: "1D", label: "1D", hint: "Hoy" },
  { key: "1S", label: "1S", hint: "7 días" },
  { key: "1M", label: "1M", hint: "1 mes" },
  { key: "6M", label: "6M", hint: "6 meses" },
  { key: "1A", label: "1A", hint: "1 año" },
];

interface PriceChartProps {
  asset: QuoteItem | null;
  points: SeriesPoint[];
  timeframe: TimeframeKey;
  onTimeframeChange: (tf: TimeframeKey) => void;
  loading: boolean;
  initialLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isFavorite: boolean;
  onToggleFavorite: (symbol: string) => void;
}

export function PriceChart({
  asset,
  points,
  timeframe,
  onTimeframeChange,
  loading,
  initialLoading = false,
  error = null,
  onRetry,
  isFavorite,
  onToggleFavorite,
}: PriceChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (initialLoading || (!asset && loading)) {
    return (
      <section className={styles.card}>
        <div className={styles.header}>
          <div className={styles.identity}>
            <div className={styles.titleRow}>
              <Skeleton width={56} height={18} />
              <Skeleton width={130} height={14} />
            </div>
            <div className={styles.priceRow}>
              <Skeleton width={140} height={32} radius="md" />
              <Skeleton width={105} height={16} />
              <Skeleton width={80} height={12} />
            </div>
          </div>
          <div className={styles.timeframes}>
            {TIMEFRAMES.map((tf) => (
              <Skeleton key={tf.key} width={34} height={24} radius="md" />
            ))}
          </div>
        </div>

        <div className={styles.chartArea}>
          <Skeleton width="100%" height={220} radius="md" />
        </div>

        <div className={styles.statsGrid}>
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <Skeleton width={64} height={12} />
              <Skeleton width={96} height={16} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!asset) {
    if (error) {
      return (
        <section className={styles.card} role="alert">
          <div className={styles.errorState}>
            <AlertCircle className={`w-5 h-5 ${styles.errorIcon}`} />
            <p className={styles.errorTitle}>No se pudo cargar el gráfico</p>
            <p className={styles.errorText}>{error}</p>
            {onRetry && (
              <button type="button" onClick={onRetry} className={styles.retryBtn}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </button>
            )}
          </div>
        </section>
      );
    }

    return (
      <section className={styles.emptyCard}>
        Seleccioná un activo para ver su evolución.
      </section>
    );
  }

  const hasPoints = points.length >= 2;
  const startVal = hasPoints ? points[0].close : asset.previousClose;
  const endVal = hasPoints ? points[points.length - 1].close : asset.price;
  const baseDelta = timeframe === "1D" ? asset.change : endVal - startVal;
  const basePct =
    timeframe === "1D"
      ? asset.percentChange
      : startVal > 0
        ? ((endVal - startVal) / startVal) * 100
        : 0;

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const displayPrice = activePoint ? activePoint.close : asset.price;
  const displayDelta = activePoint ? activePoint.close - startVal : baseDelta;
  const displayPct = activePoint
    ? startVal > 0
      ? ((activePoint.close - startVal) / startVal) * 100
      : 0
    : basePct;

  const isPositive = displayDelta >= 0;
  const strokeColor = isPositive ? "var(--success)" : "var(--error)";
  const tfMeta = TIMEFRAMES.find((t) => t.key === timeframe) ?? TIMEFRAMES[0];

  const W = 720;
  const H = 220;
  const padL = 4;
  const padR = 64;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const closes = hasPoints ? points.map((p) => p.close) : [asset.previousClose, asset.price];
  const minVal = Math.min(...closes);
  const maxVal = Math.max(...closes);
  const padSpan = (maxVal - minVal) * 0.14 || Math.max(asset.price * 0.005, 0.0005);
  const yMin = minVal - padSpan;
  const yMax = maxVal + padSpan;

  const xFor = (i: number) => padL + (i / Math.max(closes.length - 1, 1)) * plotW;
  const yFor = (v: number) => padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;

  const lineCoords = closes.map((v, i) => `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`);
  const linePath = `M ${lineCoords.join(" L ")}`;
  const areaPath = `${linePath} L ${xFor(closes.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L ${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const gridFractions = [0, 0.5, 1];
  const xLabelIndices =
    points.length >= 4
      ? [0, Math.floor(points.length / 3), Math.floor((points.length * 2) / 3), points.length - 1]
      : points.map((_, idx) => idx);

  const latestApiDate =
    points.length > 0 ? points[points.length - 1].datetime : asset.quoteTimestamp;
  const latestApiLabel = formatMarketDateTime(latestApiDate);
  const marketStatusLabel = asset.isMarketOpen ? "En rueda" : "Mercado cerrado";
  const periodLabel =
    timeframe === "1D" && !asset.isMarketOpen ? "Última rueda" : tfMeta.hint;

  const updatePointerIndex = (clientX: number, svgEl: SVGSVGElement) => {
    if (!hasPoints) return;
    const rect = svgEl.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(padL, Math.min(padL + plotW, relX));
    const idx = Math.round(((clamped - padL) / plotW) * (points.length - 1));
    setHoverIdx(idx);
  };

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        <div className={styles.identity}>
          <div className={styles.titleRow}>
            <span className={`${styles.symbol} tabular-nums`}>{asset.symbol}</span>
            <span className={styles.name}>{asset.name}</span>
            <button
              type="button"
              onClick={() => onToggleFavorite(asset.symbol)}
              className={`${styles.favBtn} ${isFavorite ? styles.favBtnActive : ""}`}
              title={isFavorite ? "Quitar de seguimiento" : "Seguir activo"}
              aria-label={isFavorite ? `Dejar de seguir ${asset.symbol}` : `Seguir ${asset.symbol}`}
              aria-pressed={isFavorite}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? "fill-current" : ""}`} />
            </button>
          </div>

          <div className={styles.priceRow}>
            <span className={`${styles.price} tabular-nums`}>
              {formatPrice(displayPrice, asset.currency, asset.category)}
            </span>
            <span className={`${styles.delta} tabular-nums`} style={{ color: strokeColor }}>
              {formatSigned(displayDelta, asset.category === "divisas" ? 4 : 2)} (
              {formatSigned(displayPct, 2, "%")})
            </span>
            <span className={`${styles.periodHint} tabular-nums`}>
              {activePoint
                ? formatSeriesDate(activePoint.datetime, timeframe)
                : `${periodLabel}${latestApiLabel ? ` · ${latestApiLabel}` : ""} · ${marketStatusLabel}`}
            </span>
          </div>
        </div>

        <div className={styles.timeframes}>
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.key}
              type="button"
              onClick={() => onTimeframeChange(tf.key)}
              className={`${styles.tfBtn} ${timeframe === tf.key ? styles.tfBtnActive : ""}`}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.chartArea}>
        {loading && <div className={styles.loadingOverlay}>Actualizando gráfico...</div>}

        {error && !hasPoints ? (
          <div className={styles.errorState} role="alert">
            <AlertCircle className={`w-5 h-5 ${styles.errorIcon}`} />
            <p className={styles.errorTitle}>No se pudo cargar la evolución histórica</p>
            <p className={styles.errorText}>{error}</p>
            {onRetry && (
              <button type="button" onClick={onRetry} className={styles.retryBtn}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </button>
            )}
          </div>
        ) : (
          <svg
          viewBox={`0 0 ${W} ${H}`}
          className={styles.svg}
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => updatePointerIndex(e.clientX, e.currentTarget)}
          onTouchStart={(e) => {
            if (e.touches[0]) updatePointerIndex(e.touches[0].clientX, e.currentTarget);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) updatePointerIndex(e.touches[0].clientX, e.currentTarget);
          }}
          onTouchEnd={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="minAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.16" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {gridFractions.map((frac) => {
            const y = padT + frac * plotH;
            const val = yMax - frac * (yMax - yMin);
            const label =
              asset.category === "divisas"
                ? val.toFixed(4)
                : val >= 1000
                  ? val.toLocaleString("en-US", { maximumFractionDigits: 0 })
                  : val.toFixed(2);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                />
                <text
                  x={padL + plotW + 8}
                  y={y + 4}
                  fill="var(--muted)"
                  fontSize="13"
                  className="tabular-nums"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {hasPoints &&
            xLabelIndices.map((ptIdx, i) => {
              const pt = points[ptIdx];
              if (!pt) return null;
              const x = xFor(ptIdx);
              const anchor =
                i === 0 ? "start" : i === xLabelIndices.length - 1 ? "end" : "middle";
              return (
                <text
                  key={`${ptIdx}-${i}`}
                  x={x}
                  y={H - 5}
                  textAnchor={anchor}
                  fill="var(--muted)"
                  fontSize="13"
                  className="tabular-nums"
                >
                  {formatSeriesDate(pt.datetime, timeframe)}
                </text>
              );
            })}

          <path d={areaPath} fill="url(#minAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {hoverIdx === null && (
            <circle
              cx={xFor(closes.length - 1)}
              cy={yFor(closes[closes.length - 1])}
              r="3.5"
              fill={strokeColor}
            />
          )}

          {hoverIdx !== null && closes[hoverIdx] !== undefined && (
            <g>
              <line
                x1={xFor(hoverIdx)}
                y1={padT}
                x2={xFor(hoverIdx)}
                y2={padT + plotH}
                stroke="var(--border)"
                strokeWidth="1"
              />
              <circle
                cx={xFor(hoverIdx)}
                cy={yFor(closes[hoverIdx])}
                r="4.5"
                fill={strokeColor}
                stroke="var(--card)"
                strokeWidth="2"
              />
            </g>
          )}
          </svg>
        )}
      </div>

      <div className={styles.statsGrid}>
        <div>
          <div className={styles.statLabel}>Apertura</div>
          <div className={`${styles.statValue} tabular-nums`}>
            {formatPrice(asset.open, asset.currency, asset.category)}
          </div>
        </div>
        <div>
          <div className={styles.statLabel}>Rango día</div>
          <div className={`${styles.statValue} tabular-nums`}>
            {formatPrice(asset.low, asset.currency, asset.category)} –{" "}
            {formatPrice(asset.high, asset.currency, asset.category)}
          </div>
        </div>
        <div>
          <div className={styles.statLabel}>Cierre ant.</div>
          <div className={`${styles.statValue} tabular-nums`}>
            {formatPrice(asset.previousClose, asset.currency, asset.category)}
          </div>
        </div>
        <div>
          <div className={styles.statLabel}>Volumen</div>
          <div className={`${styles.statValue} tabular-nums`}>
            {formatVolume(asset.volume)}
          </div>
        </div>
      </div>
    </section>
  );
}
