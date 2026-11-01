import type { Effects, EnvKey } from './types';

/** Every balance number in the simulation lives here. */
export const BASE_ENV: Record<EnvKey, number> = { poor: 1, rich: 0.35, urban: 1, rural: 1, humid: 1, arid: 1, hot: 0.45, cold: 0.45 };

/** What the company has on day zero, before any upgrade. */
export const FOUNDING = {
  fx: { buzz: 1, trend: 0.5, env: { cold: 0.12, hot: 0.12 } } as Effects,
  cash: 6,
  /** A kimchi maker does not start from one customer; it starts from its home town. */
  customers: 100,
  /** Sales at home run this much faster than the table says. */
  homeSpread: 1.6,
} as const;

export const SPREAD = {
  base: 0.06,
  perBuzz: 0.0095,
  /** Sweep of remaining healthy people once a country is mostly loyal, so the end does not drag. */
  mopLoyal: 0.45,
  mopPower: 5,
  /** Below this many people a group is rounded away. */
  dust: 0.5,
} as const;

export const LOYALTY = {
  scale: 0.00026,
  power: 1.5,
  healthShield: 0.4,
  inspectionShield: 0.85,
} as const;

export const CROSS = {
  landBase: 0.05,
  landTrait: 0.1,
  closedBorder: 0.08,
  hopBase: 0.0012,
  hopTrait: 0.02,
  /** How customers a country must feel before people carry it abroad. */
  fracPower: 0.45,
  /** Chance per day, at full world fear, that refugee boats reach a country still untouched. */
  refugees: 0.018,
} as const;

export const TRANSIT = {
  airPerDay: 0.14,
  seaPerDay: 0.05,
  airDaysMin: 1.2,
  airDaysPerWorld: 7,
  seaDaysMin: 5,
  seaDaysPerWorld: 42,
  buzzBase: 0.62,
  screening: 0.6,
  seedChance: 0.8,
  extraCustomers: 12,
  maxActive: 30,
} as const;

export const DETECT = {
  base: 0.0034,
  perHype: 0.0028,
  perAddict: 0.009,
  scaleExp: 0.3,
  loyaltyKick: 0.035,
} as const;

export const RIVAL = {
  /** Research units needed for a rival at multiplier 1. */
  required: 100,
  /** Units per day at full funding with everyone alive. */
  dailyAtFull: 1.26,
  fundFloor: 0.26,
  hypeWeight: 1 / 55,
  addictWeight: 1 / 30,
  fearWeight: 0.7,
  martialBonus: 1.08,
  inspectionBonus: 1.1,
  treatBase: 0.03,
  treatHealth: 0.07,
  vaccinate: 0.015,
  /** Treatment keeps getting faster after release, so a lost game does not drag. */
  treatAccelDays: 35,
  /** Share of switched customers who drift back each day once the rival has been pushed out. */
  returnRate: 0.006,
  returnLoyal: 8,
  /** A country's last few leavers come back all at once, so a slow tail cannot hold up the ending. */
  returnAll: 0.002,
  /** A rival that has launched once and been pushed out comes back faster. */
  relaunch: 1.5,
  startDelayMin: 4,
  startDelayMax: 14,
} as const;

export const GOV = {
  panicRise: 0.03,
  panicFall: 0.006,
  buzzWeight: 0.55,
  hypeWeight: 1 / 26,
  addictWeight: 1 / 16,
  loyalWeight: 3.4,
  fearWeight: 0.62,
  isolatedBonus: 0.3,
  healthBonus: 0.35,
  thresholds: { ALERT: 0.05, SCREENING: 0.11, CAMPAIGN: 0.2, INSPECTION: 0.3, AIRPORT: 0.4, PORT: 0.47, BORDER: 0.56, STREET: 0.62, MARTIAL: 0.8 },
  conquestLoyal: 0.55,
  campaignSpread: 0.9,
  martialSpread: 0.72,
  conqueredSpread: 1.12,
} as const;

export const CASH = {
  tick: 0.12,
  perCustomerLog: 0.038,
  perLoyalLog: 0.04,
  /** Income from simply having customers, so a quiet company that has finished spreading can still upgrade. */
  perBaseLog: 0.03,
  /** Sales actually coming in, per day, for a fully sold rich market of a hundred million at a perfect fit. */
  revenue: 0.05,
  hypeBoost: 1 / 45,
  addictBoost: 1 / 60,
  orangeBase: 0.15,
  orangePerCountry: 0.003,
  orangeMax: 0.27,
  blueChance: 0.05,
  orangeValue: 1,
  /** Share of newly customers countries that pay out a red pin. 173 countries is a lot more than the genre expects. */
  redChance: 0.55,
  redValue: 1,
  blueValue: 2,
  bubbleLife: 14,
  maxBubbles: 14,
} as const;

