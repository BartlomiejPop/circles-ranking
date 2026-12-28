/**
 * The contract of the UI module: all DOM on top of the canvas (menu, HUD,
 * banners, pause, game over, settings, achievements).
 * `src/ui/ui.ts` exports `createUi: CreateUi`.
 */
import type { UiSound } from '../audio/types';
import type { StageDef } from '../core/stages';
import type { GameEvent, GameState, Insets, RunSummary } from '../core/types';
import type { Suspicion } from '../fairplay/runJudge';
import type {
  HostInfo,
  LoginOffer,
  RankingArea,
  RunResult,
  SharedResult,
} from '../host/messages';
import type {
  AchievementView,
  LifetimeStats,
  RankInfo,
  Settings,
} from '../meta/types';

export type UiScreen = 'menu' | 'game' | 'paused' | 'over';

export interface MenuData {
  bestScore: number;
  rank: RankInfo;
  achievements: AchievementView[];
  lifetime: LifetimeStats;
  settings: Settings;
}

export interface GameOverData {
  summary: RunSummary;
  /** The highest stage of the run. */
  stage: StageDef;
  isNewBest: boolean;
  /** The best score before the run. */
  previousBest: number;
  /** The best score now. */
  bestScore: number;
  xpGained: number;
  rankBefore: RankInfo;
  rankAfter: RankInfo;
  /** All achievements that the run unlocked. Only the result screen shows them. */
  newAchievements: AchievementView[];
  /** Why the run does not count. `null` for a fair run. */
  suspicion: Suspicion | null;
}

/** What the result screen says about the ranking of the page around the game. */
export type RankingStatus =
  | RunResult
  | 'checking'
  /** No answer came. */
  | 'silent';

/** What the player asks for. `main.ts` gives these to the UI. */
export interface UiHandlers {
  /** Start a new run: from the menu, from game over, or "restart" in a pause. */
  onPlay(): void;
  onPause(): void;
  onResume(): void;
  /** Leave the run or the game over screen. `main.ts` then calls `showMenu`. */
  onQuitToMenu(): void;
  /** Leave the game for the page around it. */
  onLeave(): void;
  onOpenRanking(): void;
  /** Log in on the page around the game. */
  onLogin(): void;
  /** The room for the ranking of the page, or `null` when it closes. */
  onRankingArea(area: RankingArea | null): void;
  /** The page around the game shares the result. */
  onShare(result: SharedResult): void;
  /** The player changed a setting. The UI sends the complete new settings. */
  onSettingsChange(settings: Settings): void;
  /** The player confirmed that all saved progress must go. */
  onResetProgress(): void;
  onUiSound(sound: UiSound): void;
}

export interface Ui {
  /** The screen that shows now. */
  readonly screen: UiScreen;
  showMenu(data: MenuData): void;
  /** The HUD of a run, with no overlay. Also after a pause. */
  showGame(): void;
  showPaused(): void;
  showGameOver(data: GameOverData): void;
  /** `null` for a run without a ranking. It can come before or after the screen. */
  showRanking(status: RankingStatus | null): void;
  /** Shows the name of the page around the game, and the ways to it. */
  setHost(info: HostInfo): void;
  /** For the game without a page around it. `setHost` brings its own. */
  setLogin(offer: LoginOffer | null): void;
  /**
   * Once a frame. It must be cheap: change the DOM only when a value that
   * shows has changed.
   */
  update(state: GameState, dtMs: number): void;
  /** Banners and other answers to game events. */
  handleEvent(event: GameEvent): void;
  /** The border of the playfield that the HUD covers, in CSS pixels. */
  getPlayfieldInsets(): Insets;
  destroy(): void;
}

export type CreateUi = (
  root: HTMLElement,
  handlers: UiHandlers,
  settings: Settings
) => Ui;
