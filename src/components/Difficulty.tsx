import { DIFFICULTY_IDS, difficultyLabel } from '../game/levels';
import { useI18n } from '../game/store';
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
  const { lang, t } = useI18n();
  const label = difficultyLabel(level.difficulty, lang);
  const title = t('diff.title', { label });
  return (
    <span
      className={`diff${className ? ` ${className}` : ''}`}
      data-diff={level.difficulty}
      title={title}
      aria-label={title}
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
