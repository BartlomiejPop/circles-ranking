/** The contract of the animal on a target circle. */

/** The colours of one target. They come from its hue, so each circle is a little different. */
export interface Fur {
  light: string;
  main: string;
  deep: string;
  edge: string;
}

export interface AnimalFace {
  /**
   * What is behind the timer ring: ears, horns, tail tips. Only the part that
   * is above the ring or outside of it stays visible. Stay inside
   * `BACK_REACH * r`.
   */
  paintBack(ctx: CanvasRenderingContext2D, r: number, fur: Fur): void;
  /** The whole head, on top of nothing. It must fill the circle of radius `r`. */
  paintHead(ctx: CanvasRenderingContext2D, r: number, fur: Fur): void;
}

/** The back picture may go this far from the centre, in radii. */
export const BACK_REACH = 2.1;
