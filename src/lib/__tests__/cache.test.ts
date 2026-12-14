import { afterEach, describe, expect, it, vi } from "vitest";
import { getFreshCache, getStaleCache, setCache } from "@/lib/cache";

describe("TTL server cache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("devuelve valor fresco dentro del TTL y null cuando expira", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));

    setCache("test:fresh-key", { price: 123.45 }, 10_000);
    expect(getFreshCache<{ price: number }>("test:fresh-key")?.value).toEqual({ price: 123.45 });

    vi.advanceTimersByTime(10_001);
    expect(getFreshCache("test:fresh-key")).toBeNull();
  });

  it("conserva el último valor en getStaleCache tras expirar para degradar con gracia ante errores", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));

    setCache("test:stale-key", { ok: true }, 5_000);
    vi.advanceTimersByTime(60_000);

    expect(getFreshCache("test:stale-key")).toBeNull();
    expect(getStaleCache<{ ok: boolean }>("test:stale-key")?.value).toEqual({ ok: true });
  });
});
