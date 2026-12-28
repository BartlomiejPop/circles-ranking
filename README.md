# Circles

A fast reaction game for the browser. Hit the circle before its time runs out.
The longer you play, the less time you get.

## How to play

- Click (or tap) the circle. The clock starts with your first hit.
- Each circle has a time limit. It starts at 1 second and loses 10 ms for each
  second that you play. It loses 2.5 ms more for each level, up to level 6.
- A hit gives points and a new circle with the full time limit.
- When the time runs out, the run ends.

### More points

| Feature    | What it does                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------- |
| Grades     | A fast hit is **Perfect** and gives 6 points. A hit with almost no time left is a **Clutch**: +3.  |
| Multiplier | Each hit in a row grows your streak: x2 at 8, x3 at 20, x4 at 40, x5 at 70.                        |
| Misclick   | A click that hits nothing sets the streak back to 0.                                               |
| Fever      | Hits fill the fever meter. A full meter gives double points for 6 seconds.                         |
| Levels     | Each 2500 points start a new level. After level 11 it takes more points. The last one is level 19. |

### Levels

Each level has its own animal in the moving background and in the sound of a
hit, and its own circle colour. Inside a level, more animals come after each
quarter.

| Points | Level         | Points | Level            |
| ------ | ------------- | ------ | ---------------- |
| 0      | Bunny Meadow  | 25000  | Star Dragon      |
| 2500   | Alley Cat     | 30000  | Cosmic Whale     |
| 5000   | Autumn Fox    | 35000  | Crystal Mammoth  |
| 7500   | Bamboo Panda  | 40000  | Thunder Griffin  |
| 10000  | Moon Wolf     | 45000  | World Turtle     |
| 12500  | Jungle Tiger  | 50000  | Astral Bear      |
| 15000  | Sun Lion      | 60000  | Void Panther     |
| 17500  | Aurora Stag   | 75000  | Galaxy Kraken    |
| 20000  | Spirit Fox    | 100000 | Infinity Phoenix |
| 22500  | Storm Unicorn |        |                  |

### Bonus circles

They appear for a short time. You do not have to hit them. Time circles come
more often while the time limit is below 800 ms, and less often above 1200 ms.

| Circle | Effect                                        |
| ------ | --------------------------------------------- |
| Time   | +100 ms on the time limit (up to 1.5 seconds) |
| Gold   | 15 points, times your multiplier              |
| Freeze | The clock stops for 3 seconds                 |
| Shield | Saves you one time when the time runs out     |

### Progress between runs

