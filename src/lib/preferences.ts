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
 * Guardamos las preferencias acá en localStorage por ahora;
 * más adelante lo enchufamos directo a Supabase por usuario sin tocar los componentes.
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
    // Si falla por modo incógnito o cuota llena, lo dejamos pasar tranqui
  }
}
