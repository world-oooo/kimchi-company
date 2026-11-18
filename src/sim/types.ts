// Vocabulary. A country's people are h (does not buy from us), i (customers, buy now and then),
// d (regulars, buy every week) and c (customers of a competitor). Money is always in 억 won,
// shares in 만 주, share prices in won.
export type KimchiId = 'baechu' | 'geotjeori' | 'kkakdugi' | 'chonggak' | 'yeolmu' | 'oisobagi' | 'pa' | 'gat' | 'baek' | 'dongchimi' | 'mukeunji' | 'cup' | 'bul';

export interface KimchiDef {
  id: KimchiId;
  name: string;
  /** What ordinary people call it in a report. 깍두기 reads as 무김치. */
  family: string;
  tagline: string;
  /** Heat and fermentation 0..1. */
  spice: number;
  sour: number;
  /** 0 cheap, 1 premium. */
  price: number;
  jeotgal: boolean;
  /** Days it keeps on the way to the shop. */
  shelf: number;
  /** A cold watery kimchi that does better where it is hot. */
  cool?: boolean;
  /** Raw material cost against plain cabbage kimchi. */
  material: number;
}

/** How a company is present in a country, least committed first (the Uppsala establishment chain). */
export type EntryMode = 'none' | 'importer' | 'license' | 'jv' | 'branch';
export type ChannelId = 'grocer' | 'mart' | 'club' | 'online' | 'food';
export type ResearchLevel = 1 | 2 | 3;
/** 0 저가, 1 표준, 2 프리미엄 */
export type Tier = 0 | 1 | 2;

export interface Intel {
  level: ResearchLevel;
  day: number;
  /** What the informant believes each kimchi scores here, in KIMCHIS order. */
  est: number[];
}

export interface Book {
  revenue: number;
  profit: number;
  kg: number;
}

export interface CountryState {
  h: number;
  i: number;
  d: number;
  c: number;
  /** Day of the first sale, -1 if never. */
  firstDay: number;
  /** Map position of the first sale, where the front spreads from. */
  seedU: number;
  seedV: number;
  seedR: number;
  /** True taste, in KIMCHIS order. Nobody knows this until an informant comes back. */
  prefs: number[];
  /** What the market will pay, 0 thrifty .. 1 pays for quality. */
  thrift: number;
  /** Strength of local makers. Buying one lowers it. */
  comp: number;
  intel: Intel | null;

  mode: EntryMode;
  /** Day the current mode started. Foreignness wears off from here. */
  modeDay: number;
  channels: ChannelId[];
  lineup: KimchiId[];
  tier: Tier;
  /** Monthly advertising budget. */
  ad: number;
  /** Advertising goodwill, 0..1 (Nerlove-Arrow). */
  brand: number;
  /** Open import ban until this day. */
  banUntil: number;
  /** Share of demand filled yesterday. */
  fill: number;
  /** The fill smoothed over about a week, and the kilos ordered yesterday that were not on the shelf
   *  (supply.ts). Missing in games saved before shortages were followed. */
  fillAvg?: number;
  gap?: number;
  /** When kimchi runs short, served right after the markets with a plant of their own, before the
   *  other markets share what is left. */
  priority?: boolean;
  /** A market with a plant of its own also takes the other plants' leftovers when its plant runs short. */
  topUp?: boolean;
  /** Cached daily so the UI and finance read the same numbers. */
  appeal: number;
  coverage: number;
  potential: number;
  /** This month so far, and last month. */
  now: Book;
  last: Book;
}

export interface Transit {
  id: number;
  kind: 'air' | 'sea';
  from: number;
  to: number;
  fromPt: number;
  toPt: number;
  depart: number;
  arrive: number;
  customers: boolean;
}

export type NewsLevel = 0 | 1 | 2;
export interface NewsItem {
  id: number;
  day: number;
  text: string;
  /** 0 flavour, 1 notable, 2 major */
  level: NewsLevel;
  country?: number;
}

