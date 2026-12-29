import type { Wrap } from "@/lib/server/gala";

/** Obrazek z podsumowaniem sezonu: na telefonie okno udostępniania, gdzie indziej pobranie pliku. */
export async function shareWrap(wrap: Wrap, rows: { icon: string; title: string; value: string }[], label: string) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0f1412";
  c.fillRect(0, 0, W, H);
  const font = (px: number, weight = 400) => (c.font = `${weight} ${px}px system-ui, sans-serif`);

  c.textAlign = "center";
  c.fillStyle = "#f2c14e";
  font(34, 700);
  c.fillText("TWÓJ SEZON W LICZBACH", W / 2, 110);
  c.fillStyle = "#f4efe2";
  font(64, 800);
  c.fillText(label, W / 2, 200, W - 120);
  font(56, 700);
  c.fillText(`${wrap.player.icon ?? "🎯"} ${wrap.player.name}`, W / 2, 310, W - 120);
  c.fillStyle = "#a3aba6";
  font(36);
  c.fillText(`${wrap.place}. miejsce z ${wrap.of}`, W / 2, 370);

  rows.forEach((r, i) => {
    const y = 440 + i * 135;
    c.fillStyle = "#18201c";
    c.beginPath();
    c.roundRect(60, y, W - 120, 115, 28);
    c.fill();
    c.textAlign = "left";
    c.fillStyle = "#a3aba6";
    font(38);
    c.fillText(`${r.icon}  ${r.title}`, 100, y + 71);
    c.textAlign = "right";
    c.fillStyle = "#f4efe2";
    font(48, 800);
    c.fillText(r.value, W - 100, y + 74, 420);
  });

  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("canvas"))), "image/png"));
  const file = new File([blob], "moj-sezon.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    // Zamknięcie okna udostępniania to nie błąd.
    await navigator.share({ files: [file] }).catch((e: Error) => {
      if (e.name !== "AbortError") throw e;
    });
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
