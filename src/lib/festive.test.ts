import { describe, expect, it } from "vitest";
import { festiveInitScript, isFestiveOn, isFestiveSeason } from "./festive";

describe("isFestiveSeason (czas polski)", () => {
  it("od 1 grudnia do 6 stycznia włącznie", () => {
    expect(isFestiveSeason(new Date("2026-11-30T22:59:00Z"))).toBe(false); // 30.11 23:59 w Polsce
    expect(isFestiveSeason(new Date("2026-11-30T23:00:00Z"))).toBe(true); // 1.12 00:00 w Polsce
    expect(isFestiveSeason(new Date("2026-12-24T12:00:00Z"))).toBe(true);
    expect(isFestiveSeason(new Date("2027-01-06T22:59:00Z"))).toBe(true); // 6.01 23:59
    expect(isFestiveSeason(new Date("2027-01-06T23:00:00Z"))).toBe(false); // 7.01 00:00
    expect(isFestiveSeason(new Date("2027-07-01T12:00:00Z"))).toBe(false);
  });
  it("wyłącznik w Opcjach wygrywa z datą", () => {
    const xmas = new Date("2026-12-24T12:00:00Z");
    expect(isFestiveOn(xmas, null)).toBe(true);
    expect(isFestiveOn(xmas, "auto")).toBe(true);
    expect(isFestiveOn(xmas, "off")).toBe(false);
    expect(isFestiveOn(new Date("2027-03-01T12:00:00Z"), "auto")).toBe(false);
  });
  it("skrypt startowy to poprawny JavaScript", () => {
    expect(() => new Function(festiveInitScript)).not.toThrow();
  });
});
