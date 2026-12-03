// Read aloud with the browser's own voice (Web Speech API). No server, no download.
// speak() always calls `done` once: when the voice ends, or after a reading time when the
// voice is off, missing or silent. Guided mode uses that to move on.
import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "codeanima-voice";

function readOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

/** About how long a person needs to read the text, in ms. */
export function readingTime(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2500, words * 320);
}

export function useNarrator() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [voice, setVoiceState] = useState(() => supported && readOn());
  const timer = useRef<number | undefined>(undefined);
  const token = useRef(0);

  const stop = useCallback(() => {
    token.current++;
    window.clearTimeout(timer.current);
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  const speak = useCallback(
    (text: string, done?: () => void) => {
      stop();
      const mine = token.current;
      let called = false;
      const finish = () => {
        if (called || mine !== token.current) return;
        called = true;
        window.clearTimeout(timer.current);
        done?.();
      };
      if (voice && supported) {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 1;
        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.speak(u);
        // A safety net: some systems never send "end".
        timer.current = window.setTimeout(finish, readingTime(text) * 2 + 2000);
      } else {
        timer.current = window.setTimeout(finish, readingTime(text));
      }
    },
    [voice, supported, stop],
  );

  const setVoice = useCallback(
    (on: boolean) => {
      setVoiceState(on);
      if (!on) stop();
      try {
        localStorage.setItem(KEY, on ? "on" : "off");
      } catch {
        // The choice holds only for this page.
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);
  return { supported, voice, setVoice, speak, stop };
}
