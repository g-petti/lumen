import { useEffect, useRef } from 'react';
import { useGame } from '../game/store';
import { IconCode, IconEdit, IconEye, IconHelp, IconSpark, IconTarget, IconX } from './Icons';

interface Shortcut {
  keys: string[];
  label: string;
}

const SHORTCUTS: Shortcut[] = [
  { keys: ['Ctrl', 'Invio'], label: 'Esegui, metti in pausa o riprendi' },
  { keys: ['P'], label: 'Mostra o nascondi Python' },
  { keys: ['Esc'], label: 'Chiude la finestra, il riepilogo o annulla un trascinamento' },
  { keys: ['+'], label: 'Ingrandisce il testo (anche =)' },
  { keys: ['−'], label: 'Riduce il testo' },
  { keys: ['Trascina'], label: 'Sposta un blocco nel programma o aggiungine uno dalla palette' },
  { keys: ['Sul cestino'], label: 'Trascina un blocco del programma sul cestino in alto per eliminarlo' },
  { keys: ['Alt', '↑ / ↓'], label: 'Sposta il blocco selezionato' },
  { keys: ['Canc'], label: 'Elimina il blocco selezionato (come trascinarlo sul cestino)' },
];

const BLOCK_HELP: { name: string; text: string }[] = [
  { name: 'Avanti', text: 'sposta la sonda di una cella nella direzione in cui guarda.' },
  { name: 'Accendi', text: 'accende il faro spento sotto la sonda.' },
  { name: 'Gira a destra / Gira a sinistra', text: 'ruotano la sonda di 90° verso destra o sinistra.' },
  { name: 'Ripeti N', text: 'esegue i blocchi interni N volte (da 1 a 10).' },
  { name: 'Se condizione', text: 'esegue il corpo solo quando la condizione scelta è vera.' },
  { name: 'Finché condizione', text: 'ripete il corpo finché la condizione scelta resta vera.' },
  { name: 'Procedura', text: 'definisce il gesto «Passo»; una sola per settore, prima delle chiamate.' },
  { name: 'Passo', text: 'richiama la procedura ogni volta che serve.' },
];

const SENSOR_HELP: { name: string; text: string }[] = [
  { name: 'davanti · libero', text: 'la cella davanti alla sonda esiste (non c’è il bordo).' },
  { name: 'davanti · bloccato', text: 'davanti c’è il bordo: la sonda non può avanzare.' },
  { name: 'il faro · c’è', text: 'sotto la sonda c’è un faro ancora spento.' },
  { name: 'il faro · non c’è', text: 'sotto la sonda non c’è un faro spento (o è già acceso).' },
];