/** How hot the game is served: 0 순한맛, 1 보통맛, 2 매운맛. */
/** 0 순한맛, 1 보통맛, 2 불맛, 3 아주 매운맛 (opens after a win on 불맛). */
export type Difficulty = 0 | 1 | 2 | 3;

/** Starting conditions other than the plain founding (see scenarios.ts). */
export type ScenarioId = 'classic' | 'tight' | 'bridgehead' | 'rivals';

/** The founder's answers to the three opening questions, each 0..2. */
export interface Origin {
  roots: number;
  money: number;
  plan: number;
}

/** Parts of head office that open one at a time while the tutorial runs. */
export type FeatureId = 'skills' | 'global' | 'sales' | 'ops' | 'people' | 'finance' | 'rivals' | 'stock';

/** Where research points come from. */
export type RpSource = 'coins' | 'labs' | 'reports' | 'spies' | 'news' | 'firsts';

/** Research points lying on the map until the chief executive picks them up. */
export interface Coin {
  id: number;
  country: number;
  /** Map position, inside the country. */
  u: number;
  v: number;
  value: number;
  day: number;
  /** sales: what the market taught us. milestone: a market passing a size. report, secret and gift: one-offs. */
  kind: 'sales' | 'milestone' | 'report' | 'secret' | 'gift';
}

/** An industrial spy inside a competitor. */
export interface Spy {
  id: number;
  rival: number;
  /** A deep job goes for the core secrets: more points, more risk. */
  deep: boolean;
  start: number;
  done: number;
  cost: number;
}

/** Good or bad news from outside that changed the numbers. Kept so the card can be read again. */
export interface EventCard {
  id: number;
  kind: string;
  day: number;
  tone: 'good' | 'bad';
  data: Record<string, number | string>;
}

export type MomentId =
  | 'first_export'
  | 'first_branch'
  | 'factory_open'
  | 'new_recipe'
  | 'cash_short'
  | 'watchlist'
  | 'goal'
  | 'invested'
  | 'listed'
  | 'kospi'
  | 'earnings'
  | 'agm'
  | 'union'
  | 'strike'
  | 'warning'
  | 'raid'
  | 'egm_won'
  | 'rival_bought'
  | 'spy_ok'
  | 'spy_caught';
export type SiteKind = 'lab' | 'factory';
export type MomentData = Record<string, number | string>;

/** Where a shortage comes from (supply.ts): the plants cannot make enough, they could but the cold
 *  store ran dry, or the kimchi exists and cannot reach the shelf. */
export type ShortCause = 'capacity' | 'stock' | 'shipping';
/** What the chief executive (or an executive) did about one. */
export type FixKind = 'expand' | 'build' | 'plan' | 'target' | 'tier' | 'priority' | 'topUp';

export interface ShortFix {
  kind: FixKind;
  /** What the shortage was put down to when this was done: a fix for another cause does little. */
  cause: ShortCause;
  day: number;
  /** The shelf when it was done: smoothed fill and kilos a day missing. */
  fill: number;
  gap: number;
  /** Day it starts to work: a new line or plant takes weeks. */
  ready: number;
}

/** One market running short, from the first empty shelf to the day it is full again. */
export interface Shortage {
  id: number;
  country: number;
  /** The plant that supplies the market, or should: -1 when there is none. */
  plant: number;
  cause: ShortCause;
  /** The first diagnosis, kept when the cause moves on (a plant expanded, now the stock is short). */
  cause0: ShortCause;
  /** What exactly: 'local', 'pool', 'strike', 'none', 'plan', 'target', 'ban', 'route' (supply.ts). */
  why: string;
  start: number;
  /** Smoothed share of orders on the shelf: when it opened, at its worst, and now. */
  fill0: number;
  worst: number;
  fill: number;
  /** Kilos a day missing (smoothed), and all kilos missed since it opened. */
  gap: number;
  lost: number;
  /** What was done about it, oldest first. */
  fixes: ShortFix[];
  /** Days in a row the shelf has been full again; a week of that closes it. */
  okDays: number;
  /** Day it closed, -1 while open. */
  closed: number;
}

