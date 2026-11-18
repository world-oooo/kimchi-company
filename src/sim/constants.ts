// Every balance number in the simulation lives here. docs/조사.md says where each one came from and
// which are plain game estimates.
import type { CampaignId, OffenseKind } from './types';

/**
 * How much faster this company lives than the textbook curves: markets take to kimchi, plants go up and
 * reports come back two and a half times as quickly, so a whole game fits in an evening. The calendar
 * (months, quarters, the annual meeting) is left alone.
 */
export const PACE = 2.5;

export const FOUNDING = {
  /** Paid-in capital, 억. */
  cash: 150,
  /** A kimchi maker does not start from one customer; it starts from its home town. */
  customers: 60000,
  regulars: 12000,
  /** Tons a day at the first factory. Daesang's LA plant makes 8. */
  factoryCap: 6,
  factoryValue: 40,
  /** 만 주, at a par value that makes the book worth what was paid in. */
  shares: 300,
} as const;

/** Bass (1969) diffusion, per year. Published averages are p 0.03, q 0.38; game time runs about 3x faster, and PACE on top of that (see adoption.ts). */
export const DIFFUSION = {
  p: 0.05,
  pBrand: 0.9,
  q: 1.05,
  /** Years a customer takes to become a regular at a perfect taste score. */
  loyalRate: 0.45,
  /** Share of customers lost per year even when nothing is wrong. */
  churn: 0.06,
  /** How fast people leave once a market shrinks below what we hold, per day. */
  shrink: 0.012,
  /** Rivals grow at this rate per year toward their share. */
  rival: 0.32,
  dust: 0.5,
} as const;

export const DEMAND = {
  /** Kilos per year: someone who buys now and then, and a regular. */
  customerKg: 1.2,
  regularKg: 6,
  /** Consumption scale at the poorest and richest incomes. */
  incomeLow: 0.3,
  incomeHigh: 1,
  /** Where people already eat kimchi every day. */
  homeBoost: 1.1,
  /** Share of a market that could ever buy, at a perfect score. */
  ceiling: 0.9,
  tasteCurve: 1.7,
} as const;

export const PRICE = {
  /** Won per kilo on the shelf, before tier and kimchi. */
  shelfLow: 3600,
  shelfHigh: 13000,
  tierMul: [0.78, 1, 1.4] as readonly number[],
  retailMargin: 0.34,
  /** The most of the wholesale price we give up to the competition, where the rivals hold every buyer: the
   *  harder the rivalry in a market, the less of the price is left to the makers (Porter 1979). */
  rivalry: 0.25,
  importerMargin: 0.34,
  licensedRoyalty: 0.07,
  /** Won per kilo of ingredients for plain cabbage kimchi in a normal year, and of packaging. Labour is on the payroll. */
  material: 2200,
  packaging: 260,
  /** Won per kg by reefer. Base handling plus a full world of distance. */
  freightBase: 140,
  freightWorld: 1700,
} as const;

export const SHIPPING = {
  /** Days from the factory: base plus map distance. The far side of the world is about 45. */
  base: 3,
  perWorld: 78,
  freshFloor: 0.35,
} as const;

export const INFORMANT = {
  baseSlots: 2,
  teamCost: 6,
  maxTeams: 6,
  travelMin: 1,
  travelPerWorld: 3,
  /** cost, days of field work, how far off the report can be */
  levels: {
    1: { name: '문헌 조사', desc: '공개 통계와 수입 자료를 읽어요. 빠르고 싸지만 많이 틀려요.', cost: 1, days: 5, noise: 0.28 },
    2: { name: '현장 조사', desc: '정보원이 매장을 돌고 사람을 만나요.', cost: 3, days: 12, noise: 0.14 },
    3: { name: '소비자 패널', desc: '현지인 패널 시식 평가예요. 비싸지만 거의 정확해요.', cost: 9, days: 22, noise: 0.04 },
  },
  /** Extra error far from home, before experience in the region wears it down. */
  distanceNoise: 0.12,
} as const;

export const ENTRY = {
  importerFee: 0.6,
  licenseFee: 1.5,
  /** Setup of a sales company: base + income + market size. */
  branchBase: 3,
  branchRich: 8,
  branchPop: 2.4,
  /** Monthly running cost before staff, the same shape. Staff are on the payroll. */
  monthlyBase: 0.06,
  monthlyRich: 0.35,
  monthlyPop: 0.08,
  /** Share of setup and running costs a joint venture partner pays, and the profit they take. */
  jvShare: 0.5,
  coverage: { none: 0, importer: 0.05, license: 0.34, jv: 0.1, branch: 0.1 } as Record<string, number>,
  /** Cost of being a foreigner: extra overhead that decays with years in the market (Zaheer 1995). */
  foreignPremium: 0.45,
  foreignYears: 1,
  /** Exit costs this share of what going in cost. */
  exitCost: 0.4,
  listing: 0.25,
  regionalHqCost: 40,
  regionalHqMonthly: 0.8,
  /** Running costs in the region under a regional headquarters. */
  regionalHqSaving: 0.28,
  /** One master distributor for a whole region (총판): the importers' fees less this share for taking the
   *  lot, and the fewest countries left for such a deal to be worth it. Regional rather than global
   *  reach is how most multinationals actually sell (Rugman & Verbeke 2004). */
  regionDiscount: 0.3,
  regionMin: 2,
} as const;

