export type Tab = 'product' | 'route' | 'taste' | 'biz';
// Vocabulary. A country's people are h (not yet reached), i (customers, who spread the word),
// d (loyal regulars, who just keep buying) and c (lost to the rival product).
// buzz spreads the word, hype gets the company noticed and earns more, addict turns customers into regulars.
export type KimchiId = 'baechu' | 'geotjeori' | 'kkakdugi' | 'chonggak' | 'yeolmu' | 'oisobagi' | 'pa' | 'gat' | 'baek' | 'dongchimi' | 'mukeunji' | 'cup' | 'bul';
export type EnvKey = 'hot' | 'cold' | 'rich' | 'poor' | 'urban' | 'rural' | 'humid' | 'arid';

/** What an upgrade or a past decision adds to the company. Everything is additive. */
export interface Effects {
  buzz?: number;
  hype?: number;
  addict?: number;
  trend?: number;
  env?: Partial<Record<EnvKey, number>>;
  air?: number;
  sea?: number;
  land?: number;
  hop?: number;
  /** Fractional change to research speed. -0.1 means 10% slower, and these stack multiplicatively. */
  research?: number;
  /** Fractional change to the amount of research the rival needs. */
  rivalReq?: number;
  cashOrange?: number;
  cashRed?: number;
  cashBlue?: number;
  devolve?: number;
  /** Extra informant slots. */
  informants?: number;
  /** Share of the informant's research time removed. */
  reportSpeed?: number;
}

export interface TraitDef {
  id: string;
  tab: Tab;
  name: string;
  desc: string;
  icon: string;
  cost: number;
  /** Any one of these must be evolved first. Empty means it can always be evolved. */
  parents: string[];
  /** Honeycomb position. x is in hex widths, odd rows are shifted half a hex by the renderer. */
  q: number;
  r: number;
  fx: Effects;
  /** Share of rival progress wiped out when this is evolved. */
  knock?: number;
  /** Days of laboratory work. The trait only takes effect when the work is done. */
  rd?: number;
  /** The kimchi this work adds to the range. */
  product?: KimchiId;
}

/** One kimchi in the range. */
export interface KimchiDef {
  id: KimchiId;
  name: string;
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
}

export interface ComboDef {
  id: string;
  name: string;
  desc: string;
  needs: string[];
  fx: Effects;
}

export interface KimchiStats {
  buzz: number;
  hype: number;
  addict: number;
  trend: number;
  env: Record<EnvKey, number>;
  air: number;
  sea: number;
  land: number;
  hop: number;
  researchMul: number;
  rivalReqMul: number;
  cashOrange: number;
  cashRed: number;
  cashBlue: number;
  devolve: number;
  informants: number;
  reportSpeed: number;
}

/** Government measures, stored per country as bit flags. */
export const FLAG = {
  ALERT: 1,
  SCREENING: 2,
  CAMPAIGN: 4,
  INSPECTION: 8,
  AIRPORT: 16,
  PORT: 32,
  BORDER: 64,
  STREET: 128,
  MARTIAL: 256,
  CONQUERED: 512,
} as const;
export type FlagName = keyof typeof FLAG;

/** What the company has in a country, kept on the country so the daily loop can read it cheaply. */
export const SITE = { LAB: 1, FACTORY: 2, CORP: 4 } as const;

