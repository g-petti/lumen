import { LANG_LABEL, LANGS, type Lang } from '../game/i18n';
import { LEVELS, TOTAL_STARS, WORLD_IDS, WORLDS, localizeLevel, localizeWorld, sectorLabel } from '../game/levels';
import { TEXT_SCALES, currentLevel, totalStars, useGame, useI18n } from '../game/store';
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

/** Hand-drawn circular flag (no emoji): Italian tricolour or UK Union Jack. */
function FlagIcon({ country }: { country: Lang }) {
  const clip = `flagClip-${country}`;
  if (country === 'it') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <clipPath id={clip}>
          <circle cx="12" cy="12" r="11" />
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          <rect x="1" y="1" width="7.34" height="22" fill="#009246" />
          <rect x="8.34" y="1" width="7.33" height="22" fill="#f4f5f7" />
          <rect x="15.67" y="1" width="7.33" height="22" fill="#ce2b37" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <clipPath id={clip}>
        <circle cx="12" cy="12" r="11" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect x="1" y="1" width="22" height="22" fill="#012169" />
        <path d="M1 1 L23 23 M23 1 L1 23" stroke="#f4f5f7" strokeWidth="4.6" />
        <path d="M1 1 L23 23 M23 1 L1 23" stroke="#c8102e" strokeWidth="1.9" />
        <path d="M12 1 V23 M1 12 H23" stroke="#f4f5f7" strokeWidth="6.4" />
        <path d="M12 1 V23 M1 12 H23" stroke="#c8102e" strokeWidth="3.6" />
      </g>
    </svg>
  );
}

export function TopBar() {
  const levelIndex = useGame((state) => state.levelIndex);
  const rawLevel = currentLevel({ levelIndex });
  const settings = useGame((state) => state.settings);
  const progress = useGame((state) => state.progress);
  const togglePython = useGame((state) => state.togglePython);
  const stepTextScale = useGame((state) => state.stepTextScale);
  const openModal = useGame((state) => state.openModal);
  const setLanguage = useGame((state) => state.setLanguage);
  const { lang, t } = useI18n();

  const level = localizeLevel(rawLevel, lang);
  const rawWorld = WORLDS[rawLevel.world];
  const world = rawWorld ? localizeWorld(rawWorld, lang) : undefined;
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
          title={t('topbar.openMap')}
          aria-label={t('topbar.crumbAria', { name: level.name, sector: sectorLabel(level, lang) })}
        >
          <span className="sector">{sectorLabel(level, lang).toUpperCase()}</span>
          <strong className="crumb-name">{level.name}</strong>
          <IconChevronDown size={13} className="crumb-chevron" />
        </button>
      </div>

      <button
        type="button"
        className="world-pill"
        onClick={() => openModal('levels')}
        title={world ? t('topbar.openMapChapter', { chapter: world.chapter }) : t('topbar.openMap')}
        aria-label={
          world
            ? t('topbar.worldAria', { id: world.id, name: world.name })
            : t('topbar.openMap')
        }
      >
        <span className="world-label">
          {t('topbar.worldLabel', { id: level.world })}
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
        <div className="pill pill-stars" title={t('topbar.starsTitle', { stars, total })}>
          <IconStar size={14} />
          <span>
            <b>{stars}</b>/{total}
          </span>
        </div>

        <div className="font-control" role="group" aria-label={t('topbar.fontGroup')}>
          <button
            type="button"
            onClick={() => stepTextScale(-1)}
            disabled={safeScaleIndex <= 0}
            aria-label={t('topbar.fontDownAria')}
            title={t('topbar.fontDownTitle')}
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => stepTextScale(1)}
            disabled={safeScaleIndex >= TEXT_SCALES.length - 1}
            aria-label={t('topbar.fontUpAria')}
            title={t('topbar.fontUpTitle')}
          >
            A+
          </button>
        </div>

        <div className="lang-switch" role="group" aria-label={t('topbar.langGroup')}>
          {LANGS.map((code) => {
            const active = settings.language === code;
            return (
              <button
                key={code}
                type="button"
                lang={code}
                className={`flag-btn${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-label={
                  active
                    ? t('topbar.langCurrent', { language: LANG_LABEL[code] })
                    : t('topbar.langSwitch', { language: LANG_LABEL[code] })
                }
                title={LANG_LABEL[code]}
                onClick={() => setLanguage(code)}
              >
                <FlagIcon country={code} />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`icon-btn py-toggle${hidden ? '' : ' is-open'}`}
          onClick={() => togglePython()}
          aria-controls="pythonPanel"
          aria-expanded={!hidden}
          aria-label={hidden ? t('topbar.showPythonAria') : t('topbar.hidePythonAria')}
          title={hidden ? t('topbar.showPythonTitle') : t('topbar.hidePythonTitle')}
        >
          {hidden ? <IconEye size={18} /> : <IconEyeOff size={18} />}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={() => openModal('levels')}
          aria-label={t('topbar.map')}
          title={t('topbar.map')}
        >
          <IconMap size={17} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => openModal('help')}
          aria-label={t('topbar.help')}
          title={t('topbar.help')}
        >
          <IconHelp size={18} />
        </button>
      </div>
    </header>
  );
}