/** coverage gained, share of sales given back as promotions, fee to get on the shelf. */
export const CHANNELS: Record<string, { name: string; icon: string; coverage: number; trade: number; slotting: number; note: string }> = {
  grocer: { name: '아시아 식품점', icon: 'stall', coverage: 0.05, trade: 0.03, slotting: 0.1, note: '한인과 아시아 교민이 먼저 사요' },
  mart: { name: '대형마트', icon: 'supermarket', coverage: 0.32, trade: 0.16, slotting: 1.6, note: '입점비가 크고 판촉비를 계속 내요' },
  club: { name: '창고형·편의점', icon: 'cartbox', coverage: 0.16, trade: 0.12, slotting: 1, note: '대용량이나 소포장이 필요해요' },
  online: { name: '온라인', icon: 'laptop', coverage: 0.1, trade: 0.06, slotting: 0.3, note: '싸게 시작해요. 택배비가 들어요' },
  food: { name: '식당·급식', icon: 'plate', coverage: 0.12, trade: 0.05, slotting: 0.5, note: '납품 단가는 낮아도 많이 나가요' },
};
export const CHANNEL_IDS = Object.keys(CHANNELS) as ('grocer' | 'mart' | 'club' | 'online' | 'food')[];
/** How much further a listing reaches in one of the market's main channels (the report's 유통 line),
 *  and how much less in the others. */
export const CHANNEL_FIT = { main: 1.2, other: 0.85 } as const;

export const AD = {
  /** Monthly decay of goodwill. */
  decay: 0.07 * PACE,
  /** Spend that buys half of the maximum monthly goodwill gain, for 10 million rich people. */
  half: 0.9,
  gain: 0.22 * PACE,
  /** Importers and licensees do their own marketing. */
  unmanaged: 0.3,
  spill: 0.002 * PACE,
} as const;

/** One-off campaigns run from head office. Cost is a share of the last year's sales, at least `min` 억. */
export const CAMPAIGNS: Record<CampaignId, { name: string; icon: string; regions: string[]; gain: number; cost: number; min: number; note: string }> = {
  drama: { name: 'K-드라마 간접광고', icon: 'micstar', regions: ['eastasia', 'seasia', 'latam', 'mena'], gain: 0.08, cost: 0.02, min: 5, note: '아시아와 중남미에서 드라마 속 김치를 본 사람이 사러 와요' },
  sns: { name: 'SNS 먹방 챌린지', icon: 'phoneheart', regions: ['northam', 'westeu', 'oceania'], gain: 0.07, cost: 0.015, min: 3, note: '북미, 유럽, 오세아니아의 젊은 소비자에게 퍼져요' },
  sports: { name: '세계 스포츠 후원', icon: 'globemedal', regions: ['eastasia', 'seasia', 'southasia', 'mena', 'westeu', 'easteu', 'northam', 'latam', 'africa', 'oceania'], gain: 0.035, cost: 0.03, min: 10, note: '모든 권역의 인지도가 조금씩 올라요' },
};
export const CAMPAIGN_GAP = 144;

export const SITES = {
  factoryStep: 5,
  /** 억 per ton a day, at the poorest and richest countries. A real plant costs more (LA: about 200억 for
   *  5.5 t/day); at this game's pace sales outrun profits, so plants are built for less to keep the shelves full. */
  capexLow: 4.5,
  capexHigh: 10.5,
  factoryDays: 108,
  expandDays: 48,
  /** Lines one expansion may put in at once, and how much longer the job gets for every line past the first. */
  maxLines: 3,
  lineDays: 0.25,
  /** Monthly upkeep as a share of book value, and months of straight-line depreciation. */
  upkeep: 0.004,
  lifeMonths: 180,
  labBase: 10,
  labRich: 18,
  labStep: 8,
  labDays: 36,
  labMonthly: 0.3,
  labSpeedBase: 0.6,
  labSpeedRich: 0.7,
  /** Taste score gained in the region a lab sits in, from local adaptation. */
  labBonus: 0.06,
} as const;

export const ACQUIRE = {
  base: 30,
  perPop: 40,
  /** Local strength removed, tons a day bought, and people who come along. */
  compCut: 0.45,
  cap: 6,
  customers: 0.06,
  /** Share of the price that is the plant; the rest is goodwill. */
  plant: 0.5,
} as const;

