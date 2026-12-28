import type { UiSound } from '../audio/types';
import { getStage, LAST_STAGE_INDEX } from '../core/stages';
import type { RunSummary } from '../core/types';
import type { Suspicion } from '../fairplay/runJudge';
import type {
  CardTexts,
  HostInfo,
  LoginOffer,
  RankingArea,
  SharedResult,
} from '../host/messages';
import { glyph } from './achievementsPanel';
import { button, el, srText } from './dom';
import { encouragement } from './encouragement';
import {
  formatDuration,
  formatNumber,
  formatPercent,
  formatSeconds,
  plural,
} from './format';
import { createHostButtons } from './hostButtons';
import { icon } from './icons';
import { createLoginOffer } from './loginOffer';
import { mobileHint } from './mobileHint';
import { pop, tween } from './motion';
import { createScoreCard } from './scoreCard';
import type { GameOverData, RankingStatus } from './types';
import {
  createRankCard,
  createStageTrack,
  createStatGrid,
  type Stat,
} from './widgets';

/** A late press from the game must not start a new run. */
const GUARD_MS = 600;
const TICK_GAP_MS = 55;
const RANK_MS = 1200;

const NOT_COUNTED: Record<Suspicion, string> = {
  automation: 'A program controls this browser.',
  speed: 'The hits were faster than a person can be.',
  precision: 'The hits were too exact for a person.',
  clock: 'The game ran much slower than real time.',
  score: 'The score does not match the hits.',
};

interface GameOverOptions {
  onPlayAgain(): void;
  onMenu(): void;
  onOpenRanking(): void;
  onLeave(): void;
  onLogin(): void;
  onSound(sound: UiSound): void;
  onRankingArea(area: RankingArea | null): void;
  onShare(result: SharedResult): void;
}

export interface GameOver {
  element: HTMLElement;
  show(data: GameOverData): void;
  showRanking(status: RankingStatus | null): void;
  setHost(info: HostInfo): void;
  setLogin(offer: LoginOffer | null): void;
  /** Stops the animations and the timer. */
  hide(): void;
  /** The primary action. Does nothing during the guard time. */
  playAgain(): void;
}