export function HelpModal() {
  const closeModal = useGame((state) => state.closeModal);
  const teacherMode = useGame((state) => state.teacherMode);
  const toggleTeacherMode = useGame((state) => state.toggleTeacherMode);
  const openModal = useGame((state) => state.openModal);
  const restartTutorial = useGame((state) => state.restartTutorial);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => dialogRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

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
            <div className="eyebrow">Guida rapida</div>
            <h2 id="help-title">Come funziona LUMEN</h2>
          </div>
          <div className="modal-head-right">
            <button type="button" className="modal-close" onClick={closeModal} aria-label="Chiudi la guida" title="Chiudi (Esc)">
              <IconX size={17} />
            </button>
          </div>
        </div>

        <div className="modal-body help-body">
          <section className="help-section">
            <h3>
              <IconTarget size={16} /> In tre mosse
            </h3>
            <ol className="help-steps">
              <li>
                <b>Componi.</b> Prendi un blocco dalla palette e <b>trascinalo</b> nel programma: una linea indica dove
                verrà inserito, anche dentro Ripeti, Se, Finché e Procedura. In alternativa, tocca un blocco per
                aggiungerlo in fondo. Per spostare un blocco trascinalo nel punto giusto; per eliminarlo trascinalo sul{' '}
                <b>cestino in alto</b> (oppure selezionalo e premi <kbd>Canc</kbd>). Un clic sul cestino a riposo svuota
                il programma, con conferma.
              </li>
              <li>
                <b>Esegui e osserva.</b> <code>Esegui</code> anima il programma, il pulsante con la barra lo avanza un
                passo alla volta. Il blocco attivo e la riga Python si illuminano insieme.
              </li>
              <li>
                <b>Ottimizza.</b> Accendi tutti i fari. Meno blocchi usi, più stelle conquisti: 3★ entro il limite
                indicato, 2★ entro il secondo, altrimenti 1★. Tutti i 33 settori sono sempre aperti: la mappa mostra
                la <b>difficoltà</b> di ognuno, da <b>Base</b> a <b>Brutale</b> (i quattro rombi pieni, con
                l’<b>etichetta Brutale</b> sulle card dei rompicapi).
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
                <IconTarget size={14} /> Rivedi la guida del settore 01
              </button>
              <span>Ricomincia il primo settore passo passo.</span>
            </div>
          </section>

          <section className="help-section">
            <h3>
              <IconCode size={16} /> Python a sola lettura
            </h3>
            <p>
              Il pannello Python nasce dai blocchi e si aggiorna a ogni modifica: non si può scrivere. All’inizio è{' '}
              <b>chiuso</b>: l’icona a forma di occhio in alto (o <kbd>P</kbd>) lo apre e lo richiude. Passando il mouse
              su una riga si evidenzia il blocco collegato, e viceversa.
            </p>
          </section>

          <section className="help-section">
            <h3>
              <IconSpark size={16} /> Blocchi e sensori
            </h3>
            <div className="help-blocks">
              {BLOCK_HELP.map((item) => (
                <div className="help-block" key={item.name}>
                  <code>{item.name}</code>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
            <div className="help-sensors">
              {SENSOR_HELP.map((item) => (
                <div className="help-block" key={item.name}>
                  <code>{item.name}</code>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
            <p className="help-note">
              Nei blocchi <b>Se</b> e <b>Finché</b> la condizione è una capsula di due parole: cosa guarda la sonda (
              <b>davanti</b> o <b>il faro</b>) e cosa deve risultare (<b>libero</b>/<b>bloccato</b>, <b>c’è</b>/
              <b>non c’è</b>). Si sceglie solo la parola che cambia; le altre restano fisse.
            </p>
            <p className="help-note">
              Massimo 400 azioni e 4000 operazioni per programma; la procedura può richiamarsi al massimo 40 volte.
              Su touch il trascinamento parte dal corpo del blocco, mentre si scorre trascinando le zone vuote.
            </p>
          </section>

          <section className="help-section">
            <h3>
              <IconHelp size={16} /> Scorciatoie
            </h3>
            <div className="shortcut-grid">
              {SHORTCUTS.map((item) => (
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
            <p className="help-note">
              I pannelli Blocchi e Python si ridimensionano trascinando la maniglia verticale; doppio clic la
              ripristina. Progressi, bozze, larghezze e preferenze restano in questo browser.
            </p>
          </section>

          <section className="help-section help-teacher">
            <div>
              <h3>
                <IconEdit size={16} /> Per chi insegna
              </h3>
              <p>
                I 33 settori sono in 5 mondi: Sequenza, Cicli, Sensori, Procedure e Sfide di trasferimento. I livelli
                stanno in <code>public/levels.json</code> e si leggono a runtime. Con la <b>Modalità docente</b> (dalla
                mappa) si apre l’<b>editor</b>: si modificano testi, storia, strumenti, griglia, difficoltà e si salva
                una bozza locale o si esporta il JSON. In ogni mondo, dopo gli strumenti del capitolo, ci sono due
                settori <b>Brutale</b>: veri rompicapi per chi vuole mettersi alla prova. Prima dell’<i>Anello finale</i>,
                il mondo <b>Orizzonte di luce</b> propone sei sfide: <i>La doppia scalinata</i> (Tosta), <i>La spirale di
                Ettore</i>, <i>Il serpentone</i>, <i>L’orologio a tre anelli</i> e <i>Il ricamo di L-07</i> (Brutale).
              </p>
            </div>
            <div className="help-teacher-actions">
              <button
                type="button"
                className="teacher-toggle"
                role="switch"
                aria-checked={teacherMode}
                onClick={toggleTeacherMode}
                title="Attiva la modalità docente"
              >
                <span className="switch" aria-hidden="true" />
                <span>
                  <b>Modalità docente</b>
                  <em>{teacherMode ? 'attiva' : 'disattivata'}</em>
                </span>
              </button>
              {teacherMode && (
                <button type="button" className="btn-primary small" onClick={() => openModal('editor')}>
                  <IconEdit size={14} /> Apri editor
                </button>
              )}
            </div>
          </section>

          <p className="help-note help-eye-note">
            <IconEye size={14} /> L’occhio in alto apre e chiude Python: nessun altro avviso.
          </p>
        </div>

        <div className="modal-foot">
          <span className="modal-hint">
            <kbd>Esc</kbd> per chiudere
          </span>
          <button type="button" className="btn-primary small" onClick={closeModal}>
            Ho capito
          </button>
        </div>
      </div>
    </div>
  );
}