export interface CountryState {
  /** Not yet reached, customers, regulars, switched head counts. */
  h: number;
  i: number;
  d: number;
  c: number;
  panic: number;
  flags: number;
  /** Day of the first sale, -1 if never. */
  firstDay: number;
  /** Map position of the first sale, where the red front spreads from. */
  seedU: number;
  seedV: number;
  seedR: number;
  /** Personal offset to government thresholds so countries do not all act at once. */
  jitter: number;
  newI: number;
  newD: number;
  /** This game's taste of the market. Starts from data/markets.ts with a little jitter. */
  spice: number;
  sour: number;
  /** The kimchi on sale here. Null means the kimchi the company started with. */
  sent: KimchiId | null;
  /** How well what is on sale suits this market, 0..1. See market.ts. */
  fit: number;
  /** Day the informant's report arrived, -1 if none has. */
  report: number;
  /** SITE bits for what is standing here. */
  sites: number;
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

export type BubbleKind = 'orange' | 'red' | 'blue';
export interface Bubble {
  id: number;
  kind: BubbleKind;
  country: number;
  u: number;
  v: number;
  born: number;
  expires: number;
  value: number;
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

export type ModKind = 'air' | 'sea' | 'spread' | 'research' | 'panic';
export interface Modifier {
  kind: ModKind;
  /** -1 applies everywhere */
  country: number;
  mul: number;
  until: number;
}

export type MomentId = 'detect' | 'rival_start' | 'import_ban' | 'conquest' | 'rival_launch' | 'corp_open' | 'factory_open' | 'new_recipe' | 'watchlist';

export type SiteKind = 'lab' | 'factory';

export type FeedEvent =
  | { t: 'news'; item: NewsItem }
  | { t: 'moment'; id: MomentId; country?: number; trait?: string }
  | { t: 'toast'; text: string; tone: 'good' | 'bad' | 'info' }
  | { t: 'entered'; country: number }
  | { t: 'gov'; country: number; flag: FlagName }
  | { t: 'trended'; trait: string }
  | { t: 'evolved'; trait: string }
  | { t: 'combo'; id: string }
  | { t: 'cash'; amount: number; u: number; v: number; kind: BubbleKind }
  | { t: 'informantArrived'; country: number }
  | { t: 'report'; country: number }
  | { t: 'shipment'; country: number; product: KimchiId; opened: boolean }
  | { t: 'built'; kind: SiteKind; country: number }
  | { t: 'developed'; trait: string }
  | { t: 'corpFounded'; country: number }
  | { t: 'corpDividend'; amount: number }
  | { t: 'rating'; country: number; label: string; up: boolean }
  | { t: 'stock'; up: boolean };

export interface HistoryPoint {
  day: number;
  customers: number;
  loyal: number;
  healthy: number;
  switched: number;
  rival: number;
  countries: number;
  buzz: number;
  hype: number;
  addict: number;
  price: number;
}

export interface WorldTotals {
  h: number;
  i: number;
  d: number;
  c: number;
  /** Countries that have ever bought. */
  touched: number;
  /** Countries with customers right now. */
  active: number;
  conquered: number;
  newI: number;
  newD: number;
}

export interface EndInfo {
  won: boolean;
  reason: 'domination' | 'switched' | 'burnout' | 'delisted';
  day: number;
  stars: number;
  score: number;
}

export interface Informant {
  id: number;
  country: number;
  depart: number;
  arrive: number;
  /** Day the finished report reaches head office. */
  reportOn: number;
}

export interface Shipment {
  id: number;
  country: number;
  product: KimchiId;
  from: number;
  depart: number;
  arrive: number;
}

export interface Site {
  kind: SiteKind;
  country: number;
  /** Day construction finishes. */
  readyOn: number;
}

export interface Dev {
  trait: string;
  lab: number;
  start: number;
  done: number;
}

/** A local listed company. Its shares move on how this market is really going. */
export interface Corp {
  country: number;
  founded: number;
  price: number;
  /** Recent prices, one every few days, for the line and the change on screen. */
  history: number[];
  peak: number;
  /** Share of it the parent still owns, 0.5..1. */
  stake: number;
  /** Temporary mood from capital injections and bad news. */
  mood: number;
  /** Index into RATINGS. */
  rating: number;
  /** Consecutive days at the lowest rating. */
  dangerDays: number;
  /** Earliest day of the next capital injection or share sale. */
  nextDeal: number;
  /** Day of the last rating headline, so they do not flood the news. */
  newsDay: number;
}

export interface CompanyState {
  price: number;
  prev: number;
  /** 1 is neutral. News, scandals and decisions push it around and it drifts back. */
  sentiment: number;
  /** Shares in units of 100 million. Issuing more dilutes the price. */
  shares: number;
  nextRaise: number;
  nextDividend: number;
  /** Consecutive days under the warning line. */
  lowDays: number;
  /** Day the company went on the watch list, -1 if it is not on it. */
  watch: number;
  /** Consecutive days back above the line while on the watch list. */
  recoverDays: number;
  /** Index into RATINGS, what the analysts currently say. */
  rating: number;
  ratingDay: number;
  /** Highest price milestone already announced. */
  mark: number;
  peak: number;
}

export interface GameState {
  version: 2;
  rng: number;
  nextId: number;
  day: number;
  status: 'playing' | 'ended';
  end?: EndInfo;

