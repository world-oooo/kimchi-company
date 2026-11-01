import { useStore } from '../game/store';
import type { GameState } from '../sim/types';

interface Tip {
  id: string;
  when: (g: GameState) => boolean;
  text: string;
}

const TIPS: Tip[] = [
  { id: 'start', when: () => true, text: '배추김치 한 가지로 시작했어요. 나라를 눌러 정보원을 보내면 며칠 뒤 시장 보고서가 와요. 보고서를 보고 어떤 김치를 보낼지 정하세요.' },
  { id: 'pin', when: (g) => g.bubbles.length > 0, text: '지도에 뜬 핀을 누르면 자금을 얻어요. 오래 두면 사라져요.' },
  { id: 'lab', when: (g) => g.cash >= 10 && !g.sites.some((x) => x.kind === 'lab'), text: '자금이 모였어요. 나라를 눌러 연구소를 지으세요. 연구소가 있어야 깍두기, 열무김치 같은 새 김치를 개발할 수 있어요.' },
  { id: 'product', when: (g) => g.sites.some((x) => x.kind === 'lab' && x.readyOn <= g.day), text: '연구소가 문을 열었어요. 왼쪽 아래를 눌러 제품 탭에서 새 김치를 개발하세요.' },
  { id: 'evolve', when: (g) => g.cash >= 9 && Object.keys(g.traits).length === 0, text: '왼쪽 아래를 누르거나 E 키로 유통과 맛을 개량하세요. 개량 화면에서는 시간이 멈춰요.' },
  { id: 'importers', when: (g) => g.day > 60 && g.countries.some((c) => c.firstDay >= 0 && c.sent === null), text: '김치를 직접 보내지 않은 나라에서는 수입상이 조금씩만 팔아요. 보고서를 받아 직접 보내면 대형 매장에 들어가요.' },
  { id: 'corp', when: (g) => g.day > 150 && g.corps.length === 0 && g.countries.some((c) => c.report >= 0 && c.i > 1e6), text: '잘 팔리는 나라에 현지 법인을 세우세요. 판매가 늘고, 현지 주가가 오르내리고, 매달 배당이 들어와요.' },
  { id: 'stock', when: (g) => g.day > 180, text: '오른쪽 위 주가를 누르면 주식 화면이 열려요. 유상증자로 자금을 끌어올 수 있지만 주식이 늘어 주가가 내려가요.' },
  { id: 'addict', when: (g) => g.detected, text: '중독성은 세계에 다 퍼진 뒤에 올리세요. 고객은 소문을 내지만 단골은 조용히 사 먹기만 해요. 너무 일찍 굳히면 입소문이 멈춰요.' },
  { id: 'rival', when: (g) => g.rivalStarted && g.rival > 3, text: '경쟁사 대항마가 나오면 고객이 떠나요. 경영 탭의 레시피 특허와 개편으로 늦추세요.' },
];

export function Tips({ game }: { game: GameState }) {
  const s = useStore();
  if (!s.settings.tips || !s.timeRunning) return null;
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
