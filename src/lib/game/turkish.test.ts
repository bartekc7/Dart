import { describe, expect, it } from "vitest";
import { createModeGame, currentPlayer, isGameOver, rematch, standings, undoLastTurn } from "./engine";
import { canHit, turkishHit, turkishNext, turkishOf, type TurkishGame } from "./turkish";

const players = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const start = () => createModeGame(players, "turkish") as TurkishGame;
const hits = (g: TurkishGame, to: string, by: number, n: number) => {
  for (let i = 0; i < n; i++) g = turkishHit(g, to, by);
  return g;
};

describe("Turkish Tournament", () => {
  it("losuje każdemu inny numer 1–20 i daje 10 żyć", () => {
    const t = turkishOf(start());
    const numbers = [...t.numbers.values()];
    expect(new Set(numbers).size).toBe(3);
    expect(numbers.every((n) => n >= 1 && n <= 20)).toBe(true);
    expect([...t.lives.values()]).toEqual([10, 10, 10]);
  });

  it("leczy tylko rzucającego i najwyżej do 10", () => {
    let g = start();
    expect(canHit(turkishOf(g), "a", 1)).toBe(false);
    g = turkishHit(g, "a", -1);
    expect(canHit(turkishOf(g), "b", 1)).toBe(false);
    g = turkishHit(g, "a", 2);
    expect(turkishOf(g).lives.get("a")).toBe(10);
  });

  it("kolejkę przekazuje dopiero „Następny gracz”, także po samych pudłach", () => {
    let g = turkishHit(start(), "b", -3);
    expect(currentPlayer(g)?.id).toBe("a");
    g = turkishNext(g);
    expect(currentPlayer(g)?.id).toBe("b");
    g = turkishNext(g);
    expect(currentPlayer(g)?.id).toBe("c");
  });

  it("samobój kończy serię, a odpadłego kolejka omija", () => {
    let g = hits(start(), "a", -3, 4);
    expect(currentPlayer(g)?.id).toBe("b");
    expect(turkishOf(g).places.get("a")).toBe(3);
    expect(canHit(turkishOf(g), "a", -1)).toBe(false);
    g = turkishNext(turkishNext(g));
    expect(currentPlayer(g)?.id).toBe("b");
  });

  it("wygrywa ostatni z życiem, a cofnięcie przywraca grę", () => {
    const g = hits(hits(start(), "b", -3, 4), "c", -3, 4);
    expect(isGameOver(g)).toBe(true);
    expect(standings(g).map((s) => [s.player.id, s.place])).toEqual([["a", 1], ["c", 2], ["b", 3]]);
    expect(turkishOf(g).taken.get("a")).toBe(20);
    const back = undoLastTurn(g) as TurkishGame;
    expect(turkishOf(back).lives.get("c")).toBe(1);
    expect(currentPlayer(back)?.id).toBe("a");
  });

  it("cofa przekazanie kolejki, potem trafienia", () => {
    const g = turkishNext(turkishHit(start(), "b", -2));
    const open = undoLastTurn(g) as TurkishGame;
    expect(currentPlayer(open)?.id).toBe("a");
    expect(turkishOf(open).lives.get("b")).toBe(8);
    const fresh = undoLastTurn(open);
    expect(fresh.turns).toEqual([]);
    expect(fresh.startedAt).toBeUndefined();
  });

  it("rewanż ma nową grę w tym samym składzie", () => {
    const g = start();
    const next = rematch(g);
    expect(next.id).not.toBe(g.id);
    expect(next.players.map((p) => p.id).sort()).toEqual(["a", "b", "c"]);
  });
});
