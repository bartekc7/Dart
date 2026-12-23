import { describe, expect, it } from "vitest";
import { ApiError } from "../api";
import { createPendingGames, PENDING_GAMES_KEY, type PendingGame } from "./pending";
import type { GameState } from "./types";

const offline = new ApiError("Brak połączenia", 0);

function setup() {
  const m = new Map<string, string>();
  const store = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  const sent: PendingGame[] = [];
  const server = { reply: async (): Promise<unknown> => ({ ok: true }) };
  /** Nowe wywołanie = ponownie otwarta aplikacja z tą samą pamięcią telefonu. */
  const open = () =>
    createPendingGames({
      storage: () => store,
      send: (g) => {
        sent.push(g);
        return server.reply();
      },
    });
  return { m, sent, server, open };
}

const game = (id: string, scored = 101): GameState => ({
  id,
  settings: { target: 101 },
  players: [{ id: "a", name: "Ola" }],
  turns: [{ playerId: "a", scored, bust: false, at: Date.now() - 1000 }],
});

describe("wyniki czekające na zapis", () => {
  it("udany zapis usuwa wynik z telefonu i daje znać", async () => {
    const { m, sent, open } = setup();
    const p = open();
    let saved = 0;
    p.onSaved(() => saved++);
    await p.add(game("g1"));
    expect(sent).toHaveLength(1);
    expect(p.stateOf("g1")).toEqual({ status: "saved" });
    expect(m.has(PENDING_GAMES_KEY)).toBe(false);
    expect(saved).toBe(1);
  });

  it("bez zasięgu kilka gier czeka i wysyła się po ponownym otwarciu aplikacji", async () => {
    const { sent, server, open } = setup();
    server.reply = async () => { throw offline; };
    const p = open();
    await p.add(game("g1"));
    await p.add(game("g2"));
    expect(p.stateOf("g1")).toEqual({ status: "waiting" });
    expect(p.hasWaiting()).toBe(true);

    server.reply = async () => ({ ok: true });
    sent.length = 0;
    const later = open();
    await later.flush();
    expect(sent.map((g) => g.body.id)).toEqual(["g1", "g2"]);
    expect(later.list()).toEqual([]);
  });

  it("odrzucony wynik zostaje w telefonie, ale nie jest ponawiany w kółko", async () => {
    const { sent, server, open } = setup();
    server.reply = async () => { throw new ApiError("W grze jest gracz spoza ligi.", 400); };
    const p = open();
    await p.add(game("g1"));
    await p.flush();
    expect(sent).toHaveLength(1);
    expect(p.stateOf("g1")).toEqual({ status: "error", message: "W grze jest gracz spoza ligi." });
    expect(p.hasWaiting()).toBe(false);
    server.reply = async () => ({ ok: true });
    await p.retry("g1");
    expect(p.stateOf("g1")).toEqual({ status: "saved" });
  });

  it("poprawiona w trakcie wysyłania gra wysyła się jeszcze raz w nowej wersji", async () => {
    const { sent, server, open } = setup();
    let release = () => {};
    server.reply = () => new Promise((r) => (release = () => r({ ok: true })));
    const p = open();
    const done = p.add(game("g1", 100));
    server.reply = async () => ({ ok: true });
    void p.add(game("g1", 101));
    release();
    await done;
    expect(sent.map((g) => g.body.turns[0].scored)).toEqual([100, 101]);
    expect(p.list()).toEqual([]);
  });

  it("cofnięcie czeka na trwającą wysyłkę i nie wskrzesza wyniku", async () => {
    const { server, open } = setup();
    let release = () => {};
    server.reply = () => new Promise((r) => (release = () => r({ ok: true })));
    const p = open();
    void p.add(game("g1"));
    let removed = false;
    const undo = p.remove("g1").then(() => (removed = true));
    await Promise.resolve();
    expect(removed).toBe(false);
    release();
    await undo;
    expect(p.list()).toEqual([]);
    expect(p.stateOf("g1")).toBeUndefined();
  });

  it("zepsuta pamięć telefonu nie blokuje zapisu", async () => {
    const { m, open } = setup();
    m.set(PENDING_GAMES_KEY, "{nie json");
    const p = open();
    await p.add(game("g1"));
    expect(p.stateOf("g1")).toEqual({ status: "saved" });
  });
});
