import { describe, expect, it } from "vitest";
import { dartWords, firstMatch, numberWords, parseConfirm, parseDarts, parseScore, planScore, planSeries, parseAim, parseClock, parseCheckoutResult } from "./voice";

const fields = (text: string, max = 3) => parseDarts(text, max).map((r) => r.darts.map((d) => d.field).join(" "));

describe("parseDarts", () => {
  it("rozumie słowa z mnożnikami", () => {
    expect(fields("potrójne dwadzieścia, pięć, jeden")[0]).toBe("T20 5 1");
    expect(fields("podwójna szesnaście i pudło i bull")[0]).toBe("D16 0 D25");
    expect(fields("triple 19 triple 19 triple 19")[0]).toBe("T19 T19 T19");
    expect(fields("trzy razy dwadzieścia, dwa razy osiem, zero")[0]).toBe("T20 D8 0");
  });

  it("przykład Bartosza: „dwa”, „tripple osiem”, „double dziewiętnaście”", () => {
    for (const t of [
      "Dwa, tripple osiem, double dziewiętnaście",
      "dwa tripple osiem double dziewiętnaście",
      "2 triple 8 double 19",
      "2 Triple 8 Double 19",
      "dwa trypel osiem dabl dziewiętnaście",
      "dwa, T8, D19",
    ])
      expect(fields(t)[0], t).toBe("2 T8 D19");
    expect(parseScore("dwa tripple osiem double dziewiętnaście")).toEqual([64]);
  });

  it("rozumie zapis cyfrowy z rozpoznawania", () => {
    expect(fields("T20 5 1")[0]).toBe("T20 5 1");
    expect(fields("t20, d20, 25")[0]).toBe("T20 D20 25");
    expect(fields("3x20 20 20")[0]).toBe("T20 20 20");
  });

  it("polskie znaki i wielkie litery bez znaczenia", () => {
    expect(fields("POTROJNE DWADZIESCIA PIEC JEDEN")[0]).toBe("T20 5 1");
    expect(fields("Piątka, jedynka, dwudziestka")[0]).toBe("5 1 20");
  });

  it("sklejone liczby: najpierw tyle rzutek, ile zostało", () => {
    // „dwadzieścia pięć jeden”: 3 rzutki (20 5 1) przed 2 rzutkami (25 1)
    expect(fields("dwadzieścia pięć jeden")).toEqual(["20 5 1", "25 1"]);
    expect(fields("25 19")).toEqual(["20 5 19", "25 19"]);
    // przecinek rozdziela – nic nie trzeba zgadywać
    expect(fields("dwadzieścia, pięć, dziewiętnaście")).toEqual(["20 5 19"]);
  });

  it("liczby powyżej 20 rozdziela, gdy nie ma takiego pola", () => {
    expect(fields("21 5")[0]).toBe("20 1 5");
    expect(fields("pięćdziesiąt")).toContain("D25");
    expect(fields("sześćdziesiąt, sześćdziesiąt, sześćdziesiąt")[0]).toBe("T20 T20 T20");
  });

  it("mniej rzutek niż 3, gdy w serii zostało mniej", () => {
    expect(fields("potrójne dwadzieścia", 1)).toEqual(["T20"]);
    expect(fields("pięć jeden", 2)).toEqual(["5 1"]);
    expect(fields("pięć jeden pięć", 2)).toEqual([]);
  });

  it("odrzuca pola, których nie ma", () => {
    expect(fields("potrójne dwadzieścia pięć")).not.toContain("T25");
    expect(fields("potrójne bull")).toEqual([]);
    expect(fields("czterdzieści pięć", 1)).toEqual([]);
    expect(fields("no i coś tam")).toEqual([]);
  });

  it("mały bull i ćwiartka to 25", () => {
    expect(fields("mały bull, ćwiartka, środek")[0]).toBe("25 25 D25");
  });
});

describe("parseScore", () => {
  it("jedna liczba", () => {
    expect(parseScore("czterdzieści pięć")[0]).toBe(45);
    expect(parseScore("45")[0]).toBe(45);
    expect(parseScore("sto czterdzieści")[0]).toBe(140);
    expect(parseScore("sto 40")[0]).toBe(140);
    expect(parseScore("sto osiemdziesiąt")[0]).toBe(180);
    expect(parseScore("pudło")).toEqual([0]);
    expect(parseScore("zero")).toEqual([0]);
  });

  it("rzutki zamieniane na sumę", () => {
    expect(parseScore("potrójne dwadzieścia, pięć, jeden")).toEqual([66]);
    expect(parseScore("dwadzieścia, dwadzieścia, pięć")).toEqual([45]);
  });

  it("sum niemożliwych i ponad 180 nie ma", () => {
    expect(parseScore("sto siedemdziesiąt dziewięć")).toEqual([]);
    expect(parseScore("190")).toEqual([]);
  });
});

