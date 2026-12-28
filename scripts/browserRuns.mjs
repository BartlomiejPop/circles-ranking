/**
 * Plays real runs in Chromium, Firefox and WebKit, and replays each one in
 * Node with the server bundle. All numbers must be exactly the same.
 *
 * `npm run test:browsers`                  all three engines
 * `npm run test:browsers -- webkit`        only some
 * `npm run test:browsers -- --save`        also keeps the runs for `npm test`
 *
 * `FIREFOX=system` takes the installed Firefox in place of Playwright's.
 */
import { deepStrictEqual } from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import playwright from 'playwright';
import { createServer } from 'vite';
import { replayRun } from '../dist-replay/circles-replay.js';

const FIXTURE = 'src/replay/browserRuns.json';
const args = process.argv.slice(2);
const save = args.includes('--save');
const chosen = args.filter(arg => !arg.startsWith('--'));
const engines = chosen.length ? chosen : ['chromium', 'firefox', 'webkit'];

const launchOptions = engine =>
  engine === 'firefox' && process.env.FIREFOX === 'system'
    ? { channel: 'moz-firefox' }
    : {};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Hits targets with the mouse until the count is reached or the run ends. */
async function hitTargets(page, count) {
  for (let hits = 0; hits < count; hits += 1) {
    const target = await page.evaluate(() => {
      const { state } = window.__circles.game;
      const circle = state.circles.find(({ kind }) => kind === 'target');
      return circle && { x: circle.x, y: circle.y, radius: circle.radius };
    });
    if (!target) return;
    // Not on a whole pixel, and not on the centre.
    const offset = () => (Math.random() - 0.5) * target.radius * 0.9;
    await page.mouse.click(target.x + offset(), target.y + offset());
    await sleep(80 + 150 * Math.random());
  }
}

const phaseOf = page => page.evaluate(() => window.__circles.game.state.phase);

async function pauseAndResume(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => window.__circles.game.state.phase === 'paused'
  );
  await page.setViewportSize({ width: 700, height: 810 });
  await sleep(400);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.waitForFunction(
    () => window.__circles.game.state.phase === 'ready'
  );
}

const readRun = page =>
  page.evaluate(() => {
    const { game, run } = window.__circles;
    return { record: run.record(), summary: game.summary() };
  });

async function playIn(engine, url) {
  const browser = await playwright[engine].launch(launchOptions(engine));
  try {
    const page = await browser.newPage({
      viewport: { width: 1111, height: 777 },
    });
    await page.goto(url);
    await page.waitForFunction(() => window.__circles);
    await page.evaluate(() => document.fonts.ready);
    await page.keyboard.press('Space');

    await hitTargets(page, 25);
    await page.setViewportSize({ width: 903, height: 701 });
    await hitTargets(page, 10);
    if ((await phaseOf(page)) !== 'over') await pauseAndResume(page);
    await hitTargets(page, 25);
    await page.waitForFunction(
      () => window.__circles.game.state.phase === 'over'
    );
    const finished = await readRun(page);

    // The next run on the same page, which the player leaves.
    // The button ignores the first moments, so that a late press does nothing.
    await page.locator('.c-over.is-ready').waitFor();
    await page.getByRole('button', { name: 'Play again' }).click();
    await page.waitForFunction(
      () => window.__circles.game.state.phase === 'ready'
    );
    await hitTargets(page, 8);
    const left = await readRun(page);
    return { version: browser.version(), runs: [finished, left] };
  } finally {
    await browser.close();
  }
}

function check(engine, { record, summary }) {
  const { seed, log } = record;
  const result = replayRun(seed, log);
  if (!result.ok) throw new Error(`${engine}: ${result.problem}`);
  deepStrictEqual(result.summary, summary);
  const { score, hits, durationMs } = summary;
  console.log(
    `${engine}: same result. ${score} points, ${hits} hits, ` +
      `${(durationMs / 1000).toFixed(1)} s, log of ${log.length} letters`
  );
}

const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const [url] = server.resolvedUrls.local;
const saved = {};
let failed = false;

for (const engine of engines) {
  try {
    const { version, runs } = await playIn(engine, url);
    console.log(`${engine} ${version}`);
    for (const run of runs) check(engine, run);
    if (new Set(runs.map(({ record }) => record.seed)).size < runs.length) {
      throw new Error('Two runs have the same seed');
    }
    saved[engine] = runs;
  } catch (error) {
    failed = true;
    console.error(`${engine}: FAILED\n`, error);
  }
}
await server.close();
if (save && !failed) {
  await writeFile(FIXTURE, `${JSON.stringify(saved, null, 2)}\n`);
}
process.exit(failed ? 1 : 0);
