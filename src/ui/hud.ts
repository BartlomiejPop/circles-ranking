import { CONFIG } from '../core/config';
import { getStage, LAST_STAGE_INDEX } from '../core/stages';
import type { GameState, Insets } from '../core/types';
import { button, createBar, el, onChange, pressWord } from './dom';
import { formatSeconds } from './format';
import { icon } from './icons';
import { pop } from './motion';

/** Under this part of the time limit, the time bar warns. */
const LOW_TIME = 0.35;
/** Used when there is no layout to measure. */
const FALLBACK_INSETS = { top: 104, bottom: 56 };
const INSET_GAP_PX = 8;

interface HudOptions {
  onPause(): void;
  onToggleMute(): void;
}

export interface Hud {
  element: HTMLElement;
  update(state: GameState): void;
  setMuted(muted: boolean): void;
  insets(): Insets;
}

/** A name with more letters gets a smaller size on a phone. */
const LONG_NAME = 13;

export function createHud(banners: HTMLElement, options: HudOptions): Hud {
  const press = pressWord();

  // Time
  const time = createBar('c-time');
  const limitText = el('span', 'c-limit__value');
  const shield = el(
    'span',
    { class: 'c-shield', attrs: { role: 'img' } },
    icon('shield')
  );
  const limit = el('div', 'c-limit', icon('snow'), limitText, shield);

  // Score
  const score = el('span', 'c-score__value', '0');
  const best = el('span', 'c-score__best');
  const scoreBlock = el('div', 'c-score', score, best);

  // Stage
  const stageNumber = el('span', 'c-stage__number');
  const stageLeft = el('span', 'c-stage__left');
  const stageName = el('span', 'c-stage__name');
  const stageBar = createBar('c-stage__bar');
  const stage = el(
    'div',
    'c-stage',
    el('span', 'c-stage__row', stageNumber, stageLeft),
    stageName,
    stageBar.element
  );

  // Multiplier and streak
  const badge = el('span', 'c-combo__badge');
  const streak = el('span', 'c-combo__streak');
  const comboBar = createBar('c-combo__bar');
  const combo = el(
    'div',
    'c-combo',
    badge,
    el(
      'span',
      'c-combo__body',
      el(
        'span',
        'c-combo__label',
        el('span', 'c-combo__word', 'Streak '),
        streak
      ),
      comboBar.element
    )
  );

  // Fever
  const feverText = el('span', 'c-fever__time');
  const feverBar = createBar('c-fever__bar');
  const fever = el(
    'div',
    'c-fever',
    el('span', 'c-fever__label', 'Fever ', feverText),
    feverBar.element
  );

  // A focused button would react to the Space key during the game.
  const pressed =
    (action: () => void) =>
    (event: MouseEvent): void => {
      if (event.detail > 0 && event.currentTarget instanceof HTMLElement) {
        event.currentTarget.blur();
      }
      action();
    };
  const mute = button('c-icon-btn', pressed(options.onToggleMute));
  const controls = el(
    'div',
    'c-hud__controls',
    mute,
    button(
      { class: 'c-icon-btn', attrs: { 'aria-label': 'Pause' } },
      pressed(options.onPause),
      icon('pause')
    )
  );

  const hint = el('p', 'c-hint');
  const foot = el('div', 'c-hud__foot', hint);
  const band = el(
    'div',
    'c-hud__band',
    el('div', 'c-hud__row', stage, scoreBlock, controls),
    el('div', 'c-hud__row', combo, limit, fever)
  );
  const element = el('div', 'c-hud', time.element, band, banners, foot);

  // Each setter writes to the DOM only when its value changes.
  const setScore = onChange<number>((value, previous) => {
    score.textContent = String(value);
    score.classList.toggle('is-long', value >= 10_000);
    if (previous !== undefined && value > previous) pop(score, 1.12);
  });
  const setBest = onChange<string>(text => {
    best.textContent = text;
  });
  const setBeatBest = onChange<boolean>(beat => {
    scoreBlock.classList.toggle('is-best', beat);
  });
  const setTimeTone = onChange<string>(tone => {
    time.element.dataset.tone = tone;
    limit.dataset.tone = tone;
  });
  const setLimit = onChange<string>(text => {
    limitText.textContent = text;
  });
  const setShield = onChange<boolean>(held => {
    shield.classList.toggle('is-held', held);
    shield.setAttribute('aria-label', held ? 'Shield ready' : 'No shield');
    if (held) pop(shield, 1.3, 320);
  });
  const setStage = onChange<number>((index, previous) => {
    stageNumber.textContent = `Level ${index + 1}`;
    const { name } = getStage(index);
    stageName.textContent = name;
    stageName.classList.toggle('is-long', name.length > LONG_NAME);
    if (previous !== undefined && index > previous) pop(stage, 1.06, 360);
  });
  const setStageLeft = onChange<string>(text => {
    stageLeft.textContent = text;
  });
  const setMultiplier = onChange<number>((value, previous) => {
    badge.textContent = `x${value}`;
    combo.dataset.level = String(value);
    if (previous !== undefined && value > previous) pop(badge, 1.15, 320);
  });
  const setStreak = onChange<number>(value => {
    streak.textContent = String(value);
  });
  const setFeverActive = onChange<boolean>(active => {
    fever.classList.toggle('is-active', active);
  });
  const setFeverText = onChange<string>(text => {
    feverText.textContent = text;
  });
  const setHint = onChange<string>(text => {
    // The old text stays while the hint fades out.
    if (text) hint.textContent = text;
    hint.classList.toggle('is-shown', text !== '');
  });

  return {
    element,
    update(state) {
      const timePart = state.limitMs > 0 ? state.timeLeftMs / state.limitMs : 0;
      const frozen = state.freezeMs > 0;
      time.set(timePart);
      setTimeTone(frozen ? 'ice' : timePart < LOW_TIME ? 'low' : 'normal');
      setLimit(
        frozen
          ? formatSeconds(state.freezeMs, 1)
          : formatSeconds(state.limitMs, 2)
      );
      setShield(state.shields > 0);

      setScore(state.score);
      setBeatBest(state.beatBest);
      setBest(
        state.beatBest
          ? 'NEW BEST'
          : `BEST ${state.bestScore > 0 ? state.bestScore : '–'}`
      );

      setStage(state.stageIndex);
      stageBar.set(state.stageProgress);
      setStageLeft(
        state.stageIndex >= LAST_STAGE_INDEX
          ? 'Last level'
          : `${getStage(state.stageIndex + 1).minScore - state.score} to go`
      );

      setMultiplier(state.multiplier);
      comboBar.set(state.multiplierProgress);
      setStreak(state.streak);

      const { active, charge, remainingMs } = state.fever;
      setFeverActive(active);
      feverBar.set(active ? remainingMs / CONFIG.fever.durationMs : charge);
      setFeverText(active ? formatSeconds(remainingMs, 1) : '');

      setHint(
        state.phase === 'ready'
          ? `${press} the circle to ${state.elapsedMs > 0 ? 'continue' : 'start'}`
          : ''
      );
    },
    setMuted(muted) {
      mute.setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute');
      mute.replaceChildren(icon(muted ? 'soundOff' : 'soundOn'));
    },
    insets() {
      // offsetHeight ignores transforms, and works while the HUD is invisible.
      const top = band.offsetHeight || FALLBACK_INSETS.top;
      const bottom = foot.offsetHeight || FALLBACK_INSETS.bottom;
      return { top: top + INSET_GAP_PX, right: 0, bottom, left: 0 };
    },
  };
}
