import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState, type ReactNode } from "react";
import { EnginePlay } from "../components/EnginePlay";
import { GameBoard } from "../components/GameBoard";
import { Icon } from "../components/Icon";
import { SpeakButton } from "../components/SpeakButton";
import { db } from "../db";
import { getEngine } from "../engine/engine";
import { buildLevels, FULL_STRENGTH, type Level } from "../engine/levels";
import { ENDGAME_LESSONS, ENDGAME_THEMES, LESSONS_PASSED_KEY, type Lesson } from "../lessons/endgame";
import { lessonFen, MIDDLEGAME_LESSONS, MIDDLEGAME_THEMES } from "../lessons/middlegame";
import { navigate } from "../lib/router";
import { COURSES } from "../openings/courses";
import { lineMoves, moveLabels } from "../components/LineTrainer";
import { themeName } from "../puzzles/puzzles";


const LEVEL_KEY = "playLevel";
const ARROW = "rgba(91, 139, 176, 0.85)";
const sideName = (c: "w" | "b") => (c === "w" ? "White" : "Black");

/** Passed endgame tasks, as "lesson:task" → when. */
function usePassed(): Record<string, number> | undefined {
  return useLiveQuery(async () => ((await db.kv.get(LESSONS_PASSED_KEY))?.value as Record<string, number> | undefined) ?? {}, []);
}

async function markPassed(id: string) {
  await db.transaction("rw", db.kv, async () => {
    const all = ((await db.kv.get(LESSONS_PASSED_KEY))?.value as Record<string, number> | undefined) ?? {};
    all[id] = all[id] ?? Date.now();
    await db.kv.put({ key: LESSONS_PASSED_KEY, value: all });
  });
}

const passedCount = (l: Lesson, passed: Record<string, number> | undefined) => l.tasks.filter((_, i) => passed?.[`${l.id}:${i}`]).length;

