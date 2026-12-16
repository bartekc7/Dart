import type { Lobby } from "@/lib/server/league";

/**
 * Stan gracza w grze czekającej na potwierdzenia:
 * host – zaczyna grę, ok – potwierdził, free – bez telefonu (potwierdzony z góry),
 * waiting – jeszcze nie odpowiedział, no – nie gra.
 */
export type LobbyStatus = "host" | "ok" | "free" | "waiting" | "no";

export function lobbyStatus(lobby: Lobby | null | undefined, id: string, hostId?: string): LobbyStatus {
  if (!lobby) return id === hostId ? "host" : "waiting";
  if (id === lobby.by) return "host";
  if (lobby.ok.includes(id)) return "ok";
  if (lobby.free.includes(id)) return "free";
  if (lobby.no.includes(id)) return "no";
  return "waiting";
}

/** Czy gra na żywo jeszcze zbiera potwierdzenia (ktoś nie odpowiedział albo odmówił). */
export function isCollecting(lobby: Lobby | null | undefined, ids: string[], turns: number): boolean {
  if (!lobby || turns > 0) return false;
  return ids.some((id) => {
    const s = lobbyStatus(lobby, id);
    return s === "waiting" || s === "no";
  });
}
