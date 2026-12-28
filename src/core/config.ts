/**
 * All tuning values of the game in one place.
 * The core reads them. The other modules can read them for display.
 */
import type { BonusKind, HitGrade } from './types';

export interface BonusKindConfig {
  /** Relative chance against the other kinds. */
  weight: number;
  /** The circle goes away after this time. */
  lifeMs: number;
  /** The first stage (index) in which the kind can appear. */
  minStage: number;
}

export interface GameConfig {
  timer: {
    /** The time limit for one target at the start of a run. */
    startLimitMs: number;
    /** The limit loses this much for each second of play. */
    decayMsPerSecond: number;
    /** Added to `decayMsPerSecond` for each stage, so that a run always ends. */
    extraDecayPerStage: number;
    /** The extra decay stops growing at this stage, or no player could go far. */
    extraDecayLastStage: number;
    /** The limit never goes under this. */
    minLimitMs: number;
    /** The limit never goes over this. */
    maxLimitMs: number;
    /** A time circle adds this to the limit and to the time left. */
    timeBonusMs: number;
    /** A new stage adds this to the limit. */
    stageUpBonusMs: number;
  };
  grade: {
    /** A hit within this part of the limit is perfect. */
    perfectFraction: number;
    /** A hit within this part of the limit is great. Later hits are good. */
    greatFraction: number;
    /** A hit with less than this part of the limit left is a clutch hit. */
    clutchFraction: number;
    /** Under this limit, a hit is graded against this, so that perfect stays possible. */
    referenceFloorMs: number;
  };
  scoring: {
    /** Base points of a target, by grade. */
    targetBase: Record<HitGrade, number>;
    /** Extra base points for a clutch hit. */
    clutchBonus: number;
    /** Base points of a gold circle. */
    goldBase: number;
    /**
     * `multiplierThresholds[i]` is the streak at which the multiplier
     * becomes `i + 1`. The first value is 0.
     */
    multiplierThresholds: readonly number[];
    /** The fever multiplies all points by this. */
    feverMultiplier: number;
    /** A `milestone` event comes each time the score passes a multiple of this. */
    milestoneEvery: number;
  };
  fever: {
    /** A target hit adds this to the charge (0 to 1). */
    chargePerGrade: Record<HitGrade, number>;
    /** A bonus circle hit adds this to the charge. */
    chargePerBonus: number;
    /** A misclick takes this from the charge. */
    misclickPenalty: number;
    durationMs: number;
    /** During the fever, the limit does not decay. */
    pausesDecay: boolean;
    /** During the fever, the chance of a bonus circle is multiplied by this. */
    bonusChanceMultiplier: number;
  };
  freeze: {
    /** The time left and the limit stand still for this long. */
    durationMs: number;
  };
  shield: {
    /** The most shields a player can hold. */
    max: number;
  };
  bonus: {
    /** After each target hit: the chance that one bonus circle appears. */
    chancePerHit: number;
    /** After this many target hits without a bonus circle, one appears. */
    pityHits: number;
    /** Help while the time limit is short: time circles appear more often. */
    lowLimit: {
      /** The help is on while `limitMs` is below this. */
      belowMs: number;
      /** Added to `chancePerHit`. */
      extraChance: number;
      /** Used in place of `pityHits`. */
      pityHits: number;
      /** Used in place of the weight of the time circle. */
      timeWeight: number;
    };
    /** While the time limit is long, time circles appear less often. */
    highLimit: {
      /** Active while `limitMs` is above this. Keep it below `maxLimitMs`. */
      aboveMs: number;
      /** Used in place of the weight of the time circle. */
      timeWeight: number;
    };
    /** The most bonus circles on the playfield at one time. */
    maxAlive: number;
    /** Radius of a bonus circle, as a part of the target radius. */
    radiusFactor: number;
    kinds: Record<BonusKind, BonusKindConfig>;
  };
  circle: {
    /** Target radius = the shorter playfield side times this, within the limits. */
    radiusViewportFactor: number;
    minRadius: number;
    maxRadius: number;
    /** A press counts as a hit within `radius * hitSlopFactor + hitSlopPx`. */
    hitSlopFactor: number;
    hitSlopPx: number;
  };
  spawn: {
    /** A circle centre stays this many radii from the edge of the play area. */
    edgePaddingRadii: number;
    /** A new target is at least this many target radii from the last one. */
    minDistanceRadii: number;
    /**
     * A new target is at most `limitMs * maxTravelPxPerMs` pixels from the
     * last one, so that a short limit never asks for a long way.
     */
    maxTravelPxPerMs: number;
    /** The cap above never goes under this many target radii. */
    minMaxTravelRadii: number;
  };
}

