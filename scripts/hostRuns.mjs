/**
 * Plays the game in the frame of `dev/host.html`, in three browser engines:
 * a host that answers, a silent host, and a host of another origin.
 *
 * `npm run test:host`, or `npm run test:host -- webkit` for some engines.
 * `FIREFOX=system` takes the installed Firefox.
 */
import assert from 'node:assert/strict';
import playwright from 'playwright';
import { createServer } from 'vite';
import { hitTargets, launchOptions, startServer } from './play.mjs';

const chosen = process.argv.slice(2);
const engines = chosen.length ? chosen : ['chromium', 'firefox', 'webkit'];

/** Opens the host and presses Play. Gives the frame of the game. */
async function openHost(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 760 },
  });
  // The game does not count the runs of a program.
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'webdriver', {
      get: () => false,
    })
  );
  await page.goto(url);
  await page.waitForFunction(() => window.frames.length === 1);
  const frame = page.frames()[1];
  await frame.waitForFunction(() => window.__circles);
  await frame.getByRole('button', { name: 'Play' }).focus();
  const pressedAt = Date.now();
  await page.keyboard.press('Space');
  await frame.waitForFunction(
    () => window.__circles.game.state.phase === 'ready'
  );
  return { page, frame, waitedMs: Date.now() - pressedAt };
}

async function playToEnd(page, frame) {
  await hitTargets(page, frame, 12);
  await frame.waitForFunction(
    () => window.__circles.game.state.phase === 'over'
  );
  await frame.locator('.c-over.is-ready').waitFor();
  return frame.evaluate(() => window.__circles.game.state.score);
}

const received = page => page.evaluate(() => window.__host.received);
const typesOf = messages => messages.map(({ type }) => type);

async function testEngine(engine, url, otherUrl) {
  const browser = await playwright[engine].launch(launchOptions(engine));
  try {
    const good = await openHost(browser, `${url}dev/host.html`);
    const score = await playToEnd(good.page, good.frame);
    await good.frame
      .getByText(`Place 1 in the ranking with ${score} points.`)
      .waitFor({ timeout: 5000 });
    assert.deepEqual(typesOf(await received(good.page)), [
      'ready',
      'hostShown',
      'runRequest',
      'runFinished',
    ]);
    for (const name of ['Ranking', 'Return to Example']) {
      await good.frame.getByRole('button', { name }).click();
    }
    await good.page.waitForFunction(() =>
      window.__host.received.some(({ type }) => type === 'leave')
    );
    assert.equal(typesOf(await received(good.page)).at(-2), 'openRanking');
    await good.page.close();

    const lists = await openHost(browser, `${url}dev/host.html?list=1`);
    const listScore = await playToEnd(lists.page, lists.frame);
    const list = lists.page.locator('#list');
    await list.waitFor();
    const { height } = await list.boundingBox();
    assert.ok(height > 300, `the list has ${height} px`);
    await lists.frame.getByRole('button', { name: 'Share' }).click();
    await lists.page.waitForFunction(() =>
      window.__host.received.some(({ type }) => type === 'share')
    );
    const card = await lists.page.evaluate(async () => {
      const { picture, score } = window.__host.received.find(
        ({ type }) => type === 'share'
      );
      const { width, height } = await createImageBitmap(picture);
      return { type: picture.type, width, height, score };
    });
    assert.deepEqual(card, {
      type: 'image/jpeg',
      width: 1080,
      height: 1080,
      score: listScore,
    });
    await lists.frame.getByRole('button', { name: 'Play again' }).click();
    await list.waitFor({ state: 'hidden' });
    await lists.page.close();

    const silent = await openHost(browser, `${url}dev/host.html?silent=1`);
    assert.ok(silent.waitedMs >= 1900 && silent.waitedMs < 4000);
    await playToEnd(silent.page, silent.frame);
    assert.equal(
      await silent.frame.locator('.c-over__ranking').isVisible(),
      false
    );
    assert.deepEqual(typesOf(await received(silent.page)), [
      'ready',
      'runRequest',
    ]);
    await silent.page.close();

    const query = `game=${encodeURIComponent(otherUrl)}`;
    const other = await openHost(browser, `${url}dev/host.html?${query}`);
    assert.ok(other.waitedMs < 1500, `waited ${other.waitedMs} ms`);
    await playToEnd(other.page, other.frame);
    assert.equal(
      await other.frame.locator('.c-over__ranking').isVisible(),
      false
    );
    assert.deepEqual(await received(other.page), []);
    await other.page.close();

    console.log(
      `${engine} ${browser.version()}: host, silent host and other origin work. ` +
        `Start after ${good.waitedMs}, ${silent.waitedMs} and ${other.waitedMs} ms`
    );
  } finally {
    await browser.close();
  }
}

const [first, second] = await Promise.all([
  startServer(createServer),
  startServer(createServer),
]);
let failed = false;
for (const engine of engines) {
  try {
    await testEngine(engine, first.url, second.url);
  } catch (error) {
    failed = true;
    console.error(`${engine}: FAILED\n`, error);
  }
}
await Promise.all([first.server.close(), second.server.close()]);
process.exit(failed ? 1 : 0);
