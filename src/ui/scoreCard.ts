import { getStage } from '../core/stages';
import type { RunSummary } from '../core/types';
import type { CardTexts } from '../host/messages';
import { setAlpha } from '../render/background/canvas';
import { createScene } from '../render/background/scenes';
import type { SceneFrame } from '../render/background/types';
import { formatNumber } from './format';

/** The picture is 1080 x 1080 px: a square fits in every app. */
const SIDE = 540;
const SCALE = 2;
const JPEG_QUALITY = 0.92;
/** Enough steps for the slow parts of a scene to come in. */
const SCENE_STEPS = 60;

const TITLE_FONT = "'Bruno Ace SC'";
const TEXT_FONT = "'Outfit Variable', system-ui, sans-serif";

type Card = Pick<RunSummary, 'score' | 'stageIndex' | 'maxStreak'>;

/** A picture of one result, with no name in it. `null` when it fails. */
export async function createScoreCard(
  card: Card,
  texts: CardTexts
): Promise<Blob | null> {
  try {
    await Promise.all([
      document.fonts.load(`40px ${TITLE_FONT}`),
      document.fonts.load(`700 40px ${TEXT_FONT}`),
    ]);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE * SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(SCALE, SCALE);
    drawScoreCard(ctx, card, texts);
    return await new Promise(resolve =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
  } catch {
    return null;
  }
}

export function drawScoreCard(
  ctx: CanvasRenderingContext2D,
  { score, stageIndex, maxStreak }: Card,
  texts: CardTexts
): void {
  const { index, name, palette } = getStage(stageIndex);
  drawBackground(ctx, index);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const middle = SIDE / 2;

  drawText(ctx, 'CIRCLES', middle, 84, 460, `54px ${TITLE_FONT}`, '#ffffff', {
    glow: palette.accent,
  });
  const small = `600 24px ${TEXT_FONT}`;
  drawText(ctx, texts.score, middle, 180, 460, small, palette.accent);
  const number = formatNumber(score);
  drawText(ctx, number, middle, 300, 470, `124px ${TITLE_FONT}`, '#ffffff', {
    glow: palette.accent,
  });

  const facts = [
    { label: texts.level, value: String(index + 1), detail: name },
    { label: texts.streak, value: formatNumber(maxStreak), detail: '' },
  ];
  facts.forEach(({ label, value, detail }, place) => {
    const width = 224;
    const left = middle + (place === 0 ? -width - 10 : 10);
    const x = left + width / 2;
    ctx.fillStyle = 'rgba(8, 14, 34, 0.72)';
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(left, 364, width, 132, 22);
    ctx.fill();
    ctx.stroke();
    const label20 = `600 20px ${TEXT_FONT}`;
    drawText(ctx, label, x, 396, width - 24, label20, '#d5dcf5');
    const big = `800 46px ${TEXT_FONT}`;
    drawText(ctx, value, x, detail ? 444 : 456, width - 24, big, '#ffffff');
    if (detail) {
      drawText(ctx, detail, x, 478, width - 24, label20, palette.accent);
    }
  });
}

function drawBackground(ctx: CanvasRenderingContext2D, stage: number): void {
  const { palette } = getStage(stage);
  const gradient = ctx.createLinearGradient(0, 0, 0, SIDE);
  gradient.addColorStop(0, palette.bgTop);
  gradient.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SIDE, SIDE);

  const frame: SceneFrame = {
    width: SIDE,
    height: SIDE,
    minSide: SIDE,
    time: 0,
    dt: 0.05,
    speed: 1,
    energy: 0.5,
    crowd: 1,
    alpha: 1,
    reducedMotion: false,
  };
  const scene = createScene(stage);
  scene.resize(SIDE, SIDE);
  for (let step = 0; step < SCENE_STEPS; step += 1) {
    frame.time += frame.dt;
    scene.update(frame);
  }
  ctx.save();
  scene.draw(ctx, frame);
  ctx.restore();

  ctx.save();
  // Dark behind the texts, so that each scene leaves enough contrast.
  const shade = ctx.createLinearGradient(0, 0, 0, SIDE);
  shade.addColorStop(0, 'rgba(5, 9, 24, 0.55)');
  shade.addColorStop(0.45, 'rgba(5, 9, 24, 0.62)');
  shade.addColorStop(1, 'rgba(5, 9, 24, 0.3)');
  setAlpha(ctx, 1);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.restore();
}

/** One line. A text that is too wide gets smaller. */
function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: string,
  color: string,
  { glow }: { glow?: string } = {}
): void {
  ctx.save();
  ctx.font = font;
  const width = ctx.measureText(text).width;
  const scale = width > maxWidth ? maxWidth / width : 1;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 36;
    ctx.fillText(text, 0, 0);
    ctx.shadowBlur = 12;
  }
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
