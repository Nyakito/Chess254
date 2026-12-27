import { isMuted } from "./sound";

/** Read text aloud with the device's own voice (Web Speech API). Offline, nothing is sent anywhere. */
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

/** Chess notation read letter by letter sounds wrong; say it the way a player would. */
export function speakable(text: string): string {
  const pieces: Record<string, string> = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight" };
  return text
    .replace(/O-O-O/g, "castles queenside")
    .replace(/O-O/g, "castles kingside")
    .replace(/\b([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?([+#])?/g, (_m, p, ff, fr, x, to, _pr, promo, chk) => {
      const parts = [p ? pieces[p] : "pawn"];
      if (ff || fr) parts.push(`${ff ?? ""}${fr ?? ""}`);
      parts.push(x ? "takes" : "to", to);
      if (promo) parts.push("promotes to", pieces[promo]);
      if (chk === "+") parts.push("check");
      if (chk === "#") parts.push("checkmate");
      return parts.join(" ");
    });
}

export function speak(text: string, onEnd?: () => void): boolean {
  if (!canSpeak() || isMuted()) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(speakable(text));
  u.rate = 1;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (canSpeak()) speechSynthesis.cancel();
}
