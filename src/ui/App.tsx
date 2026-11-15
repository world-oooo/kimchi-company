import { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../game/store';
import { engine } from '../render/engine';
import { AppBoundary } from './Boundary';
import { EndScreen } from './EndScreen';
import { NameScreen } from './NameScreen';
import { PlayScreen } from './PlayScreen';
import { SetupScreen } from './SetupScreen';
import { TitleScreen } from './TitleScreen';
import { Tooltip } from './Tooltip';

/** The Pixi canvas is only attached while the map is on screen, which also stops its render loop. */
function MapHost({ visible }: { visible: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void engine.init().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const host = ref.current;
    if (!host || !ready || !visible) return;
    engine.attach(host);
    return () => engine.detach(host);
  }, [ready, visible]);
  return (
    <div className={`map-host ${visible ? 'on' : ''}`} ref={ref}>
      {visible && !ready && <div className="map-loading">지구를 불러오고 있어요</div>}
    </div>
  );
}

export function App() {
  const s = useStore();
  const mapOn = s.screen === 'play';
  return (
    <AppBoundary>
      <MapHost visible={mapOn} />
      {s.screen === 'title' && <TitleScreen />}
      {s.screen === 'name' && <NameScreen />}
      {s.screen === 'setup' && <SetupScreen />}
      {/* Keyed by the load, not by anything in the game: game.rng is the random generator's state and
          changes on most days, which remounted the whole map screen and restarted its entrance. */}
      {s.screen === 'play' && s.game && <PlayScreen key={s.gameKey} />}
      {s.screen === 'end' && store.game && <EndScreen />}
      <Tooltip />
    </AppBoundary>
  );
}
