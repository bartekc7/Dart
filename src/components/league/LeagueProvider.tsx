"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { playerColor } from "@/lib/colors";
import { loadLeagueCache, saveLeagueCache, stateAfterFailure, stateFromCache, type LoadState } from "@/lib/leagueCache";
import { withRetry } from "@/lib/retry";
import { pendingGames } from "@/lib/game/pending";
import type { RankingRow } from "@/lib/game/history";
import type { OrderMode } from "@/lib/game/order";
import type { EntryMode } from "@/lib/game/types";
import type { LeagueRanking, Me, Member, MyGame } from "@/lib/server/league";
import type { Tournament } from "@/lib/server/tournaments";
import { seasonKey } from "@/lib/game/seasons";

export interface LeagueData {
  me: Me | null;
  members: Member[];
  /** Usunięci gracze z grami: wyszarzeni, nie do wyboru w nowej grze. */
  inactive: Member[];
  ranking: LeagueRanking;
  myGames: MyGame[];
  /** Trwający turniej (także zbierający graczy). */
  tournament: Tournament | null;
}

type State = LoadState<LeagueData>;

const LeagueContext = createContext<{ state: State; opening: boolean; refresh: () => Promise<void> } | null>(null);

const EMPTY: LeagueData = { me: null, members: [], inactive: [], ranking: { rows: [], games: 0, season: seasonKey(new Date()), anyGames: false }, myGames: [], tournament: null };

/** Co ile ponawiać wczytanie, gdy pokazujemy ostatnie znane dane. */
const OFFLINE_RETRY_MS = 15_000;
/** Animacja na starcie: jeden pełny skok nad rzutką (.ld-runner w globals.css), choć liga jest gotowa od razu. */
const OPENING_MS = 1200;

export function LeagueProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  // Aplikacja właśnie się otwiera: ekran startowy pokazuje jeszcze animację.
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOpening(false), OPENING_MS);
    return () => clearTimeout(t);
  }, []);
  // Numer ostatniego żądania: wynik starszego (np. wolniejszego) nie nadpisuje nowszego.
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      // Ciche ponowienia: po wybudzeniu telefonu sieć albo serwer potrafią chwilę „dochodzić do siebie”.
      const data = await withRetry(() => api<Partial<LeagueData>>("/api/league"));
      if (mine !== seq.current) return;
      const full = { ...EMPTY, ...data };
      saveLeagueCache(full);
      setState({ status: "ready", data: full });
    } catch (e) {
      if (mine !== seq.current) return;
      const err = e instanceof ApiError ? e : new ApiError("Coś poszło nie tak.", 0);
      setState((prev) => stateAfterFailure(prev, err, loadLeagueCache<LeagueData>(), EMPTY));
    }
  }, []);

  useEffect(() => {
    const counter = seq;
    const t = setTimeout(() => {
      setState((prev) => stateFromCache(prev, loadLeagueCache<LeagueData>(), EMPTY));
      void refresh();
    }, 0);
    return () => {
      clearTimeout(t);
      counter.current++; // wynik po odmontowaniu już nas nie interesuje
    };
  }, [refresh]);

  // Telefon wraca z tła albo karta znów jest widoczna: ranking mógł się zmienić
  // (np. grę policzył inny telefon), więc pobieramy stan ligi od nowa.
  // Po odzyskaniu sieci też.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh]);

  // Bez połączenia (pokazujemy ostatnie znane dane albo ekran błędu): co chwilę
  // próbujemy po cichu wczytać świeże dane – bez dodatkowych przycisków.
  const offline =
    (state.status === "ready" && state.offlineSince !== undefined) || (state.status === "error" && !state.noDatabase);
  useEffect(() => {
    if (!offline) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, OFFLINE_RETRY_MS);
    return () => clearInterval(t);
  }, [offline, refresh]);

  // Wyniki gier niezapisane z braku zasięgu wysyłamy same: po otwarciu aplikacji,
  // powrocie z tła, odzyskaniu sieci i co chwilę, dopóki coś czeka.
  useEffect(() => {
    const send = () => {
      if (document.visibilityState === "visible" && pendingGames.hasWaiting()) void pendingGames.flush();
    };
    send();
    const offSaved = pendingGames.onSaved(() => void refresh());
    const t = setInterval(send, OFFLINE_RETRY_MS);
    document.addEventListener("visibilitychange", send);
    window.addEventListener("online", send);
    return () => {
      offSaved();
      clearInterval(t);
      document.removeEventListener("visibilitychange", send);
      window.removeEventListener("online", send);
    };
  }, [refresh]);

  return <LeagueContext.Provider value={{ state, opening, refresh }}>{children}</LeagueContext.Provider>;
}

export function useLeague() {
  const ctx = useContext(LeagueContext);
  if (!ctx) throw new Error("useLeague poza LeagueProvider");
  return ctx;
}

/** Kolor gracza ligi po id (nieznany gracz dostaje kolor wyliczony z id). */
export function usePlayerColors(): (id: string | undefined) => string {
  const { state } = useLeague();
  const members = state.status === "ready" ? [...state.data.members, ...state.data.inactive] : [];
  return (id) => {
    const m = members.find((x) => x.id === id);
    if (m) return playerColor(m.color);
    let h = 0;
    for (const ch of id ?? "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return playerColor(h);
  };
}

/** Ikonka gracza ligi po id (null = gracz ma kolor). */
export function usePlayerIcons(): (id: string | undefined) => string | null {
  const { state } = useLeague();
  const members = state.status === "ready" ? [...state.data.members, ...state.data.inactive] : [];
  return (id) => members.find((x) => x.id === id)?.icon ?? null;
}

/**
 * Sposób wpisywania punktów w lidze (ustawia organizator, obowiązuje na
 * wszystkich telefonach). Bez ligi: suma serii.
 */
export function useEntryMode(): EntryMode {
  const { state } = useLeague();
  return state.status === "ready" ? (state.data.me?.league.entryMode ?? "sum") : "sum";
}

/** Kolejność rzucania w nowej grze (ustawia organizator). Domyślnie od najsłabszych. */
export function useOrderMode(): OrderMode {
  const { state } = useLeague();
  return state.status === "ready" ? (state.data.me?.league.orderMode ?? "reverse") : "reverse";
}

/**
 * Ranking do ułożenia kolejności rzucania, od najlepszego: bieżący sezon,
 * a przed jego pierwszą grą – poprzedni.
 */
export function useOrderRows(): RankingRow[] {
  const { state } = useLeague();
  if (state.status !== "ready") return [];
  const { rows, previousRows } = state.data.ranking;
  return rows.length ? rows : (previousRows ?? []);
}

/** Id nieaktywnych graczy ligi (do wyszarzenia w rankingu). */
export function useInactiveIds(): Set<string> {
  const { state } = useLeague();
  return new Set(state.status === "ready" ? state.data.inactive.map((m) => m.id) : []);
}

/** Nazwa gracza ligi po id (także nieaktywnego). */
export function useMemberName(): (id: string) => string {
  const { state } = useLeague();
  const members = state.status === "ready" ? [...state.data.members, ...state.data.inactive] : [];
  return (id) => members.find((m) => m.id === id)?.name ?? "Usunięty gracz";
}
