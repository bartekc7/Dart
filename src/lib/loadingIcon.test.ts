import { describe, expect, it } from "vitest";
import { DEFAULT_LOADING_ICON, loadingIconFrom } from "./loadingIcon";

const cache = (member: unknown) => JSON.stringify({ v: 1, savedAt: 1, data: { me: member ? { member } : null } });

describe("loadingIconFrom", () => {
  it("bierze ikonkę gracza z kopii ligi", () => {
    expect(loadingIconFrom(cache({ icon: "🦆", color: -1 }))).toBe("🦆");
  });
  it("gracz z kolorem zamiast ikonki → kogut", () => {
    expect(loadingIconFrom(cache({ icon: null, color: 2 }))).toBe(DEFAULT_LOADING_ICON);
  });
  it("nieznane urządzenie, brak kopii albo śmieci → kogut", () => {
    expect(loadingIconFrom(cache(null))).toBe(DEFAULT_LOADING_ICON);
    expect(loadingIconFrom(null)).toBe(DEFAULT_LOADING_ICON);
    expect(loadingIconFrom("{nie json")).toBe(DEFAULT_LOADING_ICON);
    expect(loadingIconFrom(cache({ icon: "<script>" }))).toBe(DEFAULT_LOADING_ICON);
  });
  it("koguta nie ma wśród ikonek graczy", async () => {
    const { PLAYER_ICONS } = await import("./looks");
    expect(PLAYER_ICONS.some((x) => x.icon === DEFAULT_LOADING_ICON)).toBe(false);
  });
});