// ---------------------------------------------------------------------------------------------
// Production and the cold store
// ---------------------------------------------------------------------------------------------
export const STORE = {
  /** Days kimchi keeps in a 0°C cold store (cut cabbage kimchi: 42 days at 0°C, 19 at 4°C). */
  life: 40,
  starter: 1.6,
  ambient: 2.5,
  maxAge: 120,
  /** Days of demand in the cold store on the first day. */
  startDays: 7,
  /** What the plan aims to hold: tight, normal, ample. */
  targets: [4, 7, 12] as readonly number[],
  /** Days until suppliers are paid. */
  payableDays: 30,
  /** Days of shipments the plan looks back on. */
  flowDays: 14,
} as const;

export const RAW = {
  /** Korean cabbage basket by month. Highland summer cabbage peaks in September; autumn cabbage crashes it in November. */
  homeMonths: [1.0, 0.98, 0.95, 0.93, 0.9, 0.95, 1.12, 1.38, 1.6, 1.2, 0.78, 0.84] as readonly number[],
  worldSeason: 0.06,
  noise: 0.012,
  revert: 0.04,
  shockDecay: 0.012,
  /** Farmers take a premium for carrying the price risk. */
  contractPremium: 1.08,
  maxContract: 0.8,
} as const;

export const SEASON = {
  /** Packaged kimchi demand by month. In East Asia people who give up making their own buy it in kimchi-making season. */
  eastasia: [1.0, 0.95, 0.95, 0.95, 0.95, 0.97, 1.0, 1.02, 1.05, 1.1, 1.25, 1.15] as readonly number[],
  other: [0.98, 0.96, 0.98, 1.0, 1.0, 0.97, 0.95, 0.95, 1.0, 1.02, 1.05, 1.12] as readonly number[],
  /** Extra home demand per point the cabbage index stands above 1.2: buying beats making it. */
  cabbage: 0.5,
  wobble: 0.06,
} as const;

export const QUALITY = {
  /** Chance a month, per running plant, of a food-safety problem at an average plant. */
  monthly: 0.024,
  hotAt: 0.92,
  hot: 1.6,
  haccp: 0.5,
  cooldown: 48,
} as const;

// ---------------------------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------------------------
export const PEOPLE = {
  /** A vacant seat is covered by the chief executive at this skill. */
  vacant: 0.3,
  candidates: 3,
  refreshDays: 36,
  scoutCost: 1.5,
  /** Of the first year's salary. */
  headhunterFee: 0.3,
  severance: 0.5,
  /** 억 a year for an executive of skill 0 and 1. */
  salaryLow: 0.5,
  salaryHigh: 4.5,
  /** About 15,000 people made 467,000 tons in 2018: a tenth of a ton each a day. */
  workersPerTon: 10,
  automation: 0.6,
  /** Share of a plant's full crew kept on when it runs slow. */
  minCrew: 0.3,
  /** 억 a year for a factory worker at the poorest and richest incomes. */
  workerLow: 0.06,
  workerHigh: 0.42,
  office: 1.4,
  researcher: 1.5,
  salesHome: 6,
  salesBranch: 3,
  salesChannel: 1,
  salesAgent: 1,
  rndPerLab: 8,
  adminBase: 4,
  adminPer: 40,
  listedAdmin: 6,
  globalBase: 2,
  globalPerTeam: 3,
  wages: [0.9, 1, 1.1, 1.2] as readonly number[],
  unionAt: 120,
  unionChance: 0.1,
  strikeLow: 5,
  strikeHigh: 15,
  /** Chance a month that a rival comes for an executive. */
  poach: 0.05,
  /** Bonus on a year's salary when the plan is met. */
  bonus: 0.3,
  /** Shares in one option grant, as a share of those outstanding. */
  optionGrant: 0.004,
} as const;

/** How far an executive at skill 1 (or 0) moves a number from where an average one leaves it. */
export const EXEC_EFFECT = {
  coverage: 0.12,
  trade: 0.15,
  slotting: 0.2,
  ads: 0.3,
  crew: 0.15,
  forecast: 0.18,
  incident: 0.5,
  capex: 0.1,
  rndDays: 0.25,
  rndCost: 0.1,
  rate: 0.3,
  valuation: 0.1,
  audit: 0.5,
  intelDays: 0.2,
  intelNoise: 0.3,
  foreign: 0.25,
  entry: 0.1,
} as const;

export const PROPOSAL = {
  gapLow: 12,
  gapHigh: 24,
  life: 30,
  /** Months of the current losses a new plant must leave covered by cash and the bank line. */
  runway: 6,
  rejectMood: 0.03,
  approveMood: 0.02,
} as const;

