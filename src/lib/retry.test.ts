import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { isRetryable, withRetry } from "./retry";

const noSleep = { sleep: async () => {} };

describe("ciche ponowienia", () => {
  it("brak sieci i błąd serwera ponawiamy, błąd użytkownika i brak bazy – nie", () => {
    expect(isRetryable(new ApiError("x", 0))).toBe(true);
    expect(isRetryable(new ApiError("x", 500))).toBe(true);
    expect(isRetryable(new ApiError("x", 502))).toBe(true);
    expect(isRetryable(new ApiError("x", 400))).toBe(false);
    expect(isRetryable(new ApiError("x", 404))).toBe(false);
    expect(isRetryable(new ApiError("x", 503, "no_database"))).toBe(false);
    expect(isRetryable(new Error("x"))).toBe(false);
  });

  it("udaje się za drugim razem – bez błędu", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new ApiError("x", 500)).mockResolvedValueOnce("ok");
    await expect(withRetry(fn, noSleep)).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("po wyczerpaniu prób rzuca ostatni błąd, odstępy rosną", async () => {
    const waits: number[] = [];
    const fn = vi.fn().mockRejectedValue(new ApiError("brak sieci", 0));
    await expect(withRetry(fn, { delays: [1, 2, 3], sleep: async (ms) => void waits.push(ms) })).rejects.toThrow("brak sieci");
    expect(fn).toHaveBeenCalledTimes(4);
    expect(waits).toEqual([1, 2, 3]);
  });

  it("błędu nie do naprawienia nie ponawia", async () => {
    const fn = vi.fn().mockRejectedValue(new ApiError("zła nazwa", 400));
    await expect(withRetry(fn, noSleep)).rejects.toThrow("zła nazwa");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