  name: string;
  /** Where head office is. */
  startCountry: number;
  /** The kimchi the company started with, on sale wherever nothing else has been sent. */
  kimchi: KimchiId;

  cash: number;
  /** Fractional money waiting to become whole 억. */
  cashFrac: number;
  cashEarned: number;
  traits: Record<string, 'evolved' | 'trended'>;
  /** Everything that has happened to the range, newest last. */
  evolutionLog: { trait: string; day: number; how: 'evolved' | 'trended' | 'devolved' }[];
  evolvedCount: Record<Tab, number>;
  devolvedCount: Record<Tab, number>;
  combos: string[];
  stats: KimchiStats;

  countries: CountryState[];
  transits: Transit[];
  bubbles: Bubble[];
  mods: Modifier[];

  suspicion: number;
  detected: boolean;
  detectedDay: number;
  rivalStarted: boolean;
  rivalStartDay: number;
  rival: number;
  rivalRate: number;
  rivalDeployed: boolean;
  rivalDeployDay: number;
  rivalMilestone: number;

  fear: number;
  worldFirst: Partial<Record<'loyalty' | 'airport' | 'port' | 'border' | 'conquest' | 'martial' | 'factory' | 'recipe', number>>;

  totals: WorldTotals;
  informants: Informant[];
  /** Kimchi on its way to a market. */
  shipments: Shipment[];
  /** Laboratories and factories, including those still being built. Head office is always a factory. */
  sites: Site[];
  /** Work in progress at the laboratories. */
  devs: Dev[];
  /** Local companies, one per country at most. */
  corps: Corp[];
  company: CompanyState;
  /** Reports waiting to be read. Time stops until the first one is dealt with. */
  reportQueue: number[];
  /** A paper waiting on the CEO's desk. Time stops until it is signed. */
  decision: string | null;
  /** The country a paper is about, when it is about one. */
  decisionCountry: number;
  decisionsSeen: string[];
  nextDecisionDay: number;
  /** Lasting effects of past decisions. */
  perks: Effects[];
  history: HistoryPoint[];
  newsLog: NewsItem[];
  eventCooldowns: Record<string, number>;
  flavorSeen: Record<string, number>;
  nextFlavorDay: number;
  nextEventDay: number;

  /** Drained by the UI each frame and never saved. */
  feed: FeedEvent[];
}

export type GameAction =
  | { type: 'informant'; country: number }
  | { type: 'recall'; country: number }
  | { type: 'ship'; country: number; product: KimchiId }
  | { type: 'closeReport' }
  | { type: 'found'; country: number }
  | { type: 'build'; kind: SiteKind; country: number }
  | { type: 'support'; country: number }
  | { type: 'sellStake'; country: number }
  | { type: 'raise' }
  | { type: 'dividend' }
  | { type: 'decide'; id: string; choice: number }
  | { type: 'evolve'; trait: string }
  | { type: 'devolve'; trait: string }
  | { type: 'pop'; bubble: number };
