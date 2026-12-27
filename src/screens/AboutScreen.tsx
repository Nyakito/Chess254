/** Credits, licences and honest limits. */
export function AboutScreen() {
  const base = import.meta.env.BASE_URL;
  return (
    <section className="narrow about">
      <div className="panel about-hero">
        <img src={`${base}icons/icon-512.png`} alt="Chess +254 badge" width={160} height={160} />
        <h2>Chess +254</h2>
        <p className="muted">A chess training app. Practice only: no live games, no other players.</p>
        <p><strong>Not affiliated with chess.com.</strong></p>
      </div>
      <div className="panel dedication">
        <h3>Dedication</h3>
        <p>This project is dedicated to the <strong>Chess +254 WhatsApp group</strong>: for every game, every puzzle shared, and every lesson learned together.</p>
      </div>
      <div className="panel">
        <h3>Developer</h3>
        <p>Built by <a href="https://www.chess.com/member/L0ndon-Player" target="_blank" rel="noopener noreferrer"><strong>L0ndon-Player</strong></a> on chess.com.</p>
      </div>
      <div className="panel">
        <h3>How it works</h3>
        <p>There is no server, login, ads or tracking. The only thing sent anywhere is your username, to chess.com, to fetch your public games. Everything else stays on this device.</p>
        <p>Move labels are close to chess.com's but not identical: the thresholds for Brilliant, Great and Tricky are our own starting values. Book moves come from the Lichess openings list, which has a few thousand named lines, so "Book" ends earlier than on chess.com.</p>
      </div>
      <div className="panel">
        <h3>Credits and licences</h3>
        <ul className="credits">
          <li>Chess +254 is free software under the <a href="https://www.gnu.org/licenses/gpl-3.0.html">GNU GPL v3</a>. <a href="https://github.com/Nyakito/Chess254">Source code</a>.</li>
          <li>Engine: <a href="https://stockfishchess.org/">Stockfish</a>, GPL v3, via <a href="https://github.com/nmrugg/stockfish.js">stockfish.js</a>. <a href={`${base}engine/STOCKFISH-COPYING.txt`}>Licence</a> · <a href="https://github.com/official-stockfish/Stockfish">Source</a>.</li>
          <li>Openings: <a href="https://github.com/lichess-org/chess-openings">lichess-org/chess-openings</a>, CC0.</li>
          <li>Pieces: the "cburnett" set by Colin M.L. Burnett, <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces">Wikimedia Commons</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</li>
          <li>Board: <a href="https://github.com/Clariity/react-chessboard">react-chessboard</a> (MIT). Rules: <a href="https://github.com/jhlywa/chess.js">chess.js</a> (BSD-2).</li>
        </ul>
      </div>
    </section>
  );
}
