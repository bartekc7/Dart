/**
 * Zakończone gry, których serwer jeszcze nie potwierdził. Wynik trafia tu
 * w chwili zakończenia gry i znika dopiero po udanym zapisie, więc „Rewanż”,
 * „Nowa gra” ani zamknięcie aplikacji bez zasięgu go nie skasują. Wysyłkę
 * ponawia LeagueProvider (start aplikacji, powrót z tła, odzyskana sieć).
 * Ponowny zapis tej samej gry niczego na serwerze nie dubluje.
 */
import { api, ApiError } from "../api";
import { isRetryable } from "../retry";
import { gameEnd } from "./engine";
import type { GameState } from "./types";

export const PENDING_GAMES_KEY = "dart:pendingGames";
/** Po tylu dniach wynik, którego serwer wciąż nie przyjmuje, przestaje być ponawiany. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** Słaby zasięg potrafi trzymać połączenie bez końca – po tym czasie próbujemy od nowa. */
const SEND_TIMEOUT_MS = 20_000;

/** waiting = brak połączenia, wyśle się samo; error = serwer odrzucił wynik. */
export type SaveState =
  | { status: "saving" }
  | { status: "saved" }
  | { status: "waiting" }
  | { status: "error"; message: string };

export interface PendingGame {
  /** Treść zapisu dla POST /api/games. */
  body: {
    id: string;
    target: number;
    mode?: GameState["mode"];
    teams?: GameState["teams"];
    tournament?: GameState["tournament"];
    players: string[];
    turns: GameState["turns"];
    ended: boolean;
    startedAt?: number;
  };
  /** Koniec gry według zegara telefonu (ms). */
  finishedAt: number;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** `finishedAgo`: ile temu skończyła się gra – data w historii nie zależy od zegara telefonu ani chwili wysłania. */
const sendGame = (g: PendingGame) =>
  api("/api/games", {
    body: { ...g.body, finishedAgo: Math.max(0, Date.now() - g.finishedAt) },
    timeoutMs: SEND_TIMEOUT_MS,
  });

export function createPendingGames({
  storage = browserStorage,
  send = sendGame,
}: { storage?: () => StorageLike | null; send?: (g: PendingGame) => Promise<unknown> } = {}) {
  const states = new Map<string, SaveState>();
  const listeners = new Set<() => void>();
  const savedListeners = new Set<() => void>();
  let running: Promise<void> | null = null;
  let again = false;

  function list(): PendingGame[] {
    try {
      const v = JSON.parse(storage()?.getItem(PENDING_GAMES_KEY) ?? "[]");
      if (!Array.isArray(v)) return [];
      return v.filter((g) => typeof g?.body?.id === "string" && Date.now() - g.finishedAt < MAX_AGE_MS);
    } catch {
      return [];
    }
  }

  function write(games: PendingGame[]) {
    try {
      if (games.length) storage()?.setItem(PENDING_GAMES_KEY, JSON.stringify(games));
      else storage()?.removeItem(PENDING_GAMES_KEY);
    } catch {
      // Pełna pamięć: gra wciąż jest w dart:game, ekran wyników spróbuje jeszcze raz.
    }
  }

  function setState(id: string, s: SaveState | null) {
    if (s) states.set(id, s);
    else states.delete(id);
    listeners.forEach((l) => l());
  }

  const find = (id: string) => list().find((g) => g.body.id === id);

  async function sendOne(id: string) {
    const game = find(id);
    if (!game || states.get(id)?.status === "error") return;
    const sent = JSON.stringify(game);
    // Przy ponawianiu napis „bez połączenia” zostaje, zamiast migać.
    if (states.get(id)?.status !== "waiting") setState(id, { status: "saving" });
    try {
      await send(game);
    } catch (e) {
      if (!find(id)) return;
      setState(id, isRetryable(e) ? { status: "waiting" } : { status: "error", message: (e as ApiError).message });
      return;
    }
    // Usunięta albo poprawiona w trakcie wysyłania – ten zapis już nic nie kończy.
    const now = find(id);
    if (!now || JSON.stringify(now) !== sent) return;
    write(list().filter((g) => g.body.id !== id));
    setState(id, { status: "saved" });
    savedListeners.forEach((l) => l());
  }

  /** Wysyła wszystko, co czeka (jedna wysyłka naraz). */
  function flush(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        for (const g of list()) await sendOne(g.body.id);
      } while (again);
    })().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    list,
    flush,
    /** Zapamiętuje wynik zakończonej gry i od razu próbuje go wysłać. */
    add(game: GameState): Promise<void> {
      const id = game.id ?? "";
      const entry: PendingGame = {
        body: {
          id,
          target: game.settings.target,
          mode: game.mode,
          teams: game.teams,
          tournament: game.tournament,
          players: game.players.map((p) => p.id),
          turns: game.turns,
          ended: game.endedEarly === true,
          startedAt: game.startedAt,
        },
        finishedAt: gameEnd(game) ?? Date.now(),
      };
      write([...list().filter((g) => g.body.id !== id), entry]);
      setState(id, { status: "saving" });
      return flush();
    },
    /** Zapomina wynik (cofnięta seria). Czeka na trwającą wysyłkę, żeby nie zapisała gry już po jej usunięciu. */
    async remove(id: string): Promise<void> {
      write(list().filter((g) => g.body.id !== id));
      setState(id, null);
      await running;
    },
    /** Liga wyczyszczona – czekające wyniki nie mogą do niej wrócić. */
    clear() {
      write([]);
      states.clear();
      listeners.forEach((l) => l());
    },
    /** Ponowna próba na życzenie gracza, także po odrzuceniu przez serwer. */
    retry(id: string): Promise<void> {
      setState(id, { status: "saving" });
      return flush();
    },
    /** Czy jest co ponawiać (odrzucone próbujemy dopiero przy następnym otwarciu aplikacji). */
    hasWaiting: () => list().some((g) => states.get(g.body.id)?.status !== "error"),
    stateOf: (id: string): SaveState | undefined => states.get(id),
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    onSaved(l: () => void) {
      savedListeners.add(l);
      return () => void savedListeners.delete(l);
    },
  };
}

export const pendingGames = createPendingGames();
