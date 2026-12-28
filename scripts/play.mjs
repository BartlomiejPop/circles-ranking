/** What the browser tests share. */

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export const launchOptions = engine =>
  engine === 'firefox' && process.env.FIREFOX === 'system'
    ? { channel: 'moz-firefox' }
    : {};

/** A dev server on a free port. */
export async function startServer(createServer) {
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  return { server, url: server.resolvedUrls.local[0] };
}

/**
 * Hits targets with the mouse until the count is reached or the run ends.
 * `frame` is the page or the frame with the game, at the top left of the page.
 */
export async function hitTargets(page, frame, count) {
  for (let hits = 0; hits < count; hits += 1) {
    const target = await frame.evaluate(() => {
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