/** A routine draft an executive signed alone, inside the budget the chief executive gave. */
export interface DelegatedItem {
  day: number;
  role: ExecRole;
  title: string;
  cost: number;
}

/** What the chief executive leaves to each executive (delegate.ts). */
export interface DelegationState {
  /** Monthly budget per executive in 억; a seat that is not here signs nothing alone. */
  budget: Partial<Record<ExecRole, number>>;
  /** Spent on routine drafts so far this month. */
  spent: Partial<Record<ExecRole, number>>;
  /** Signed alone, newest last. */
  log: DelegatedItem[];
}

/** Settings chosen one by one instead of the presets of the difficulty (setup's 세부 설정). */
export interface CustomSetup {
  /** Start-up money, 억. */
  cash: number;
  /** Named competitors in the game, 1..5. */
  rivals: number;
  /** How fast they grow, against 보통맛. */
  pace: number;
  /** Chance a card from outside is bad news. */
  bad: number;
}

export type FeedEvent =
  | { t: 'news'; item: NewsItem }
  | { t: 'shortage'; id: number; opened: boolean }
  | { t: 'delegated'; role: ExecRole; title: string; cost: number }
  | { t: 'offensive'; id: number }
  | { t: 'treasury'; text: string; amount: number }
  | { t: 'review'; kind: SiteKind; country: number; title: string; lines: string[]; good: boolean }
  | { t: 'moment'; id: MomentId; country?: number; project?: string; data?: MomentData }
  | { t: 'toast'; text: string; tone: 'good' | 'bad' | 'info' }
  | { t: 'entered'; country: number }
  | { t: 'informantArrived'; country: number }
  | { t: 'report'; country: number }
  | { t: 'built'; kind: SiteKind; country: number }
  | { t: 'skill'; id: string }
  | { t: 'event'; card: EventCard }
  | { t: 'unlock'; feature: FeatureId }
  | { t: 'rp'; amount: number }
  | { t: 'stock'; up: boolean }
  | { t: 'stamp' };

export interface HistoryPoint {
  day: number;
  customers: number;
  loyal: number;
  rival: number;
  countries: number;
  price: number;
  cash: number;
  revenue: number;
  net: number;
}

export interface WorldTotals {
  h: number;
  i: number;
  d: number;
  c: number;
  /** Countries we are present in. */
  active: number;
}

export type EndReason = 'goal' | 'bankrupt' | 'delisted' | 'dismissed' | 'takeover' | 'deadline';

export interface EndInfo {
  won: boolean;
  reason: EndReason;
  day: number;
  stars: number;
  score: number;
}

export interface Informant {
  id: number;
  country: number;
  level: ResearchLevel;
  depart: number;
  arrive: number;
  reportOn: number;
}

export interface Site {
  kind: SiteKind;
  country: number;
  readyOn: number;
  /** Tons a day, for a factory. */
  cap: number;
  /** Book value. */
  value: number;
  /** Tons a day being added, and the day the new line starts. The old line keeps running meanwhile. */
  adding?: number;
  addOn?: number;
  /** Production plan: 'auto' follows the head of production's forecast, a number is a fixed share of capacity. */
  plan: 'auto' | number;
  /** Kilos in the cold store by age in days. Empty for a laboratory. */
  stock: number[];
  /** What the stock cost to make, in 억. */
  stockValue: number;
  /** Kilos made today, and the smoothed kilos shipped a day. */
  made: number;
  flow: number;
  /** Kilos asked of the plant today, the ones it could not fill included: what the shortages are
   *  judged by, since the smoothed flow lags a sudden rush. Missing in older saves. */
  asked?: number;
}

