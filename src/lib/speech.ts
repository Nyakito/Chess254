import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { isNative } from "./native";
import { isMuted } from "./sound";

/**
 * Read text aloud with the device's own voice: the Web Speech API in browsers, Android's
 * text-to-speech in the app (its WebView has no Web Speech). Offline, nothing is sent anywhere.
 */
export const canSpeak = () =>
  isNative() || (typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window);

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
  const words = speakable(text);
  if (isNative()) {
    void TextToSpeech.stop()
      .then(() => TextToSpeech.speak({ text: words, lang: "en-US", rate: 1, category: "playback" }))
      .catch(() => {})
      .finally(() => onEnd?.());
    return true;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(words);
  u.rate = 1;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (isNative()) void TextToSpeech.stop().catch(() => {});
  else if (canSpeak()) speechSynthesis.cancel();
}