export function createGameOver(options: GameOverOptions): GameOver {
  let ready = false;
  let guardTimer = 0;
  let stopTween = (): void => {};

  const whenReady = (action: () => void) => (): void => {
    if (ready) action();
  };
  const playAgain = whenReady(options.onPlayAgain);

  const hostButtons = createHostButtons({
    onOpenRanking: whenReady(options.onOpenRanking),
    onLeave: whenReady(options.onLeave),
  });
  const loginOffer = createLoginOffer(whenReady(options.onLogin));
  let cardTexts: CardTexts | null = null;
  let shown: GameOverData | null = null;
  let isSharing = false;

  /** The drawing takes a moment, and a second press must not open two. */
  async function share(): Promise<void> {
    if (!cardTexts || !shown || isSharing) return;
    const data = shown;
    const { summary, stage } = data;
    isSharing = true;
    options.onSound('open');
    const picture = await createScoreCard(summary, cardTexts);
    isSharing = false;
    // The player went on to the next run.
    if (data !== shown) return;
    options.onShare({
      score: summary.score,
      level: stage.index + 1,
      levelName: stage.name,
      streak: summary.maxStreak,
      picture,
    });
  }
  const shareButton = button(
    'c-btn',
    whenReady(() => void share()),
    'Share'
  );
  shareButton.hidden = true;

  const hostActions = el(
    'div',
    { class: 'c-over__host', attrs: { hidden: '' } },
    hostButtons.ranking,
    shareButton,
    hostButtons.leave
  );
  const actions = el(
    'div',
    'c-over__actions',
    button('c-btn c-btn--primary', playAgain, 'Play again'),
    button('c-btn', whenReady(options.onMenu), 'Menu'),
    hostActions
  );
  const ranking = el('p', {
    class: 'c-over__ranking',
    attrs: { role: 'status', hidden: '' },
  });
  /** Empty: the page around the game draws its ranking over it. */
  const listArea = el('div', {
    class: 'c-over__list',
    attrs: { 'aria-hidden': 'true' },
  });
  const layout = el('div', 'c-screen__inner c-over__layout', actions);
  const element = el(
    'section',
    {
      class: 'c-screen c-over',
      attrs: { 'aria-label': 'Game over', tabindex: '-1' },
    },
    layout
  );

  let isShown = false;
  let sentArea = '';

  /** Tells the page each change of the area once. */
  function sendArea(): void {
    let area: RankingArea | null = null;
    if (isShown && element.classList.contains('has-list')) {
      const { left, top, width, height } = listArea.getBoundingClientRect();
      area = { left, top, width, height };
    }
    const text = JSON.stringify(area);
    if (text === (sentArea || 'null')) return;
    sentArea = text;
    options.onRankingArea(area);
  }
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(sendArea);
    observer.observe(listArea);
    observer.observe(element);
  }

  function hide(): void {
    isShown = false;
    shown = null;
    sendArea();
    window.clearTimeout(guardTimer);
    stopTween();
    stopTween = () => {};
  }

  return {
    element,
    hide,
    playAgain,
    setLogin: loginOffer.set,
    setHost(info) {
      hostActions.hidden = false;
      hostButtons.set(info);
      loginOffer.set(info.login);
      cardTexts = info.cardTexts;
      shareButton.hidden = cardTexts === null;
      element.classList.toggle('has-list', info.drawsRanking);
      if (info.drawsRanking) hostButtons.ranking.hidden = true;
      sendArea();
    },
    showRanking(status) {
      ranking.hidden = status === null;
      ranking.textContent = status === null ? '' : rankingText(status);
    },
    show(data) {
      hide();
      ready = false;
      element.classList.remove('is-ready');
      guardTimer = window.setTimeout(() => {
        ready = true;
        element.classList.add('is-ready');
      }, GUARD_MS);

      const score = createScore(data, ranking);
      score.element.append(loginOffer.element, ...mobileHint());
      const rank = createRankResult(data, options.onSound);
      const side = el('div', 'c-over__side', rank.element);
      if (data.newAchievements.length > 0) side.append(achievements(data));
      side.append(
        el('section', 'c-card', createStatGrid(runStats(data.summary)))
      );
      layout.replaceChildren(score.element, side, listArea, actions);
      isShown = true;
      shown = data;
      sendArea();

      let lastTick = -Infinity;
      stopTween = tween(
        element,
        Math.min(300 + data.summary.score * 6, 1100),
        progress => {
          const now = performance.now();
          const changed = score.set(Math.round(data.summary.score * progress));
          if (changed && progress < 1 && now - lastTick >= TICK_GAP_MS) {
            lastTick = now;
            options.onSound('tick');
          }
        },
        () => {
          score.finish();
          if (data.newAchievements.length > 0) options.onSound('achievement');
          stopTween = tween(element, RANK_MS, rank.set, rank.finish);
        }
      );
    },
  };
}

function createScore(data: GameOverData, ranking: HTMLElement) {
  const { summary, isNewBest, bestScore, stage, suspicion } = data;
  const value = el(
    'span',
    { class: 'c-over__score', attrs: { 'aria-hidden': 'true' } },
    '0'
  );
  let verdict = el('p', 'c-over__verdict', missedBy(summary.score, bestScore));
  if (suspicion) {
    verdict = el('p', 'c-over__verdict', 'This run does not count.');
  } else if (isNewBest) {
    verdict = el('p', 'c-over__new-best', icon('crown'), 'NEW BEST!');
  }

  const nextStage =
    stage.index >= LAST_STAGE_INDEX
      ? 'You reached the last level.'
      : `${plural(Math.max(getStage(stage.index + 1).minScore - summary.score, 1), 'point')} more for ${getStage(stage.index + 1).name}.`;

  const element = el(
    'header',
    'c-over__hero',
    el('h2', 'c-over__title', 'Game over'),
    value,
    srText(plural(summary.score, 'point')),
    verdict,
    ranking,
    el(
      'div',
      'c-over__stage',
      el('strong', '', `Level ${stage.index + 1}: ${stage.name}`),
      createStageTrack(stage.index),
      el('span', 'c-over__next', nextStage)
    ),
    el(
      'p',
      'c-over__cheer',
      suspicion ? NOT_COUNTED[suspicion] : encouragement(data)
    )
  );

  // Takes the place of the cards when the page draws its ranking.
  const news = data.newAchievements.length;
  const brief = [
    `Level ${stage.index + 1}`,
    `Best streak ${formatNumber(summary.maxStreak)}`,
    `+${formatNumber(data.xpGained)} XP`,
  ];
  if (data.rankAfter.level > data.rankBefore.level) brief.push('Rank up!');
  if (news > 0) brief.push(plural(news, 'new achievement'));
  element.append(
    el(
      'p',
      'c-over__brief',
      suspicion ? NOT_COUNTED[suspicion] : brief.join(' · ')
    )
  );

  let shown = 0;
  return {
    element,
    /** Returns true when the number that shows has changed. */
    set(score: number): boolean {
      if (score === shown) return false;
      shown = score;
      value.textContent = formatNumber(score);
      return true;
    },
    finish(): void {
      element.classList.add('is-counted');
      pop(value, 1.15, 300);
    },
  };
}

