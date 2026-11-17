import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/500.css';
import '@fontsource/ibm-plex-sans-kr/700.css';
import '@fontsource/black-han-sans/400.css';
import '@fontsource/noto-serif-kr/600.css';
import './ui/styles.css';
import './ui/office.css';
import './ui/ceo.css';
import './ui/growth.css';
import './ui/motion.css';
import './ui/skin.css';
import './ui/extras.css';
import './ui/art.css';
import './ui/features.css';
import { App } from './ui/App';
import { audio, AUDIO_ENABLED } from './audio/audio';
import { store } from './game/store';
import { engine } from './render/engine';
import { stepDay } from './sim/step';

store.start();
void engine.init();

// Browsers only start audio after a gesture. The game is silent for now (see AUDIO_ENABLED).
if (AUDIO_ENABLED) {
  window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
  window.addEventListener('keydown', () => audio.unlock(), { capture: true });
}

if (import.meta.env.DEV) {
  Object.assign(window, { __store: store, __engine: engine, __stepDay: stepDay });
  // Frame rates and stalls in a corner box: open the game with ?perf.
  if (new URLSearchParams(location.search).has('perf')) void import('./dev/perfHud').then((m) => m.startPerfHud());
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
