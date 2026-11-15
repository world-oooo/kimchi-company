// Map lenses: the same world coloured by one number per country instead of by customers, the way
// strategy games lay an overlay over their map. Taste (what a country thinks of our best kimchi there,
// as far as we know), last month's profit, the rivals' grip, what our informants know, and how full the
// shelves are. The buttons stand at the left edge of the map, with a legend for the lens that is on.
import { useEffect } from 'react';
import { KIMCHIS } from '../data/kimchis';
import { COUNTRIES, COUNTRY_COUNT } from '../data/world';
import { store, useStore, type LensId } from '../game/store';
import { engine } from '../render/engine';
import { hasProduct } from '../sim/market';
import { believedPref } from '../sim/ops';
import type { GameState } from '../sim/types';
import { Icon } from './Icon';
import { PHONE_QUERY, useMedia } from '../game/phone';

interface LensDef {
  id: LensId;
  name: string;
  icon: string;
  /** What the colours mean, low end first. */
  low: string;
  high: string;
  grey?: string;
  about: string;
  colors?: [number, number, number];
  values?: (g: GameState) => Float32Array;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const active = (g: GameState, k: number) => k === g.startCountry || g.countries[k].mode !== 'none';

function each(fill: (k: number) => number): Float32Array {
  const out = new Float32Array(COUNTRY_COUNT);
  for (let k = 0; k < COUNTRY_COUNT; k++) out[k] = fill(k);
  return out;
}

export const LENSES: LensDef[] = [
  { id: 'share', name: '고객', icon: 'customer', low: '경쟁사 고객', high: '우리 고객', about: '주·도마다 우리 고객과 경쟁사 고객의 비율대로 색이 섞여요. 기본 지도예요.' },
  {
    id: 'taste',
    name: '취향',
    icon: 'chili',
    low: '안 맞아요',
    high: '아주 잘 맞아요',
    grey: '보고서 없음',
    about: '우리가 가진 김치 가운데 그 나라 입맛에 가장 맞는 것이 얼마나 맞는지예요. 정보원 보고서로 아는 나라만 칠해져요.',
    colors: [0xc8323c, 0xe8c547, 0x2fbf71],
    values: (g) =>
      each((k) => {
        let best = -1;
        KIMCHIS.forEach((p, i) => {
          if (!hasProduct(g, p.id)) return;
          const v = believedPref(g, k, i);
          if (v !== null && v > best) best = v;
        });
        return best < 0 ? NaN : clamp((best - 0.15) / 0.7);
      }),
  },
  {
    id: 'profit',
    name: '이익',
    icon: 'coins',
    low: '적자',
    high: '흑자',
    grey: '진출 안 함',
    about: '지난달 나라별 이익이에요. 가운데 연한 노란색이 0 근처예요.',
    colors: [0xd23a3a, 0xd8cf9a, 0x2fbf71],
    values: (g) => {
      let scale = 0.5;
      g.countries.forEach((c, k) => {
        if (active(g, k)) scale = Math.max(scale, Math.abs(c.last.profit));
      });
      // A soft curve, so a country making a fifth of the best one's profit still reads clearly green.
      return each((k) => (active(g, k) ? clamp(0.5 + 0.5 * Math.tanh((2.5 * g.countries[k].last.profit) / scale)) : NaN));
    },
  },
  {
    id: 'rival',
    name: '경쟁',
    icon: 'pricewar',
    low: '경쟁사 약함',
    high: '경쟁사 강함',
    grey: '김치를 거의 안 먹어요',
    about: '그 나라에서 김치를 사 먹는 사람 가운데 경쟁사 고객의 비율이에요.',
    colors: [0x2a3c4c, 0x2a8ea3, 0x3fe6f2],
    values: (g) =>
      each((k) => {
        const c = g.countries[k];
        const all = c.i + c.d + c.c;
        return all < COUNTRIES[k].pop * 1e-4 ? NaN : clamp(c.c / all);
      }),
  },
  {
    id: 'intel',
    name: '정보',
    icon: 'informant',
    low: '책상 조사',
    high: '소비자 패널',
    grey: '모름',
    about: '정보원 보고서가 있는 나라와, 그 조사가 얼마나 꼼꼼했는지예요. 꼼꼼할수록 취향을 정확히 알아요.',
    colors: [0x8a6a33, 0xdcb76c, 0xf8f0d0],
    values: (g) => each((k) => (k === g.startCountry ? 1 : g.countries[k].intel ? (g.countries[k].intel!.level - 1) / 2 : NaN)),
  },
  {
    id: 'supply',
    name: '공급',
    icon: 'factorygear',
    low: '매대가 비어요',
    high: '넉넉해요',
    grey: '직접 팔지 않아요',
    about: '어제 주문 가운데 채운 비율이에요. 비면 단골이 떠나요. 공장을 늘리거나 가까운 곳에 지으세요.',
    colors: [0xd23a3a, 0xe8c547, 0x2fbf71],
    values: (g) => each((k) => (active(g, k) && g.countries[k].mode !== 'license' ? clamp((g.countries[k].fill - 0.6) / 0.4) : NaN)),
  },
];

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** The buttons, the legend, and the numbers sent to the map whenever the game moves on. */
export function LensBar({ game }: { game: GameState }) {
  const s = useStore();
  // Made for computer screens; the phone layout is left as it was.
  const phone = useMedia(PHONE_QUERY);
  const lens = LENSES.find((l) => l.id === s.lens) ?? LENSES[0];
  useEffect(() => {
    engine.setLens(!phone && lens.values ? lens.values(game) : null, lens.colors);
  }, [lens, game.day, game, phone]);
  useEffect(() => () => engine.setLens(null), []);
  if (phone) return null;
  return (
    <div className="lens-bar">
      <div className="lens-buttons" role="radiogroup" aria-label="지도 겹쳐 보기">
        {LENSES.map((l) => (
          <button key={l.id} role="radio" aria-checked={l.id === lens.id} className={l.id === lens.id ? 'on' : ''} onClick={() => store.setLens(l.id)} title={`${l.name}: ${l.about} (L로 바꾸기)`}>
            <Icon name={l.icon} />
            <span>{l.name}</span>
          </button>
        ))}
      </div>
      {lens.colors && (
        <div className="lens-legend" aria-live="polite">
          <b>{lens.name}</b>
          <i className="lens-ramp" style={{ background: `linear-gradient(90deg, ${lens.colors.map(hex).join(', ')})` }} />
          <span>
            <small>{lens.low}</small>
            <small>{lens.high}</small>
          </span>
          {lens.grey && (
            <span className="lens-grey">
              <i />
              {lens.grey}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
