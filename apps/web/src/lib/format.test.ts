import { describe, expect, it } from "vitest";
import { compactNumber, fullName, labelize, money, pct, timeAgo } from "./format";

describe("format", () => {
  it("formats money as INR without inventing values", () => {
    expect(money(0)).toContain("0");
    expect(money(null)).toContain("0");
    expect(money(120000)).toMatch(/₹|INR/);
  });

  it("formats percent", () => {
    expect(pct(0.25)).toBe("25%");
  });

  it("formats compact numbers", () => {
    expect(compactNumber(0)).toBe("0");
    expect(compactNumber(null)).toBe("—");
    expect(compactNumber(1500)).toMatch(/1\.5K|1\.5k/i);
    expect(compactNumber(2500000)).toMatch(/2\.5M/i);
  });

  it("formats relative timeAgo safely", () => {
    expect(timeAgo(null)).toBe("—");
    expect(timeAgo("invalid-date")).toBe("—");
    const nowIso = new Date().toISOString();
    expect(timeAgo(nowIso)).toBe("just now");
    const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
    expect(timeAgo(oneHourAgo)).toBe("1h ago");
  });

  it("joins names", () => {
    expect(fullName("Ada", "Khan")).toBe("Ada Khan");
  });

  it("labelizes stage keys", () => {
    expect(labelize("closed_won")).toBe("closed won");
  });
});