/** One month of the income statement and the cash flow statement. */
export interface Ledger {
  day: number;
  revenue: number;
  /** Trade spend and listing fees, netted from sales the way accountants do it. */
  trade: number;
  /** Raw material and packaging of what was sold. */
  material: number;
  factoryPay: number;
  /** Plant upkeep and utilities. */
  factoryCost: number;
  /** Kimchi that went sour in the cold store. */
  writeoff: number;
  freight: number;
  tariff: number;
  marketing: number;
  /** Office staff and executives. */
  officePay: number;
  rnd: number;
  /** Rent, fees, research trips and everything else at head office and the subsidiaries. */
  overhead: number;
  depreciation: number;
  interest: number;
  fxLoss: number;
  /** One-off gains and losses outside the business: fines, settlements, subsidies. */
  extra: number;
  tax: number;
  /** A joint venture partner's half of the profit. */
  partner: number;
  net: number;
  /** Cash moved by operations, investment and financing this month, and the balance at month end. */
  cashOp: number;
  cashInv: number;
  cashFin: number;
  cashEnd: number;
}

export type LedgerKey = Exclude<keyof Ledger, 'day' | 'net' | 'cashOp' | 'cashInv' | 'cashFin' | 'cashEnd'>;

export interface Bond {
  id: number;
  amount: number;
  rate: number;
  due: number;
}

export interface FinanceState {
  /** Sold but not paid yet. */
  receivable: number;
  /** Bought from farmers and suppliers but not paid yet. */
  payable: number;
  /** Bank loans. */
  debt: number;
  bonds: Bond[];
  /** What was paid over the book value of companies bought. */
  goodwill: number;
  /** Money the owners have put in. */
  capital: number;
  /** Everything earned and kept so far. */
  retained: number;
  /** Consecutive days over the credit line. */
  brokeDays: number;
  royaltyRate: number;
  hedged: boolean;
  /** Extra on the bank's base rate after a rate shock, fading back to zero. */
  rateShift: number;
  /** This month so far. */
  now: Ledger;
  ledgers: Ledger[];
}

// ---------------------------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------------------------
export type ExecRole = 'global' | 'sales' | 'marketing' | 'ops' | 'rnd' | 'finance';
export type TraitId = 'bold' | 'careful' | 'networker' | 'analyst' | 'frugal' | 'star';

export interface Candidate {
  id: number;
  role: ExecRole;
  name: string;
  /** Index into the portrait sheets. */
  face: number;
  age: number;
  /** 0..1 */
  skill: number;
  trait: TraitId;
  /** 억 a year. */
  salary: number;
  career: string;
  /** Chance of turning the offer down. */
  picky: number;
}

export interface Exec extends Candidate {
  since: number;
  morale: number;
  /** Stock options held, in 만 주, and the price they were granted at. */
  options: number;
  strike: number;
  /** Day the options were granted; they can be exercised two years later. */
  optionDay?: number;
}

export interface Headcount {
  factory: number;
  sales: number;
  rnd: number;
  admin: number;
  global: number;
  total: number;
  /** 억 a year. */
  factoryPay: number;
  officePay: number;
}

export interface PeopleState {
  execs: Exec[];
  candidates: Candidate[];
  /** Day the candidate lists are renewed. */
  refresh: number;
  /** Pay against the industry average: 0.9, 1, 1.1 or 1.2. */
  wage: number;
  /** Raises won by the union, compounding on top of the wage level. */
  raise: number;
  morale: number;
  union: boolean;
  strikeUntil: number;
  /** Last year a wage deal was settled. */
  talksYear: number;
  /** Smoothed tons a day the factories need people for. */
  crew: number;
}

