/** Small line icons drawn for this app. */
const PATHS: Record<string, string> = {
  review: "M5 3h10l4 4v14H5zm9 1.5V8h3.5zM8 12h8v1.6H8zm0 3.4h8V17H8zm0-6.8h4v1.6H8z",
  paste: "M9 2h6v2h3v18H6V4h3zm0 4V5H8v15h8V5h-1v1zm1-2v1h4V4z",
  week: "M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zm-2 7h14v11H5zm2 2v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2z",
  pattern: "M12 2a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2zm-3 18h6v1.5a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5z",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l5 3 1-1.6-4-2.4V7z",
  community: "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 13c-3.3 0-6 1.7-6 4v3h12v-3c0-2.3-2.7-4-6-4zm8 0c-.6 0-1.2.1-1.8.2 1.1.9 1.8 2.1 1.8 3.8v3h6v-3c0-2.2-2.7-4-6-4z",
  puzzle: "M10 3a2 2 0 0 1 4 0v1h4a1 1 0 0 1 1 1v4h-1a2 2 0 1 0 0 4h1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 1 0-4 0v1H6a1 1 0 0 1-1-1v-4h1a2 2 0 1 0 0-4H5V5a1 1 0 0 1 1-1h4z",
  share: "M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1z",
  arrow: "M9 5l7 7-7 7-1.4-1.4 5.6-5.6-5.6-5.6z",
  book: "M4 4.5C6.5 3.3 9.3 3.4 11 5v15c-1.7-1.4-4.5-1.6-7-.5zm16 0c-2.5-1.2-5.3-1.1-7 .5v15c1.7-1.4 4.5-1.6 7-.5z",
  spark: "M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  king: "M11 1.5h2v2h2v2h-2v2.2a4.5 4.5 0 0 1 3.5 7.4l.8 3.4H6.7l.8-3.4A4.5 4.5 0 0 1 11 7.7V5.5H9v-2h2zM6 20h12v2.5H6z",
  flame: "M12 2c1 3.2-.4 5-1.8 6.6C8.7 10.3 7 12 7 14.8A5 5 0 0 0 12 20a5 5 0 0 0 5-5.2c0-2-1-3.6-2-4.8.1 1.6-.5 2.7-1.5 3.2.4-3.6-.6-7.6-1.5-11.2zM12 22a7 7 0 0 1-7-7.2c0-3.6 2.2-5.8 3.7-7.5C10 6 11 4.7 10.3 1.5L10 0l1.4.5C16 2.2 19 7.3 19 14.8A7 7 0 0 1 12 22z",
  save: "M5 3h11l3 3v15H5zm2 2v4h8V5zm5 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  target: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z",
};
/** Icons drawn as rings, which need the even-odd fill rule. */
const EVENODD = new Set(["target"]);

export function Icon({ name, size = 24 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" fillRule={EVENODD.has(name) ? "evenodd" : undefined} d={PATHS[name] ?? PATHS.spark} />
    </svg>
  );
}
