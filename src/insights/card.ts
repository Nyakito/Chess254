import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultPieces } from "react-chessboard";
import { LABEL_META } from "../components/Badge";
import { isNative } from "../lib/native";
import type { WeekReport } from "./weekly";

const W = 1080, H = 1920;
export const APP_URL = "nyakito.github.io/Chess254";
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';

function img(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });
}

const pieceCache = new Map<string, Promise<HTMLImageElement>>();
/** The board's own cburnett pieces, drawn from their SVGs. */
function piece(code: string): Promise<HTMLImageElement> {
  let p = pieceCache.get(code);
  if (!p) {
    const svg = renderToStaticMarkup(createElement("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 45 45", width: 90, height: 90 },
      // Each piece renders its own <svg>; nest it so it scales to the box.
      defaultPieces[code]({ svgStyle: { width: 45, height: 45 } })));
    p = img(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    pieceCache.set(code, p);
  }
  return p;
}

async function drawBoard(ctx: CanvasRenderingContext2D, fen: string, x: number, y: number, size: number, flip: boolean, from: string, to: string, color: string) {
  const sq = size / 8;
  const rows = fen.split(" ")[0].split("/");
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const name = "abcdefgh"[f] + (8 - r);
      const dx = flip ? 7 - f : f, dy = flip ? 7 - r : r;
      ctx.fillStyle = (r + f) % 2 ? "#739552" : "#ebecd0";
      ctx.fillRect(x + dx * sq, y + dy * sq, sq, sq);
      if (name === from || name === to) {
        ctx.fillStyle = color + "99";
        ctx.fillRect(x + dx * sq, y + dy * sq, sq, sq);
      }
    }
  }
  const draws: Promise<void>[] = [];
  rows.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const code = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
      const dx = flip ? 7 - f : f, dy = flip ? 7 - r : r;
      draws.push(piece(code).then((im) => ctx.drawImage(im, x + dx * sq, y + dy * sq, sq, sq)));
      f++;
    }
  });
  await Promise.all(draws);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