The game keeps your best score, your XP and rank, and your achievements in the
browser (`localStorage`). There is no account and no server. (A host page can
add a ranking: see [Messages with a host page](#messages-with-a-host-page).) A
run that you quit or restart from the pause menu counts too. New achievements
show on the result screen, not during the run.

There are 25 achievements, for the score, the streak and the level. Five are for
new players. Most of the others need a very good run.

### Fair play

A run that looks like cheating goes on, but it does not count: no best score, no
XP. The result screen says why. All checks run in the browser. No data leaves
it, except to a [host page](#messages-with-a-host-page).

- Presses that code makes in the console do nothing.
- The game ignores later changes to the clock and the random numbers.
- A changed save loses its progress and keeps its settings.
- A run does not count when 30 hits in a row are too fast, too regular or too
  exact for a person, when the clock ran too slowly, or when a program controls
  the browser.
- The first hit after a pause gives no points.

This makes cheating harder, not impossible: the code runs on the computer of the
player. A shared ranking needs a server that checks each run. The limits are in
`src/fairplay/runJudge.ts`.

### Music

The music is fast trance, made in code. It starts at 140 BPM and reaches 170 BPM
in the last level. Each level adds or changes a layer: claps, chords, a melody,
an arpeggio, an echo. The menu plays a soft and slower version of the same beat.
The patterns are in `src/audio/arrangement.ts`.

### Keys

| Key            | Action                   |
| -------------- | ------------------------ |
| Space or Enter | Play, resume, play again |
| Escape or P    | Pause and resume         |
| M              | Sound on and off         |

## Development

You need Node.js 24.

```bash
npm install
npm run dev        # the game on http://localhost:5173
npm test           # unit tests and smoke tests
npm run typecheck  # TypeScript, no output files
npm run build      # type-check, then the production build in dist/
npm run format     # Prettier

npm run build:replay   # the replay for a server, in dist-replay/
npm run test:browsers  # real runs in three browser engines
npm run test:host      # the game in the frame of a host, in the same engines
```

Both browser tests need the browsers of Playwright (`npx playwright install`).
`FIREFOX=system` takes the installed Firefox.

A push to `main` runs the tests, builds the game and puts `dist/` on the
`gh-pages` branch (`.github/workflows/deploy.yml`).

To see one level without a run, start the dev server and open
`http://localhost:5173/dev/level.html?stage=4&live=1` (stage 0 to 18).

## Code

The game has no framework. It is TypeScript, a 2D canvas, the Web Audio API and
plain CSS.

```
src/
  main.ts        Starts the app.
  app.ts         Joins the modules. The only file that knows all of them.
  core/          The rules. No DOM, no canvas, no sound. Fully tested.
    types.ts       State, events and the Game interface.
    config.ts      Every tuning number of the game.
    stages.ts      The 19 levels ("stages" in the code) and their colours.
  render/        The canvas: circles, particles, effects.
    background/    The moving scenes, one file for each level.
  audio/         Sound effects and music, made in code (no audio files).
  ui/            The DOM on top of the canvas: menu, HUD, pause, results.
  meta/          Saved progress: best score, XP and rank, achievements.
  fairplay/      Finds runs that a person did not play.
  host/          Messages with a page that shows the game in a frame.
  replay/        The input log of a run, and the replay for a server.
  sim/           Simulated players. A test that keeps the game balanced.
```

Each folder has a `types.ts` with its contract. A module talks to the others
only through these contracts:

- The core changes one `GameState` object and sends `GameEvent`s.
- The renderer, the audio engine and the UI read the state once a frame and
  react to the events. They never change the game.
- `app.ts` passes input to the core and passes results to the meta module.

To change how the game plays (time limit, points, chances, sizes), edit
`src/core/config.ts`. The names and colours of the levels are in
`src/core/stages.ts`. Then check the balance: this command plays 600 runs for
each of four kinds of player and prints a table.

```bash
SIM_REPORT=1 npx vitest run src/sim --reporter=default
```

## Checkable runs

A server can play a run again and get exactly the same result, so it does not
have to trust a score from a browser.

- Each run has its own seed. It decides all circles of the run.
- `src/replay/runDriver.ts` gives all input to the game and writes it to a log:
  the playfield, each step of the clock, each press, each pause. It rounds times
  to 0.1 ms and positions to 1/8 px, so the game and the log have the same
  numbers. A run of 14 minutes at 60 frames a second makes about 60 KB.
- `replayRun(seed, log)` in `src/replay/replay.ts` gives the numbers of the run
  and the answer of the fair-play check. It refuses a log that breaks the rules.
  It has no DOM: `npm run build:replay` makes one file for Node.js.
- The log stays in the memory of the page. Only a host page can get it: see
  below.

A replay needs the same rules. After a change of a number in `config.ts` or of
the start of a level, raise `RULES_VERSION` in `src/core/rules.ts` and add the
new numbers to `rules.history.json`. After a change of the code of the rules,
raise it too. The tests replay stored runs, and fail when a run gives other
numbers. Store new ones with these commands:

```bash
SAVE_RUNS=1 npx vitest run src/replay/knownRuns.test.ts
npm run test:browsers -- --save
```

## Messages with a host page

A page can show the game in a frame, give it runs and check them, for example
for a ranking. The page must have the same origin as the game. A page of another
origin gets no messages, and the game plays there as on its own page.

The messages go with `postMessage`. Each one has `circles: 1`, the version of
this contract. The types are in `src/host/messages.ts`.

| From | `type`        | Fields                                                             | When                                      |
| ---- | ------------- | ------------------------------------------------------------------ | ----------------------------------------- |
| Game | `ready`       | `rulesVersion`                                                     | The game is loaded.                       |
| Game | `runRequest`  | `requestId`                                                        | The player pressed Play.                  |
| Host | `run`         | `requestId`, `runId`, `seed`                                       | The answer.                               |
| Host | `noRun`       | `requestId`                                                        | The answer when there is no ranking now.  |
| Game | `runFinished` | `runId`, `rulesVersion`, `log`                                     | The run ended, or the player left it.     |
| Host | `runResult`   | `runId`, `accepted: true`, `score`, `place`                        | The score that the host checked.          |
| Host | `runResult`   | `runId`, `accepted: false`, `reason`                               | The run is not in the ranking.            |
| Host | `host`        | `name`, `hasRanking`, `drawsRanking`, `note`, `cardTexts`, `login` | After `ready`, and after each change.     |
| Game | `hostShown`   |                                                                    | The answer: the way back now shows.       |
| Game | `leave`       |                                                                    | The player pressed "Return to …".         |
| Game | `openRanking` |                                                                    | The player pressed "Ranking".             |
| Game | `login`       |                                                                    | The player pressed the login button.      |
| Game | `rankingArea` | `area`                                                             | The result screen opens, changes, closes. |
| Game | `share`       | `score`, `level`, `levelName`, `streak`, `picture`                 | The player pressed "Share".               |

- After `host`, the game shows the `name` of the site (at most 30 characters)
  above its title, and "Return to …" in the menu, the pause and the result. With
  `hasRanking`, the menu and the result also have a "Ranking" button. Without
  `host`, the game shows none of them.
- `note` is a text of at most 200 characters for the menu, for example what the
  score means on the site. It is optional, as `drawsRanking`.
- `cardTexts` has the words `score`, `level` and `streak` of the score picture,
  each at most 30 characters. With it, the result screen has "Share". The game
  then sends `share` with the result of the run and a JPEG (`picture`, or
  `null`), and the page shares it. Without it, there is no "Share".
- `login` is for a player without a login on the site, or `null`. It has a
  `note` (at most 200 characters) and the text of the `button` (at most 30). The
  menu and the result screen show both.
- A game without a page around it can have the same offer. The site adds this
  tag to its copy of `index.html`. The button opens the address, which must be
  on the same site:
  `<meta name="circles-login" content="/login" data-note="…" data-button="Log in">`
- With `drawsRanking: true`, the page draws its ranking on the result screen
  itself. The game shows a short result and leaves room: `rankingArea` gives the
  `left`, `top`, `width` and `height` in CSS pixels of the frame, or `null` when
  the screen closes. Draw over the frame, so that the game never gets the names
  of the players. Take no press in the first 0.7 seconds: a late one can come
  from the run.
- Give the player another way back until `hostShown` comes: the game can fail to
  load.
- `leave` comes after the `runFinished` of a run that the player leaves.
- Send `noRun` with the `requestId` when there is no ranking now. The game then
  starts at once with its own seed.
- The built `index.html` names the rules version:
  `<meta name="circles-rules" content="1">`. A site can check it against its
  server.
- `requestId` and `seed` are whole numbers from 0 to 2^32 - 1. Send the
  `requestId` back as it is. A `runId` has 1 to 100 letters, digits, `-` or `_`.
- `place` is a whole number from 1, or `null` for no place. `reason` is a text
  for the player, at most 200 characters.
- Send the answers to the frame, with your own origin as the target. Check
  `event.origin` and `event.source` of each message, as the game does.
- The game waits 2 seconds for a run. Then it starts with its own seed and shows
  no ranking. It does not ask again until the host sends a message.
- The result can come during the result screen. After 15 seconds the game says
  that the ranking did not answer.
- A run that the player quits or restarts comes too, when it has a hit. A
  `runRequest` can come before the `runFinished` of the run before.
- Some runs never come back: the player closed the page, the run had no hit, it
  was too long, or it looked like a program. So let an open run expire.
- The game ignores all other fields. Never send it a login token or the name of
  the player.
- Do not trust the log. Send it to a server, and let the server compare the
  rules version, use its own seed for `replayRun`, take each run once, and
  compare `realMs` with its own clock. A small playfield makes the game easier,
  so refuse a run with a small `smallestSpread`.
- `replayRun` takes `limits` and stops at the first broken one. A long log takes
  some time: `replayInParts` stops after each part, so that the server can
  answer other requests.

`dev/host.html` is a small example.

## Version 3

Version 3 is a new game, written from zero. The ranking, the login and Firebase
of version 2 are gone, and so are its audio files and images. The old code is in
the history of the `main` branch.