// ---------------------------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------------------------
export const FINANCE = {
  /** Days retailers take to pay. */
  receivableDays: 45,
  /** Head office running cost besides people, 억 a month: base, per country, per agent, and a share of sales. */
  hqBase: 0.35,
  hqPerCountry: 0.12,
  hqPerAgent: 0.02,
  hqRevenue: 0.012,
  homeTax: 0.24,
  /** Corporate tax abroad runs from low to high with income. */
  taxLow: 0.15,
  taxHigh: 0.28,
  withholding: 0.1,
  hedgeCost: 0.006,
  /** Above this royalty the tax office starts to look (Coca-Cola and the like). */
  safeRoyalty: 0.05,
  auditPerYear: 0.5,
  auditFine: 4,
  rateBase: 0.045,
  rateRisk: 0.07,
  minLine: 60,
  ebitdaLine: 3,
  /** Banks lend against plant and receivables too (facility loans). */
  assetLine: 0.4,
  receivableLine: 0.3,
  /** A plant can be financed up to this share of its cost with the plant itself as collateral, while
   *  all debt stays within this many years of EBITDA. */
  facilityShare: 0.6,
  maxLeverage: 4,
  /** Days over the credit line before the bank calls it. */
  brokeDays: 45,
  /** Corporate bond coupon: base plus a spread by credit grade, AAA .. D. Only BBB and better can issue. */
  bondBase: 0.03,
  bondSpread: [0.004, 0.006, 0.012, 0.03, 0.05, 0.07, 0.1, 0.12, 0.15, 0.2] as readonly number[],
  bondGrade: 3,
  bondYears: 2,
} as const;

export const CREDIT_NAMES = ['AAA', 'AA', 'A', 'BBB', 'BB', 'B', 'CCC', 'CC', 'C', 'D'] as const;

export const FX = { noise: 0.0035, revert: 0.003 } as const;

export const RAW_SHOCKS = { heat: [0.35, 0.65] as readonly number[] } as const;

// ---------------------------------------------------------------------------------------------
// Shares and governance
// ---------------------------------------------------------------------------------------------
export const EQUITY = {
  rounds: {
    A: { monthly: 3, yearly: 0, after: 72, stake: [0.15, 0.25] as readonly number[], seat: true },
    B: { monthly: 10, yearly: 0, after: 144, stake: [0.12, 0.2] as readonly number[], seat: true },
    pre: { monthly: 0, yearly: 80, after: 108, stake: [0.06, 0.1] as readonly number[], seat: false },
  } as Record<string, { monthly: number; yearly: number; after: number; stake: readonly number[]; seat: boolean }>,
  /** Sales multiple venture investors pay, for no growth and for doubling every year. */
  psLow: 2,
  psHigh: 8,
  deadlineYears: 2,
  offerDays: 20,
  redeemPremium: 1.2,
  extendShare: 0.1,
  haggle: 1.2,
  /** Days without an offer after one is turned down (or walks away over the price): about a year, not every other month. */
  declineWait: 360,
  ipo: {
    months: 6,
    profit: 20,
    value: 90,
    revenueAlt: 300,
    valueAlt: 500,
    prep: 3,
    reviewDays: 36,
    feeBig: 0.03,
    feeSmall: 0.02,
    sizes: [0.1, 0.2, 0.3] as readonly number[],
    /** Offer price against the value analysts put on a share. */
    discount: 0.8,
    lockup: 72,
    vcSell: 0.2,
    /** The first day trades between 60% and 400% of the offer price (rule since June 2023). */
    firstLow: 0.6,
    firstHigh: 4,
    retryDays: 72,
  },
  kospi: { cap: 10000, revenue: 1000, cost: 5, days: 36, mood: 0.08 },
  rights: { shares: [0.1, 0.2] as readonly number[], discount: 0.15, gap: 144, mood: -0.06, approve: 45 },
  buyback: { shares: [0.01, 0.03] as readonly number[], premium: 0.02, mood: 0.04 },
  payouts: [0, 0.1, 0.2, 0.3, 0.5] as readonly number[],
  confidence: { start: 70, warn: 40, ultimatum: 25, fire: 15, pull: 0.35 },
  /** The board signs off big moves above this confidence. */
  approve: 35,
  raid: { founder: 0.4, exposed: 0.3, pb: 1.2, drop: 0.4, chance: 0.04, exposedChance: 0.05, buyLow: 0.01, buyHigh: 0.025, egmAt: 0.15, egmDays: 30, cooldown: 288 },
  knight: { share: 0.1, discount: 0.1 },
  persuadeCost: 2,
  turnout: 0.6,
  index: { vol: 0.011, drift: 0.05, crash: 0.0006 },
  drift: 0.05,
  noise: 0.02,
  sentimentDecay: 0.006,
  peLow: 8,
  peHigh: 40,
  bookFloor: 0.8,
  salesFloor: 0.35,
  /** Negative equity for this long means the watch list, and this long on it means delisting. */
  sunkDays: 40,
  watchDays: 120,
  marks: [10000, 20000, 50000, 100000, 200000, 500000] as readonly number[],
} as const;

