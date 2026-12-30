import { DIFFICULTY_IDS, DIFFICULTY_LABEL } from '../game/levels';
import type { Level } from '../game/types';

/**
 * Difficulty indicator: four diamonds, filled up to the level's difficulty.
 * Dots only on the map cards; dots + label in the level detail and the objective.
 */
export function DifficultyDots({
  level,
  withLabel = false,
  className,
}: {
  level: Pick<Level, 'difficulty'>;
  withLabel?: boolean;
  className?: string;
}) {
  const label = DIFFICULTY_LABEL[level.difficulty];
  return (
    <span
      className={`diff${className ? ` ${className}` : ''}`}
      data-diff={level.difficulty}
      title={`Difficoltà: ${label}`}
      aria-label={`Difficoltà: ${label}`}
    >
      <span className="diff-dots" aria-hidden="true">
        {DIFFICULTY_IDS.map((value) => (
          <i key={value} className={value <= level.difficulty ? 'on' : undefined} />
        ))}
      </span>
      {withLabel && (
        <span className="diff-label" aria-hidden="true">
          {label}
        </span>
      )}
    </span>
  );
}
