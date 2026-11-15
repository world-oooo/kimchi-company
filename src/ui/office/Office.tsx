// Head office. Time stands still while the chief executive is in the building.
import { useLayoutEffect, useRef, useState } from 'react';
import { ROLES } from '../../data/people';
import { TAB_FEATURE, useStore, type OfficeTab } from '../../game/store';
import { execOf } from '../../sim/effects';
import { FEATURE } from '../../sim/unlock';
import type { ExecRole, GameState } from '../../sim/types';
import { Icon } from '../Icon';
import { launchVars } from '../motion';
import { asset, dateOf, eok } from '../util';
import { Finance } from './Finance';
import { Global } from './Global';
import { Home } from './Home';
import { News } from './News';
import { Ops } from './Ops';
import { Face } from './parts';
import { People } from './People';
import { Rivals } from './Rivals';
import { Rnd } from './Rnd';
import { Sales } from './Sales';
import { Stock } from './Stock';
import { useDialogFocus } from '../focus';

export const OFFICE_TABS: { id: OfficeTab; label: string; short: string; icon: string; image: string; role?: ExecRole; roles?: ExecRole[] }[] = [
  { id: 'home', label: '대표이사실', short: '대표', icon: 'seal', image: 'ceo_office' },
  { id: 'global', label: '해외사업본부', short: '해외', icon: 'globe', image: 'dept_market', role: 'global' },
  { id: 'sales', label: '영업·마케팅본부', short: '영업', icon: 'supermarket', image: 'dept_brand', roles: ['sales', 'marketing'] },
  { id: 'ops', label: '생산본부', short: '생산', icon: 'factorygear', image: 'warehouse', role: 'ops' },
  { id: 'rnd', label: '김치연구소', short: '연구', icon: 'lab', image: 'dept_rnd', role: 'rnd' },
  { id: 'people', label: '인사실', short: '인사', icon: 'orgchart', image: 'interview' },
  { id: 'finance', label: '재무실', short: '재무', icon: 'bank', image: 'dept_finance', role: 'finance' },
  { id: 'stock', label: '주식·IR', short: '주식', icon: 'candles', image: 'boardroom' },
  { id: 'rivals', label: '경쟁사 동향', short: '경쟁', icon: 'pricewar', image: 'rival_launch' },
  { id: 'news', label: '회사 소식', short: '소식', icon: 'report', image: 'dept_brand' },
];

function NavFace({ game, tab }: { game: GameState; tab: (typeof OFFICE_TABS)[number] }) {
  const roles = tab.roles ?? (tab.role ? [tab.role] : []);
  const people = roles.map((r) => execOf(game, r)).filter((e) => !!e);
  if (!roles.length) return null;
  return (
    <span className="nav-faces" title={roles.map((r) => `${ROLES[r].name} ${execOf(game, r)?.name ?? '공석'}`).join(', ')}>
      {people.map((e) => (
        <Face key={e.id} face={e.face} size="1.5em" />
      ))}
      {people.length < roles.length && <i className="nav-vacant">공석</i>}
    </span>
  );
}

export function Office({ game, tab, leaving, inert }: { game: GameState; tab: OfficeTab; leaving?: boolean; inert?: boolean }) {
  const s = useStore();
  const box = useDialogFocus<HTMLDivElement>();
  const def = OFFICE_TABS.find((x) => x.id === tab) ?? OFFICE_TABS[0];
  const inbox = game.inbox.length;
  // The company's seal: up to four letters of its name, read top to bottom from the right like a dojang.
  const seal = [...game.name.replace(/\s/g, '')].slice(0, 4);
  // The red highlight glides from the old department to the new one instead of jumping.
  const nav = useRef<HTMLElement>(null);
  const [glide, setGlide] = useState<{ y: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const on = nav.current?.querySelector<HTMLElement>(':scope > button.on');
    if (on) setGlide({ y: on.offsetTop, h: on.offsetHeight });
  }, [tab]);
  return (
    <div className={`office launch ${leaving ? 'leaving' : ''}`} data-tab={tab} style={launchVars()} role="dialog" aria-modal="true" aria-label="본사" inert={inert} ref={box} tabIndex={-1}>
      <aside className="office-nav" ref={nav}>
        {glide && <i className="nav-glide" style={{ transform: `translateY(${glide.y}px)`, height: glide.h }} aria-hidden />}
        <div className="office-brand">
          <span className={`brand-seal n${seal.length}`} aria-hidden>
            {seal.map((c, i) => (
              <i key={i}>{c}</i>
            ))}
          </span>
          <div>
            <small>주식회사</small>
            <b>{game.name}</b>
            <em>{dateOf(game.day)}</em>
          </div>
        </div>
        {OFFICE_TABS.map((x) => {
          const open = s.tabOpen(x.id);
          const feature = TAB_FEATURE[x.id];
          return (
            <button key={x.id} data-tab={x.id} className={`${x.id === tab ? 'on' : ''} ${open ? '' : 'locked'}`} onClick={() => s.openOffice(x.id)} title={open || !feature ? undefined : FEATURE[feature].hint}>
              <span className="nav-ico" aria-hidden>
                <Icon name={open ? x.icon : 'lock'} />
              </span>
              <span>{x.label}</span>
              {/* A phone shows the departments as a strip of medallions with their short names. */}
              <small className="nav-short">{x.short}</small>
              {x.id === 'home' && inbox > 0 && <i className="nav-badge">{inbox}</i>}
              {open && feature && s.fresh.includes(feature) && <i className="nav-new">NEW</i>}
              {open && <NavFace game={game} tab={x} />}
            </button>
          );
        })}
        <button className="office-back" onClick={() => s.setPanel(null)}>
          <Icon name="globe" /> <span>지도로 돌아가기</span>
          <small className="nav-short">지도</small>
        </button>
      </aside>
      <main className="office-main">
        <header key={`head-${tab}`} className="office-head" data-tab={tab} style={{ backgroundImage: `linear-gradient(90deg, rgba(6,18,28,.97) 26%, rgba(6,18,28,.55) 58%, rgba(6,18,28,.15)), url(${asset(`images/moments/${def.image}.webp`)})` }}>
          <span className="head-ico" aria-hidden>
            <Icon name={def.icon} />
          </span>
          <div className="head-text">
            <h2>{def.label}</h2>
            <p>
              <span className="head-chip cash">
                <Icon name="coins" /> 현금 <b>{eok(game.cash)}</b>
              </span>
              <span className="head-chip">
                <i className="pause-mark" aria-hidden /> 본사에 있는 동안 시간이 멈춰요
              </span>
            </p>
          </div>
        </header>
        <div className="office-body" key={`body-${tab}`}>
          {tab === 'home' && <Home game={game} />}
          {tab === 'global' && <Global game={game} />}
          {tab === 'sales' && <Sales game={game} />}
          {tab === 'ops' && <Ops game={game} />}
          {tab === 'rnd' && <Rnd game={game} />}
          {tab === 'people' && <People game={game} />}
          {tab === 'finance' && <Finance game={game} />}
          {tab === 'stock' && <Stock game={game} />}
          {tab === 'rivals' && <Rivals game={game} />}
          {tab === 'news' && <News game={game} />}
        </div>
      </main>
    </div>
  );
}