export const EARNINGS = {
  releaseDelay: 5,
  /** Beyond 10% either way the papers call it a surprise or a shock. */
  surprise: 0.1,
  revWeight: 0.32,
  opWeight: 0.12,
  maxUp: 0.15,
  maxDown: 0.2,
  levels: [0.92, 1, 1.12, 1.25] as readonly number[],
  levelNames: ['보수적', '기본', '도전적', '공격적'] as readonly string[],
  /** Day of the year the plan for next year is due. */
  planDay: 330,
  guidanceMood: 0.35,
  credibilityStart: 0.6,
} as const;

export const RIVAL = {
  /** Weight of local makers and named rivals against what we offer. */
  compWeight: 0.32,
  globalWeight: 0.42,
  /** Monthly growth at home and in the focus region, how hard they chase where we grow, and slow spread elsewhere. */
  home: 0.0022 * PACE,
  chase: 0.012 * PACE,
  spread: 0.0006 * PACE,
  cap: 0.6,
  priceWar: 0.86,
  priceWarDays: 60,
  /** Takeover premium, plant size bought, and the home share above which the antitrust office says no. */
  premium: 1.3,
  factoryLow: 6,
  factoryHigh: 30,
  antitrust: 0.4,
} as const;

/**
 * The race for first place in kimchi sales. The rivals answer the gap: the further we pull ahead of
 * where the race allows, the harder they push (they spread faster and cut prices and launch more
 * often); while they are far ahead they ease off. Through the middle of the game that keeps the race
 * close, with the lead changing hands; as the goal comes near the line they defend moves our way, so
 * a good game ends a little ahead.
 */
export const RACE = {
  /** The line the rivals hold through the middle of the game, our sales over the best rival's, by
   *  difficulty (mild, normal, hot, very hot), and how much further ahead the late game lets us get. */
  even: [1.06, 1, 0.94, 0.8] as readonly number[],
  lateLead: [0.22, 0.2, 0.12, 0.02] as readonly number[],
  /** Goal progress (the mean of the three goals) where the late game begins, and where its lead is whole. */
  lateFrom: 0.45,
  lateTo: 0.95,
  /** The rivals' growth is scaled by our lead over that line raised to this power, within these bounds.
   *  (3.5 until 11-18: with competition on price a lead grew harder to take back, and first place changed
   *  hands 2.9 times a game instead of 4.8; 4.5 and the wider swing below bring it back to about 4.2.) */
  push: 4.5,
  low: 0.25,
  high: 3,
  /** A gap that lasts: each month this share of it (as a log) is added to the push, the sum keeps this
   *  much of itself from month to month and stays within the bound; it starts once the company is settled. */
  integral: 0.3,
  leak: 0.88,
  biasMax: 1,
  settle: 270,
  /** The same push on the competition's customer pool: how far it can shrink or grow from where it would be. */
  poolLow: 0.4,
  poolHigh: 2.6,
  /** The rivals' offensives come and go: the line they hold swings this much either way over this many
   *  days, so first place changes hands through the middle of the game. The swing fades as the goal nears. */
  wave: 0.16,
  wavePeriod: 270,
  waveLate: 0.7,
  /** Chance a month of a rival move that makes the news, scaled by the same push within these bounds. */
  move: 0.12,
  moveLow: 0.5,
  moveHigh: 2.2,
  /** A place on the sales board changes hands only past this margin, so a near tie does not flip it every month. */
  margin: 0.03,
} as const;

// ---------------------------------------------------------------------------------------------
// Research points, the coins they arrive as, and the skill tree they buy
// ---------------------------------------------------------------------------------------------
export const RESEARCH = {
  /** Points in hand on the first day, and the coins already piled up in the home town. */
  start: 4,
  seedCoins: [2, 2, 3] as readonly number[],
  /** Coins a day: a base, plus the root of the countries that buy, plus the log of the people (in millions). */
  coinBase: 0.09,
  coinPerCountry: 0.02,
  coinPerPeople: 0.05,
  /** A coin left lying grows to this many points and no further, and the map holds this many coins. */
  stackCap: 9,
  maxCoins: 14,
  /** One-off coins when a market passes these sizes: people, points. */
  milestones: [
    [1e6, 2],
    [1e7, 3],
    [1e8, 5],
  ] as readonly (readonly number[])[],
  /** Points a report is worth, by method. */
  report: { 1: 1, 2: 1, 3: 2 } as Record<number, number>,
  /** Points a month from a laboratory at an average site. */
  lab: 2.4,
  /** One-off points for the company's firsts. */
  firsts: { export: 5, branch: 6, factory: 6, listed: 15 },
  /** How far the head of research moves the price of a skill either way. */
  execCost: 0.1,
  /** Every skill learnt makes the rest of its branch this many points dearer, so going deep costs more than going wide. */
  crowd: 1,
} as const;