export const INFORMANT = {
  baseSlots: 3,
  cost: 3,
  costStep: 1,
  travelMin: 2,
  travelPerWorld: 6,
  /** Days spent walking the shops before the report is written. */
  researchMin: 14,
  researchMax: 22,
} as const;

export const MARKET = {
  /** How much a market's taste differs from the table, game to game. */
  jitter: 0.1,
  /** Spread multiplier is rateBase + rateFit * fit, so a fit of 0.44 changes nothing. */
  rateBase: 0.45,
  rateFit: 1.25,
  /** Conversion to regulars, the same way. */
  loyalBase: 0.6,
  loyalFit: 0.9,
  /** Sales where the company has not shipped directly yet. */
  importersOnly: 0.6,
  /** Share of the spread lost to strong local makers. */
  compDrag: 0.25,
  spiceWeight: 0.6,
  sourWeight: 0.28,
  priceWeight: 0.12,
  halalPenalty: 0.45,
  plantPenalty: 0.5,
  labelPenalty: 0.85,
  /** Days from the nearest factory: base plus map distance. The far side of the world is about 45. */
  travelBase: 3,
  travelPerWorld: 78,
  freshFloor: 0.4,
  labBonus: 0.08,
  shipFirst: 1,
  shipAgain: 2,
  openCustomers: 20,
} as const;

export const SITES = {
  factoryBase: 12,
  factoryRich: 18,
  factoryStep: 3,
  factoryDays: 40,
  /** Sales multiplier in a country with its own factory. */
  factorySpread: 1.1,
  labBase: 6,
  labRich: 8,
  labStep: 10,
  labDays: 20,
  /** R&D speed of a lab, by how rich its country is. */
  labSpeedBase: 0.6,
  labSpeedRich: 0.9,
} as const;

export const CORP = {
  baseCost: 6,
  richCost: 12,
  popCost: 2,
  /** Sales and regulation in a country with a local company. */
  spread: 1.2,
  panic: 0.85,
  ipoPrice: 10000,
  drift: 0.05,
  noise: 0.05,
  moodDecay: 0.012,
  /** Monthly payout in 억 at a stake of 100%, for a fully sold market of a hundred million rich people. */
  dividend: 2.2,
  dividendEvery: 30,
  supportMood: 0.3,
  supportGap: 30,
  sellStep: 0.1,
  sellFloor: 0.5,
  sellHit: 0.94,
  sellGap: 60,
  /** Days at the lowest rating before the crisis lands on the CEO's desk. */
  dangerDays: 45,
  newsGap: 25,
} as const;

/** What analysts say, worst first. */
export const RATINGS = ['위험', '주의', '보통', '좋음', '매우 좋음'] as const;
export const RATING_LINES = [0.28, 0.42, 0.58, 0.75] as const;
export const OPINIONS = ['매도', '비중 축소', '중립', '매수', '강력 매수'] as const;

export const COMPANY = {
  ipoPrice: 10000,
  baseValue: 10000,
  shareValue: 62000,
  loyalWeight: 1.6,
  drift: 0.05,
  noise: 0.024,
  sentimentDecay: 0.008,
  rivalPressure: 0.55,
  lostPressure: 0.9,
  raiseShares: 1.1,
  raiseSentiment: 0.04,
  raiseDiv: 2500,
  raiseMin: 2,
  raiseGapDays: 60,
  dividendDiv: 6000,
  dividendSentiment: 0.1,
  dividendGapDays: 90,
  /** Below this for delistDays puts the company on the watch list; watchDays there without recovering delists it. */
  delistPrice: 2000,
  delistDays: 30,
  watchDays: 90,
  recoverDays: 45,
  /** Up this much in a month and the exchange starts warning about overheating. */
  overheat: 0.6,
  marks: [20000, 30000, 50000, 70000, 100000],
  /** Won per person per day, only used to show revenue. */
  customerSpend: 12,
  loyalSpend: 30,
} as const;

export const END = {
  /** Share of the world who must be regulars to win. The last stragglers do not decide a game. */
  winShare: 0.999,
  /** With the rival on sale, this few customers and this few people left to sell to is a lost game. */
  lostCustomers: 0.0005,
  lostUnreached: 0.002,
} as const;

export const TREND = { perDay: 0.0018, sizeBonus: 0.3 } as const;

/** Days to win for 3 and 2 stars. */
export const STARS = { three: 520, two: 800 } as const;
export const HISTORY_EVERY = 4;
export const NEWS_LOG_MAX = 60;