// ---------------------------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------------------------
export interface OpsState {
  /** Days of demand the cold stores aim to hold. */
  target: number;
  /** Share of raw material bought on contract, and the index price the contract was signed at. */
  contract: number;
  contractPrice: number;
  /** A new share signed for next January, -1 if none. */
  contractNext: number;
  /** Spot index of the basket at home and abroad, 1 is a normal year. */
  rawHome: number;
  rawWorld: number;
  /** A shock on top of the season that fades. */
  shock: number;
  /** Smoothed noise on demand, shared by the world. */
  wobble: number;
  incidents: number;
  lastIncident: number;
  /** Kilos made and written off this month, for the waste rate. */
  madeMonth: number;
  wasteMonth: number;
  wasteLast: number;
}

// ---------------------------------------------------------------------------------------------
// Shares and governance
// ---------------------------------------------------------------------------------------------
export type HolderKind = 'founder' | 'vc' | 'raider' | 'ally' | 'rival';

/** A named shareholder. Everyone not named is the public float. */
export interface Holder {
  id: number;
  kind: HolderKind;
  name: string;
  shares: number;
  /** 억 paid for the stake. */
  cost: number;
  day: number;
  seat: boolean;
  /** A venture investor's listing deadline, -1 if none. */
  deadline: number;
  /** Day the stake may be sold after listing. */
  lockup: number;
  /** Index into rivals when a rival holds the stake, -1 otherwise. */
  rival: number;
}

export type DirectorKind = 'ceo' | 'inside' | 'vc' | 'outside' | 'raider' | 'rival';

export interface Director {
  id: number;
  name: string;
  face: number;
  kind: DirectorKind;
  /** Holder the director sits for, -1 if none. */
  holder: number;
  since: number;
}

export interface Ipo {
  stage: 'review' | 'book';
  start: number;
  ready: number;
  /** A big underwriter charges more and pulls in more demand. */
  big: boolean;
}

export interface Raid {
  holder: number;
  start: number;
  stage: 'buying' | 'egm';
  /** Day of the extraordinary meeting, -1 until one is called. */
  egm: number;
  /** What the defence has added to the public's support for management. */
  support: number;
}

export interface AgmItem {
  title: string;
  /** Share of the votes cast that said yes. */
  yes: number;
  passed: boolean;
  note: string;
}

export interface AgmResult {
  year: number;
  turnout: number;
  dividend: number;
  items: AgmItem[];
}

export type Listing = 'private' | 'kosdaq' | 'kospi';

export interface EquityState {
  /** 만 주 outstanding. */
  shares: number;
  holders: Holder[];
  listing: Listing;
  ipo: Ipo | null;
  /** Day the move to the KOSPI completes, -1 if none is under way. */
  kospiOn: number;
  listedDay: number;
  offerPrice: number;
  /** Won per share, or what a share would fetch while private. */
  price: number;
  prev: number;
  peak: number;
  /** 1 is neutral. News, results and decisions push it around and it drifts back. */
  sentiment: number;
  /** The stock market index, 1 at the start, and its slow average. */
  index: number;
  indexAvg: number;
  /** Daily closes for the chart. */
  tape: number[];
  board: Director[];
  /** The board's faith in the chief executive, 0..100. */
  confidence: number;
  /** 0 none, 1 warned, 2 ultimatum. */
  warned: number;
  /** Funding rounds taken: 'A', 'B', 'pre'. */
  rounds: string[];
  /** No new term sheet before this day. */
  nextOffer: number;
  lastRights: number;
  /** No new listing attempt before this day. */
  ipoRetry: number;
  /** Share of a year's profit paid out at the annual meeting. */
  payout: number;
  raid: Raid | null;
  raidCooldown: number;
  /** Credit grade, 0 AAA .. 9 D. */
  credit: number;
  /** Day the company went on the watch list, -1 if it is not on it. */
  watch: number;
  sunkDays: number;
  mark: number;
  /** Analysts' opinion 0..4 and when it last changed. */
  opinion: number;
  opinionDay: number;
  /** Governance the market can see: outside directors, steady dividends, no scandal. 0..1 */
  governance: number;
  lastAgm: AgmResult | null;
}

