export interface EdgeScrollOptions {
  /** Size of the hot zone at the top and bottom of the scroll area. */
  edge?: number;
  /** Maximum speed, in pixels per 60 fps frame. */
  max?: number;
}

/**
 * Vertical auto-scroll speed for a pointer at `pointerY` inside a scroll area
 * spanning `top..bottom`. Negative scrolls up, positive scrolls down, 0 is neutral.
 * The speed grows linearly from 0 at the inner edge of the hot zone to ±max.
 */
export function edgeScrollVelocity(
  pointerY: number,
  top: number,
  bottom: number,
  options: EdgeScrollOptions = {},
): number {
  const height = bottom - top;
  if (!(height > 0)) return 0;
  const zone = Math.min(Math.max(1, options.edge ?? 64), height / 2);
  const max = Math.max(0, options.max ?? 12);
  if (pointerY < top || pointerY > bottom) return 0;
  const fromTop = pointerY - top;
  const fromBottom = bottom - pointerY;
  if (fromTop < zone) {
    const strength = (zone - fromTop) / zone;
    return -max * strength;
  }
  if (fromBottom < zone) {
    const strength = (zone - fromBottom) / zone;
    return max * strength;
  }
  return 0;
}
