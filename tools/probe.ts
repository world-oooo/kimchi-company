import { playBotState, playBot } from './bot';
import { COUNTRIES } from '../src/data/world';
import { netOf, trailing } from '../src/sim/finance';
import { netPrice, shelfPrice, unitCost, nearestFactory, tradeRate } from '../src/sim/market';

for (const blind of [false, true]) {
  const r = playBot({ seed: 3000, blind }, 360 * 8);
  console.log(blind ? 'BLIND' : 'INFORMED', r.reason, 'rev', Math.round(r.revenue), 'net', Math.round(r.net), 'countries', r.countries, 'cust', Math.round(r.customers / 1e6), 'tons', r.tons, 'debt', Math.round(r.debt));
  r.years.forEach((y) => console.log('  ', y));
  const s = playBotState({ seed: 3000, blind }, 360 * 8);
  const y = trailing(s);
  console.log('  P&L', Object.entries(y).filter(([k]) => k !== 'day').map(([k, v]) => `${k} ${Math.round(v as number)}`).join(' '));
  const top = s.countries.map((c, k) => ({ c, k })).filter((x) => x.c.mode !== 'none').sort((a, b) => b.c.last.revenue - a.c.last.revenue).slice(0, 8);
  for (const { c, k } of top) {
    const f = nearestFactory(s, k);
    const u = unitCost(s, f, k);
    console.log('  ', COUNTRIES[k].id, c.mode, c.lineup.join(','), 'appeal', c.appeal.toFixed(2), 'cov', c.coverage.toFixed(2), 'pot', Math.round(c.potential / 1e6), 'M held', Math.round((c.i + c.d) / 1e6), 'fill', c.fill.toFixed(2), 'rev', c.last.revenue.toFixed(1), 'prof', c.last.profit.toFixed(1), 'shelf', Math.round(shelfPrice(s, k)), 'net', Math.round(netPrice(s, k)), 'trade', tradeRate(c).toFixed(2), 'cogs', Math.round(u.cogs), 'fr', Math.round(u.freight), 'tar', Math.round(u.tariff));
  }
  console.log('  net', Math.round(netOf(y)));
}