/**
 * Deep research (deep.ts): a track in each branch that never runs out, for points the tree has no more
 * use for. Each level costs a few points more than the last, gently, so a level always stays worth
 * buying (Factorio's infinite research; Stellaris's steep repeatables taught the opposite), and gives a
 * little less than the last: a branch's track gives max × (1 - keep^level).
 */
export const DEEP = {
  /** Skills learnt in a branch before its track opens. */
  opens: 4,
  base: 18,
  step: 6,
  keep: 0.85,
  /** At most, by branch: taste points, off raw material, off running costs, off the rivals' growth, more
   *  from every won of advertising, more shelves. */
  max: { kimchi: 0.08, tech: 0.2, hq: 0.2, rival: 0.25, star: 0.3, local: 0.15 } as Record<string, number>,
} as const;

/** Turning spare points into something else (deep.ts). Out-licensing what the laboratory knows rather than
 *  leaving it on the shelf is what research-heavy firms do with know-how they will not use themselves. */
export const RP_TRADE = {
  /** Points in one deal. */
  lot: 10,
  /** A point licensed out fetches a share of a month's sales, never less than the floor, 억. */
  cashShare: 0.0015,
  cashMin: 0.5,
  /** Ten points of published research lift the brand everywhere we sell by this share of what is left to win. */
  brand: 0.02,
  /** Points the monthly automatic use always leaves, or the price of the dearest skill open if more. */
  reserve: 30,
} as const;

/**
 * Rivals' offensives (offensive.ts). Competition is action and response (Chen & MacMillan 1992; Chen,
 * Su & Tsai 2007): a rival goes for the markets where we take the most from it (motive), where it is
 * strong itself (capability), and the trade hears of it before it starts (awareness), so there is
 * time to answer, and every answer costs something different.
 */
export const OFFENSE = {
  /** None in the first months, and none against a market with fewer of our buyers than this. */
  from: 150,
  minPeople: 20000,
  /** Presence a rival needs in a region to attack there. */
  minPresence: 0.02,
  /** Chance a month that one is announced, scaled by the race's push within these bounds, and the most at once. */
  chance: 0.5,
  pushLow: 0.6,
  pushHigh: 2,
  most: 3,
  /** Days from the first rumour to the start: the trade's grapevine, and more with analysts or a spy inside. */
  lead: 24,
  leadWatch: 14,
  leadSpy: 14,
  /** How long each kind runs, and what it does at full power: sales lost to the price cut, shelves lost,
   *  taste points lost to the lookalike across the region, and the share of our brand there worn away
   *  over the days of the rival's campaign. */
  days: { price: 60, shelf: 90, copycat: 90, blitz: 45 } as Record<OffenseKind, number>,
  price: 0.2,
  shelf: 0.32,
  copycat: 0.06,
  blitz: 0.35,
  /** Share of our customers in the markets it reached who stay with the rival when it ends at full power
   *  (loyal ones half as many): what was not answered is not just a dip in sales. A lookalike reaches a
   *  whole region, so fewer in each market. */
  defect: { price: 0.08, shelf: 0.08, copycat: 0.04, blitz: 0.08 } as Record<OffenseKind, number>,
  /** Holding the line: this share of a month's sales there, at least the minimum, and what it leaves standing. */
  defendShare: 0.5,
  defendMin: 2,
  defendLeft: 0.3,
  /** Taking it to court: research points, more for every case already brought. */
  patentBase: 10,
  patentStep: 4,
  /** Hitting back in its home region: the cost, what it takes off the rival's presence there, what is left of
   *  the offensive, and how long the rival keeps to itself afterwards (mutual forbearance, Gimeno 1999). */
  strikeShare: 0.8,
  strikeMin: 4,
  strikeHit: 0.04,
  strikeLeft: 0.7,
  truce: 360,
  /** When we open a market, the chance a rival follows us into the region, and how far (Knickerbocker 1973). */
  follow: 0.3,
  followGain: 0.015,
  /** Offensives over this long ago are forgotten. */
  keep: 90,
  /** The maker on top of the kimchi sales board gets the better shelf. */
  leader: 1.04,
} as const;

/**
 * The treasury on its own (treasury.ts): a cash band after Miller & Orr (1966). Below the floor it borrows
 * back up to the return point, above the ceiling it pays the bank back down to it, and in between it
 * leaves the cash alone. The floor is months of the money that goes out whatever sells. The settings
 * differ in how much debt they will carry: the safe one pays back early and never borrows for losses,
 * the bold one keeps a war chest on credit. Paying back early holds a growing company back (the bots
 * grew slower with the ceiling at three floors than at ten: cash in hand is what gets the next plant
 * built), so the middle setting waits until the cash is well past what the next steps need; not as long as
 * the bots liked best, though (ten floors made the normal game a tenth quicker than before the treasury).
 */
