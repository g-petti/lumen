import { LEVELS, TOTAL_STARS, WORLD_IDS, WORLDS, sectorLabel } from '../game/levels';
import { TEXT_SCALES, currentLevel, totalStars, useGame } from '../game/store';
import { IconChevronDown, IconEye, IconEyeOff, IconHelp, IconMap, IconStar } from './Icons';

function Logo() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="logoGrad" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(13 13) rotate(48) scale(10)">
          <stop stopColor="#ffe3a8" />
          <stop offset="1" stopColor="#ff8a3d" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="7.5" fill="url(#logoGrad)" />
      <ellipse cx="16" cy="16" rx="13.5" ry="5" stroke="#7fdcff" strokeWidth="1.6" transform="rotate(-24 16 16)" />
      <circle cx="24.4" cy="8.2" r="1.6" fill="#ffd88f" />
    </svg>
  );
}

export function TopBar() {
  const levelIndex = useGame((state) => state.levelIndex);
  const level = currentLevel({ levelIndex });
  const world = WORLDS[level.world];
  const settings = useGame((state) => state.settings);
  const progress = useGame((state) => state.progress);
  const togglePython = useGame((state) => state.togglePython);
  const stepTextScale = useGame((state) => state.stepTextScale);
  const openModal = useGame((state) => state.openModal);

  const stars = totalStars(progress);
  const total = TOTAL_STARS();
  const scaleIndex = TEXT_SCALES.findIndex((value) => Math.abs(value - settings.textScale) < 0.001);
  const safeScaleIndex = scaleIndex < 0 ? 1 : scaleIndex;
  const hidden = settings.pythonHidden;

  return (
    <header className="topbar">
      <div className="top-left">
        <div className="brand" aria-label="LUMEN — Mission Control">
          <Logo />
          <span className="brand-name">LUMEN</span>
        </div>
        <span className="v-divider" aria-hidden="true" />
        <button
          type="button"
          className="crumb"
          onClick={() => openModal('levels')}
          title="Apri la mappa dei settori"
          aria-label={`Apri la mappa dei settori. Settore attuale: ${level.name}, ${sectorLabel(level)}`}
        >
          <span className="sector">{sectorLabel(level).toUpperCase()}</span>
          <strong className="crumb-name">{level.name}</strong>
          <IconChevronDown size={13} className="crumb-chevron" />
        </button>
      </div>

      <button
        type="button"
        className="world-pill"
        onClick={() => openModal('levels')}
        title={world ? `${world.chapter} — apri la mappa dei settori` : 'Apri la mappa dei settori'}
        aria-label={world ? `Mondo ${world.id}: ${world.name}. Apri la mappa dei settori` : 'Apri la mappa dei settori'}
      >
        <span className="world-label">
          Mondo {level.world}
          {world && (
            <>
              {' '}
              <span>·</span> {world.short}
            </>
          )}
        </span>
        <span className="world-dots" aria-hidden="true">
          {WORLD_IDS.map((worldId) => {
            const levels = LEVELS.filter((item) => item.world === worldId);
            const allDone = levels.length > 0 && levels.every((item) => progress[item.id]?.completed);
            const isCurrent = level.world === worldId;
            return <i key={worldId} className={isCurrent ? 'now' : allDone ? 'on' : undefined} />;
          })}
        </span>
      </button>

      <div className="top-right">
        <div className="pill pill-stars" title={`Stelle conquistate: ${stars} su ${total}`}>
          <IconStar size={14} />
          <span>
            <b>{stars}</b>/{total}
          </span>
        </div>

        <div className="font-control" role="group" aria-label="Dimensione del testo">
          <button
            type="button"
            onClick={() => stepTextScale(-1)}
            disabled={safeScaleIndex <= 0}
            aria-label="Riduci la dimensione del testo"
            title="Riduci testo (−)"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => stepTextScale(1)}
            disabled={safeScaleIndex >= TEXT_SCALES.length - 1}
            aria-label="Aumenta la dimensione del testo"
            title="Aumenta testo (+)"
          >
            A+
          </button>
        </div>

        <button
          type="button"
          className={`icon-btn py-toggle${hidden ? '' : ' is-open'}`}
          onClick={() => togglePython()}
          aria-controls="pythonPanel"
          aria-expanded={!hidden}
          aria-label={hidden ? 'Mostra il pannello Python' : 'Nascondi il pannello Python'}
          title={hidden ? 'Mostra Python (P)' : 'Nascondi Python (P)'}
        >
          {hidden ? <IconEye size={18} /> : <IconEyeOff size={18} />}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={() => openModal('levels')}
          aria-label="Mappa dei settori"
          title="Mappa dei settori"
        >
          <IconMap size={17} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => openModal('help')}
          aria-label="Guida e scorciatoie"
          title="Guida e scorciatoie"
        >
          <IconHelp size={18} />
        </button>
      </div>
    </header>
  );
}
