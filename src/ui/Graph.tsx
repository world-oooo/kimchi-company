import type { HistoryPoint, Ledger } from '../sim/types';
import { netOf } from '../sim/finance';

/** Monthly sales as bars, profit as a line through them. */
export function LedgerChart({ ledgers, height = 170 }: { ledgers: Ledger[]; height?: number }) {
  const W = 800;
  const H = height;
  const list = ledgers.slice(-36);
  if (list.length < 2) return <div className="graph-empty" style={{ height: H }}>두 달쯤 지나면 여기에 손익이 나타나요</div>;
  const nets = list.map(netOf);
  const top = Math.max(1, ...list.map((l) => l.revenue), ...nets);
  const low = Math.min(0, ...nets);
  const y = (v: number) => H - ((v - low) / (top - low)) * H;
  const bar = W / list.length;
  const line = nets.map((n, i) => `${i ? 'L' : 'M'}${(i * bar + bar / 2).toFixed(1)},${y(n).toFixed(1)}`).join('');
  return (
    <figure className="ledger-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="월별 매출과 순이익">
        {list.map((l, i) => (
          <rect key={l.day} x={i * bar + bar * 0.14} width={bar * 0.72} y={y(l.revenue)} height={Math.max(1, y(0) - y(l.revenue))} className="bar-rev" />
        ))}
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="zero" />
        <path d={line} className="line-net" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption>
        <i className="k-rev" />
        월 매출
        <i className="k-net" />
        월 순이익
        <em>최근 {list.length}개월</em>
      </figcaption>
    </figure>
  );
}

/** The share price, or what the company would fetch before it lists. */
export function PriceChart({ history, height = 120 }: { history: HistoryPoint[]; height?: number }) {
  const W = 600;
  const H = height;
  if (history.length < 2) return <div className="graph-empty" style={{ height: H }}>기록이 쌓이면 나타나요</div>;
  const prices = history.map((p) => p.price);
  const low = Math.min(...prices) * 0.92;
  const high = Math.max(...prices) * 1.05;
  const lastDay = history[history.length - 1].day;
  const firstDay = history[0].day;
  const x = (day: number) => ((day - firstDay) / Math.max(1, lastDay - firstDay)) * W;
  const line = history.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${(H - ((p.price - low) / Math.max(1, high - low)) * H).toFixed(1)}`).join('');
  return (
    <svg className="price-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="주가 변화">
      <path d={`${line}L${W},${H}L0,${H}Z`} className="price-area" />
      <path d={line} className="price-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
