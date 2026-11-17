import { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../game/store';
import { ipoReady, listed } from '../sim/equity';
import { affordable } from '../sim/skills';
import { isOpen } from '../sim/unlock';
import type { GameState } from '../sim/types';

interface Tip {
  id: string;
  when: (g: GameState, s: typeof store) => boolean;
  text: string;
}

const learnt = (g: GameState) => Object.keys(g.done).length;

const TIPS: Tip[] = [
  { id: 'coins', when: (g) => g.coins.length > 0 && g.rpFrom.coins + g.rpFrom.firsts === 0, text: '지도에 꽂힌 핀이 동전이에요. 누르면 연구 포인트가 돼요. 오른쪽 아래 "전체 수확"을 누르면 한 번에 다 모아요.' },
  { id: 'skill', when: (g) => affordable(g).length > 0 && !g.warned.firstSkill, text: '연구 포인트로 배울 수 있는 스킬이 생겼어요. 아래 "스킬" 버튼을 누르고, 빛나는 스킬을 골라 배워 보세요.' },
  { id: 'map', when: (g) => isOpen(g, 'global') && g.totals.active < 2 && g.informants.length === 0, text: '나라를 누르면 시장 카드가 열려요. 정보원을 보내면 그 나라가 어떤 김치를 좋아하는지 보고서가 와요. 수입상 계약은 조사 없이도 할 수 있어요.' },
  { id: 'hire', when: (g) => isOpen(g, 'people') && g.people.execs.length === 0, text: '아래 "인사" 버튼에서 본부장을 영입하세요. 본부장이 생기면 그 부서가 알아서 기안을 올려요.' },
  { id: 'tray', when: (g) => g.inbox.length > 0, text: '결재함에 기안이 올라왔어요. 대표이사실에서 승인하면 바로 집행돼요. 30일이 지나면 폐기돼요.' },
  { id: 'notes', when: (_g, s) => s.notes.length > 0, text: '보고서, 실적, 스파이 성과, 호재와 악재는 오른쪽 알림에 쌓이고 시간은 계속 흘러요. 누르면 자세히 보고, ×로 지워요. 시간을 멈추는 건 결재 서류와 큰 일뿐이에요.' },
  { id: 'capacity', when: (g) => isOpen(g, 'ops') && g.countries.some((c) => c.mode !== 'none' && c.mode !== 'license' && c.fill < 0.92), text: '김치가 모자라요. 매대가 비면 단골이 떠나요. 품절 알림이나 생산본부의 품절 점검에서 원인을 보고 고르세요: 공장이 꽉 차면 증설, 라인이 남는데 창고가 비면 재고 목표, 김치가 못 가면 출하 경로.' },
  { id: 'lab', when: (g) => g.day > 60 && learnt(g) >= 2 && !g.sites.some((x) => x.kind === 'lab'), text: '동전만으로는 연구가 더뎌요. 스킬 트리 화면이나 본사의 김치연구소에서 연구소를 지으면 매달 연구 포인트가 들어와요.' },
  { id: 'spy', when: (g) => !!g.done.spy && g.spies.length === 0 && g.rpFrom.spies === 0, text: '산업 스파이를 배웠어요. "경쟁" 버튼에서 경쟁사를 고르고 스파이를 보내면 기밀을 빼 와 연구 포인트를 크게 얻어요. 들키면 벌금을 물어요.' },
  { id: 'plan', when: (g) => g.desk.some((d) => d.kind === 'plan'), text: '사업계획은 이사회와 시장에 하는 약속이에요. 크게 약속하면 주가가 바로 오르지만, 못 지키면 크게 떨어져요.' },
  { id: 'vc', when: (g) => g.equity.rounds.length > 0, text: '투자를 받으면 돈은 생기지만 지분이 줄어요. 창업자 쪽 의결권이 절반 아래로 내려가면 이사회가 대표를 해임할 수 있어요.' },
  { id: 'ipo', when: (g) => ipoReady(g), text: '상장 요건을 채웠어요. 주식·IR에서 상장을 추진하면 공모로 큰돈이 들어와요.' },
  { id: 'listed', when: (g) => listed(g), text: '상장사가 됐어요. 분기마다 실적이 컨센서스와 비교되고, 3월마다 주주총회가 열려요. 배당 정책은 주식·IR에서 정해요.' },
];

/** How long a memo's button waits after the memo changes under it, so a press meant for the last one cannot dismiss the next one unread. */
const ARM_MS = 900;

export function Tips({ game }: { game: GameState }) {
  const s = useStore();
  const hidden = !s.settings.tips || !!s.panel || s.cards.length > 0;
  const tip = hidden ? undefined : TIPS.find((t) => !s.profile.tipsSeen.includes(t.id) && t.when(game, s));
  const last = useRef<string | null>(null);
  const [armed, setArmed] = useState(true);
  useEffect(() => {
    if (!tip) return;
    const prev = last.current;
    last.current = tip.id;
    if (prev === null || prev === tip.id) return;
    // The memo before was done (its moment has passed), so it need not come back.
    const before = TIPS.find((t) => t.id === prev);
    if (before && !before.when(game, s)) s.dismissTip(before.id);
    setArmed(false);
    const id = window.setTimeout(() => setArmed(true), ARM_MS);
    return () => window.clearTimeout(id);
  }, [tip?.id]);
  if (!tip) return null;
  return (
    <div className="tip" role="status" key={tip.id}>
      <span className="tip-head">비서실 메모</span>
      <p>{tip.text}</p>
      <button className="tip-ok" disabled={!armed} onClick={() => s.dismissTip(tip.id)}>
        알겠어요
      </button>
    </div>
  );
}
