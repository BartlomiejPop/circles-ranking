# Circles

A fast reaction game for the browser. Hit the circle before its time runs out.
The longer you play, the less time you get.

## How to play

- Click (or tap) the circle. The clock starts with your first hit.
- Each circle has a time limit. It starts at 1 second and loses 10 ms for each
  second that you play.
- A hit gives points and a new circle with the full time limit.
- When the time runs out, the run ends.

### More points

| Feature    | What it does                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Grades     | A fast hit is **Perfect** and gives 2 points. A hit with almost no time left is a **Clutch**: +1. |
| Multiplier | Each hit in a row grows your streak: x2 at 8, x3 at 20, x4 at 40, x5 at 70.                       |
| Misclick   | A click that hits nothing sets the streak back to 0.                                              |
| Fever      | Hits fill the fever meter. A full meter gives double points for 6 seconds.                        |
| Stages     | The score moves you through 12 stages. Each stage has new colours, a new scene and more music.    |

### Bonus circles

They appear for a short time. You do not have to hit them.

| Circle | Effect                                        |
| ------ | --------------------------------------------- |
| Time   | +100 ms on the time limit (up to 1.2 seconds) |
| Gold   | 5 points, times your multiplier               |
| Freeze | The clock stops for 3 seconds                 |
| Shield | Saves you one time when the time runs out     |

### Progress between runs

The game keeps your best score, your XP and rank, and your achievements in the
browser (`localStorage`). There is no account and no server. A run that you quit
or restart from the pause menu counts too.

### Music

The music is fast trance, made in code. It starts at 140 BPM and reaches 162 BPM
in stage 12. Each stage adds or changes a layer: claps, chords, a melody, an
arpeggio, an echo. The menu plays a soft and slower version of the same beat.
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
```

A push to `main` runs the tests, builds the game and puts `dist/` on the
`gh-pages` branch (`.github/workflows/deploy.yml`).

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
    stages.ts      The 12 stages and their colours.
  render/        The canvas: circles, particles, effects, background scenes.
  audio/         Sound effects and music, made in code (no audio files).
  ui/            The DOM on top of the canvas: menu, HUD, pause, results.
  meta/          Saved progress: best score, XP and rank, achievements.
  sim/           Simulated players. A test that keeps the game balanced.
```

Each folder has a `types.ts` with its contract. A module talks to the others
only through these contracts:

- The core changes one `GameState` object and sends `GameEvent`s.
- The renderer, the audio engine and the UI read the state once a frame and
  react to the events. They never change the game.
- `app.ts` passes input to the core and passes results to the meta module.

To change how the game plays (time limit, points, chances, sizes), edit
`src/core/config.ts`. The scores of the stages are in `src/core/stages.ts`. Then
check the balance: this command plays 600 runs for each of four kinds of player
and prints a table.

```bash
SIM_REPORT=1 npx vitest run src/sim --reporter=default
```

## Version 3

Version 3 is a new game, written from zero. The ranking, the login and Firebase
of version 2 are gone, and so are its audio files and images. The old code is in
the history of the `main` branch.
