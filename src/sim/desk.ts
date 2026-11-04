// Papers only the chief executive can decide, and shocks from the outside world. Every paper's last
// option costs nothing and is always open, so a company with an empty till can still answer. Each
// one comes from something real food companies have run into (docs/조사.md).
import { josa, ro } from '../data/korean';
import { ROLES } from '../data/people';
import { COUNTRIES, countryIndex } from '../data/world';
import { EARNINGS, EQUITY, RAW_SHOCKS } from './constants';
import { execOf } from './effects';
import { acceptTerms, buyback, buybackCost, defend, haggle, holderById, listShares, redeem, redeemCost, withdrawIpo } from './equity';
import { setPlan } from './earnings';
import { book, pay } from './finance';
import { MARKETS, refreshAll } from './market';
import { pushNews } from './news';
import { strike } from './people';
import { stockKg } from './production';
import { chance, pick, random, range } from './rng';
import type { Doc, ExecRole, GameState } from './types';

export interface DocOption {
  label: string;
  /** What will happen, shown on the button so the choice is honest. */
  note: string;
  cost?: number;
  /** Why it cannot be chosen, if it cannot. */
  disabled?: string;
  apply: (s: GameState, doc: Doc) => void;
}

export interface DocDef {
  /** Who brings the paper: an executive's seat, the board, the union or the outside world. */
  from: ExecRole | 'board' | 'union' | 'outside';
  image: string;
  title: (s: GameState, doc: Doc) => string;
  body: (s: GameState, doc: Doc) => string;
  options: (s: GameState, doc: Doc) => DocOption[];
  /** For papers that arrive at random: when they make sense. */
  when?: (s: GameState) => boolean;
}