// ---------------------------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------------------------
export interface Quarter {
  /** 0 is the first quarter of the game. */
  n: number;
  day: number;
  revenue: number;
  /** Operating profit. */
  op: number;
  net: number;
  consRev: number;
  consOp: number;
  /** Move in the share price on the day, as a fraction. */
  reaction: number;
  released: boolean;
}

export interface PlanState {
  year: number;
  revenue: number;
  op: number;
  /** 0 conservative .. 3 aggressive */
  level: number;
}

export interface EarningsState {
  quarters: Quarter[];
  /** Business plans by year; the market treats a listed company's plan as guidance. */
  plans: PlanState[];
  /** How far the market believes our guidance, 0..1. */
  credibility: number;
  /** The analysts' numbers for the quarter under way. */
  cons: { rev: number; op: number } | null;
}

// ---------------------------------------------------------------------------------------------
// Competitors
// ---------------------------------------------------------------------------------------------
export type RivalStyle = 'incumbent' | 'global' | 'value';

/** Our place on the kimchi sales board, as last announced, and how often first place changed hands. */
export interface RaceState {
  /** 1 is first. Moves only when a gap passes RACE.margin, so a near tie is not news every month. */
  rank: number;
  /** Times we took first place, and times a rival took it back. */
  firsts: number;
  losses: number;
  /** Day first place last changed hands, and the day we first took it; -1 before it happened. */
  since: number;
  first: number;
  /** How hard the rivals push this month (RACE): above 1 while we lead by more than they put up with. */
  push: number;
  /** Where in the swing of the rivals' offensives this game began, radians. */
  phase: number;
  /** What a lasting gap adds to the push, as a log: it builds month by month and fades when the gap closes. */
  bias: number;
}

export interface Rival {
  id: number;
  name: string;
  region: string;
  style: RivalStyle;
  /** Strength in each region, 0..1. */
  presence: Record<string, number>;
  /** 만 주 */
  shares: number;
  /** Market value and yearly revenue, 억. */
  value: number;
  revenue: number;
  acquired: boolean;
  /** Region it is pushing into now. */
  focus: string;
  /** How watchful its security is, 0..1. Every spy we send raises it and it settles again with time. */
  guard: number;
  /** Research points' worth of secrets it holds. A spy carries some away; its own laboratories refill it slowly. */
  secrets: number;
  /** No new offensive from it before this day: we struck back at home and it is minding its own shop. */
  truce?: number;
}

/** What a rival's offensive does (offensive.ts): cut its price, buy up the shelves, copy our recipe, outshout us. */
export type OffenseKind = 'price' | 'shelf' | 'copycat' | 'blitz';
/** How we answer: pay to hold the line, take it to court with research points, hit back in its home region, or let it be. */
export type CounterKind = 'defend' | 'patent' | 'strike' | 'ignore';

/** An offensive a rival has announced against one of our markets. It is heard of before it starts. */
export interface Offensive {
  id: number;
  rival: number;
  kind: OffenseKind;
  /** The market it aims at; a copycat reaches the whole region. */
  country: number;
  /** Day the trade first heard of it, the day it starts, and the day it is over. */
  seen: number;
  start: number;
  end: number;
  counter?: CounterKind;
  /** How much of its effect still stands, 0..1. */
  power: number;
  /** What it cost us in sales so far, 억 (an estimate, for the note when it is over). */
  lost: number;
  /** Our customers who went over to the rivals when it ended. */
  defected?: number;
}

// ---------------------------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------------------------
/** An executive's draft waiting for the chief executive's seal. Time keeps running. */
export interface Proposal {
  id: number;
  role: ExecRole;
  day: number;
  expires: number;
  title: string;
  body: string;
  /** What the executive expects to happen. */
  effect: string;
  cost: number;
  action: GameAction;
}

