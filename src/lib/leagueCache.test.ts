import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { LEAGUE_CACHE_KEY, loadLeagueCache, saveLeagueCache, stateAfterFailure, stateFromCache, type LoadState } from "./leagueCache";

function memoryStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

type D = { me: string | null; members: string[] };
const EMPTY: D = { me: null, members: [] };
const offline = new ApiError("Brak połączenia z internetem. Spróbuj ponownie.", 0);
const server = new ApiError("Coś poszło nie tak. Spróbuj ponownie.", 500);

describe("lokalna kopia ligi", () => {
  it("zapis i odczyt", () => {
    const s = memoryStore();
    saveLeagueCache({ me: "Ola", members: ["Ola"] }, 1000, s);
    expect(loadLeagueCache<D>(s)).toEqual({ data: { me: "Ola", members: ["Ola"] }, savedAt: 1000 });
  });

  it("zepsuta albo obca kopia = brak kopii", () => {
    const s = memoryStore();
    s.setItem(LEAGUE_CACHE_KEY, "{nie json");
    expect(loadLeagueCache(s)).toBeNull();
    s.setItem(LEAGUE_CACHE_KEY, JSON.stringify({ v: 99, savedAt: 1, data: {} }));
    expect(loadLeagueCache(s)).toBeNull();
    expect(loadLeagueCache(null)).toBeNull();
  });

  it("pełna pamięć nie psuje zapisu", () => {
    const s = { ...memoryStore(), setItem: () => { throw new Error("QuotaExceeded"); } };
    expect(() => saveLeagueCache({}, 1, s)).not.toThrow();
  });
});

describe("stan na otwarcie aplikacji", () => {
  const cached = { data: { me: "Ola" }, savedAt: 500 };

  it("ostatnia znana liga jest od razu, z oznaczeniem, że to kopia", () => {
    expect(stateFromCache<D>({ status: "loading" }, cached, EMPTY)).toEqual({
      status: "ready", data: { me: "Ola", members: [] }, cached: true,
    });
  });

  it("bez kopii albo bez ligi w kopii czeka na serwer, a świeżych danych nie nadpisuje", () => {
    expect(stateFromCache<D>({ status: "loading" }, null, EMPTY)).toEqual({ status: "loading" });
    expect(stateFromCache<D>({ status: "loading" }, { data: { me: null }, savedAt: 1 }, EMPTY)).toEqual({ status: "loading" });
    const ready: LoadState<D> = { status: "ready", data: { me: "Bartek", members: [] } };
    expect(stateFromCache(ready, cached, EMPTY)).toBe(ready);
  });
});

describe("stan po nieudanym wczytaniu", () => {
  const cached = { data: { me: "Ola", members: ["Ola", "Bartek"] }, savedAt: 500 };

  it("pierwsze wczytanie bez sieci: pokazuje ostatnie znane dane", () => {
    expect(stateAfterFailure<D>({ status: "loading" }, offline, cached, EMPTY)).toEqual({
      status: "ready", data: cached.data, offlineSince: 500, cached: true,
    });
    expect(stateAfterFailure<D>({ status: "loading" }, server, cached, EMPTY).status).toBe("ready");
  });

  it("bez kopii: ekran błędu jak dotąd", () => {
    expect(stateAfterFailure<D>({ status: "loading" }, server, null, EMPTY)).toEqual({
      status: "error", message: server.message, noDatabase: false,
    });
  });

  it("powrót z tła z błędem nie zabiera już pokazanych danych", () => {
    const ready: LoadState<D> = { status: "ready", data: { me: "Ola", members: [] } };
    expect(stateAfterFailure(ready, offline, null, EMPTY, 9000)).toEqual({ ...ready, offlineSince: 9000 });
    // Kolejna porażka nie przesuwa godziny danych.
    expect(stateAfterFailure({ ...ready, offlineSince: 9000 }, offline, null, EMPTY, 20000)).toMatchObject({ offlineSince: 9000 });
    expect(stateAfterFailure(ready, new ApiError("x", 400), null, EMPTY)).toBe(ready);
  });

  it("brak bazy zawsze pokazuje swój ekran", () => {
    const noDb = new ApiError("brak", 503, "no_database");
    expect(stateAfterFailure<D>({ status: "loading" }, noDb, cached, EMPTY)).toMatchObject({ status: "error", noDatabase: true });
  });
});