export const CONFIG: GameConfig = {
  timer: {
    startLimitMs: 1000,
    decayMsPerSecond: 10,
    extraDecayPerStage: 2.5,
    extraDecayLastStage: 5,
    minLimitMs: 250,
    maxLimitMs: 1500,
    timeBonusMs: 100,
    stageUpBonusMs: 5,
  },
  grade: {
    perfectFraction: 0.55,
    greatFraction: 0.8,
    clutchFraction: 0.1,
    referenceFloorMs: 640,
  },
  scoring: {
    targetBase: { perfect: 6, great: 4, good: 3 },
    clutchBonus: 3,
    goldBase: 15,
    multiplierThresholds: [0, 8, 20, 40, 70],
    feverMultiplier: 2,
    milestoneEvery: 500,
  },
  fever: {
    chargePerGrade: { perfect: 0.028, great: 0.028, good: 0.026 },
    chargePerBonus: 0.015,
    misclickPenalty: 0.15,
    durationMs: 6000,
    pausesDecay: false,
    bonusChanceMultiplier: 1.2,
  },
  freeze: {
    durationMs: 3000,
  },
  shield: {
    max: 1,
  },
  bonus: {
    chancePerHit: 0.08,
    pityHits: 13,
    lowLimit: {
      belowMs: 800,
      extraChance: 0.07,
      pityHits: 8,
      timeWeight: 7,
    },
    highLimit: {
      aboveMs: 1200,
      timeWeight: 0.3,
    },
    maxAlive: 2,
    radiusFactor: 0.95,
    kinds: {
      time: { weight: 1.05, lifeMs: 3000, minStage: 0 },
      gold: { weight: 6, lifeMs: 3000, minStage: 0 },
      freeze: { weight: 0.4, lifeMs: 3000, minStage: 0 },
      shield: { weight: 0.35, lifeMs: 3000, minStage: 0 },
    },
  },
  circle: {
    radiusViewportFactor: 0.085,
    minRadius: 46,
    maxRadius: 62,
    hitSlopFactor: 1.1,
    hitSlopPx: 6,
  },
  spawn: {
    edgePaddingRadii: 1.25,
    minDistanceRadii: 2.6,
    maxTravelPxPerMs: 0.5,
    minMaxTravelRadii: 6.5,
  },
};

/** Font families. The page loads both in `main.ts`. */
export const FONTS = {
  /** Titles, the score and other big numbers. */
  display: '"Bruno Ace SC", "Outfit Variable", system-ui, sans-serif',
  /** All other text. */
  body: '"Outfit Variable", system-ui, -apple-system, "Segoe UI", sans-serif',
} as const;

/** Colours of the bonus circles. They are the same in every stage. */
export const BONUS_COLORS: Record<BonusKind, string> = {
  time: '#4dfbd2',
  gold: '#ffd447',
  freeze: '#8fd8ff',
  shield: '#c4a1ff',
};

/** Short text for each bonus kind, for labels and for the help. */
export const BONUS_LABELS: Record<BonusKind, { name: string; effect: string }> =
  {
    time: { name: 'Time', effect: '+0.1 s more time for each circle' },
    gold: { name: 'Gold', effect: '15 points, times your multiplier' },
    freeze: { name: 'Freeze', effect: 'Stops the clock for 3 seconds' },
    shield: {
      name: 'Shield',
      effect: 'Saves you one time when the time runs out',
    },
  };
