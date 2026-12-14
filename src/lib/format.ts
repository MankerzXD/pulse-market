import type { MarketCategory } from "@/types/market";

export function formatPrice(
  value: number,
  currency = "USD",
  category?: MarketCategory
): string {
  const isFx = category === "divisas";
  const decimals = isFx ? 4 : value >= 1000 ? 2 : 2;
  const prefix = isFx ? "" : currency === "USD" ? "$" : `${currency} `;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatSigned(value: number, decimals = 2, suffix = ""): string {
  const sign = value >= 0 ? "+" : "-";
  const formatted = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${formatted}${suffix}`;
}

export function formatVolume(volume: number | null): string {
  if (volume === null || !Number.isFinite(volume) || volume <= 0) return "—";
  if (volume >= 1_000_000_000) return `${(volume / 1_000_000_000).toFixed(2)}B`;
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(1)}M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)}K`;
  return String(Math.round(volume));
}

export function formatClockTime(iso: string | null | undefined): string {
  if (!iso) return "--:--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--:--";
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function formatRelativeAge(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "sin datos";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "sin datos";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 5) return "recién";
  if (diffSec < 60) return `hace ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  return `hace ${diffDays} d`;
}

function parseDateForUserLocale(datetime: string): { date: Date; hasTime: boolean } | null {
  const hasTime = datetime.includes(":");
  if (!hasTime && /^\d{4}-\d{2}-\d{2}$/.test(datetime)) {
    const [y, m, d] = datetime.split("-").map(Number);
    return { date: new Date(y, m - 1, d), hasTime: false };
  }
  const normalized = datetime.includes("T") ? datetime : datetime.replace(" ", "T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;
  return { date, hasTime };
}

export function formatSeriesDate(datetime: string, timeframe: string): string {
  const parsed = parseDateForUserLocale(datetime);
  if (!parsed) return datetime;
  const { date } = parsed;

  if (timeframe === "1D") {
    return date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  if (timeframe === "1S") {
    return date.toLocaleDateString(undefined, {
      weekday: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: timeframe === "1A" ? "2-digit" : undefined,
  });
}

export function formatMarketDateTime(datetime: string | null | undefined): string {
  if (!datetime) return "";
  const parsed = parseDateForUserLocale(datetime);
  if (!parsed) return datetime;
  const { date, hasTime } = parsed;

  if (hasTime) {
    return date.toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }

  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
  });
}
