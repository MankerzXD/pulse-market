import type { ViewMode } from "@/components/QuotePanels";

export interface UserPreferences {
  symbols: string[];
  favorites: string[];
  selectedSymbol: string;
  viewMode: ViewMode;
  theme: "dark" | "light";
  autoRefresh: boolean;
}

const STORAGE_KEY = "pulse-market:prefs:v1";

/**
 * Persistencia local temporal desacoplada para migrar fácilmente
 * a Supabase (tabla de preferencias por usuario) sin tocar componentes.
 */
export function loadLocalPreferences(): Partial<UserPreferences> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
