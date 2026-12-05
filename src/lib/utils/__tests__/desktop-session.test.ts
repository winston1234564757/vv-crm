import { describe, expect, it } from "vitest";
import {
  getKyivDateKey,
  isDesktopUserAgent,
  isShiftExpired,
  msUntilKyiv2359,
} from "../desktop-session";

describe("isDesktopUserAgent", () => {
  it("повертає true для Windows/macOS десктопних браузерів", () => {
    expect(
      isDesktopUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
      )
    ).toBe(true);
    expect(
      isDesktopUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"
      )
    ).toBe(true);
  });

  it("повертає false для iPhone, Android та порожнього UA", () => {
    expect(
      isDesktopUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148"
      )
    ).toBe(false);
    expect(
      isDesktopUserAgent(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36"
      )
    ).toBe(false);
    expect(isDesktopUserAgent(null)).toBe(false);
    expect(isDesktopUserAgent("")).toBe(false);
  });
});

describe("shift expiration at 23:59 Europe/Kyiv", () => {
  // 2026-11-24 взимку в Києві UTC+2
  it("не завершує зміну до 23:59 того ж дня", () => {
    const beforeEnd = new Date("2026-11-24T21:58:59.000Z"); // 23:58:59 Kyiv
    expect(getKyivDateKey(beforeEnd)).toBe("2026-11-24");
    expect(isShiftExpired("2026-11-24", beforeEnd)).toBe(false);
    expect(msUntilKyiv2359(beforeEnd)).toBe(1000);
  });

  it("завершує зміну рівно о 23:59 того ж дня", () => {
    const at2359 = new Date("2026-11-24T21:59:00.000Z"); // 23:59:00 Kyiv
    expect(isShiftExpired("2026-11-24", at2359)).toBe(true);
    expect(msUntilKyiv2359(at2359)).toBe(0);
  });

  it("завершує зміну наступного ранку, якщо сесія вчорашня", () => {
    const nextMorning = new Date("2026-11-25T07:00:00.000Z"); // 09:00:00 Kyiv
    expect(getKyivDateKey(nextMorning)).toBe("2026-11-25");
    expect(isShiftExpired("2026-11-24", nextMorning)).toBe(true);
  });
});
