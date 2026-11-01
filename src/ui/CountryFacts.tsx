import { COUNTRIES } from '../data/world';
import { FLAG, type GameState } from '../sim/types';
import { Icon } from './Icon';
import { people } from './util';

export function countryTags(k: number): string[] {
  const c = COUNTRIES[k];
  const tags: string[] = [];
  tags.push(c.rich > 0.72 ? '부유함' : c.rich < 0.3 ? '가난함' : '중간 소득');
  tags.push(c.urban > 0.68 ? '도시 위주' : c.urban < 0.42 ? '농촌 위주' : '도시와 농촌');
  if (c.hot > 0.4) tags.push('더움');
  else if (c.cold > 0.35) tags.push('추움');
  else tags.push('온화함');
  if (c.humid > 0.4) tags.push('습함');
  else if (c.arid > 0.4) tags.push('건조함');
  return tags;
}

export function PopulationBar({ h, i, d, c }: { h: number; i: number; d: number; c: number }) {
  const total = Math.max(1, h + i + d + c);
  return (
    <span className="pop-bar" role="img" aria-label={`미개척 ${people(h)}, 고객 ${people(i)}, 단골 ${people(d)}, 경쟁사로 이탈 ${people(c)}`}>
      <i className="b-h" style={{ width: `${(h / total) * 100}%` }} />
      <i className="b-c" style={{ width: `${(c / total) * 100}%` }} />
      <i className="b-i" style={{ width: `${(i / total) * 100}%` }} />
      <i className="b-d" style={{ width: `${(d / total) * 100}%` }} />
    </span>
  );
}

const STATUS: { flag: number; icon: string; label: string }[] = [
  { flag: FLAG.CONQUERED, icon: 'conquer', label: '시장 장악' },
  { flag: FLAG.MARTIAL, icon: 'gavel', label: '비상 규제' },
  { flag: FLAG.BORDER, icon: 'gate', label: '국경 봉쇄' },
  { flag: FLAG.INSPECTION, icon: 'inspect', label: '위생 조사' },
  { flag: FLAG.CAMPAIGN, icon: 'megaphone', label: '자국산 캠페인' },
];

export function Routes({ k, game }: { k: number; game: GameState | null }) {
  const def = COUNTRIES[k];
  const flags = game?.countries[k].flags ?? 0;
  const air = def.airports.length > 0;
  const sea = def.ports.length > 0;
  return (
    <span className="routes">
      <span className={`route ${!air ? 'none' : flags & FLAG.AIRPORT ? 'closed' : ''}`} title={!air ? '화물 공항 없음' : flags & FLAG.AIRPORT ? '항공 수입 금지' : '항공 수입 가능'}>
        <Icon name="plane" size="1.3em" />
      </span>
      <span className={`route ${!sea ? 'none' : flags & FLAG.PORT ? 'closed' : ''}`} title={!sea ? '화물 항구 없음' : flags & FLAG.PORT ? '항구 통관 중단' : '항구 통관 가능'}>
        <Icon name="ship" size="1.3em" />
      </span>
      <span className={`route ${def.neighbors.length === 0 ? 'none' : flags & FLAG.BORDER ? 'closed' : ''}`} title={def.neighbors.length === 0 ? '육로 이웃 없음' : flags & FLAG.BORDER ? '국경 봉쇄' : `이웃 ${def.neighbors.length}개국`}>
        <Icon name="gate" size="1.3em" />
      </span>
    </span>
  );
}

export function StatusChips({ k, game }: { k: number; game: GameState }) {
  const flags = game.countries[k].flags;
  const shown = STATUS.filter((x) => flags & x.flag);
  if (!shown.length) return null;
  return (
    <span className="status-chips">
      {shown.map((x) => (
        <span key={x.label} className="status-chip">
          <Icon name={x.icon} size="1.1em" />
          {x.label}
        </span>
      ))}
    </span>
  );
}

/** 위험, 주의, 보통, 좋음, 매우 좋음 as a small coloured chip. */
export function RatingChip({ rating, label }: { rating: number; label: string }) {
  return <span className={`rating-chip r${rating}`}>{label}</span>;
}
