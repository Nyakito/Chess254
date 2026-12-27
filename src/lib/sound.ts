// Move sounds made with the Web Audio API at run time: no audio files, nothing copied.
const KEY = "chess254.muted";
let ctx: AudioContext | null = null;
let muted = typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem(KEY, m ? "1" : "0");
}

function tap(at: number, freq: number, gain: number, length = 0.06) {
  const c = ctx!;
  // A short burst of filtered noise sounds like wood; a sine adds body.
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 4);
  const noise = c.createBufferSource();
  noise.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 1.2;
  const g = c.createGain();
  g.gain.value = gain;
  noise.connect(filter).connect(g).connect(c.destination);
  noise.start(at);
}

export function playMove(kind: "move" | "capture" | "check" | "end") {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t = ctx.currentTime + 0.005;
    if (kind === "move") tap(t, 1800, 0.9);
    else if (kind === "capture") { tap(t, 1200, 1.1); tap(t + 0.05, 900, 0.8); }
    else if (kind === "check") { tap(t, 2400, 0.9); tap(t + 0.07, 2400, 0.6); }
    else { tap(t, 700, 1.0, 0.12); tap(t + 0.12, 500, 0.8, 0.15); }
  } catch {
    // Audio is optional: ignore browsers that refuse it.
  }
}
