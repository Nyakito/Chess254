#!/usr/bin/env python3
"""
Pick about 50,000 popular puzzles from the Lichess puzzle database (CC0), spread evenly across
ratings and themes, and write them as one small JSON file per 100-point rating band.

Run it on a computer, not in CI, then commit public/puzzles/:

    curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstdcat | python3 scripts/build-puzzles.py

The full download is never stored or committed: the CSV is read from stdin as it streams.
Selection is deterministic (ties broken by puzzle id), so the same input gives the same files.
"""
import csv
import heapq
import json
import math
import os
import sys

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "puzzles")
LOW, HIGH, STEP = 500, 2800, 100  # bands 500..2800; easier and harder puzzles join the end bands
TOTAL = 50_000
BANDS = list(range(LOW, HIGH + STEP, STEP))
PER_BAND = TOTAL // len(BANDS)

# Themes shown in the app. Every band gets an even share of each, then the rest by popularity.
THEMES = [
    "mateIn1", "mateIn2", "mateIn3", "mate", "backRankMate", "smotheredMate", "fork", "pin", "skewer",
    "discoveredAttack", "doubleCheck", "hangingPiece", "trappedPiece", "sacrifice", "deflection",
    "attraction", "clearance", "interference", "intermezzo", "quietMove", "defensiveMove", "xRayAttack",
    "zugzwang", "promotion", "advancedPawn", "kingsideAttack", "queensideAttack", "exposedKing",
    "capturingDefender", "opening", "middlegame", "endgame", "pawnEndgame", "rookEndgame",
    "bishopEndgame", "knightEndgame", "queenEndgame", "short", "long", "veryLong", "crushing",
    "advantage", "equality",
]
THEME_INDEX = {t: i for i, t in enumerate(THEMES)}
PER_THEME = max(1, PER_BAND // 30)
KEEP = PER_THEME * 3  # candidates kept per band and theme, to leave room for overlaps


def band_of(rating: int) -> int:
    return min(HIGH, max(LOW, rating // STEP * STEP))


def main() -> None:
    # Per band: a min-heap of the best candidates overall, and one per theme.
    overall = {b: [] for b in BANDS}
    by_theme = {b: {t: [] for t in THEMES} for b in BANDS}
    rows = kept = 0
    reader = csv.reader(sys.stdin)
    header = next(reader)
    col = {name: i for i, name in enumerate(header)}
    for r in reader:
        rows += 1
        try:
            rating, rd = int(r[col["Rating"]]), int(r[col["RatingDeviation"]])
            pop, plays = int(r[col["Popularity"]]), int(r[col["NbPlays"]])
        except (ValueError, IndexError):
            continue
        # Popular, well-rated and played enough that the rating means something.
        if pop < 85 or plays < 300 or rd > 100:
            continue
        moves = r[col["Moves"]].split()
        if len(moves) < 2 or len(moves) > 12:
            continue
        kept += 1
        themes = [t for t in r[col["Themes"]].split() if t in THEME_INDEX]
        score = (pop + 6 * math.log10(plays), r[col["PuzzleId"]])
        item = (score, r[col["PuzzleId"]], r[col["FEN"]], " ".join(moves), rating, [THEME_INDEX[t] for t in themes])
        b = band_of(rating)
        push(overall[b], item, PER_BAND)
        for t in themes:
            push(by_theme[b][t], item, KEEP)
        if rows % 500_000 == 0:
            print(f"{rows:,} rows read, {kept:,} candidates", file=sys.stderr)

    os.makedirs(OUT, exist_ok=True)
    counts = {}
    total = 0
    for b in BANDS:
        chosen = {}
        # Even share for each theme first, best first.
        for t in THEMES:
            taken = 0
            for item in sorted(by_theme[b][t], reverse=True):
                if taken >= PER_THEME:
                    break
                if item[1] not in chosen:
                    chosen[item[1]] = item
                taken += 1
        # Then the most popular puzzles until the band is full.
        for item in sorted(overall[b], reverse=True):
            if len(chosen) >= PER_BAND:
                break
            chosen.setdefault(item[1], item)
        puzzles = sorted(chosen.values(), key=lambda x: (x[4], x[1]))[:PER_BAND]
        # Compact rows: [id, fen, moves, rating, theme indexes].
        data = [[p[1], p[2], p[3], p[4], p[5]] for p in puzzles]
        with open(os.path.join(OUT, f"r{b}.json"), "w") as f:
            json.dump(data, f, separators=(",", ":"))
        counts[b] = len(data)
        total += len(data)

    sizes = {b: os.path.getsize(os.path.join(OUT, f"r{b}.json")) for b in BANDS}
    meta = {
        "source": "Lichess puzzle database (database.lichess.org), CC0",
        "themes": THEMES,
        "bands": [{"from": b, "count": counts[b], "bytes": sizes[b]} for b in BANDS],
        "step": STEP,
        "total": total,
    }
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, separators=(",", ":"))
    print(f"Read {rows:,} rows; wrote {total:,} puzzles in {len(BANDS)} files, {sum(sizes.values()) / 1e6:.1f} MB.", file=sys.stderr)


def push(heap, item, limit):
    if len(heap) < limit:
        heapq.heappush(heap, item)
    elif item > heap[0]:
        heapq.heapreplace(heap, item)


if __name__ == "__main__":
    main()
