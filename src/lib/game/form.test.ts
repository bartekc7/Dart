import { describe, expect, it } from "vitest";
import { computeForm, formGame, type FormGame } from "./form";

/** Gry po 10 serii z podaną średnią na serię. */
const games = (avgs: number[]): FormGame[] => avgs.map((avg, i) => ({ at: 1000 + i, points: avg * 10, series: 10 }));

describe("forma gracza", () => {
  it("przekroczenia się nie liczą: ani punkty, ani sama seria", () => {
    const turns = [
      { playerId: "a", scored: 60, bust: false },
      { playerId: "b", scored: 100, bust: false },
      { playerId: "a", scored: 45, bust: true },
      { playerId: "a", scored: 30, bust: false },
    ];
    expect(formGame(turns, "a", 5)).toEqual({ at: 5, points: 90, series: 2 });
    expect(formGame(turns, "c", 5)).toBeNull();
    // Same przekroczenia – gra nie wchodzi do formy.
    expect(formGame([{ playerId: "a", scored: 45, bust: true }], "a", 5)).toBeNull();
  });

  it("tryb rzutek liczy się tak samo jak suma serii", () => {
    const turns = [
      { playerId: "a", scored: 60, bust: false, darts: [20, 20, 20], fields: ["20", "20", "20"] },
      { playerId: "a", scored: 57, bust: true, darts: [57], fields: ["T19"] },
      { playerId: "a", scored: 2, bust: false, darts: [2], fields: ["D1"] },
    ];
    expect(formGame(turns, "a", 1)).toEqual({ at: 1, points: 62, series: 2 });
  });

  it("poniżej 8 gier jeszcze jej nie ma", () => {
    expect(computeForm(games([30, 30, 30, 30, 30, 30, 30]))).toEqual({ ready: false, games: 7, needed: 8 });
  });

  it("norma ze wszystkich gier, forma z 5 ostatnich, wykres z 10 ostatnich", () => {
    const f = computeForm(games([20, 20, 20, 20, 20, 20, 20, 30, 30, 30, 30, 30]));
    if (!f.ready) throw new Error("forma powinna być gotowa");
    expect(f.games).toBe(12);
    expect(f.norm).toBeCloseTo((7 * 20 + 5 * 30) / 12);
    expect(f.recent).toBe(30);
    expect(f.recentGames).toBe(5);
    expect(f.change).toBeCloseTo(30 / ((7 * 20 + 5 * 30) / 12) - 1);
    expect(f.direction).toBe("up");
    expect(f.bars).toEqual([20, 20, 20, 20, 20, 30, 30, 30, 30, 30]);
  });

  it("średnie ważą serie, nie gry", () => {
    const g: FormGame[] = [
      ...games([20, 20, 20]),
      { at: 2000, points: 300, series: 10 }, // 30 na serię
      { at: 2001, points: 10, series: 1 }, // 10 na serię, ale tylko jedna seria
      ...games([20, 20, 20]).map((x, i) => ({ ...x, at: 3000 + i })),
    ];
    const f = computeForm(g);
    if (!f.ready) throw new Error();
    expect(f.recent).toBeCloseTo((300 + 10 + 600) / 41);
    expect(f.bars).toEqual([20, 20, 20, 30, 10, 20, 20, 20]);
  });

  it("układa gry według czasu, nie kolejności podania", () => {
    const f = computeForm(games([20, 20, 20, 40, 40, 40, 40, 40]).reverse());
    expect(f.ready && f.recent).toBe(40);
  });

  it("zmiana poniżej 10% to „jak zwykle”, od 10% – lepiej albo słabiej", () => {
    // Norma liczona razem z ostatnimi grami, więc dobieramy wartości od wyniku.
    const at = (last: number) => computeForm(games([30, 30, 30, 30, 30, last, last, last, last, last]));
    const flat = at(32);
    expect(flat.ready && flat.direction).toBe("flat");
    const up = at(33);
    if (!up.ready) throw new Error();
    expect(up.change).toBeCloseTo(33 / 31.5 - 1); // ~4,8% → nadal jak zwykle
    expect(up.direction).toBe("flat");
    const up2 = at(37);
    expect(up2.ready && up2.direction).toBe("up"); // 37 / 33,5 ≈ +10,4%
    const down = at(24);
    expect(down.ready && down.direction).toBe("down"); // 24 / 27 ≈ −11%
  });

  it("gdy norma to 0, procentu nie ma", () => {
    const f = computeForm(games([0, 0, 0, 0, 0, 0, 0, 0]));
    expect(f.ready && f.direction).toBe("flat");
    expect(f.ready && f.change).toBeNull();
  });
});
