import { useStore } from '../game/store';
import { ipoReady, listed } from '../sim/equity';
import type { GameState } from '../sim/types';

interface Tip {
  id: string;
  when: (g: GameState) => boolean;
  text: string;
}

const TIPS: Tip[] = [
  { id: 'start', when: () => true, text: '당신은 이 회사의 대표이사예요. 지분 100%, 공장 하나, 배추김치 하나로 시작해요. 아래 "인사" 버튼에서 본부장부터 영입하세요. 본부장이 생기면 그 부서가 기안을 올려요.' },
  { id: 'map', when: (g) => g.day > 10, text: '나라를 누르면 시장 카드가 열려요. 정보원을 보내면 그 나라가 어떤 김치를 좋아하는지 보고서가 와요.' },
  { id: 'tray', when: (g) => g.inbox.length > 0, text: '결재함에 기안이 올라왔어요. 대표이사실에서 승인하면 바로 집행돼요. 30일이 지나면 폐기돼요.' },
  { id: 'capacity', when: (g) => g.countries.some((c) => c.mode !== 'none' && c.mode !== 'license' && c.fill < 0.92), text: '김치가 모자라요. 매대가 비면 단골이 떠나요. 생산본부에서 증설하거나, 돈이 모자라면 재무실에서 빌리세요.' },
  { id: 'lab', when: (g) => g.day > 120 && !g.sites.some((x) => x.kind === 'lab'), text: '배추김치를 싫어하는 나라에는 다른 김치가 필요해요. 김치연구소를 지으세요.' },
  { id: 'plan', when: (g) => g.desk.some((d) => d.kind === 'plan'), text: '사업계획은 이사회와 시장에 하는 약속이에요. 크게 약속하면 주가가 바로 오르지만, 못 지키면 크게 떨어져요.' },
  { id: 'vc', when: (g) => g.equity.rounds.length > 0, text: '투자를 받으면 돈은 생기지만 지분이 줄어요. 창업자 쪽 의결권이 절반 아래로 내려가면 이사회가 대표를 해임할 수 있어요.' },
  { id: 'ipo', when: (g) => ipoReady(g), text: '상장 요건을 채웠어요. 주식·IR에서 상장을 추진하면 공모로 큰돈이 들어와요.' },
  { id: 'listed', when: (g) => listed(g), text: '상장사가 됐어요. 분기마다 실적이 컨센서스와 비교되고, 3월마다 주주총회가 열려요. 배당 정책은 주식·IR에서 정해요.' },
];

export function Tips({ game }: { game: GameState }) {
  const s = useStore();
  if (!s.settings.tips || s.panel) return null;
  const tip = TIPS.find((t) => !s.profile.tipsSeen.includes(t.id) && t.when(game));
  if (!tip) return null;
  return (
    <div className="tip" role="status">
      <p>{tip.text}</p>
      <button className="link" onClick={() => s.dismissTip(tip.id)}>
        알겠어요
      </button>
    </div>
  );
}
