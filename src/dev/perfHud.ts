// Development only: a small box with frame rates and stalls, shown when the address has ?perf
// (http://localhost:5660/?perf). It reads the browser's own frame timing; the game never depends on it.
import { store } from '../game/store';
import { engine } from '../render/engine';

const WINDOW = 10000;

export function startPerfHud() {
  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed',
    left: '12px',
    bottom: '150px',
    zIndex: '2147483647',
    padding: '9px 12px',
    borderRadius: '10px',
    border: '1px solid rgba(184, 255, 176, 0.45)',
    background: 'rgba(0, 0, 0, 0.78)',
    color: '#b8ffb0',
    font: '700 13px/1.5 ui-monospace, Consolas, monospace',
    whiteSpace: 'pre',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(box);

  /** [when, gap since the refresh before] for every display refresh. */
  const refreshes: [number, number][] = [];
  let last = performance.now();
  const onRefresh = (t: number) => {
    refreshes.push([t, t - last]);
    last = t;
    requestAnimationFrame(onRefresh);
  };
  requestAnimationFrame(onRefresh);

  const drawn: number[] = [];
  let canvas: HTMLCanvasElement | null = null;
  void engine.init().then(() => {
    canvas = engine.app.canvas;
    const render = engine.app.render.bind(engine.app);
    engine.app.render = () => {
      drawn.push(performance.now());
      render();
    };
  });

  const updates: number[] = [];
  store.subscribe(() => updates.push(performance.now()));

  /** Frames the browser itself reports as long (50 ms or more), with what the main thread did in them. */
  const longFrames: [number, number][] = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longFrames.push([e.startTime, e.duration]);
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch {
    // Older browsers have no long-animation-frame entries; the refresh gaps still tell the story.
  }

  const trim = <T>(list: T[], when: (x: T) => number, now: number) => {
    while (list.length && now - when(list[0]) > WINDOW) list.shift();
  };

  window.setInterval(() => {
    const now = performance.now();
    trim(refreshes, (x) => x[0], now);
    trim(drawn, (x) => x, now);
    trim(updates, (x) => x, now);
    trim(longFrames, (x) => x[0], now);
    const lastSecond = (t: number) => now - t <= 1000;
    const fps = refreshes.filter(([t]) => lastSecond(t)).length;
    const mapFps = drawn.filter(lastSecond).length;
    const worst = refreshes.reduce((m, [, gap]) => Math.max(m, gap), 0);
    const stutters = refreshes.filter(([, gap]) => gap > 34).length;
    const longest = longFrames.reduce((m, [, d]) => Math.max(m, d), 0);
    box.textContent = [
      `화면 ${fps} fps · 지도 ${engine.isCovered() ? '쉼' : `${mapFps} fps`}`,
      `최근 10초 끊김 ${stutters}번 · 최악 ${Math.round(worst)}ms`,
      `긴 프레임 ${longFrames.length}번${longFrames.length ? ` · 최대 ${Math.round(longest)}ms` : ''}`,
      `화면 갱신 ${updates.filter(lastSecond).length}번/초`,
      canvas ? `지도 해상도 ${Math.round(engine.mapScale * 100)}% · ${canvas.width}×${canvas.height}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, 500);
}