export const TREASURY = {
  months: { safe: 3, balanced: 2, bold: 2 } as Record<string, number>,
  /** The most of the bank line it lets borrowings reach, so the rest is there for a bad month; and while the
   *  last three months lost money, none at all unless the chief executive chose the bold setting: debt that
   *  pays for losses is how a young company runs out of road (a bot went bankrupt on 아주 매운맛 when the
   *  middle setting still borrowed 40% of the line while losing), and the band assumes cash that comes and
   *  goes, not losses. */
  lineShare: { safe: 0.5, balanced: 0.7, bold: 0.9 } as Record<string, number>,
  lossShare: { safe: 0, balanced: 0, bold: 0.9 } as Record<string, number>,
  /** The ceiling over the floor, by setting; the return point sits a third of the way up. */
  spread: { safe: 3, balanced: 6, bold: 15 } as Record<string, number>,
  /** The smallest floor, 억. */
  floor: 4,
  /** Bank debt worth moving into a cheaper bond, and how much cheaper the bond must be. */
  bondAt: 30,
  bondGain: 0.005,
  /** Currency losses over a year's sales that make hedging worth its price. */
  hedgeAt: 0.008,
  /** Share of a year's profit paid out once listed and in the black. */
  payout: { safe: 0.3, balanced: 0.2, bold: 0.1 } as Record<string, number>,
  /** Log entries kept. */
  keep: 24,
} as const;

export const SPY = {
  /** cost in 억, days inside, chance of coming back with the goods, points brought home (low, high),
   *  and how many of the failures end with the spy caught rather than home empty-handed. */
  light: { name: '신제품 정보 수집', cost: 3, days: 20, chance: 0.82, rp: [8, 12] as readonly number[], caught: 0.4 },
  deep: { name: '핵심 기밀 탈취', cost: 9, days: 32, chance: 0.56, rp: [24, 36] as readonly number[], caught: 0.65 },
  /** A bigger rival keeps more worth stealing and pays for better locks: reward and cost scale with its size. */
  sizeLow: 0.8,
  sizeHigh: 1.5,
  /** Every job puts the rival on its guard; the guard comes off the chance and wears away by the day. */
  guardUp: 0.3,
  guardWeight: 0.35,
  guardDecay: 0.006,
  /** Skills: counter-intelligence steadies the odds, a double agent lifts them and the haul. */
  security: 0.1,
  double: 0.12,
  doubleHaul: 1.5,
  /** A caught spy: a fine in 억 (low, high, scaled by our size), and what the market and the board think. */
  fine: [5, 14] as readonly number[],
  mood: -0.08,
  trust: -6,
  /** Chance a rival answers a caught spy with a price war. */
  revenge: 0.5,
  /** What a rival has worth stealing: the most its vault ever holds, for the smallest and the biggest
   *  rival, how full it is on the first day, and the share of the gap its own laboratories refill each day. */
  vaultLow: 40,
  vaultHigh: 90,
  vaultStart: 0.8,
  refill: 0.0005,
} as const;

/**
 * How hot the game is served. Besides money, research and the rivals, each level gives the business its
 * own character, so the way that pays differs (measured with npm run strategy: making at home and
 * shipping against building plants abroad early):
 *   reach, importerMargin, importerFee  how far an importer's trucks reach, what it keeps, its fee;
 *   tariff, freight, ban                duties, reefer freight, and how long a customs stop lasts;
 *   capex, capexHome, lineHome          what a plant costs abroad and at home, and how fast a new line
 *                                       goes in at home;
 *   voyage                              how much a voyage takes out of the kimchi's freshness.
 * 순한맛 makes shipping from home cheap and plants abroad dear; 불맛 and 아주 매운맛 the other way round.
 */