function rankingText(status: RankingStatus): string {
  if (status === 'checking') return 'Checking your score for the ranking…';
  if (status === 'silent') return 'The ranking did not answer.';
  if (!status.accepted) return `Not in the ranking: ${status.reason}`;
  const points = plural(status.score, 'point');
  return status.place === null
    ? `The ranking checked your ${points}.`
    : `Place ${formatNumber(status.place)} in the ranking with ${points}.`;
}

function missedBy(score: number, best: number): string {
  const missing = best - score;
  if (missing <= 0) {
    return `You matched your best score of ${formatNumber(best)}.`;
  }
  const points = plural(missing, 'point');
  return missing <= best * 0.2
    ? `Best ${formatNumber(best)}. You were only ${points} away.`
    : `Best ${formatNumber(best)}. ${points} to go.`;
}

function createRankResult(
  data: GameOverData,
  onSound: (sound: UiSound) => void
) {
  const { rankBefore, rankAfter } = data;
  const card = createRankCard();
  card.set(rankBefore);
  const rankUp = el('span', {
    class: 'c-over__rank-up',
    attrs: { role: 'status' },
  });
  const element = el(
    'section',
    'c-card c-over__rank',
    el(
      'div',
      'c-over__xp',
      el('strong', '', `+${formatNumber(data.xpGained)} XP`),
      rankUp
    ),
    card.element
  );

  // Level plus progress is one number that only grows, over any level count.
  const from = rankBefore.level + rankBefore.progress;
  const to = rankAfter.level + rankAfter.progress;
  let levelUpShown = false;

  return {
    element,
    set(progress: number): void {
      const value = from + (to - from) * progress;
      const level = Math.min(Math.floor(value), rankAfter.level);
      card.setLevel(level, value - level);
      if (level > rankBefore.level && !levelUpShown) {
        levelUpShown = true;
        rankUp.textContent = 'RANK UP!';
        element.classList.add('is-rank-up');
        onSound('rankUp');
      }
    },
    finish: (): void => card.set(rankAfter),
  };
}

function achievements(data: GameOverData): HTMLElement {
  const all = data.newAchievements;
  const list = el(
    'ul',
    'c-over__achievements',
    ...all.map(item =>
      el(
        'li',
        'c-over__achievement',
        glyph(item),
        el('span', 'c-over__achievement-title', item.title),
        el('span', 'c-ach__xp', `+${formatNumber(item.xp)} XP`)
      )
    )
  );
  return el(
    'section',
    'c-card',
    el('h3', 'c-heading', 'New achievements'),
    list
  );
}

function runStats(run: RunSummary): Stat[] {
  const withHits = (text: string): string => (run.hits > 0 ? text : '–');
  return [
    ['Targets hit', formatNumber(run.hits)],
    ['Best streak', formatNumber(run.maxStreak)],
    ['Top multiplier', `x${run.maxMultiplier}`],
    ['Perfect hits', formatNumber(run.perfects)],
    ['Accuracy', formatPercent(run.accuracy)],
    ['Mean reaction', withHits(`${Math.round(run.avgReactionMs)} ms`)],
    ['Time played', formatDuration(run.durationMs)],
    ['Shortest limit', withHits(formatSeconds(run.lowestLimitMs, 2))],
  ];
}
