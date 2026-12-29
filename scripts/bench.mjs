/**
 * Measures the cost of a frame, with no limit on the frame rate. It shows
 * which drawing is heavy. It does not give the frame rate of a real phone.
 *
 * `node scripts/bench.mjs "stage=0&mode=fever" "stage=0&mode=fever&off=meter"`
 *
 * GPU=soft   a graphics chip made of software, where each pixel costs (default)
 * GPU=metal  the graphics chip of this Mac
 * GPU=none   no graphics chip: the browser paints the canvas itself
 * DPR, SIZE and FRAMES set the screen and the length.
 */
import playwright from 'playwright';
import { createServer } from 'vite';
import { startServer } from './play.mjs';

const {
  GPU = 'soft',
  DPR = '2',
  SIZE = '360x800',
  FRAMES = '15',
  URL_BASE,
} = process.env;
const [width, height] = SIZE.split('x').map(Number);

const GPU_FLAGS = {
  soft: [
    '--use-angle=swiftshader',
    '--use-webgpu-adapter=swiftshader',
    '--skia-graphite-backend=dawn-swiftshader',
  ],
  metal: ['--use-angle=metal'],
  none: ['--disable-gpu'],
};

const args = [
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  '--enable-features=SkiaGraphite',
  ...GPU_FLAGS[GPU],
  '--disable-gpu-vsync',
  '--disable-frame-rate-limit',
];

export async function openBench(browser, url, query) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: Number(DPR),
    isMobile: true,
    hasTouch: true,
  });
  page.on('pageerror', error => console.error(String(error)));
  await page.goto(`${url}dev/bench.html?${query}`);
  await page.waitForSelector('html[data-ready]');
  return page;
}

if (process.argv[1]?.endsWith('bench.mjs')) {
  const local = URL_BASE ? null : await startServer(createServer);
  const url = URL_BASE ?? local.url;
  const browser = await playwright.chromium.launch({
    channel: 'chromium',
    args,
  });
  for (const query of process.argv.slice(2)) {
    const page = await openBench(browser, url, query);
    const rounds = await page.evaluate(async frames => {
      const times = [];
      await window.__bench.drain(frames, 1000 / 60);
      for (let i = 0; i < 3; i++) {
        times.push(await window.__bench.drain(frames, 1000 / 60));
      }
      return times.sort((a, b) => a - b);
    }, Number(FRAMES));
    const [best, middle, worst] = rounds.map(ms => ms.toFixed(2));
    console.log(`${query.padEnd(56)} ${middle} ms  (${best} to ${worst})`);
    await page.close();
  }
  await browser.close();
  await local?.server.close();
}
