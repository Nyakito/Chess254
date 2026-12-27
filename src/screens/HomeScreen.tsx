import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { Icon } from "../components/Icon";
import { COMMUNITY_KEY } from "../community/community";
import { db } from "../db";
import { useInsightsData } from "../insights/data";
import { motifName } from "../insights/motifs";
import { collectSlips, findPatterns } from "../insights/patterns";
import { weekReport, weekStart } from "../insights/weekly";
import { outcome, timeAgo } from "../lib/format";
import { navigate } from "../lib/router";
import { ENDGAME_LESSONS, LESSONS_PASSED_KEY } from "../lessons/endgame";
import { useStreak } from "./ProgressScreen";
import { PUZZLE_RATING_KEY, type PuzzleRating } from "../puzzles/rating";

const BASE = import.meta.env.BASE_URL;
const TC: Record<string, string> = { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", daily: "Daily" };

function greeting(h = new Date().getHours()) {
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** The landing screen. Only features that exist are shown, so nothing leads to an empty page. */
export function HomeScreen() {
  const data = useInsightsData();
  const fresh = useLiveQuery(() => db.games.filter((g) => g.isNew).count(), []);
  const due = useLiveQuery(() => db.drills.where("due").belowOrEqual(Date.now()).count(), []);

  const week = useMemo(() => (data?.username ? weekReport(data.games, data.reviews, weekStart(Date.now())) : null), [data]);
  const pattern = useMemo(() => {
    if (!data?.reviewed.length) return null;
    const slips = collectSlips(data.reviewed);
    return { report: findPatterns(slips, 20), puzzles: slips.filter((s) => s.puzzle).length };
  }, [data]);

  if (!data) return <div className="center muted"><span className="spinner" /></div>;
  if (!data.username) return <Welcome hasGames={data.games.length > 0} />;

  const last = data.games.find((g) => g.source === "chesscom");
  const lastResult = last ? outcome((last.userColor === "w" ? last.white : last.black).result) : null;
  const top = pattern?.report.patterns[0];

  return (
    <section className="home">
      <div className="hero-card">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-text">
          <span className="hero-kicker">{greeting()},</span>
          <h1 className="hero-name">{data.username}</h1>
          {week && week.record.total > 0 ? (
            <div className="hero-week" aria-label="This week">
              <span className="wdl"><b className="w">{week.record.win}</b>W <b className="d">{week.record.draw}</b>D <b className="l">{week.record.loss}</b>L</span>
              {week.ratings.slice(0, 2).map((r) => (
                <span key={r.timeClass} className={`mini-chip ${r.change >= 0 ? "up" : "down"}`}>{TC[r.timeClass]} {r.to} {r.change >= 0 ? "▲" : "▼"}{Math.abs(r.change)}</span>
              ))}
            </div>
          ) : (
            <p className="hero-sub">No games yet this week. Your next one appears here on its own.</p>
          )}
        </div>
        <img className="hero-badge" src={`${BASE}icons/icon-192.png`} alt="" width={96} height={96} />
      </div>

      <button className="menu-card hero" onClick={() => navigate("games")}>
        <span className="menu-icon" aria-hidden="true"><Icon name="review" size={30} /></span>
        <span className="menu-text">
          <strong>Review my games</strong>
          <span className="muted small">
            {fresh ? `${fresh} new game${fresh === 1 ? "" : "s"} to look at` : `${data.games.filter((g) => g.source === "chesscom").length} games`}
            {last ? ` · last ${lastResult === "win" ? "won" : lastResult === "loss" ? "lost" : "drawn"} vs ${last.userColor === "w" ? last.black.username : last.white.username}, ${timeAgo(last.endTime)}` : ""}
          </span>
        </span>
        {fresh ? <span className="new-dot" aria-label="New games" /> : <span className="chev"><Icon name="arrow" /></span>}
      </button>

      {(due || pattern?.puzzles) ? (
        <button className="today-card" onClick={() => navigate(due ? "practice/due" : "practice/all")}>
          <span className="today-icon"><Icon name="puzzle" size={26} /></span>
          <span className="menu-text">
            <strong>{due ? `${due} puzzle${due === 1 ? "" : "s"} to repeat today` : `${pattern!.puzzles} puzzles from your games`}</strong>
            <span className="small">Made from your own mistakes</span>
          </span>
          <span className="today-go">Start</span>
        </button>
      ) : null}

      {top && pattern?.report.headline && (
        <button className="pattern-teaser" onClick={() => navigate("patterns")}>
          <span className="headline-kicker">Your biggest pattern</span>
          <span className="teaser-text">{pattern.report.headline}</span>
          <span className="teaser-cta">Practise {motifName(top.motif, true)} <Icon name="arrow" size={18} /></span>
        </button>
      )}

      <PuzzleCard />

      <div className="tile-grid">
        <ProgressTile />
        <OpeningsTile />
        <EndgameTile />
        <Tile icon="target" color="#ca3431" title="Middlegame" sub="Plans, then play it out" to="middlegame" />
        <Tile icon="week" color="#5b8bb0" title="Weekly report" sub={week?.record.total ? `${week.record.total} games this week` : "Your week in numbers"} to="weekly" />
        <Tile icon="pattern" color="#9b6bc4" title="Mistake patterns" sub={data.reviewed.length ? `From ${data.reviewed.length} reviewed games` : "Forks, pins, free pieces"} to="patterns" />
        <Tile icon="clock" color="#f7c631" title="Time trouble" sub="Mistakes by clock" to="time" />
        <CommunityTile />
        <Tile icon="share" color="#81b64c" title="Share my week" sub="A card for WhatsApp" to="weekly" />
        <Tile icon="paste" color="#a88865" title="Review a PGN" sub="Paste or open a file" to="paste" />
      </div>

    </section>
  );
}

/** Lichess puzzles: my puzzle rating and one tap to play. */
function PuzzleCard() {
  const saved = useLiveQuery(() => db.kv.get(PUZZLE_RATING_KEY), []);
  const r = saved?.value as PuzzleRating | undefined;
  return (
    <button className="menu-card puzzles-card" onClick={() => navigate("puzzles")}>
      <span className="menu-icon" aria-hidden="true"><Icon name="puzzle" size={30} /></span>
      <span className="menu-text">
        <strong>Puzzles</strong>
        <span className="muted small">{r?.games ? `Rating ${r.rating} · ${r.games} solved or tried` : "Rated, by theme, and Rush"}</span>
      </span>
      <span className="chev"><Icon name="arrow" /></span>
    </button>
  );
}

/** Openings, with the number of lines due today. */
function OpeningsTile() {
  const due = useLiveQuery(() => db.openingCards.where("due").belowOrEqual(Date.now()).count(), []);
  return <Tile icon="book" color="#5b8bb0" title="Openings" sub={due ? `${due} line${due === 1 ? "" : "s"} to repeat` : "Learn lines, see your own"} to="openings" />;
}

/** Progress, with the daily streak. */
function ProgressTile() {
  const streak = useStreak();
  return <Tile icon="flame" color="#e6912c" title="Progress" sub={streak?.current ? `${streak.current}-day streak${streak.today ? "" : ", keep it going"}` : "Streak, rating, accuracy"} to="progress" />;
}

/** Endgame lessons, with how many are passed. */
function EndgameTile() {
  const saved = useLiveQuery(() => db.kv.get(LESSONS_PASSED_KEY), []);
  const passed = (saved?.value as Record<string, number> | undefined) ?? {};
  const done = ENDGAME_LESSONS.filter((l) => l.tasks.every((_, i) => passed[`${l.id}:${i}`])).length;
  return <Tile icon="king" color="#d16d9e" title="Endgames" sub={done ? `${done} of ${ENDGAME_LESSONS.length} lessons passed` : "Mates, opposition, rook endings"} to="endgame" />;
}

/** The Community tile says "Coming soon" while chess.com hides the club's members. */
function CommunityTile() {
  const saved = useLiveQuery(() => db.kv.get(COMMUNITY_KEY), []);
  const hidden = (saved?.value as { hidden?: boolean } | undefined)?.hidden;
  return <Tile icon="community" color="#1baca6" title="Community" sub={hidden ? "Club leaderboard" : "Chess +254 leaderboard"} to="community" soon={hidden} />;
}

function Tile({ icon, color, title, sub, to, soon }: { icon: string; color: string; title: string; sub: string; to: string; soon?: boolean }) {
  return (
    <button className="tile feature" style={{ ["--tile" as string]: color }} onClick={() => navigate(to)}>
      {soon && <span className="soon-chip tile-soon">Coming soon</span>}
      <span className="tile-icon"><Icon name={icon} size={24} /></span>
      <strong>{title}</strong>
      <span className="muted small">{sub}</span>
    </button>
  );
}

/** First visit: what the app is, and one clear way in. */
function Welcome({ hasGames }: { hasGames: boolean }) {
  return (
    <section className="home welcome">
      <div className="welcome-hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="board-pattern" aria-hidden="true" />
        <img className="welcome-badge" src={`${BASE}icons/icon-512.png`} alt="Chess +254 badge" width={168} height={168} />
        <h1>Chess +254</h1>
        <p className="welcome-tag">Your chess.com games, reviewed on your phone. Free, private and offline.</p>
        <button className="primary big" onClick={() => navigate("connect")}>Connect chess.com</button>
        <button className="link" onClick={() => navigate("paste")}>or review a PGN →</button>
      </div>

      <ul className="benefits">
        <Benefit icon="review" color="#81b64c" title="Review like the pros" text="Every move labelled, from Brilliant to Blunder, with the better line played out on the board." />
        <Benefit icon="pattern" color="#9b6bc4" title="Find your patterns" text="See which mistakes keep coming back, then fix them with puzzles from your own games." />
        <Benefit icon="clock" color="#f7c631" title="Beat the clock" text="Find out how many blunders you make with under 30 seconds left." />
        <Benefit icon="share" color="#1baca6" title="Share your week" text="A picture of your week for WhatsApp or Instagram: rating, brilliants and your best move." />
      </ul>

      <div className="tile-grid">
        <Tile icon="puzzle" color="#e6912c" title="Puzzles" sub="Rated, by theme, Rush" to="puzzles" />
        <OpeningsTile />
        <EndgameTile />
        <Tile icon="target" color="#ca3431" title="Middlegame" sub="Plans, then play it out" to="middlegame" />
        <CommunityTile />
        <Tile icon="paste" color="#a88865" title={hasGames ? "My pasted games" : "Review a PGN"} sub={hasGames ? "Open them again" : "Works offline"} to={hasGames ? "games" : "paste"} />
      </div>
      <p className="home-foot muted small">No account, no ads, no tracking. Only your username is sent, to chess.com.</p>
    </section>
  );
}

function Benefit({ icon, color, title, text }: { icon: string; color: string; title: string; text: string }) {
  return (
    <li className="benefit" style={{ ["--tile" as string]: color }}>
      <span className="tile-icon"><Icon name={icon} size={22} /></span>
      <span><strong>{title}</strong><span className="muted small">{text}</span></span>
    </li>
  );
}