describe("firstMatch", () => {
  it("bierze pierwszy wariant, z którego coś wychodzi", () => {
    const r = firstMatch(["no i coś", "potrójne 20"], (t) => fields(t, 1));
    expect(r).toEqual({ heard: "potrójne 20", results: ["T20"] });
    expect(firstMatch(["bla"], (t) => fields(t)).results).toEqual([]);
  });
});

describe("parseConfirm", () => {
  it("tak / nie / nic", () => {
    expect(parseConfirm("Tak")).toBe(true);
    expect(parseConfirm("tak, zapisz")).toBe(true);
    expect(parseConfirm("dobrze")).toBe(true);
    expect(parseConfirm("nie")).toBe(false);
    expect(parseConfirm("powtórz")).toBe(false);
    expect(parseConfirm("piwo")).toBe(null);
  });
});

describe("czytanie na głos", () => {
  it("liczby i pola słownie", () => {
    expect(numberWords(66)).toBe("sześćdziesiąt sześć");
    expect(numberWords(140)).toBe("sto czterdzieści");
    expect(numberWords(2)).toBe("dwa");
    expect(dartWords("T20")).toBe("potrójne dwadzieścia");
    expect(dartWords("D25")).toBe("bull");
    expect(dartWords("0")).toBe("pudło");
  });
});

describe("planSeries", () => {
  const d = (field: string, value: number) => ({ field, value });
  it("pełna seria", () => {
    const s = planSeries(68, [], [d("T20", 60), d("5", 5), d("1", 1)]);
    expect(s).toMatchObject({ total: 66, left: 2, bust: false, finished: false, complete: true, dropped: 0 });
  });
  it("zejście do 0 ucina dalsze rzutki", () => {
    const s = planSeries(65, [], [d("T20", 60), d("5", 5), d("1", 1)]);
    expect(s).toMatchObject({ total: 65, left: 0, finished: true, complete: true, dropped: 1 });
    expect(s.counted.map((x) => x.field)).toEqual(["T20", "5"]);
  });
  it("przekroczenie", () => {
    const s = planSeries(68, [], [d("T20", 60), d("10", 10)]);
    expect(s).toMatchObject({ total: 70, left: 68, bust: true, complete: true });
  });
  it("dopisuje do rzutek wpisanych ręcznie, niepełna seria czeka", () => {
    expect(planSeries(100, [20], [d("5", 5)])).toMatchObject({ total: 25, complete: false, left: 75 });
    expect(planSeries(100, [20], [d("5", 5), d("1", 1), d("1", 1)])).toMatchObject({ total: 26, complete: true, dropped: 1 });
  });
});

describe("planScore", () => {
  it("bust i koniec", () => {
    expect(planScore(68, 70)).toEqual({ left: 68, bust: true, finished: false });
    expect(planScore(68, 68)).toEqual({ left: 0, bust: false, finished: true });
    expect(planScore(68, 45)).toEqual({ left: 23, bust: false, finished: false });
  });
});

describe("treningi", () => {
  it("Celowanie: pola albo same mnożniki", () => {
    expect(parseAim("potrójna, pudło, pojedyncza", "20")[0]).toEqual(["T", "0", "S"]);
    expect(parseAim("T20 20 5", "20")[0]).toEqual(["T", "S", "0"]);
    expect(parseAim("double dziewiętnaście, dziewiętnaście, triple", "19")[0]).toEqual(["D", "S", "T"]);
    expect(parseAim("bull, dwadzieścia pięć, pudło", "25")[0]).toEqual(["D", "S", "0"]);
    expect(parseAim("double", "25")[0]).toEqual(["D"]);
  });
  it("Dookoła tarczy: słowa i pola, cel przesuwa się po trafieniu", () => {
    expect(parseClock("trafiona, pudło, trafiona", 5, 21)).toEqual([true, false, true]);
    expect(parseClock("pięć, sześć, dwadzieścia", 5, 21)).toEqual([true, true, false]);
    expect(parseClock("bull", 21, 21)).toEqual([true]);
    expect(parseClock("piwo", 5, 21)).toEqual([]);
  });
  it("Kończenie: udało się / nie", () => {
    expect(parseCheckoutResult("udało się")).toBe(true);
    expect(parseCheckoutResult("nie udało się")).toBe(false);
    expect(parseCheckoutResult("pudło")).toBe(false);
    expect(parseCheckoutResult("tak")).toBe(true);
    expect(parseCheckoutResult("hmm")).toBe(null);
  });
});