/** Lesson text with a read-aloud button. */
function LessonText({ title, kicker, text }: { title: string; kicker: string; text: string[] }) {
  return (
    <div className="lesson-text panel">
      <div className="row-between">
        <span className="headline-kicker">{kicker}</span>
        <SpeakButton text={`${title}. ${text.join(" ")}`} />
      </div>
      <h2 className="screen-title">{title}</h2>
      {text.map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

function ThemeChips({ themes }: { themes: string[] }) {
  return (
    <div className="chips wrap">
      {themes.map((t) => <button key={t} className="chip" onClick={() => navigate(`puzzles/theme/${t}`)}>{themeName(t.split("+").pop()!)}</button>)}
    </div>
  );
}

/** The endgame hub: lessons in order, each with a tick once passed, and themed puzzles. */
export function EndgameScreen() {
  const passed = usePassed();
  const done = ENDGAME_LESSONS.filter((l) => passedCount(l, passed) === l.tasks.length).length;
  return (
    <section className="lessons-hub">
      <h2 className="screen-title">Endgames</h2>
      <p className="muted">Read a short lesson, then play it out against Stockfish at full strength. You pass by winning, or by holding the draw when the position is a draw.</p>
      <div className="lesson-progress">
        <span className="course-bar"><span style={{ width: `${(done / ENDGAME_LESSONS.length) * 100}%` }} /></span>
        <span className="muted small">{done} of {ENDGAME_LESSONS.length} lessons passed</span>
      </div>
      <ol className="lesson-list">
        {ENDGAME_LESSONS.map((l, i) => {
          const n = passedCount(l, passed);
          const all = n === l.tasks.length;
          return (
            <li key={l.id}>
              <button className={`lesson-row ${all ? "done" : ""}`} onClick={() => navigate(`endgame/lesson/${l.id}`)} data-testid={`lesson-${l.id}`}>
                <span className="lesson-no" aria-hidden="true">{all ? "✓" : i + 1}</span>
                <span className="menu-text">
                  <strong>{l.title}</strong>
                  <span className="muted small">{l.short}{l.tasks.length > 1 ? ` · ${n} of ${l.tasks.length} positions` : ""}</span>
                </span>
                <span className="chev"><Icon name="arrow" /></span>
              </button>
            </li>
          );
        })}
      </ol>
      <h3 className="section-title">Endgame puzzles</h3>
      <ThemeChips themes={ENDGAME_THEMES} />
    </section>
  );
}

/** One endgame lesson: the text, then each position played out against full-strength Stockfish. */
/** Without a task in the route it opens on the lesson text; with one, straight on the board. */
export function EndgameLessonScreen({ id, task: taskProp }: { id: string; task?: number }) {
  const lesson = ENDGAME_LESSONS.find((l) => l.id === id);
  const passed = usePassed();
  const [playing, setPlaying] = useState(taskProp !== undefined);
  if (!lesson) return <p className="panel narrow">That lesson doesn't exist.</p>;
  const ti = Math.min(taskProp ?? 0, lesson.tasks.length - 1);
  const task = lesson.tasks[ti];
  const li = ENDGAME_LESSONS.indexOf(lesson);
  const nextLesson = ENDGAME_LESSONS[li + 1];
  const next = ti + 1 < lesson.tasks.length
    ? { label: "Next position", go: () => navigate(`endgame/lesson/${lesson.id}/${ti + 1}`) }
    : nextLesson ? { label: "Next lesson", go: () => navigate(`endgame/lesson/${nextLesson.id}`) }
    : { label: "All lessons", go: () => navigate("endgame") };

  return (
    <section className="lesson">
      {!playing ? (
        <>
          <LessonText title={lesson.title} kicker={`Endgame lesson ${li + 1} of ${ENDGAME_LESSONS.length}`} text={lesson.text} />
          <div className="practice-board lesson-board">
            <GameBoard id="lesson-preview" fen={task.fen} orientation={task.side === "w" ? "white" : "black"} />
          </div>
          <button className="primary big" onClick={() => setPlaying(true)} data-testid="start-lesson">Play it out</button>
        </>
      ) : (
        <>
          <div className="row-between lesson-head">
            <span><strong>{lesson.title}</strong>{lesson.tasks.length > 1 && <span className="muted small"> · position {ti + 1} of {lesson.tasks.length}</span>}</span>
            <button className="link" onClick={() => setPlaying(false)}>Read the lesson</button>
          </div>
          {lesson.tasks.length > 1 && (
            <div className="chips">
              {lesson.tasks.map((_, i) => (
                <button key={i} className={`chip ${i === ti ? "on" : ""}`} onClick={() => navigate(`endgame/lesson/${lesson.id}/${i}`, true)}>
                  {passed?.[`${lesson.id}:${i}`] ? "✓ " : ""}Position {i + 1}
                </button>
              ))}
            </div>
          )}
          <EnginePlay key={`${lesson.id}:${ti}`} fen={task.fen} me={task.side} search={FULL_STRENGTH} goal={task.goal}
            task={<><strong>{task.task}</strong><p className="small">Tip: {task.tip}</p></>}
            onPassed={() => void markPassed(`${lesson.id}:${ti}`)} next={next} />
        </>
      )}
    </section>
  );
}

/** The middlegame hub: short lessons and themed puzzles. */
export function MiddlegameScreen() {
  return (
    <section className="lessons-hub">
      <h2 className="screen-title">Middlegame</h2>
      <p className="muted">Short lessons on the ideas that decide middlegames, each in a real position. Then play it out against Stockfish at the level you choose.</p>
      <ol className="lesson-list">
        {MIDDLEGAME_LESSONS.map((l, i) => (
          <li key={l.id}>
            <button className="lesson-row" onClick={() => navigate(`middlegame/lesson/${l.id}`)} data-testid={`lesson-${l.id}`}>
              <span className="lesson-no" aria-hidden="true">{i + 1}</span>
              <span className="menu-text">
                <strong>{l.title}</strong>
                <span className="muted small">{l.short} · {l.opening}</span>
              </span>
              <span className="chev"><Icon name="arrow" /></span>
            </button>
          </li>
        ))}
      </ol>
      <h3 className="section-title">Play on from an opening</h3>
      <p className="muted small">Every line of the starter openings, played on into the middlegame against Stockfish.</p>
      <div className="course-grid">
        {COURSES.map((c) => (
          <button key={c.id} className={`course-card side-${c.side}`} onClick={() => navigate(`middlegame/from/${c.id}`)}>
            <strong>{c.title}</strong>
            <span className="muted small">{c.lines.length} positions · as {sideName(c.side)}</span>
          </button>
        ))}
      </div>
      <h3 className="section-title">Middlegame puzzles</h3>
      <div className="chips wrap">
        <button className="chip" onClick={() => navigate("puzzles/theme/middlegame")}>All middlegame</button>
        {MIDDLEGAME_THEMES.map((t) => <button key={t} className="chip" onClick={() => navigate(`puzzles/theme/middlegame+${t}`)}>{themeName(t)}</button>)}
      </div>
    </section>
  );
}

export function MiddlegameLessonScreen({ id }: { id: string }) {
  const lesson = MIDDLEGAME_LESSONS.find((l) => l.id === id);
  if (!lesson) return <p className="panel narrow">That lesson doesn't exist.</p>;
  const i = MIDDLEGAME_LESSONS.indexOf(lesson);
  const next = MIDDLEGAME_LESSONS[i + 1];
  return (
    <section className="lesson">
      <LessonText title={lesson.title} kicker={`${lesson.opening} · lesson ${i + 1} of ${MIDDLEGAME_LESSONS.length}`} text={lesson.text} />
      <div className="practice-board lesson-board">
        <GameBoard id="lesson-preview" fen={lessonFen(lesson)} orientation={lesson.view === "w" ? "white" : "black"}
          marks={lesson.marks} arrows={lesson.arrows.map(([from, to]) => ({ from, to, color: ARROW }))} />
      </div>
      <h3 className="section-title">Play it out from here</h3>
      <div className="practice-actions">
        {(["w", "b"] as const).map((s) => (
          <button key={s} className={s === lesson.view ? "primary" : ""} onClick={() => navigate(`middlegame/play/${lesson.id}/${s}`)}>As {sideName(s)}</button>
        ))}
      </div>
      {next && <button className="link" onClick={() => navigate(`middlegame/lesson/${next.id}`)}>Next: {next.title} →</button>}
    </section>
  );
}

/** Levels from the engine's own `uci` output, once it has started. */
function useLevels(): Level[] | null {
  const [levels, setLevels] = useState<Level[] | null>(null);
  useEffect(() => {
    const e = getEngine();
    void e.ready.then(() => setLevels(buildLevels(e.spinOptions)));
  }, []);
  return levels;
}

/** Play a middlegame lesson's position against Stockfish at a chosen level. */
export function PlayOutScreen({ id, side }: { id: string; side: "w" | "b" }) {
  const lesson = MIDDLEGAME_LESSONS.find((l) => l.id === id);
  if (!lesson) return <p className="panel narrow">That lesson doesn't exist.</p>;
  return (
    <LevelPlay playKey={`${lesson.id}:${side}`} fen={lessonFen(lesson)} side={side}
      head={<span><strong>{lesson.title}</strong> <span className="muted small">· you play {sideName(side)}</span></span>}
      back={{ label: "Lesson", go: () => navigate(`middlegame/lesson/${lesson.id}`) }}
      task={(name) => <><strong>{sideName(side)} to play it out</strong><p className="small">Use the plan from the lesson. Stockfish: {name}.</p></>} />
  );
}

/** The lines of one starter opening, to play on from. */
export function FromOpeningScreen({ courseId }: { courseId: string }) {
  const course = COURSES.find((c) => c.id === courseId);
  if (!course) return <p className="panel narrow">That opening isn't in the starter set.</p>;
  return (
    <section className="lessons-hub">
      <h2 className="screen-title">{course.title}: play on</h2>
      <p className="muted">Pick a line. The board starts where the line ends, and you play {sideName(course.side)} against Stockfish.</p>
      <ol className="lesson-list">
        {course.lines.map((l, i) => (
          <li key={i}>
            <button className="lesson-row" onClick={() => navigate(`middlegame/from/${course.id}/${i}`)}>
              <span className="lesson-no" aria-hidden="true">{i + 1}</span>
              <span className="menu-text">
                <strong>{l.name.split(": ").slice(1).join(": ") || l.name}</strong>
                <span className="muted small">{moveLabels(lineMoves(l.moves)).join(" ")}</span>
              </span>
              <span className="chev"><Icon name="arrow" /></span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Play on from the end of a starter line, at a chosen level. */
export function PlayFromScreen({ courseId, i }: { courseId: string; i: number }) {
  const course = COURSES.find((c) => c.id === courseId);
  const line = course?.lines[i];
  if (!course || !line) return <p className="panel narrow">That line doesn't exist.</p>;
  const steps = lineMoves(line.moves);
  const next = course.lines[i + 1] ? { label: "Next line", go: () => navigate(`middlegame/from/${course.id}/${i + 1}`, true) } : undefined;
  return (
    <LevelPlay playKey={`${course.id}:${i}`} fen={steps[steps.length - 1].fenAfter} side={course.side}
      head={<span><strong>{line.name}</strong> <span className="muted small">· you play {sideName(course.side)}</span></span>}
      back={{ label: "Lines", go: () => navigate(`middlegame/from/${course.id}`) }} next={next}
      task={(name) => <><strong>Play on as {sideName(course.side)}</strong><p className="small">{line.idea} Stockfish: {name}.</p></>} />
  );
}

/** A free game from a position against Stockfish, with the level picker above the board. */
function LevelPlay({ playKey, fen, side, head, back, task, next }: {
  playKey: string; fen: string; side: "w" | "b"; head: ReactNode; back: { label: string; go: () => void };
  task: (levelName: string) => ReactNode; next?: { label: string; go: () => void };
}) {
  const levels = useLevels();
  const saved = useLiveQuery(async () => ((await db.kv.get(LEVEL_KEY))?.value as string | undefined) ?? "skill6", []);
  if (!levels || saved === undefined) return <div className="center muted"><span className="spinner" /></div>;
  const level = levels.find((l) => l.id === saved) ?? levels[Math.min(2, levels.length - 1)];
  return (
    <section className="lesson">
      <div className="row-between lesson-head">
        {head}
        <button className="link" onClick={back.go}>{back.label}</button>
      </div>
      <div className="level-pick" role="radiogroup" aria-label="Stockfish level">
        <div className="chips wrap">
          {levels.map((l) => (
            <button key={l.id} role="radio" aria-checked={l.id === level.id} className={`chip ${l.id === level.id ? "on" : ""}`}
              onClick={() => void db.kv.put({ key: LEVEL_KEY, value: l.id })}>{l.name}</button>
          ))}
        </div>
        <span className="muted small">{level.note}. Changing it applies from the next move.</span>
      </div>
      <EnginePlay key={playKey} fen={fen} me={side} search={level.search} task={task(level.name)} />
      {next && <button className="link" onClick={next.go}>{next.label} →</button>}
    </section>
  );
}
