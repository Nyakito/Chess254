import { useEffect, useState } from "react";

/**
 * Hash routes (#/games/abc). They work on GitHub Pages without server rewrites, and
 * Android's back button walks back through them.
 */
export function useRoute(): string[] {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
}

export function navigate(path: string, replace = false) {
  const url = `#/${path.replace(/^\//, "")}`;
  if (replace) location.replace(url);
  else location.hash = url;
  window.scrollTo(0, 0);
}

export function goBack(fallback = "") {
  if (history.length > 1) history.back();
  else navigate(fallback, true);
}