export const DIFFICULTY = [
  {
    name: '순한맛',
    tag: '쉬움',
    icon: 'mild',
    line: '처음 해 보는 분께 권해요.',
    flavor: ['경쟁사는 점심 먹고 낮잠을 자요', '은행 창구 직원이 먼저 웃어 줘요', '배추는 해마다 풍년이에요'],
    cash: 50,
    rp: 1.3,
    rival: 0.7,
    bad: 0.35,
    rate: -0.01,
    spy: 0.1,
    notes: ['시작 자본금 +50억', '연구 포인트 +30%', '경쟁사 성장 30% 느림', '악재보다 호재가 자주 와요'],
    reach: 1.3,
    importerMargin: 0.8,
    importerFee: 0.5,
    tariff: 0.5,
    ban: 0.5,
    capex: 1.5,
    freight: 0.8,
    capexHome: 0.8,
    voyage: 0.55,
    lineHome: 0.6,
    strategy: '넓게 퍼뜨리기',
    strategyLine: '관세와 운임이 싸고 통관도 짧게 막혀요. 본국 증설은 싸고 빨라요. 해외 공장은 1.5배 비싸요. 본국에서 만들어 보내며 나라 수를 늘려도 현지 공장을 짓는 것과 거의 같은 속도로 이겨요.',
  },
  {
    name: '보통맛',
    tag: '보통',
    icon: 'chili',
    line: '원래 간이에요.',
    flavor: ['경쟁사는 정시에 출근해요', '은행은 서류를 꼼꼼히 봐요', '배춧값은 그해 날씨에 달렸어요'],
    cash: 0,
    rp: 1,
    rival: 1,
    bad: 0.5,
    rate: 0,
    spy: 0,
    notes: ['자본금 150억', '연구 포인트 기본', '경쟁사 기본', '호재와 악재가 반반'],
    reach: 1,
    importerMargin: 1,
    importerFee: 1,
    tariff: 1,
    ban: 1,
    capex: 1,
    freight: 1,
    capexHome: 1,
    voyage: 1,
    lineHome: 1,
    strategy: '균형 잡기',
    strategyLine: '수출로 시험하고, 잘 팔리는 큰 나라에 법인과 공장을 세워요. 큰 나라 현지 공장은 2~4년이면 운임과 관세로 본전을 뽑아요.',
  },
  {
    name: '불맛',
    tag: '어려움',
    icon: 'flame',
    line: '눈물 나는 맛이에요.',
    flavor: ['경쟁사는 퇴근을 안 해요', '은행은 맑은 날에만 우산을 빌려줘요', '태풍은 꼭 김장철에 와요'],
    cash: -30,
    rp: 0.8,
    rival: 1.35,
    bad: 0.65,
    rate: 0.01,
    spy: -0.08,
    notes: ['시작 자본금 -30억', '연구 포인트 -20%', '경쟁사 성장 35% 빠름', '악재가 더 자주 와요'],
    reach: 0.8,
    importerMargin: 1.15,
    importerFee: 1,
    tariff: 1.6,
    ban: 1.8,
    capex: 0.75,
    freight: 1.2,
    capexHome: 1.15,
    voyage: 1.15,
    lineHome: 1.15,
    strategy: '깊게 지키기',
    strategyLine: '관세가 1.6배, 운임도 비싸고 통관이 길게 막혀요. 해외 공장은 25% 싸서 1~2년이면 운임과 관세로 본전을 뽑아요. 큰 나라는 현지 공장으로 지키는 쪽이 빨라요.',
  },
  {
    name: '아주 매운맛',
    tag: '아주 어려움',
    icon: 'chilis',
    line: '불맛을 이긴 분만 드세요.',
    flavor: ['경쟁사는 사무실에서 자요', '은행은 비 오는 날 우산을 걷어 가요', '배추밭엔 해마다 병이 돌아요'],
    cash: -60,
    rp: 0.6,
    rival: 2.1,
    bad: 0.8,
    rate: 0.025,
    spy: -0.15,
    notes: ['4년 반 안에 세계 1위가 못 되면 해임', '시작 자본금 -60억', '연구 포인트 -40%', '경쟁사가 훨씬 빠르고 악재가 잦아요'],
    reach: 0.75,
    importerMargin: 1.2,
    importerFee: 1.2,
    tariff: 1.8,
    ban: 2,
    capex: 0.7,
    freight: 1.3,
    capexHome: 1.2,
    voyage: 1.2,
    lineHome: 1.2,
    strategy: '깊고 빠르게',
    strategyLine: '본국에서 보내기만 해서는 기한 안에 이기기 어려워요. 관세와 통관 중단이 가장 커요. 큰 시장에 법인과 현지 공장부터 세워요.',
  },
] as const;

/**
 * Shortages (supply.ts). A case opens when a market's smoothed fill drops under `open` while at least
 * `minGap` kilos a day are missing, and closes after `okDays` days back above `closeAt`. `smooth` is the
 * weight of each new day in the smoothing (about a week). Plants count as flat out at `flatOut` of
 * their line.
 */
export const SHORT = { open: 0.85, closeAt: 0.97, okDays: 7, minGap: 150, smooth: 0.2, flatOut: 0.97, keepClosed: 12, maxFixes: 4 } as const;

/** Good and bad news from outside: days between cards, and the first one. */
export const EVENT = { first: 36, gapLow: 42, gapHigh: 78 } as const;

/** What we are playing for, checked every month. */
export const GOAL = {
  revenue: 20000,
  countries: 50,
  customers: 200000000,
  starThree: 360 * 4,
  starTwo: 360 * 6,
  /** On 아주 매운맛 the board gives the chief executive this long to get there. */
  veryHotDays: 360 * 4.5,
} as const;

/** What analysts say, worst first. */
export const RATINGS = ['위험', '주의', '보통', '좋음', '매우 좋음'] as const;
export const OPINIONS = ['매도', '비중 축소', '중립', '매수', '강력 매수'] as const;

export const MONTH = 30;
export const QUARTER = 90;
export const YEAR = 360;
export const HISTORY_EVERY = 6;
export const NEWS_LOG_MAX = 80;
export const LEDGER_MAX = 120;
export const TAPE_MAX = 720;
