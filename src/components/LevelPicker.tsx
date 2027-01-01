import { useEffect, useMemo, useRef, useState } from 'react';
import { draftExists } from '../game/draft';
import {
  LEVELS,
  TOTAL_STARS,
  difficultyLabel,
  getLevel,
  levelsByWorld,
  localizeLevel,
  localizeStory,
  sectorLabel,
} from '../game/levels';
import { totalStars, useGame, useI18n } from '../game/store';
import { DifficultyDots } from './Difficulty';
import { IconEdit, IconPlay, IconSpark, IconStar, IconTrophy, IconX } from './Icons';

export function LevelPicker() {
  const levelIndex = useGame((state) => state.levelIndex);
  const progress = useGame((state) => state.progress);
  const teacherMode = useGame((state) => state.teacherMode);
  const loadLevel = useGame((state) => state.loadLevel);
  const closeModal = useGame((state) => state.closeModal);
  const openModal = useGame((state) => state.openModal);
  const toggleTeacherMode = useGame((state) => state.toggleTeacherMode);
  const { lang, t } = useI18n();
  const story = localizeStory(lang);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(() =>
    Math.max(0, Math.min(LEVELS.length - 1, levelIndex)),
  );

  const hasDraft = useMemo(() => draftExists(), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      (selectedRef.current ?? dialogRef.current)?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, []);

  const stars = totalStars(progress);
  const total = TOTAL_STARS();
  const worlds = levelsByWorld(lang);
  const selected = localizeLevel(getLevel(selectedIndex), lang);
  const selectedRecord = progress[selected.id];

  const playSelected = () => {
    const changed = loadLevel(selectedIndex);
    if (changed) closeModal();
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <div
        className="modal level-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="level-picker-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="modal-head">
          <div>
            <div className="eyebrow">{story.title}</div>
            <h2 id="level-picker-title">{t('picker.title')}</h2>
          </div>
          <div className="modal-head-right">
            <span className="modal-stars" title={t('topbar.starsTitle', { stars, total })}>
              <IconStar size={15} />
              <b>{stars}</b>/{total}
            </span>
            <button
              type="button"
              className="modal-close"
              onClick={closeModal}
              aria-label={t('picker.closeAria')}
              title={t('common.closeEsc')}
            >
              <IconX size={17} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {worlds.map(({ world, items }) => {
            const done = items.filter(({ level }) => progress[level.id]?.completed).length;
            const worldStars = items.reduce((sum, { level }) => sum + (progress[level.id]?.stars ?? 0), 0);
            return (
              <section className="world-block" key={world.id} aria-label={t('picker.worldAria', { id: world.id, name: world.name })}>
                <div className="world-head">
                  <span className="world-badge">{t('topbar.worldLabel', { id: world.id })}</span>
                  <span className="world-name">{world.name}</span>
                  <span className="world-sub">{world.chapter}</span>
                  <span className="world-count">
                    {done}/{items.length} · {worldStars}/{items.length * 3}★
                  </span>
                </div>
                <div className="level-grid">
                  {items.map(({ level, index }) => {
                    const record = progress[level.id];
                    const current = index === levelIndex;
                    const selectedCard = index === selectedIndex;
                    const completed = Boolean(record?.completed);
                    const earnedStars = record?.stars ?? 0;
                    const classes = [
                      'level-card',
                      current ? 'is-current' : '',
                      selectedCard ? 'is-selected' : '',
                      completed ? 'is-done' : '',
                      level.difficulty === 4 ? 'is-brutal' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <button
                        key={level.id}
                        type="button"
                        className={classes}
                        ref={selectedCard ? selectedRef : undefined}
                        aria-pressed={selectedCard}
                        aria-current={current ? 'step' : undefined}
                        aria-label={t('picker.cardAria', {
                          sector: sectorLabel(level, lang),
                          name: level.name,
                          diff: difficultyLabel(level.difficulty, lang),
                          stars: earnedStars,
                        })}
                        title={t('picker.cardTitle', {
                          sector: sectorLabel(level, lang),
                          name: level.name,
                          diff: difficultyLabel(level.difficulty, lang),
                        })}
                        onClick={() => setSelectedIndex(index)}
                        onDoubleClick={() => {
                          const changed = loadLevel(index);
                          if (changed) closeModal();
                        }}
                      >
                        <span className="level-num">{String(level.sector).padStart(2, '0')}</span>
                        {level.difficulty === 4 && (
                          <span className="brutal-tag" aria-hidden="true">
                            {t('picker.brutal')}
                          </span>
                        )}
                        <span className="level-name">{level.name}</span>
                        <span className="level-foot">
                          <DifficultyDots level={level} />
                          <span className="level-foot-right">
                            <span className="level-stars" aria-hidden="true">
                              {[1, 2, 3].map((star) => (
                                <IconStar
                                  key={star}
                                  size={12}
                                  filled={star <= earnedStars}
                                  className={star <= earnedStars ? 'on' : undefined}
                                />
                              ))}
                            </span>
                            {level.challenge && <IconSpark size={12} className="level-challenge" aria-hidden="true" />}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="level-detail" aria-live="polite">
          <div className="level-detail-text">
            <div className="level-detail-head">
              <span className="detail-sector">{sectorLabel(selected, lang).toUpperCase()}</span>
              <strong>{selected.name}</strong>
              <DifficultyDots level={selected} withLabel />
              {selectedRecord?.completed && (
                <span className="detail-record" title={t('picker.bestTitle')}>
                  {selectedRecord.stars}★
                  {selectedRecord.bestBlocks != null
                    ? ` · ${t('picker.blocksCount', { n: selectedRecord.bestBlocks })}`
                    : ''}
                </span>
              )}
            </div>
            <p className="level-log">{selected.log}</p>
            <p className="level-detail-summary">{selected.summary}</p>
          </div>
          <button type="button" className="btn-primary play-sector" onClick={playSelected} title={t('picker.openTitle', { name: selected.name })}>
            <IconPlay size={14} />
            <span>{t('picker.play')}</span>
          </button>
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="teacher-toggle"
            role="switch"
            aria-checked={teacherMode}
            onClick={toggleTeacherMode}
            title={t('picker.teacherTitle')}
          >
            <span className="switch" aria-hidden="true" />
            <span>
              <b>{t('picker.teacherMode')}</b>
              <em>{teacherMode ? t('picker.teacherOn') : t('picker.teacherOffHint')}</em>
            </span>
          </button>
          <div className="modal-foot-actions">
            {hasDraft && (
              <span className="draft-chip" title={t('picker.draftTitle')}>
                {t('picker.draft')}
              </span>
            )}
            {teacherMode && (
              <button
                type="button"
                className="btn-ghost editor-open"
                onClick={() => openModal('editor')}
                title={t('picker.editorTitle')}
              >
                <IconEdit size={15} />
                <span>{t('picker.editor')}</span>
              </button>
            )}
            <span className="modal-hint">
              <kbd>Esc</kbd>
            </span>
          </div>
        </div>

        {stars === total && (
          <div className="sr-only" role="status">
            <IconTrophy size={12} /> {t('picker.allDone')}
          </div>
        )}
      </div>
    </div>
  );
}
