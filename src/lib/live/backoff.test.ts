import { describe, expect, it } from "vitest";
import { MAX_BACKOFF_MS, pollDelay } from "./backoff";

describe("tempo pytania serwera", () => {
  it("bez błędów – zwykłe tempo", () => {
    expect(pollDelay(1500, 0)).toBe(1500);
    expect(pollDelay(10_000, 0)).toBe(10_000);
  });

  it("po kolejnych błędach coraz rzadziej, najwyżej co 30 s", () => {
    expect([1, 2, 3, 4, 5, 6, 10].map((f) => pollDelay(1500, f))).toEqual([3000, 6000, 12_000, 24_000, 30_000, 30_000, 30_000]);
    expect(pollDelay(10_000, 1)).toBe(20_000);
    expect(pollDelay(10_000, 5)).toBe(MAX_BACKOFF_MS);
  });
});
