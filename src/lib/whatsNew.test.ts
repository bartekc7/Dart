import { describe, expect, it } from "vitest";
import { groupByDay, LATEST_ID, RELEASES, shouldShow, unseenReleases } from "./whatsNew";

describe("co nowego", () => {
  it("nie pokazuje nowej osobie", () => {
    expect(shouldShow(null, false)).toBe(false);
  });

  it("pokazuje raz komuś, kto grał wcześniej", () => {
    expect(shouldShow(null, true)).toBe(true);
    expect(shouldShow(LATEST_ID, true)).toBe(false);
  });

  it("pokazuje po nowym wydaniu", () => {
    expect(shouldShow("2000-01-01", false)).toBe(true);
    expect(unseenReleases("2000-01-01")).toEqual(RELEASES);
  });

  it("wydania są od najnowszego, z unikalnymi id", () => {
    const ids = RELEASES.map((r) => r.id);
    expect([...ids].sort((a, b) => b.localeCompare(a, "en", { numeric: true }))).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    // Dziesiąte wydanie dnia jest nowsze od dziewiątego.
    expect(unseenReleases("2026-12-23-9").map((r) => r.id)).toContain("2026-12-23-10");
  });

  it("grupuje wydania z jednego dnia pod jedną datą", () => {
    const item = (title: string) => ({ icon: "🎯", title, text: "" });
    const days = groupByDay([
      { id: "2026-12-16-2", date: "16 grudnia", items: [item("b")] },
      { id: "2026-12-16", date: "16 grudnia", items: [item("a")] },
      { id: "2026-12-15", date: "15 grudnia", items: [item("c")] },
    ]);
    expect(days.map((d) => d.date)).toEqual(["16 grudnia", "15 grudnia"]);
    expect(days[0].items.map((i) => i.title)).toEqual(["b", "a"]);
    expect(days[0].key).toBe("2026-12-16-2");
  });

  it("każda data występuje w liście tylko raz", () => {
    const dates = groupByDay(RELEASES).map((d) => d.date);
    expect(new Set(dates).size).toBe(dates.length);
  });
});