/** A paper only the chief executive can decide. Time stops until it is answered. */
export interface Doc {
  id: number;
  kind: string;
  day: number;
  data: Record<string, number | string>;
}

export type CampaignId = 'drama' | 'sns' | 'sports';

/** How the treasury runs the cash on its own (treasury.ts): not at all, or with a smaller or bigger cushion. */
export type TreasuryPolicy = 'off' | 'safe' | 'balanced' | 'bold';

export interface TreasuryItem {
  day: number;
  text: string;
  /** Money moved, 억; 0 for a change of setting. */
  amount: number;
}

export interface TreasuryState {
  policy: TreasuryPolicy;
  log: TreasuryItem[];
}

/** What happens to research points beyond the reserve each month (deep.ts): kept, put into deep research, or sold as licences. */
export type RpAuto = 'keep' | 'deep' | 'cash';

export interface GameState {
  version: 5;
  rng: number;
  nextId: number;
  day: number;
  status: 'playing' | 'ended';
  end?: EndInfo;
  /** Goal already reached and the player chose to keep running the company. */
  goalDone: boolean;

  name: string;
  startCountry: number;
  difficulty: Difficulty;
  /** The founder's answers, or null for a plain company founded without the questions. */
  origin: Origin | null;
  /** While the tutorial runs, head office opens one department at a time. */
  tutorial: boolean;
  /** Day each part of head office opened. */
  unlocked: Partial<Record<FeatureId, number>>;
  /** The tutorial's small goals already done (see goals.ts). Missing in games saved before them. */
  goals?: string[];
  /** The starting conditions. Missing (plain) in games saved before scenarios. */
  scenario?: ScenarioId;
  /** For today's challenge, its date (YYYY-MM-DD). */
  daily?: string;

  /** Research points to spend on the skill tree, the fraction still building up, and all ever earned. */
  rp: number;
  rpFrac: number;
  rpEarned: number;
  /** Where the points came from, for the laboratory page. */
  rpFrom: Record<RpSource, number>;
  coins: Coin[];
  /** Builds up with sales until the next coin drops. */
  coinAcc: number;
  spies: Spy[];
  /** Good and bad news so far, newest last. */
  events: EventCard[];

  cash: number;
  finance: FinanceState;
  equity: EquityState;
  people: PeopleState;
  ops: OpsState;
  earnings: EarningsState;
  rivals: Rival[];
  /** Where we stand among the kimchi makers by sales. Missing in games saved before the race existed. */
  race?: RaceState;
  /** Shelves that ran short and what came of them (supply.ts). Missing in older saves. */
  shortages?: Shortage[];
  /** Routine drafts the executives may sign alone (delegate.ts). Missing: none may. */
  delegation?: DelegationState;
  /** Settings picked one by one at founding (세부 설정); missing when the difficulty's own were used. */
  custom?: CustomSetup;
  /** New plants and laboratories being watched for a month after they open, to say what they did. */
  reviews?: SiteReview[];
  /** Rivals' offensives heard of, running or over and not yet forgotten (offensive.ts). Missing in older saves. */
  offensives?: Offensive[];
  /** The treasury's standing orders and what it did (treasury.ts). Missing: it runs on the middle setting. */
  treasury?: TreasuryState;
  /** Levels of deep research by branch, and what spare points turn into (deep.ts). Missing: none, kept. */
  deep?: Partial<Record<string, number>>;
  rpAuto?: RpAuto;

  /** Cost of a reefer container, 1 is normal. */
  freightIndex: number;
  /** Value of foreign money per region against ours, 1 is normal. */
  fx: Record<string, number>;
  /** Days of operating experience per region. */
  experience: Record<string, number>;

  /** Skills unlocked on the tree. */
  done: Record<string, true>;
  countries: CountryState[];
  transits: Transit[];
  totals: WorldTotals;
  informants: Informant[];
  /** Extra research teams hired. */
  teams: number;
  sites: Site[];
  /** Countries with a regional headquarters. */
  regionalHq: number[];

