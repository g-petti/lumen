import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyDraft, loadDraft } from './game/draft';
import { bootstrapLevels } from './game/levels';
import { applyDocumentLanguage, useGame } from './game/store';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('Elemento #root non trovato');

async function start() {
  // Levels are read at runtime from levels.json (public/), validated, with a bundled fallback.
  const lang = useGame.getState().settings.language;
  applyDocumentLanguage(lang);
  const result = await bootstrapLevels(undefined, lang);

  // A valid local draft from the level editor takes precedence over the served file.
  const bootErrors = [...result.errors];
  const bootWarnings = [...result.warnings];
  const draft = loadDraft();
  if (draft) {
    if (draft.data) {
      applyDraft(draft.data);
      bootWarnings.push(...draft.warnings);
    } else {
      bootErrors.push(...draft.errors);
    }
  }

  for (const error of bootErrors) console.error('[LUMEN]', error);
  for (const warning of bootWarnings) console.warn('[LUMEN]', warning);

  createRoot(container as HTMLElement).render(
    <StrictMode>
      <App bootErrors={bootErrors} />
    </StrictMode>,
  );
}

void start();
