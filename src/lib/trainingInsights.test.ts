import { describe, expect, it } from "vitest";
import {
  aimInsight, checkoutInsight, clockBucket, clockDartsPerField, clockInsight, compareToPrevious, freeInsight,
} from "./trainingInsights";
import type { AimHit, TrainingRecord, TrainingState } from "./training";

/** Dookoła tarczy z listy „ile rzutek na pole” (21 pól). */
const clockDarts = (per: number[]) => per.flatMap((n) => [...Array(n - 1).fill(false), true]);
const clockRec = (id: string, per: number[], finishedAt: number): TrainingRecord => {
  const darts = clockDarts(per);
  return { id, mode: "clock", variant: "", score: darts.length, data: { mode: "clock", darts, startedAt: 0 }, startedAt: 0, finishedAt };
};

describe("Dookoła tarczy", () => {
  const per = [1, 1, 3, 1, 2, 1, 6, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 4];

  it("liczy rzutki na każde pole", () => {
    expect(clockDartsPerField(clockDarts(per))).toEqual(per);
    expect(clockDartsPerField([false, false, true, false])).toEqual([3]);
  });

  it("wskazuje pola najszybsze, najwolniejsze i trafione od razu", () => {
    const ins = clockInsight(clockDarts(per));
    expect(ins.firstTry).toBe(15);
    expect(ins.fastest).toEqual({ darts: 1, fields: [1, 2, 4, 6, 8, 9, 11, 12, 13, 15, 16, 17, 18, 19, 20] });
    expect(ins.slowest).toEqual({ darts: 6, fields: [7] });
    expect(ins.history).toBeNull();
  });

  it("porównuje z poprzednimi i wskazuje stały kłopot od 3 treningów", () => {
    const base = Array(21).fill(1);
    const seven = (n: number) => base.map((v, i) => (i === 6 ? n : v));
    const prev = [clockRec("a", seven(4), 1), clockRec("b", seven(5), 2)];
    expect(clockInsight(clockDarts(per), prev).habitual).toBeNull();
    const ins = clockInsight(clockDarts(per), [...prev, clockRec("c", seven(3), 3), clockRec("me", seven(9), 4)], "me");
    expect(ins.history?.count).toBe(3);
    expect(ins.history?.perField[6]).toBe(4);
    expect(ins.habitual).toEqual({ field: 7, avg: 4 });
  });

  it("pomija niedokończone i inne tryby", () => {
    const half: TrainingRecord = { ...clockRec("x", [1, 1], 1) };
    expect(clockInsight([true], [half]).history).toBeNull();
  });

  it("skala kolorów 1…5+", () => {
    expect([1, 2, 3, 4, 5, 9, 1.4, 2.6].map(clockBucket)).toEqual([1, 2, 3, 4, 5, 5, 1, 3]);
  });
});

describe("Celowanie", () => {
  it("dzieli na dziesiątki i liczy najdłuższą serię", () => {
    const darts: AimHit[] = [
      ...(["T", "S", "S", "0", "S", "S", "D", "0", "S", "S"] as AimHit[]),
      ...(Array(10).fill("0") as AimHit[]),
      ...(["S", "0", "0", "0", "0", "0", "0", "0", "0", "0"] as AimHit[]),
    ];
    const ins = aimInsight(darts);
    expect(ins.parts.map((p) => p.percent)).toEqual([80, 0, 10]);
    expect(ins).toMatchObject({ single: 7, double: 1, triple: 1, miss: 21, bestStreak: 3, shape: "down" });
  });
});

describe("Kończenie", () => {
  it("grupuje końcówki w przedziały", () => {
    const ins = checkoutInsight([5, 36, 57, 20, 41, 60], [true, true, false, true, false]);
    expect(ins.ranges).toEqual([
      { label: "2–20", made: 2, total: 2 },
      { label: "21–40", made: 1, total: 1 },
      { label: "41–60", made: 0, total: 2 },
    ]);
    expect(ins.bestMade).toBe(36);
    expect(ins.missed).toEqual([41, 57]);
  });
});

describe("Swobodny", () => {
  it("liczy trafienia w pola, ulubiony sektor i pudła", () => {
    const ins = freeInsight(["T20", "20", "1", "20", "0", "D20", "5", "D25", "T20"]);
    expect(ins.hits).toEqual({ T20: 2, "20": 2, "1": 1, D20: 1, "5": 1, D25: 1 });
    expect(ins.top).toEqual([{ key: "T20", n: 2 }, { key: "20", n: 2 }, { key: "D25", n: 1 }]);
    expect(ins.sector).toEqual({ n: 20, share: 56 });
    expect(ins).toMatchObject({ triples: 2, doubles: 2, misses: 1 });
  });
});

describe("porównanie z poprzednimi", () => {
  const rec = (id: string, score: number, finishedAt: number, variant = ""): TrainingRecord => ({
    id, mode: "clock", variant, score, data: { mode: "clock", darts: [], startedAt: 0 } as TrainingState, startedAt: 0, finishedAt,
  });
  it("średnia z poprzednich bez tego treningu; mniej = lepiej w Dookoła tarczy", () => {
    const list = [rec("a", 50, 1), rec("b", 60, 2), rec("me", 45, 3), rec("z", 10, 4, "x")];
    expect(compareToPrevious(list, { id: "me", mode: "clock", variant: "", score: 45 }, true)).toEqual({ count: 2, avg: 55, diff: -10, better: true });
    expect(compareToPrevious([], { id: "me", mode: "clock", variant: "", score: 45 }, true)).toBeNull();
  });
});