  /** Reports waiting to be read. Time stops until the first one is dealt with. */
  reportQueue: number[];
  inbox: Proposal[];
  desk: Doc[];
  /** Day each executive will next put something in the tray. */
  nextProposal: Record<string, number>;
  docsSeen: string[];
  nextDecisionDay: number;
  nextEventDay: number;
  nextFlavorDay: number;
  /** Temporary multipliers on sales, by country (-1 is the whole world). */
  mods: { country: number; mul: number; until: number }[];
  history: HistoryPoint[];
  newsLog: NewsItem[];
  warned: Record<string, boolean>;

  /** Drained by the UI each frame and never saved. */
  feed: FeedEvent[];
}

export type GameAction =
  | { type: 'informant'; country: number; level: ResearchLevel }
  | { type: 'recall'; country: number }
  | { type: 'closeReport' }
  | { type: 'hireTeam' }
  | { type: 'enter'; country: number; mode: EntryMode }
  | { type: 'exit'; country: number }
  | { type: 'channel'; country: number; channel: ChannelId }
  | { type: 'lineup'; country: number; kimchi: KimchiId }
  | { type: 'fitLineup'; country: number }
  | { type: 'tier'; country: number; tier: Tier }
  | { type: 'ad'; country: number; amount: number }
  | { type: 'campaign'; id: CampaignId }
  | { type: 'build'; kind: SiteKind; country: number }
  | { type: 'expand'; country: number; lines?: number }
  | { type: 'expandAll'; countries: number[]; lines?: number }
  | { type: 'output'; country: number; plan: 'auto' | number }
  | { type: 'target'; days: number }
  | { type: 'contract'; share: number }
  | { type: 'skill'; id: string }
  | { type: 'collect'; coin: number }
  | { type: 'collectAll' }
  | { type: 'spy'; rival: number; deep: boolean }
  | { type: 'acquire'; country: number }
  | { type: 'regionalHq'; country: number }
  | { type: 'hire'; candidate: number }
  | { type: 'fire'; role: ExecRole }
  | { type: 'scout'; role: ExecRole }
  | { type: 'grant'; role: ExecRole }
  | { type: 'wage'; level: number }
  | { type: 'borrow'; amount: number }
  | { type: 'repay'; amount: number }
  | { type: 'bond'; amount: number }
  | { type: 'royalty'; rate: number }
  | { type: 'hedge'; on: boolean }
  | { type: 'ipo'; big: boolean }
  | { type: 'kospi' }
  | { type: 'rights'; share: number }
  | { type: 'buyback'; share: number }
  | { type: 'payout'; ratio: number }
  | { type: 'defend'; how: 'knight' | 'persuade' }
  | { type: 'buyRival'; rival: number }
  | { type: 'approve'; id: number }
  | { type: 'reject'; id: number }
  | { type: 'answer'; id: number; choice: number }
  | { type: 'priority'; country: number; on: boolean }
  | { type: 'topUp'; country: number; on: boolean }
  | { type: 'delegate'; role: ExecRole; budget: number }
  | { type: 'regionDeal'; region: string }
  | { type: 'counter'; id: number; how: CounterKind }
  | { type: 'deep'; branch: string }
  | { type: 'convertRp'; to: 'cash' | 'brand' }
  | { type: 'rpAuto'; mode: RpAuto }
  | { type: 'treasury'; policy: TreasuryPolicy };

/** A plant or laboratory just opened: the numbers it is judged against a month later. */
export interface SiteReview {
  kind: SiteKind;
  country: number;
  day: number;
  /** Shelf fill of the markets it serves, and freight and tariffs a month on them, when it opened. */
  fill: number;
  shipping: number;
  /** Research points a month from laboratories when it opened. */
  rp: number;
}
