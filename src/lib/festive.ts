/**
 * Motyw świąteczny: zielonkawe kolory „Choinka”, czapka Mikołaja na logo
 * i bałwan w animacji ładowania. Włącza się sam od 1 grudnia do Trzech
 * Króli (6 stycznia) według czasu polskiego. W Opcjach można go wyłączyć
 * na tym telefonie (localStorage dart:festive = "off").
 * Działa tylko przez atrybut <html data-festive> i CSS – bez zmian w danych.
 */
export const FESTIVE_KEY = "dart:festive";
export type FestivePref = "auto" | "off";

/** Dzień i miesiąc w Polsce (Europe/Warsaw), niezależnie od strefy telefonu. */
function warsawMonthDay(now: Date): { month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Warsaw",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { month: get("month"), day: get("day") };
}

/** Okres świąteczny: 1 grudnia – 6 stycznia włącznie (czas polski). */
export function isFestiveSeason(now: Date): boolean {
  const { month, day } = warsawMonthDay(now);
  return month === 12 || (month === 1 && day <= 6);
}

export function isFestiveOn(now: Date, pref: unknown): boolean {
  return pref !== "off" && isFestiveSeason(now);
}

export function applyFestive(on: boolean) {
  if (on) document.documentElement.dataset.festive = "";
  else delete document.documentElement.dataset.festive;
}

/** Uruchamiany w <head> razem z motywem, żeby kolory świąteczne nie mignęły po starcie. */
export const festiveInitScript = `try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(
  FESTIVE_KEY,
)})||'"auto"');var f=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Warsaw',month:'numeric',day:'numeric'}).formatToParts(new Date());var m=0,d=0;for(var i=0;i<f.length;i++){if(f[i].type==='month')m=+f[i].value;if(f[i].type==='day')d=+f[i].value}if(p!=='off'&&(m===12||(m===1&&d<=6)))document.documentElement.dataset.festive=''}catch(e){}`;
