import { useEffect, useRef } from 'react';
import {
  actionCode,
  condCode,
  condContextLabel,
  condOutcomeLabel,
  procedureName,
  toolLabel,
} from '../game/blocks';
import { useGame, useI18n } from '../game/store';
import { IconCode, IconEdit, IconEye, IconHelp, IconSpark, IconTarget, IconX } from './Icons';

export function HelpModal() {
  const closeModal = useGame((state) => state.closeModal);
  const teacherMode = useGame((state) => state.teacherMode);
  const toggleTeacherMode = useGame((state) => state.toggleTeacherMode);
  const openModal = useGame((state) => state.openModal);
  const restartTutorial = useGame((state) => state.restartTutorial);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const { lang, t } = useI18n();

  useEffect(() => {
    const timer = window.setTimeout(() => dialogRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  const enterKey = t('key.enter');
  const deleteKey = t('key.del');

  const shortcuts: { keys: string[]; label: string }[] = [
    { keys: ['Ctrl', enterKey], label: t('help.sc.run') },
    { keys: ['P'], label: t('help.sc.python') },
    { keys: ['Esc'], label: t('help.sc.esc') },
    { keys: ['+'], label: t('help.sc.zoomIn') },
    { keys: ['−'], label: t('help.sc.zoomOut') },
    { keys: [t('key.drag')], label: t('help.sc.drag') },
    { keys: [t('key.ontoBin')], label: t('help.sc.trash') },
    { keys: ['Alt', '↑ / ↓'], label: t('help.sc.move') },
    { keys: [deleteKey], label: t('help.sc.del') },
  ];

  const procedureLabel = lang === 'en' ? 'Step' : 'Passo';

  const blockHelp: { name: string; text: string }[] = [
    { name: toolLabel('avanti', lang), text: t('help.block.avanti', { code: actionCode('avanti', lang) }) },
    { name: toolLabel('accendi', lang), text: t('help.block.accendi', { code: actionCode('accendi', lang) }) },
    {
      name: `${toolLabel('gira_a_destra', lang)} / ${toolLabel('gira_a_sinistra', lang)}`,
      text: t('help.block.turn'),
    },
    { name: `${toolLabel('repeat', lang)} N`, text: t('help.block.repeat') },
    {
      name: `${toolLabel('if', lang)} ${t('help.block.ifName')}`,
      text: t('help.block.if', { code: condCode('davanti_libero', lang) }),
    },
    {
      name: `${toolLabel('while', lang)} ${t('help.block.ifName')}`,
      text: t('help.block.while'),
    },
    { name: toolLabel('def', lang), text: t('help.block.def', { proc: procedureLabel, name: procedureName(lang) }) },
    { name: toolLabel('call', lang), text: t('help.block.call', { name: procedureName(lang) }) },
  ];

  const sensorHelp: { name: string; text: string }[] = [
    {
      name: `${condContextLabel('davanti', lang)} · ${condOutcomeLabel('libero', lang)}`,
      text: t('help.sensor.clear'),
    },
    {
      name: `${condContextLabel('davanti', lang)} · ${condOutcomeLabel('bloccato', lang)}`,
      text: t('help.sensor.blocked'),
    },
    {
      name: `${condContextLabel('faro', lang)} · ${condOutcomeLabel('presente', lang)}`,
      text: t('help.sensor.on'),
    },
    {
      name: `${condContextLabel('faro', lang)} · ${condOutcomeLabel('assente', lang)}`,
      text: t('help.sensor.off'),
    },
  ];

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <div className="modal help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" ref={dialogRef} tabIndex={-1}>
        <div className="modal-head">
          <div>
            <div className="eyebrow">{t('help.eyebrow')}</div>
            <h2 id="help-title">{t('help.title')}</h2>
          </div>
          <div className="modal-head-right">
            <button type="button" className="modal-close" onClick={closeModal} aria-label={t('help.closeAria')} title={t('common.closeEsc')}>
              <IconX size={17} />
            </button>
          </div>
        </div>

        <div className="modal-body help-body">
          <section className="help-section">
            <h3>
              <IconTarget size={16} /> {t('help.s1.title')}
            </h3>
            <ol className="help-steps">
              <li>
                <b>{t('help.s1.build')}</b> {t('help.s1.li1a')} <b>{t('help.s1.li1b')}</b> {t('help.s1.li1c')}{' '}
                <b>{t('help.s1.li1d')}</b> {t('help.s1.li1e')} <kbd>{deleteKey}</kbd>
                {t('help.s1.li1f')}
              </li>
              <li>
                <b>{t('help.s1.run')}</b> <code>{t('stage.run.run')}</code> {t('help.s1.li2')}
              </li>
              <li>
                <b>{t('help.s1.optimize')}</b> {t('help.s1.li3')}
              </li>
            </ol>
            <div className="help-guide-actions">
              <button
                type="button"
                className="btn-primary small"
                onClick={() => {
                  restartTutorial();
                }}
              >
                <IconTarget size={14} /> {t('help.review')}
              </button>
              <span>{t('help.reviewHint')}</span>
            </div>
          </section>

          <section className="help-section">
            <h3>
              <IconCode size={16} /> {t('help.s2.title')}
            </h3>
            <p>{t('help.s2.body')}</p>
          </section>

          <section className="help-section">
            <h3>
              <IconSpark size={16} /> {t('help.s3.title')}
            </h3>
            <div className="help-blocks">
              {blockHelp.map((item) => (
                <div className="help-block" key={item.name}>
                  <code>{item.name}</code>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
            <div className="help-sensors">
              {sensorHelp.map((item) => (
                <div className="help-block" key={item.name}>
                  <code>{item.name}</code>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
            <p className="help-note">{t('help.blocks.note')}</p>
            <p className="help-note">{t('help.blocks.limits')}</p>
          </section>

          <section className="help-section">
            <h3>
              <IconHelp size={16} /> {t('help.s4.title')}
            </h3>
            <div className="shortcut-grid">
              {shortcuts.map((item) => (
                <div className="shortcut-row" key={item.label}>
                  <span>{item.label}</span>
                  <span className="shortcut-keys">
                    {item.keys.map((key) => (
                      <kbd className="key" key={key}>
                        {key}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
            <p className="help-note">{t('help.shortcuts.note')}</p>
          </section>

          <section className="help-section help-teacher">
            <div>
              <h3>
                <IconEdit size={16} /> {t('help.teacher.title')}
              </h3>
              <p>{t('help.teacher.body')}</p>
            </div>
            <div className="help-teacher-actions">
              <button
                type="button"
                className="teacher-toggle"
                role="switch"
                aria-checked={teacherMode}
                onClick={toggleTeacherMode}
                title={t('help.teacher.toggleTitle')}
              >
                <span className="switch" aria-hidden="true" />
                <span>
                  <b>{t('picker.teacherMode')}</b>
                  <em>{teacherMode ? t('help.teacher.on') : t('help.teacher.off')}</em>
                </span>
              </button>
              {teacherMode && (
                <button type="button" className="btn-primary small" onClick={() => openModal('editor')}>
                  <IconEdit size={14} /> {t('help.openEditor')}
                </button>
              )}
            </div>
          </section>

          <p className="help-note help-eye-note">
            <IconEye size={14} /> {t('help.eyeNote')}
          </p>
        </div>

        <div className="modal-foot">
          <span className="modal-hint">
            <kbd>Esc</kbd> {t('help.footEsc')}
          </span>
          <button type="button" className="btn-primary small" onClick={closeModal}>
            {t('help.gotIt')}
          </button>
        </div>
      </div>
    </div>
  );
}