const num = (doc: Doc, key: string) => Number(doc.data[key] ?? 0);
const eok = (v: number) => (Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${Math.abs(v) >= 100 ? Math.round(v).toLocaleString('ko-KR') : v.toFixed(1).replace(/\.0$/, '')}억`);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const mood = (s: GameState, by: number) => {
  s.equity.sentiment += by;
};
const trust = (s: GameState, by: number) => {
  s.equity.confidence = Math.max(0, Math.min(100, s.equity.confidence + by));
};
const sales = (s: GameState, country: number, mul: number, days: number) => s.mods.push({ country, mul, until: s.day + days });
const monthlySales = (s: GameState) => s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;
const scaled = (s: GameState, base: number, share: number) => Math.max(base, monthlySales(s) * share);
const iso = (code: string) => countryIndex.get(code)!;
const present = (s: GameState, code: string) => s.countries[iso(code)].mode !== 'none';
const keep = (label: string, note: string, apply: (s: GameState, doc: Doc) => void = () => {}): DocOption => ({ label, note, apply });

const INCIDENTS = [
  { name: '이물질 신고', body: '소비자가 김치에서 비닐 조각이 나왔다며 사진을 올렸어요. 조회수가 빠르게 늘고 있어요.' },
  { name: '식중독균 검출', body: '학교 급식에 납품한 김치에서 노로바이러스가 나왔다는 검사 결과가 왔어요. 학생 수십 명이 탈이 났어요.' },
  { name: '포장 팽창', body: '유통 중에 발효 가스가 차서 포장이 부풀어 터졌다는 매장 항의가 이어져요.' },
];

export const DOCS: Record<string, DocDef> = {
  incident: {
    from: 'ops',
    image: 'inspection',
    title: (_s, d) => `${COUNTRIES[num(d, 'factory')].name} 공장 ${INCIDENTS[num(d, 'type')]?.name ?? '품질 사고'}`,
    body: (_s, d) => `${INCIDENTS[num(d, 'type')]?.body ?? ''} 오늘 안에 회사 입장을 정해야 해요.`,
    options: (s, d) => {
      const site = s.sites.find((x) => x.kind === 'factory' && x.country === num(d, 'factory'));
      const recall = scaled(s, 2, 0.12);
      return [
        {
          label: '전량 회수하고 사과한다',
          note: `${josa(eok(recall), '과', '와')} 공장 재고 전부. 신뢰는 지켜요`,
          cost: recall,
          apply: (st) => {
            if (site && site.stockValue > 0) {
              book(st, 'writeoff', site.stockValue);
              site.stockValue = 0;
              site.stock.fill(0);
            }
            mood(st, -0.02);
            trust(st, -2);
            sales(st, st.startCountry, 0.95, 60);
            pushNews(st, `${st.name}, 제품 자진 회수하고 공식 사과`, 1);
          },
        },
        {
          label: '문제 제품만 조용히 회수한다',
          note: `${eok(recall * 0.3)}. 셋 중 하나는 들통나서 일이 커져요`,
          cost: recall * 0.3,
          apply: (st) => {
            if (chance(st, 0.35)) {
              mood(st, -0.12);
              trust(st, -12);
              sales(st, -1, 0.82, 120);
              pushNews(st, `${st.name}, 축소 회수 논란. 소비자 단체 불매 선언`, 2);
            }
          },
        },
        keep('문제없다고 발표한다', '돈은 안 들어요. 절반 넘게 들통나서 세계 매출이 크게 줄고 이사회가 화를 내요', (st) => {
          if (chance(st, 0.55)) {
            mood(st, -0.2);
            trust(st, -25);
            st.equity.governance = Math.max(0, st.equity.governance - 0.2);
            sales(st, -1, 0.7, 150);
            pushNews(st, `${st.name} 위생 문제 은폐 드러나. 식약처 조사 착수`, 2);
          } else pushNews(st, `${st.name} 김치 논란, 조용히 가라앉아`, 0);
        }),
      ];
    },
  },

  wage: {
    from: 'union',
    image: 'union_talks',
    title: (_s, d) => `노조가 임금 ${num(d, 'demand')}% 인상을 요구해요`,
    body: (s) => `올해 임금 협상이에요. 직원 사기 ${pct(s.people.morale)}. 거부하면 파업으로 공장이 설 수 있어요.`,
    options: (_s, d) => {
      const demand = num(d, 'demand') / 100;
      return [
        keep(`요구대로 ${(demand * 100).toFixed(1)}% 올린다`, '인건비가 오르고 사기가 크게 올라요', (st) => {
          st.people.raise *= 1 + demand;
          st.people.morale = Math.min(1, st.people.morale + 0.15);
          pushNews(st, `${st.name} 노사, 임금 ${(demand * 100).toFixed(1)}% 인상 합의`, 0);
        }),
        keep(`절반인 ${((demand * 100) / 2).toFixed(1)}%로 맞선다`, '열에 넷은 짧은 파업이 나요', (st) => {
          st.people.raise *= 1 + demand / 2;
          if (chance(st, 0.4)) strike(st, Math.round(range(st, 5, 10)));
          else pushNews(st, `${st.name} 노사, 진통 끝에 임금 협상 타결`, 0);
        }),
        keep('동결한다', '열에 일곱은 길게 파업해요. 사기가 떨어져요', (st) => {
          st.people.morale = Math.max(0, st.people.morale - 0.1);
          if (chance(st, 0.7)) strike(st, Math.round(range(st, 8, 15)));
        }),
      ];
    },
  },

  poach: {
    from: 'board',
    image: 'poach',
    title: (s, d) => {
      const e = execOf(s, String(d.data.role) as ExecRole);
      return `${josa(s.rivals[num(d, 'rival')]?.name ?? '경쟁사', '이', '가')} ${e ? `${ROLES[e.role].name} ${josa(e.name, '을', '를')}` : '우리 임원을'} 데려가려 해요`;
    },
    body: (s, d) => {
      const e = execOf(s, String(d.data.role) as ExecRole);
      return e ? `연봉을 크게 올려 주겠다는 제안을 받았대요. 지금 연봉 ${eok(e.salary)}, 사기 ${pct(e.morale)}.` : '이미 회사를 떠났어요.';
    },
    options: (s, d) => {
      const e = execOf(s, String(d.data.role) as ExecRole);
      if (!e) return [keep('알겠다', '아무 일도 없어요')];
      const opts: DocOption[] = [
        keep('연봉을 30% 올려 붙잡는다', `연봉 ${eok(e.salary)} → ${eok(e.salary * 1.3)}`, () => {
          e.salary = Math.round(e.salary * 13) / 10;
          e.morale = Math.min(1, e.morale + 0.3);
        }),
      ];
      if (e.options <= 0)
        opts.push(
          keep('스톡옵션을 주고 붙잡는다', '지분이 조금 희석될 수 있어요', (st) => {
            e.options = st.equity.shares * 0.004;
            e.strike = st.equity.price;
            e.optionDay = st.day;
            e.morale = Math.min(1, e.morale + 0.25);
          }),
        );
      opts.push(
        keep('보내 준다', '그 자리가 비어요', (st) => {
          st.people.execs = st.people.execs.filter((x) => x !== e);
          pushNews(st, `${st.name} ${ROLES[e.role].name} ${e.name}, ${ro(st.rivals[num(d, 'rival')]?.name ?? '경쟁사')} 이직`, 1);
        }),
      );
      return opts;
    },
  },

  termsheet: {
    from: 'finance',
    image: 'vc',
    title: (_s, d) => `${d.data.investor}의 투자 조건서`,
    body: (s, d) => {
      const amount = num(d, 'amount');
      const pre = num(d, 'pre');
      return `${josa(eok(amount), '을', '를')} 투자하고 지분 ${pct(amount / (pre + amount))}를 받겠대요. 투자 전 기업가치 ${eok(pre)}.${num(d, 'seat') ? ' 이사 1석을 원해요.' : ''} 5년 안에 상장하지 못하면 투자금 상환을 요구할 수 있어요. 지금 창업자 의결권 ${pct(founderShare(s))}.`;
    },
    options: (s, d) => {
      const amount = num(d, 'amount');
      const pre = num(d, 'pre');
      const after = founderShare(s) * (pre / (pre + amount));
      const opts: DocOption[] = [
        keep('투자를 받는다', `현금 +${eok(amount)}, 창업자 의결권 ${pct(after)}로`, (st) => acceptTerms(st, d)),
      ];
      if (!num(d, 'haggled')) opts.push(keep('기업가치를 20% 올려 달라고 한다', '재무책임자가 잘하면 받아들여요. 실패하면 투자자가 떠나요', (st) => void haggle(st, d)));
      opts.push(
        keep('거절한다', '지분을 지켜요. 한동안 투자 제안이 없어요', (st) => {
          st.equity.nextOffer = st.day + EQUITY.declineWait;
        }),
      );
      return opts;
    },
  },

  redeem: {
    from: 'board',
    image: 'redeem',
    title: (s, d) => `${josa(holderById(s, num(d, 'holder'))?.name ?? '투자사', '이', '가')} 투자금 상환을 요구해요`,
    body: () => '약속한 상장 기한이 지났어요. 상환전환우선주라 원금에 이자를 붙여 돌려 달라고 해요. 상환은 이익잉여금 안에서만 할 수 있어요.',
    options: (s, d) => {
      const h = holderById(s, num(d, 'holder'));
      if (!h) return [keep('알겠다', '아무 일도 없어요')];
      const cost = redeemCost(h);
      const short = cost > s.cash ? '현금이 모자라요' : cost > s.finance.retained ? '이익잉여금이 모자라요' : undefined;
      return [
        { label: `${eok(cost)}에 상환한다`, note: '지분이 사라지고 창업자 몫이 늘어요', disabled: short, apply: (st) => void redeem(st, h) },
        keep('기한을 2년 늘리고 지분을 더 준다', `${h.name} 지분이 10% 늘어요`, (st) => {
          const extra = h.shares * EQUITY.extendShare;
          h.shares += extra;
          st.equity.shares += extra;
          h.deadline = st.day + 720;
        }),
        keep('경쟁사에 지분을 팔게 둔다', '돈은 안 들지만 경쟁사가 주주가 되고 이사회 신임이 떨어져요', (st) => {
          const rivals = st.rivals.filter((r) => !r.acquired);
          const r = rivals.length ? rivals.reduce((a, b) => (b.value > a.value ? b : a)) : null;
          if (!r) return;
          h.kind = 'rival';
          h.name = r.name;
          h.rival = st.rivals.indexOf(r);
          h.deadline = -1;
          for (const dir of st.equity.board) if (dir.holder === h.id) dir.kind = 'rival';
          trust(st, -10);
          pushNews(st, `${r.name}, ${st.name} 지분 ${pct(h.shares / st.equity.shares)} 인수. 이사회 진입`, 2);
        }),
      ];
    },
  },

  plan: {
    from: 'finance',
    image: 'ceo_office',
    title: (s) => `${Math.floor(s.day / 360) + 2028}년 사업계획을 정해 주세요`,
    body: (s, d) =>
      `재무팀 예상은 매출 ${eok(num(d, 'revenue'))}, 영업이익 ${eok(num(d, 'op'))}이에요. ${s.equity.listing !== 'private' ? '상장사라 정한 목표가 시장에 가이던스로 공시되고 주가가 바로 반응해요. 연말에 못 지키면 주가와 이사회 신임이 떨어져요.' : '이사회가 이 목표로 1년을 평가해요.'}`,
    options: (_s, d) =>
      EARNINGS.levels.map((f, level) =>
        keep(`${EARNINGS.levelNames[level]}: 매출 ${eok(num(d, 'revenue') * f)}`, level === 0 ? '지키기 쉬워요. 시장 반응은 밋밋해요' : level === 3 ? '주가가 바로 오르지만 못 지키면 크게 떨어져요' : level === 1 ? '재무팀 예상 그대로예요' : '조금 무리해요', (st) => setPlan(st, level, { revenue: num(d, 'revenue'), op: num(d, 'op') })),
      ),
  },

  ipo: {
    from: 'finance',
    image: 'ipo',
    title: (_s, d) => `수요예측 결과: 경쟁률 ${num(d, 'demand').toLocaleString('ko-KR')} 대 1`,
    body: (s, d) => `기관투자자들이 써낸 값으로 공모가가 ${num(d, 'price').toLocaleString('ko-KR')}원으로 정해졌어요. 새 주식을 얼마나 팔지 정하세요. 많이 팔수록 돈이 많이 들어오지만 창업자 의결권이 줄어요. 지금 ${pct(founderShare(s))}.`,
    options: (s, d) => [
      ...EQUITY.ipo.sizes.map((size) =>
        keep(`신주 ${pct(size)} 공모`, `약 ${eok((((s.equity.shares * size) / (1 - size)) * num(d, 'price')) / 10000)} 조달, 창업자 의결권 ${pct(founderShare(s) * (1 - size))}`, (st) => listShares(st, d, size)),
      ),
      keep('상장을 철회한다', '반년 뒤에 다시 할 수 있어요. 이사회가 실망해요', (st) => withdrawIpo(st)),
    ],
  },

  raid: {
    from: 'board',
    image: 'takeover',
    title: (s, d) => `${josa(holderById(s, num(d, 'holder'))?.name ?? '누군가', '이', '가')} 우리 주식을 사 모으고 있어요`,
    body: (s, d) => {
      const h = holderById(s, num(d, 'holder'));
      return `대량보유 공시가 떴어요. 지분 ${h ? pct(h.shares / s.equity.shares) : '5%'}, 목적은 경영 참여래요. 15%를 넘기면 임시주총을 열어 이사회를 바꾸려 할 거예요. 창업자 쪽 의결권 ${pct(founderShare(s))}.`;
    },
    options: (s) => defenceOptions(s, '지켜본다', '돈은 안 들어요. 상대가 계속 사 모아요'),
  },

  egm: {
    from: 'board',
    image: 'egm',
    title: (s, d) => `${josa(holderById(s, num(d, 'holder'))?.name ?? '상대', '이', '가')} 임시주총을 청구했어요`,
    body: (s) => `60일 뒤 표 대결이에요. 지면 경영권을 잃어요. 창업자 쪽 의결권 ${pct(founderShare(s))}, 나머지는 일반 주주의 마음에 달렸어요.`,
    options: (s) => [
      ...(s.equity.payout < 0.3
        ? [
            keep('배당을 크게 늘리겠다고 약속한다', '배당성향 30%. 일반 주주가 경영진 편으로 기울어요', (st) => {
              st.equity.payout = 0.3;
              if (st.equity.raid) st.equity.raid.support += 0.04;
            }),
          ]
        : []),
      ...defenceOptions(s, '표 대결에 맡긴다', '돈은 안 들어요'),
    ],
  },

  pricewar: {
    from: 'sales',
    image: 'pricewar',
    title: (s, d) => `${josa(s.rivals[num(d, 'rival')]?.name ?? '경쟁사', '이', '가')} ${COUNTRIES[num(d, 'country')].name}에서 값을 크게 내렸어요`,
    body: () => '매대 옆 경쟁 제품이 훨씬 싸졌어요. 그대로 두면 다섯 달쯤 손님이 빠져요.',
    options: (s, d) => {
      const k = num(d, 'country');
      const c = s.countries[k];
      const managed = c.mode === 'branch' || c.mode === 'jv';
      const ad = scaled(s, 1.5, 0.05);
      return [
        {
          label: '저가로 맞대응한다',
          note: '손님은 지키지만 kg당 남는 돈이 줄어요',
          disabled: managed ? undefined : '직접 운영하는 나라만 값을 정할 수 있어요',
          apply: (st) => {
            st.countries[k].tier = 0;
            st.mods = st.mods.filter((m) => !(m.country === k && m.mul < 1));
          },
        },
        {
          label: '광고로 버틴다',
          note: `${eok(ad)}. 브랜드 인지도가 올라 일부를 막아요`,
          cost: ad,
          apply: (st) => {
            st.countries[k].brand = Math.min(1, st.countries[k].brand + 0.08);
          },
        },
        keep('대응하지 않는다', '돈은 안 들어요'),
      ];
    },
  },

  // ---------------------------------------------------------------------------------------------
  // Papers that come at random
  // ---------------------------------------------------------------------------------------------
  subsidy: {
    from: 'outside',
    image: 'subsidy',
    when: (s) => s.totals.active > 1,
    title: () => '정부가 수출 지원금을 제안해요',
    body: () => '농식품 수출 지원사업에 뽑혔어요. 대신 서류와 실사 때문에 본사 인력을 빼야 해요.',
    options: () => [
      keep('받는다', '지원금 8억. 두 달 동안 본사 일이 늘어 비용 2억', (st) => {
        pay(st, 'extra', -8);
        pay(st, 'overhead', 2);
      }),
      keep('사양한다', '아무 일도 없어요'),
    ],
  },
  paper: {
    from: 'rnd',
    image: 'new_recipe',
    title: () => '대학 연구팀이 논문을 쓰고 싶대요',
    body: () => '김치 유산균이 장 건강에 좋다는 연구를 해 보고 싶다며 연구비를 요청해 왔어요.',
    options: () => [
      {
        label: '연구비를 댄다',
        note: '5억. 서유럽과 북미에서 1년 동안 판매 10% 증가',
        cost: 5,
        apply: (st) => {
          for (let k = 0; k < COUNTRIES.length; k++) if (MARKETS[k].region === 'westeu' || MARKETS[k].region === 'northam') sales(st, k, 1.1, 360);
        },
      },
      keep('거절한다', '아무 일도 없어요'),
    ],
  },
  exclusive: {
    from: 'sales',
    image: 'bigdeal',
    when: (s) => s.totals.active >= 3,
    title: () => '대형 유통사가 독점 공급을 제안해요',
    body: () => '선금을 크게 주겠대요. 대신 1년 동안 다른 유통사 물량을 줄여야 해요.',
    options: () => [
      keep('계약한다', '선금 15억. 1년 동안 세계 판매 8% 감소', (st) => {
        pay(st, 'extra', -15);
        sales(st, -1, 0.92, 360);
      }),
      keep('거절한다', '아무 일도 없어요'),
    ],
  },
  bigretail: {
    from: 'sales',
    image: 'supermarket',
    when: (s) => present(s, 'USA') || present(s, 'CAN'),
    title: () => '북미 대형 마트 체인이 전 매장 입점을 제안해요',
    body: () => '전국 매장에 한 번에 깔 수 있어요. 대신 입점비가 비싸고 먹기 편한 제품을 원해요.',
    options: (s) => [
      {
        label: '입점한다',
        note: s.done.sliced ? '12억. 반년 동안 북미 판매 40% 증가' : '12억. 반년 동안 북미 판매 20% 증가. 썰은 김치가 있으면 두 배예요',
        cost: 12,
        apply: (st) => {
          const mul = st.done.sliced ? 1.4 : 1.2;
          for (let k = 0; k < COUNTRIES.length; k++) if (MARKETS[k].region === 'northam') sales(st, k, mul, 180);
          pushNews(st, `${st.name} 김치, 북미 대형 마트 전 매장 입점`, 1);
        },
      },
      keep('아직 이르다', '아무 일도 없어요'),
    ],
  },
  mislabel: {
    from: 'marketing',
    image: 'label',
    when: (s) => MARKETS.some((m, k) => m.region === 'westeu' && s.countries[k].mode !== 'none'),
    title: () => '유럽 대형 마트가 표기를 잘못했어요',
    body: () => '유럽 대형 마트 홈페이지에 김치가 다른 나라 음식으로 소개됐어요. 고국에서 여론이 들끓어요.',
    options: () => [
      {
        label: '바로잡아 달라고 나선다',
        note: '2억. 평판 상승',
        cost: 2,
        apply: (st) => {
          mood(st, 0.05);
          pushNews(st, `${st.name} 요청에 유럽 마트 "김치" 표기 수정`, 1);
        },
      },
      keep('시끄럽게 하지 않는다', '평판 조금 하락', (st) => mood(st, -0.03)),
    ],
  },
  paochai: {
    from: 'global',
    image: 'import_ban',
    when: (s) => present(s, 'CHN'),
    title: () => '중국 유통사가 표기를 바꾸래요',
    body: () => '중국 매장에 넣으려면 포장에 파오차이를 함께 적어야 한대요. 따르면 국내 여론이 나빠지고, 버티면 매장이 줄어요.',
    options: () => [
      keep('표기를 따른다', '반년 동안 중국 판매 30% 증가. 평판 하락', (st) => {
        sales(st, iso('CHN'), 1.3, 180);
        mood(st, -0.08);
      }),
      keep('김치 표기를 지킨다', '평판 상승. 반년 동안 중국 판매 30% 감소', (st) => {
        sales(st, iso('CHN'), 0.7, 180);
        mood(st, 0.06);
      }),
    ],
  },
  youtuber: {
    from: 'marketing',
    image: 'youtuber',
    when: (s) => s.totals.active >= 2,
    title: () => '해외 유튜버가 협찬을 원해요',
    body: () => '구독자 천만 명의 먹방 유튜버가 김치 편을 찍고 싶대요.',
    options: () => [
      {
        label: '협찬한다',
        note: '4억. 넉 달 동안 세계 판매 12% 증가',
        cost: 4,
        apply: (st) => {
          sales(st, -1, 1.12, 120);
          mood(st, 0.03);
        },
      },
      keep('거절한다', '아무 일도 없어요'),
    ],
  },
  origin: {
    from: 'outside',
    image: 'origin',
    title: () => '정부가 식당 김치 원산지 단속을 시작해요',
    body: () => '수입 김치를 국산이라 속여 판 식당이 대거 적발됐어요. 식당들이 국산 김치 납품처를 찾고 있어요.',
    options: () => [
      keep('식당 영업팀을 늘린다', '본국 식당 판매가 반년 동안 늘어요. 영업비 3억', (st) => {
        pay(st, 'overhead', 3);
        sales(st, st.startCountry, 1.12, 180);
      }),
      keep('하던 대로 한다', '본국 판매가 석 달 동안 조금 늘어요', (st) => sales(st, st.startCountry, 1.04, 90)),
    ],
  },
  pb: {
    from: 'sales',
    image: 'private_label',
    when: (s) => s.sites.some((x) => x.kind === 'factory' && x.cap >= 11),
    title: () => '대형마트가 자체 상표 김치를 만들어 달래요',
    body: () => '마트 이름을 붙여 팔 김치를 위탁 생산해 달래요. 공장은 바빠지지만 우리 상표는 매대에서 밀려요.',
    options: () => [
      keep('맡는다', '위탁 수수료를 계약금으로 한 번에 받아요. 대신 1년 동안 본국 판매가 10% 줄어요', (st) => {
        pay(st, 'extra', -Math.max(3, monthlySales(st) * 0.4));
        sales(st, st.startCountry, 0.9, 360);
      }),
      keep('거절한다', '아무 일도 없어요'),
    ],
  },
  collab: {
    from: 'marketing',
    image: 'collab',
    when: (s) => s.done.p_kkakdugi || s.done.sliced,
    title: () => '라면 회사가 공동 제품을 만들재요',
    body: () => '라면에 우리 김치를 동결건조해 넣은 한정판을 내자는 제안이에요. 이름이 함께 들어가요.',
    options: () => [
      {
        label: '함께 만든다',
        note: '3억. 1년 동안 동아시아와 동남아 판매 8% 증가',
        cost: 3,
        apply: (st) => {
          for (let k = 0; k < COUNTRIES.length; k++) if (MARKETS[k].region === 'eastasia' || MARKETS[k].region === 'seasia') sales(st, k, 1.08, 360);
        },
      },
      keep('거절한다', '아무 일도 없어요'),
    ],
  },
  esg: {
    from: 'board',
    image: 'esg',
    when: (s) => s.equity.listing !== 'private',
    title: () => '기관투자자들이 ESG 공시를 요구해요',
    body: () => '탄소 배출과 노동 실태를 공시하라는 서한이 왔어요. 준비에 돈이 들지만 지배구조 평가가 올라가요.',
    options: () => [
      {
        label: '공시를 준비한다',
        note: '3억. 지배구조 평가가 올라 주총과 분쟁에서 일반 주주가 우리 편에 서요',
        cost: 3,
        apply: (st) => {
          st.equity.governance = Math.min(1, st.equity.governance + 0.15);
        },
      },
      keep('미룬다', '지배구조 평가가 조금 떨어져요', (st) => {
        st.equity.governance = Math.max(0, st.equity.governance - 0.05);
      }),
    ],
  },
  audit: {
    from: 'finance',
    image: 'audit',
    when: (s) => s.finance.ledgers.length >= 12,
    title: () => '외부 감사인이 재고 평가를 문제 삼았어요',
    body: () => '창고 김치의 숙성도를 너무 낙관적으로 잡았다는 지적이에요. 감사의견이 한정으로 나가면 주가가 떨어져요.',
    options: (s) => {
      const fix = Math.max(1, s.sites.reduce((a, x) => a + x.stockValue, 0) * 0.2);
      return [
        keep('지적대로 재고를 낮춰 잡는다', `재고 ${eok(fix)} 손실 처리. 신뢰를 지켜요`, (st) => {
          let left = fix;
          for (const site of st.sites) {
            const take = Math.min(site.stockValue, left);
            if (take <= 0) continue;
            const kg = stockKg(site);
            const share = take / site.stockValue;
            for (let a = 0; a < site.stock.length; a++) site.stock[a] *= 1 - share;
            site.stockValue -= take;
            left -= take;
            if (kg <= 0) site.stockValue = 0;
            book(st, 'writeoff', take);
          }
        }),
        keep('버틴다', '절반쯤 한정의견이 나와 주가와 이사회 신임이 떨어져요', (st) => {
          if (chance(st, 0.5)) {
            mood(st, -0.1);
            trust(st, -8);
            pushNews(st, `${st.name}, 감사의견 '한정'. 재고 평가 논란`, 2);
          }
        }),
      ];
    },
  },
};

/** The founder's votes with friends, for the papers' wording. */
function founderShare(s: GameState): number {
  return s.equity.holders.reduce((sum, h) => sum + (h.kind === 'founder' || h.kind === 'ally' ? h.shares : 0), 0) / s.equity.shares;
}

function defenceOptions(s: GameState, lastLabel: string, lastNote: string): DocOption[] {
  const out: DocOption[] = [];
  const cost = buybackCost(s, 0.03);
  out.push({
    label: '자사주 3%를 사서 소각한다',
    note: `${eok(cost)}. 주가가 오르고 우리 편 지분 비율이 올라요`,
    disabled: cost > s.cash ? '현금이 모자라요' : s.equity.listing === 'private' ? '상장사만 할 수 있어요' : undefined,
    apply: (st) => void buyback(st, 0.03),
  });
  if (!s.equity.holders.some((h) => h.kind === 'ally'))
    out.push(keep('백기사를 찾는다', '우호 기업에 신주 10%를 싸게 넘겨요. 돈이 들어오고 그 표는 우리 편이에요', (st) => void defend(st, 'knight')));
  out.push({ label: '기관투자자를 설득한다', note: '2억. 지배구조가 좋을수록 효과가 커요', disabled: EQUITY.persuadeCost > s.cash ? '현금이 모자라요' : undefined, apply: (st) => void defend(st, 'persuade') });
  out.push(keep(lastLabel, lastNote));
  return out;
}

export const PAPERS = ['subsidy', 'paper', 'exclusive', 'bigretail', 'mislabel', 'paochai', 'youtuber', 'origin', 'pb', 'collab', 'esg', 'audit'];

export function pushDoc(s: GameState, kind: string, data: Record<string, number | string>): Doc {
  const doc: Doc = { id: s.nextId++, kind, day: s.day, data };
  s.desk.push(doc);
  return doc;
}

/** Signs a paper. False when the choice is closed or the money is not there. */
export function answer(s: GameState, id: number, choice: number): boolean {
  const doc = s.desk.find((d) => d.id === id);
  if (!doc) return false;
  const def = DOCS[doc.kind];
  const option = def?.options(s, doc)[choice];
  if (!option || option.disabled) return false;
  const cost = option.cost ?? 0;
  // A free answer is always open, even on an overdraft; only a paid one needs the money.
  if (cost > 0 && cost > s.cash) return false;
  s.desk = s.desk.filter((d) => d !== doc);
  if (cost) pay(s, 'overhead', cost);
  option.apply(s, doc);
  refreshAll(s);
  s.feed.push({ t: 'stamp' });
  return true;
}

/** Now and then a paper nobody asked for. */
export function stepPapers(s: GameState) {
  if (s.day < s.nextDecisionDay || s.desk.length) return;
  s.nextDecisionDay = s.day + Math.round(range(s, 150, 280));
  const ready = PAPERS.filter((k) => {
    const when = DOCS[k].when;
    return !s.docsSeen.includes(k) && (when ? !!when(s) : true);
  });
  if (!ready.length) return;
  const kind = pick(s, ready);
  s.docsSeen.push(kind);
  pushDoc(s, kind, {});
}

/** Shocks nobody asked for. Each changes the numbers for a while and goes on the news. */
export function stepEvents(s: GameState) {
  if (s.day >= s.nextFlavorDay) {
    s.nextFlavorDay = s.day + Math.round(range(s, 20, 45));
    pushNews(s, pick(s, FLAVOR), 0);
  }
  if (s.day < s.nextEventDay) return;
  s.nextEventDay = s.day + Math.round(range(s, 90, 200));
  const roll = random(s);
  if (roll < 0.16) {
    s.freightIndex = Math.max(s.freightIndex, 1.5 + random(s) * 0.5);
    pushNews(s, '해상 운임 급등. 냉장 컨테이너 잡기 어려워져', 1);
  } else if (roll < 0.3) {
    const region = pick(s, Object.keys(s.fx));
    s.fx[region] = Math.max(0.7, s.fx[region] - 0.15);
    pushNews(s, `외환시장 출렁. ${REGION_LABEL[region] ?? region} 통화 약세로 수입품 가격 부담`, 1);
  } else if (roll < 0.46) {
    s.ops.shock = Math.max(s.ops.shock, range(s, RAW_SHOCKS.heat[0], RAW_SHOCKS.heat[1]));
    pushNews(s, pick(s, ['폭염에 고랭지 배추 작황 부진. 김치 원가 비상', '태풍이 배추밭 덮쳐. 배춧값 한 달 새 급등', '가뭄에 무와 배추 출하량 급감']), 1);
  } else if (roll < 0.58) {
    const open = s.countries.map((c, k) => (c.mode !== 'none' && k !== s.startCountry ? k : -1)).filter((k) => k >= 0);
    if (open.length) {
      const k = pick(s, open);
      s.countries[k].banUntil = s.day + Math.round(range(s, 45, 120));
      pushNews(s, `${COUNTRIES[k].name} 당국, 수입 김치 검역 강화. 통관 일시 중단. 현지 공장이 있으면 영향 없어요`, 2, k);
      s.feed.push({ t: 'toast', text: `${COUNTRIES[k].name} 수입 통관 중단`, tone: 'bad' });
      refreshAll(s);
    }
  } else if (roll < 0.72) {
    const open = s.countries.map((c, k) => (c.mode !== 'none' ? k : -1)).filter((k) => k >= 0);
    const k = pick(s, open);
    sales(s, k, 1.25, 120);
    pushNews(s, `K-드라마 열풍. ${COUNTRIES[k].name}에서 김치 찾는 사람 급증`, 1, k);
  } else if (roll < 0.82) {
    s.finance.rateShift += 0.01;
    pushNews(s, '중앙은행 기준금리 인상. 기업 대출 금리 줄줄이 올라', 1);
  } else if (roll < 0.92) {
    s.people.raise *= 1.03;
    pushNews(s, `${COUNTRIES[s.startCountry].name} 최저임금 큰 폭 인상. 식품 공장 인건비 부담`, 1);
  } else {
    sales(s, s.startCountry, 1.06, 120);
    pushNews(s, '원산지 거짓 표시 식당 대거 적발. 국산 김치 찾는 식당 늘어', 1);
  }
}

const REGION_LABEL: Record<string, string> = { eastasia: '동아시아', seasia: '동남아', southasia: '남아시아', mena: '중동', westeu: '유럽', easteu: '동유럽', northam: '북미', latam: '중남미', africa: '아프리카', oceania: '오세아니아' };

const FLAVOR = [
  '뉴욕 브런치 메뉴에 김치 토스트 등장',
  '영양학자들 "발효식품 하루 한 번" 권고',
  '유학생들이 차린 김장 행사에 줄이 길게 늘어서',
  '독일 사워크라우트 업계 "김치 인기 놀랍다"',
  '김장 문화 다큐멘터리, 해외 영화제 초청',
  '세계 식품 박람회 올해의 주제는 발효',
  '콜드체인 물류 수요, 올해 또 최대치',
  '배추 재배 농가 "올해 김장철은 쉽지 않아"',
  '파리 비스트로 셰프, 김치 소스 실험 중',
  '시카고 대학 식당에 김치 코너 신설',
  '증권가 "식품주, 해외 매출 비중이 주가 가른다"',
  '김치 공장 외국인 근로자 비자 쿼터 확대 논의',
];
