import { describe, expect, it } from "vitest";
import {
  formatMarketDateTime,
  formatPrice,
  formatRelativeAge,
  formatSeriesDate,
  formatSigned,
  formatVolume,
} from "@/lib/format";

describe("format utilities", () => {
  it("formatea precios de acciones/cripto con 2 decimales y divisas FX con 4 decimales", () => {
    expect(formatPrice(354.05, "USD", "acciones")).toBe("$354.05");
    expect(formatPrice(96420, "USD", "cripto")).toBe("$96,420.00");
    expect(formatPrice(1.0542, "USD", "divisas")).toBe("1.0542");
  });

  it("formatea variaciones con signo explícito y separador de miles", () => {
    expect(formatSigned(1.31, 2, "%")).toBe("+1.31%");
    expect(formatSigned(-0.77, 2, "%")).toBe("-0.77%");
    expect(formatSigned(0, 2)).toBe("+0.00");
    expect(formatSigned(5342.04, 2)).toBe("+5,342.04");
    expect(formatSigned(-1134.32, 2)).toBe("-1,134.32");
  });

  it("formatea volúmenes compactos y maneja null/0 de forma segura", () => {
    expect(formatVolume(null)).toBe("—");
    expect(formatVolume(0)).toBe("—");
    expect(formatVolume(850)).toBe("850");
    expect(formatVolume(612_000)).toBe("612.0K");
    expect(formatVolume(38_035_600)).toBe("38.0M");
    expect(formatVolume(3_420_000_000)).toBe("3.42B");
  });

  it("calcula edades relativas legibles en español", () => {
    const now = new Date("2026-12-10T12:00:00Z").getTime();
    expect(formatRelativeAge("2026-12-10T11:59:58Z", now)).toBe("recién");
    expect(formatRelativeAge("2026-12-10T11:59:30Z", now)).toBe("hace 30s");
    expect(formatRelativeAge("2026-12-10T11:45:00Z", now)).toBe("hace 15 min");
    expect(formatRelativeAge("2026-12-10T10:00:00Z", now)).toBe("hace 2 h");
    expect(formatRelativeAge(null, now)).toBe("sin datos");
  });

  it("mantiene fechas diarias YYYY-MM-DD en el mismo día calendario sin corrimiento por zona horaria", () => {
    const label = formatSeriesDate("2026-12-08", "1M");
    expect(label).toContain("08");
    const marketLabel = formatMarketDateTime("2026-12-08");
    expect(marketLabel).toContain("08");
  });

  it("convierte timestamps intradía UTC a hora local del entorno del usuario", () => {
    const iso = "2026-12-08T20:45:00Z";
    const expected = new Date(iso).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    expect(formatSeriesDate(iso, "1D")).toBe(expected);
  });
});
