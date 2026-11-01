import { TOTAL_POP } from '../data/world';
import type { HistoryPoint } from '../sim/types';

/** The whole company on one chart: stacked people, with the rival's progress as a line over the top. */
export function HistoryGraph({ history, height = 240 }: { history: HistoryPoint[]; height?: number }) {
  const W = 800;
  const H = height;
  if (history.length < 2) {
    return (
      <div className="graph-empty" style={{ height: H }}>
        기록이 쌓이면 여기에 그래프가 나타나요
      </div>
    );
  }
  const lastDay = history[history.length - 1].day;
  const x = (day: number) => (day / Math.max(1, lastDay)) * W;
  const y = (share: number) => H - share * H;
  const band = (lower: (p: HistoryPoint) => number, upper: (p: HistoryPoint) => number) => {
    const top = history.map((p) => `${x(p.day).toFixed(1)},${y(upper(p) / TOTAL_POP).toFixed(1)}`);
    const bottom = [...history].reverse().map((p) => `${x(p.day).toFixed(1)},${y(lower(p) / TOTAL_POP).toFixed(1)}`);
    return `M${top.join('L')}L${bottom.join('L')}Z`;
  };
  const rivalPath = history.filter((p) => p.rival > 0).map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(Math.min(1, p.rival)).toFixed(1)}`).join('');
  const ticks = [];
  const every = lastDay > 900 ? 360 : lastDay > 400 ? 180 : lastDay > 150 ? 60 : 30;
  for (let d = every; d < lastDay; d += every) ticks.push(d);
  return (
    <figure className="graph">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="날짜별 고객, 단골, 이탈 인구와 경쟁사 진행도">
        <path d={band(() => 0, (p) => p.loyal)} className="area-loyal" />
        <path d={band((p) => p.loyal, (p) => p.loyal + p.customers)} className="area-buzz" />
        <path d={band((p) => p.loyal + p.customers, (p) => p.loyal + p.customers + p.switched)} className="area-switched" />
        {ticks.map((d) => (
          <line key={d} x1={x(d)} x2={x(d)} y1={0} y2={H} className="tick" />
        ))}
        {rivalPath && <path d={rivalPath} className="line-rival" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="graph-axis">
        <span>0일</span>
        {ticks.map((d) => (
          <span key={d} style={{ left: `${(d / lastDay) * 100}%` }}>
            {d}일
          </span>
        ))}
      </div>
      <figcaption>
        <i className="k-buzz" />
        고객
        <i className="k-loyal" />
        단골
        <i className="k-switched" />
        이탈
        <i className="k-rival" />
        경쟁사 진행
      </figcaption>
    </figure>
  );
}

/** A small line of recent prices, for the stock board. */
export function Sparkline({ values }: { values: number[] }) {
  const W = 100;
  const H = 28;
  if (values.length < 2) return <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} aria-hidden />;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const range = Math.max(1, high - low);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * W).toFixed(1)},${(H - 2 - ((v - low) / range) * (H - 4)).toFixed(1)}`).join('');
  const up = values[values.length - 1] >= values[0];
  return (
    <svg className={`sparkline ${up ? 'up' : 'down'}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path d={line} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The share price over time. */
export function PriceChart({ history, height = 120 }: { history: HistoryPoint[]; height?: number }) {
  const W = 600;
  const H = height;
  if (history.length < 2) return <div className="graph-empty" style={{ height: H }}>거래 기록이 쌓이면 나타나요</div>;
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
