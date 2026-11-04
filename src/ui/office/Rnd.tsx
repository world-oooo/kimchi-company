// The kimchi laboratories and what they can work on.
import { PROJECTS, type Project } from '../../data/rnd';
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { canBuild, canResearch, freeLab, researchCost, researchDays, siteCost } from '../../sim/ops';
import type { GameState } from '../../sim/types';
import { Icon } from '../Icon';
import { eok } from '../util';
import { HeadOf } from './parts';

function ProjectCard({ p, game }: { p: Project; game: GameState }) {
  const s = useStore();
  const dev = game.devs.find((d) => d.project === p.id);
  const done = game.done[p.id];
  const locked = !p.needs.every((n) => game.done[n]);
  const needNames = p.needs.filter((n) => !game.done[n]).map((n) => PROJECTS.find((x) => x.id === n)!.name);
  const lab = freeLab(game);
  const days = researchDays(game, p.id, lab >= 0 ? lab : game.startCountry);
  return (
    <button className={`project ${done ? 'done' : ''} ${dev ? 'busy' : ''}`} disabled={done || !!dev || !canResearch(game, p.id)} onClick={() => s.dispatch({ type: 'research', project: p.id })} title={p.desc}>
      <Icon name={p.icon} size="1.7em" />
      <b>{p.name}</b>
      <small>{done ? '완료' : dev ? `개발 중 · ${dev.done - game.day}일` : locked ? `먼저: ${needNames.join(', ')}` : `${eok(researchCost(game, p.id))} · ${days}일`}</small>
      <span className="project-desc">{p.desc}</span>
    </button>
  );
}

export function Rnd({ game }: { game: GameState }) {
  const s = useStore();
  const labs = game.sites.filter((x) => x.kind === 'lab');
  const home = game.startCountry;
  const groups: { id: Project['group']; label: string }[] = [
    { id: 'product', label: '새 김치' },
    { id: 'market', label: '시장 맞춤' },
    { id: 'tech', label: '기술' },
  ];
  return (
    <>
      <HeadOf role="rnd" game={game} />
      <section className="box full">
        <h3>연구소 {labs.length}곳</h3>
        <div className="row-wrap">
          {labs.map((x) => {
            const dev = game.devs.find((d) => d.lab === x.country);
            return (
              <div className="lab-card" key={x.country}>
                <Icon name="lab" size="1.4em" />
                <b>{COUNTRIES[x.country].name}</b>
                <small>{x.readyOn > game.day ? `공사 중 · ${x.readyOn - game.day}일` : dev ? `${PROJECTS.find((p) => p.id === dev.project)!.name} 개발 중 · ${dev.done - game.day}일` : '비어 있어요'}</small>
              </div>
            );
          })}
          {!labs.length && (
            <button className="btn primary" disabled={!canBuild(game, 'lab', home)} onClick={() => s.dispatch({ type: 'build', kind: 'lab', country: home })}>
              본사에 연구소 짓기 {eok(siteCost(game, 'lab', home))}
            </button>
          )}
          {labs.length > 0 && <small className="dim">연구소 하나가 한 과제씩 맡아요. 연구원 8명이 일해요. 나라 카드에서 더 지으면 그 권역 입맛에도 맞춰져요.</small>}
        </div>
      </section>
      {groups.map((g) => (
        <section className="box full" key={g.id}>
          <h3>{g.label}</h3>
          <div className="projects">
            {PROJECTS.filter((p) => p.group === g.id).map((p) => (
              <ProjectCard key={p.id} p={p} game={game} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
