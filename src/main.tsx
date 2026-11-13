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
import { App } from './ui/App';
import { audio } from './audio/audio';
import { store } from './game/store';
import { engine } from './render/engine';
import { stepDay } from './sim/step';

store.start();
void engine.init();

// Browsers only start audio after a gesture.
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
window.addEventListener('keydown', () => audio.unlock(), { capture: true });

if (import.meta.env.DEV) {
  Object.assign(window, { __store: store, __engine: engine, __stepDay: stepDay });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
