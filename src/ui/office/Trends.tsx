// "추세": the company's numbers over time on one chart, from the record the game keeps every six days
// (customers, ours and the rivals'; countries; monthly sales and profit; cash; the share price). Pick
// what to look at and how far back; pointing at the chart reads the numbers off that day.
import { useMemo, useState, type PointerEvent } from 'react';
import type { GameState, HistoryPoint } from '../../sim/types';
import { dateOf, eok, people, won } from '../util';

type MetricId = 'customers' | 'countries' | 'money' | 'cash' | 'price';

interface Line {
  label: string;
  className: string;
  value: (p: HistoryPoint) => number;
}

interface Metric {
  id: MetricId;
  name: string;
  lines: Line[];
  format: (v: number) => string;
  /** Always show zero on the scale (counts and money); prices float. */
  fromZero: boolean;
}

const METRICS: Metric[] = [
  {
    id: 'customers',
    name: '고객',
    lines: [
      { label: '우리 고객', className: 'ours', value: (p) => p.customers + p.loyal },
      { label: '경쟁사 고객', className: 'rival', value: (p) => p.rival },
    ],
    format: (v) => `${people(v)}명`,
    fromZero: true,
  },
  { id: 'countries', name: '진출국', lines: [{ label: '진출 국가', className: 'ours', value: (p) => p.countries }], format: (v) => `${Math.round(v)}개국`, fromZero: true },
  {
    id: 'money',
    name: '매출·이익',
    lines: [
      { label: '월 매출', className: 'gold', value: (p) => p.revenue },
      { label: '월 순이익', className: 'ours', value: (p) => p.net },
    ],
    format: eok,
    fromZero: true,
  },
  { id: 'cash', name: '현금', lines: [{ label: '현금', className: 'gold', value: (p) => p.cash }], format: eok, fromZero: true },
  { id: 'price', name: '주가', lines: [{ label: '주가 (상장 전에는 기업가치로 매긴 값)', className: 'ours', value: (p) => p.price }], format: won, fromZero: false },
];

const W = 900;
const H = 220;

export function Trends({ game }: { game: GameState }) {
  const [metricId, setMetric] = useState<MetricId>('customers');
  const [recent, setRecent] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const metric = METRICS.find((m) => m.id === metricId)!;
  const points = useMemo(() => (recent ? game.history.filter((p) => p.day > game.day - 360) : game.history), [game.history, game.history.length, game.day, recent]);
  if (points.length < 2) return <div className="graph-empty" style={{ height: 120 }}>한 달쯤 지나면 여기에 추세가 나타나요</div>;
  const first = points[0].day;
  const last = points[points.length - 1].day;
  const values = metric.lines.flatMap((l) => points.map(l.value));
  let low = Math.min(...values);
  let high = Math.max(...values);
  if (metric.fromZero) {
    low = Math.min(0, low);
    high = Math.max(high, 1);
  } else {
    const pad = (high - low) * 0.08 || high * 0.05 || 1;
    low -= pad;
    high += pad;
  }
  const x = (day: number) => ((day - first) / Math.max(1, last - first)) * W;
  const y = (v: number) => H - ((v - low) / Math.max(1e-9, high - low)) * H;
  // A tick at each new year.
  const years: number[] = [];
  for (let d = Math.ceil(first / 360) * 360; d <= last; d += 360) if (d > first) years.push(d);
  const point = at !== null ? points[at] : null;
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const day = first + ((e.clientX - box.left) / box.width) * (last - first);
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].day - day) < Math.abs(points[best].day - day)) best = i;
    setAt(best);
  };
  return (
    <div className="trends">
      <div className="trend-controls">
        <div className="seg" role="radiogroup" aria-label="볼 숫자">
          {METRICS.map((m) => (
            <button key={m.id} role="radio" aria-checked={m.id === metricId} className={m.id === metricId ? 'on' : ''} onClick={() => setMetric(m.id)}>
              {m.name}
            </button>
          ))}
        </div>
        <div className="seg" role="radiogroup" aria-label="기간">
          <button role="radio" aria-checked={!recent} className={!recent ? 'on' : ''} onClick={() => setRecent(false)}>
            전체
          </button>
          <button role="radio" aria-checked={recent} className={recent ? 'on' : ''} onClick={() => setRecent(true)}>
            최근 1년
          </button>
        </div>
      </div>
      <figure className="trend-chart">
        <div className="trend-scale" aria-hidden>
          <span>{metric.format(high)}</span>
          <span>{metric.format(low)}</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${metric.name} 추세`} onPointerMove={onMove} onPointerLeave={() => setAt(null)}>
          {years.map((d) => (
            <line key={d} x1={x(d)} x2={x(d)} y1={0} y2={H} className="trend-year" />
          ))}
          {low < 0 && <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="zero" />}
          {metric.lines.map((l) => (
            <path key={l.label} d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(l.value(p)).toFixed(1)}`).join('')} className={`trend-line ${l.className}`} vectorEffect="non-scaling-stroke" />
          ))}
          {point && <line x1={x(point.day)} x2={x(point.day)} y1={0} y2={H} className="trend-at" />}
        </svg>
        <figcaption>
          {metric.lines.map((l) => (
            <span key={l.label}>
              <i className={`trend-key ${l.className}`} />
              {l.label} <b>{metric.format(l.value(point ?? points[points.length - 1]))}</b>
            </span>
          ))}
          <em>{point ? dateOf(point.day) : `${dateOf(first)} ~ ${dateOf(last)}`}</em>
        </figcaption>
      </figure>
    </div>
  );
}