const fmtRange = (start: number, end: number) => {
  const o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  return `${new Date(start).toLocaleDateString(undefined, o)} – ${new Date(end - 1).toLocaleDateString(undefined, { ...o, year: "numeric" })}`;
};
const TC_NAME: Record<string, string> = { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", daily: "Daily" };

const opponentName = (g: { userColor: "w" | "b"; white: { username: string }; black: { username: string } }) =>
  g.userColor === "w" ? g.black.username : g.white.username;

/** A picture of the week, sized for a WhatsApp or Instagram status. */
export async function renderWeekCard(r: WeekReport, username: string, userColor: "w" | "b" | null): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  await document.fonts?.ready;

  // Background: warm dark with a green glow.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1b1a17");
  bg.addColorStop(1, "#2e2b27");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, 180, 20, W * 0.85, 180, 700);
  glow.addColorStop(0, "rgba(129,182,76,0.35)");
  glow.addColorStop(1, "rgba(129,182,76,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Header
  try {
    const badge = await img(`${import.meta.env.BASE_URL}icons/icon-192.png`);
    ctx.drawImage(badge, 80, 90, 130, 130);
  } catch { /* the card still works without the badge */ }
  ctx.fillStyle = "#f2efe9";
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText("Chess +254", 236, 160);
  ctx.fillStyle = "#a8a39b";
  ctx.font = `500 38px ${FONT}`;
  ctx.fillText(`Weekly report · ${fmtRange(r.start, r.end)}`, 236, 212);

  // Player
  ctx.fillStyle = "#f2efe9";
  ctx.font = `800 96px ${FONT}`;
  ctx.fillText(username, 80, 390, W - 160);

  // Record
  const { win, draw, loss, total, winRate } = r.record;
  roundRect(ctx, 80, 440, W - 160, 250, 36, "rgba(255,255,255,0.06)");
  const cols: [string, number, string][] = [["Won", win, "#81b64c"], ["Drawn", draw, "#a8a39b"], ["Lost", loss, "#fa412d"]];
  cols.forEach(([name, n, color], i) => {
    const cx = 80 + (W - 160) * ((i + 0.5) / 3);
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.font = `800 120px ${FONT}`;
    ctx.fillText(String(n), cx, 590);
    ctx.fillStyle = "#a8a39b";
    ctx.font = `600 36px ${FONT}`;
    ctx.fillText(name, cx, 648);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "#a8a39b";
  ctx.font = `500 36px ${FONT}`;
  // Move counts below come from reviewed games only, so say how many that is.
  const covered = r.reviewed < total ? ` · moves from ${r.reviewed} of ${total} reviewed` : "";
  ctx.fillText(`${total} games${winRate !== null ? ` · ${Math.round(winRate * 100)}% won` : ""}${covered}`, 80, 750, W - 160);

  // Rating changes, one chip per time control
  let x = 80;
  const y = 790;
  for (const rc of r.ratings.slice(0, 3)) {
    const up = rc.change >= 0;
    const text = `${TC_NAME[rc.timeClass]} ${rc.to}  ${up ? "▲" : "▼"} ${Math.abs(rc.change)}`;
    ctx.font = `700 40px ${FONT}`;
    const w = ctx.measureText(text).width + 64;
    roundRect(ctx, x, y, w, 84, 42, up ? "rgba(129,182,76,0.18)" : "rgba(250,65,45,0.18)");
    ctx.fillStyle = up ? "#a6d86f" : "#ff8a7d";
    ctx.fillText(text, x + 32, y + 56);
    x += w + 20;
  }

  // Highlights
  const tiles: [string, string, string][] = [];
  if (r.labels) {
    tiles.push([String(r.labels.brilliant), "Brilliant", LABEL_META.brilliant.color]);
    tiles.push([String(r.labels.great), "Great", LABEL_META.great.color]);
  }
  if (r.accuracy?.all != null) tiles.push([r.accuracy.all.toFixed(1), "Accuracy", "#f2efe9"]);
  if (r.longestStreak > 1) tiles.push([String(r.longestStreak), "Win streak", "#f7c631"]);
  tiles.slice(0, 4).forEach(([v, name, color], i, all) => {
    const tw = (W - 160 - (all.length - 1) * 20) / all.length;
    const tx = 80 + i * (tw + 20);
    roundRect(ctx, tx, 920, tw, 190, 30, "rgba(255,255,255,0.06)");
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.font = `800 76px ${FONT}`;
    ctx.fillText(v, tx + tw / 2, 1030);
    ctx.fillStyle = "#a8a39b";
    ctx.font = `600 32px ${FONT}`;
    ctx.fillText(name, tx + tw / 2, 1080);
  });
  ctx.textAlign = "left";

  // Best move of the week, on a small board
  const m = r.bestMove;
  if (m) {
    const size = 560, bx = 80, by = 1170;
    await drawBoard(ctx, m.fen, bx, by, size, userColor === "b", m.from, m.to, LABEL_META[m.label].color);
    ctx.fillStyle = "#a8a39b";
    ctx.font = `600 34px ${FONT}`;
    ctx.fillText("Best move of the week", bx + size + 40, by + 60);
    ctx.fillStyle = LABEL_META[m.label].color;
    ctx.font = `800 88px ${FONT}`;
    ctx.fillText(m.san, bx + size + 40, by + 170, W - bx - size - 120);
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText(`${LABEL_META[m.label].name} ${m.label === "brilliant" ? "!!" : "!"}`, bx + size + 40, by + 240);
  } else {
    // No Brilliant or Great this week: fill the space with the week's facts instead.
    const facts: [string, string][] = [];
    if (r.mostAccurate) facts.push(["Most accurate game", `${r.mostAccurate.accuracy.toFixed(1)}%`]);
    if (r.bestWin) facts.push(["Best win", `${opponentName(r.bestWin.game)} (${r.bestWin.rating})`]);
    const op = r.openings.white ?? r.openings.black;
    if (op) facts.push(["Favourite opening", op.name]);
    if (r.strongest) facts.push(["Strongest opponent", `${opponentName(r.strongest.game)} (${r.strongest.rating})`]);
    if (r.longestStreak > 1) facts.push(["Longest win streak", String(r.longestStreak)]);
    facts.slice(0, 4).forEach(([k, v], i) => {
      const fy = 1180 + i * 130;
      roundRect(ctx, 80, fy, W - 160, 110, 26, "rgba(255,255,255,0.05)");
      ctx.fillStyle = "#a8a39b";
      ctx.font = `600 34px ${FONT}`;
      ctx.fillText(k, 116, fy + 68);
      ctx.textAlign = "right";
      ctx.fillStyle = "#f2efe9";
      ctx.font = `800 40px ${FONT}`;
      ctx.fillText(v, W - 116, fy + 70, 520);
      ctx.textAlign = "left";
    });
  }

  // Footer
  ctx.fillStyle = "#81b64c";
  ctx.fillRect(80, H - 190, 120, 8);
  ctx.fillStyle = "#f2efe9";
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText("Train on your own games", 80, H - 120);
  ctx.fillStyle = "#a8a39b";
  ctx.font = `500 36px ${FONT}`;
  ctx.fillText(APP_URL, 80, H - 66);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't draw the card."))), "image/png"));
}

/**
 * Share the picture: the Android share sheet in the app, the browser's share sheet where it can
 * share files, else a download.
 */
export async function shareCard(blob: Blob, filename: string, text: string): Promise<"shared" | "downloaded" | "cancelled"> {
  if (isNative()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
    const data = await blobToBase64(blob);
    const file = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
    await Share.share({ title: "Chess +254", text, files: [file.uri] });
    return "shared";
  }
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return "downloaded";
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(b);
  });
}
