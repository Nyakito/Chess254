import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db";
import { isMuted, setMuted } from "./lib/sound";
import { stopSpeaking } from "./lib/speech";
import { goBack, navigate, useRoute } from "./lib/router";
import { useAutoSync } from "./sync/useSync";
import { AboutScreen } from "./screens/AboutScreen";
import { ConnectScreen } from "./screens/ConnectScreen";
import { GamesScreen } from "./screens/GamesScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { PasteScreen } from "./screens/PasteScreen";
import { ReviewScreen } from "./screens/ReviewScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { CommunityScreen } from "./screens/CommunityScreen";
import { PatternsScreen } from "./screens/PatternsScreen";
import { PracticeScreen } from "./screens/PracticeScreen";
import { TimeScreen } from "./screens/TimeScreen";
import { WeeklyScreen } from "./screens/WeeklyScreen";
import { PuzzleRunScreen, PuzzlesScreen, RushScreen } from "./screens/PuzzlesScreen";
import { ProgressScreen } from "./screens/ProgressScreen";
import { EndgameLessonScreen, EndgameScreen, MiddlegameLessonScreen, MiddlegameScreen, PlayOutScreen, PlayFromScreen, FromOpeningScreen } from "./screens/LessonsScreen";
import { BrowseScreen, CourseScreen, LearnScreen, LineScreen, MyOpeningsScreen, FamilyScreen, OpeningsScreen, TrainScreen } from "./screens/OpeningsScreen";

export function App() {
  const route = useRoute();
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const [muted, setMutedState] = useState(isMuted());
  useAutoSync(!!sync);

  let screen;
  switch (route[0]) {
    case "connect": screen = <ConnectScreen />; break;
    case "games": screen = <GamesScreen />; break;
    case "review": screen = <ReviewScreen key={route.slice(1).join("/")} gameId={route[1] ?? ""} startPly={route[2] ? Number(route[2]) : undefined} />; break;
    case "patterns": screen = <PatternsScreen />; break;
    case "practice": screen = <PracticeScreen key={route[1]} which={route[1] ?? "all"} />; break;
    case "puzzles":
      screen = route[1] === "rated" ? <PuzzleRunScreen />
        : route[1] === "theme" && route[2] ? <PuzzleRunScreen key={route[2]} theme={route[2]} />
        : route[1] === "rush" ? <RushScreen key={route[2]} minutes={route[2] === "5" ? 5 : 3} />
        : <PuzzlesScreen />;
      break;
    case "openings":
      screen = route[1] === "course" ? <CourseScreen key={route[2]} id={route[2] ?? ""} />
        : route[1] === "learn" ? <LearnScreen key={route.slice(2).join("/")} which={route[2] ?? "due"} only={route[3] !== undefined ? Number(route[3]) : undefined} />
        : route[1] === "browse" ? <BrowseScreen />
        : route[1] === "line" ? <LineScreen key={route[2]} n={Number(route[2])} />
        : route[1] === "train" ? <TrainScreen key={route.slice(2).join("/")} n={Number(route[2])} side={route[3] === "b" ? "b" : "w"} />
        : route[1] === "mine" ? <MyOpeningsScreen />
        : route[1] === "family" ? <FamilyScreen key={route.slice(2).join("/")} family={route[2] ?? ""} side={route[3] === "b" ? "b" : "w"} through={route[4]} />
        : <OpeningsScreen />;
      break;
    case "endgame":
      screen = route[1] === "lesson" ? <EndgameLessonScreen key={route.slice(2).join("/")} id={route[2] ?? ""} task={route[3] !== undefined ? Number(route[3]) || 0 : undefined} />
        : <EndgameScreen />;
      break;
    case "middlegame":
      screen = route[1] === "lesson" ? <MiddlegameLessonScreen key={route[2]} id={route[2] ?? ""} />
        : route[1] === "play" ? <PlayOutScreen key={route.slice(2).join("/")} id={route[2] ?? ""} side={route[3] === "b" ? "b" : "w"} />
        : route[1] === "from" && route[3] !== undefined ? <PlayFromScreen key={route.slice(2).join("/")} courseId={route[2] ?? ""} i={Number(route[3]) || 0} />
        : route[1] === "from" ? <FromOpeningScreen key={route[2]} courseId={route[2] ?? ""} />
        : <MiddlegameScreen />;
      break;
    case "progress": screen = <ProgressScreen />; break;
    case "time": screen = <TimeScreen />; break;
    case "weekly": screen = <WeeklyScreen />; break;
    case "community": screen = <CommunityScreen />; break;
    case "paste": screen = <PasteScreen />; break;
    case "settings": screen = <SettingsScreen />; break;
    case "about": screen = <AboutScreen />; break;
    default: screen = <HomeScreen />;
  }

  return (
    <div className="app">
      <header className="topbar">
        {route[0] && (
          <button className="icon back" aria-label="Back" onClick={() => goBack("")}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" /></svg>
          </button>
        )}
        <a className="brand" href="#/" onClick={(e) => { e.preventDefault(); navigate(""); }}>
          <img src={`${import.meta.env.BASE_URL}icons/favicon-64.png`} alt="" width={30} height={30} />
          <span>Chess +254</span>
        </a>
        <div className="topbar-actions">
          <button className="icon" aria-pressed={muted} aria-label={muted ? "Unmute sounds" : "Mute sounds"}
            onClick={() => { setMuted(!muted); setMutedState(!muted); if (!muted) stopSpeaking(); }}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z" />
              {muted
                ? <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16 9l5 6M21 9l-5 6" />
                : <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
            </svg>
          </button>
          {route[0] && (
            <button className="icon" aria-label="Home" onClick={() => navigate("")}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z" /></svg>
            </button>
          )}
          <button className="icon" aria-label="Settings" onClick={() => navigate("settings")}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M19.4 13a7.7 7.7 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.7 7.7 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)" />
            </svg>
          </button>
        </div>
      </header>
      <main key={route[0] ?? "home"} className="screen">{screen}</main>
    </div>
  );
}
