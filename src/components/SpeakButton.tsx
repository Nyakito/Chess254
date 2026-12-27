import { useEffect, useState } from "react";
import { canSpeak, speak, stopSpeaking } from "../lib/speech";
import { isMuted } from "../lib/sound";

/** Reads a text aloud on request. Hidden where the browser has no speech, disabled when muted. */
export function SpeakButton({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => stopSpeaking(), [text]);
  useEffect(() => setSpeaking(false), [text]);
  if (!canSpeak()) return null;
  const muted = isMuted();
  return (
    <button className="icon speak" aria-label={speaking ? "Stop reading" : "Read aloud"} aria-pressed={speaking}
      title={muted ? "Sound is muted" : "Read aloud"} disabled={muted}
      onClick={() => {
        if (speaking) { stopSpeaking(); setSpeaking(false); return; }
        if (speak(text, () => setSpeaking(false))) setSpeaking(true);
      }}>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z" />
        {speaking
          ? <rect x="16" y="9" width="5" height="6" rx="1" fill="currentColor" />
          : <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
      </svg>
    </button>
  );
}
