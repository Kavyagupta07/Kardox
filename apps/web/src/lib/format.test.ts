import { describe, expect, it } from "vitest";
import { formatCompactINR, formatINR, formatPct, toPaise, toRupees } from "./format";

describe("money formatting", () => {
  it("converts rupees to paise without floating point drift", () => {
    expect(toPaise("8,00,000")).toBe(80_000_000);
    expect(toPaise(1234.56)).toBe(123456);
    expect(toRupees(80_000_000)).toBe(800_000);
  });

  it("formats INR with Indian grouping", () => {
    expect(formatINR(80_000_000)).toBe("₹8,00,000");
    expect(formatINR(1_234_567 * 100, { decimals: true })).toBe("₹12,34,567.00");
  });

  it("formats negative values with a minus sign", () => {
    expect(formatINR(-5000 * 100)).toBe("−₹5,000");
  });

  it("formats compact Indian notation", () => {
    expect(formatCompactINR(1_20_000 * 100)).toBe("₹1.2L");
    expect(formatCompactINR(3_40_00_000 * 100)).toBe("₹3.4Cr");
    expect(formatCompactINR(5_000 * 100)).toBe("₹5k");
  });

  it("formats percentages and handles null", () => {
    expect(formatPct(12.34)).toBe("12.3%");
    expect(formatPct(null)).toBe("—");
  });
});
