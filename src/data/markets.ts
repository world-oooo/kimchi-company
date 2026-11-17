// What each market wants from kimchi. The structure comes from how Korean makers actually sell abroad
// (docs/조사.md). The numbers are the game's own estimates, not measurements.
import type { ChannelId, KimchiId } from '../sim/types';

export type RegionId = 'eastasia' | 'seasia' | 'southasia' | 'mena' | 'westeu' | 'easteu' | 'northam' | 'latam' | 'africa' | 'oceania';

export interface MarketProfile {
  /** Preferred heat and fermentation, 0..1. A game jitters these a little so reports stay worth reading. */
  spice: number;
  sour: number;
  /** How much of the market avoids fish sauce and salted seafood, 0..1. */
  plant: number;
  /** Strength of local makers, 0..1. */
  comp: number;
  /** How the market eats it. */
  dish: string;
  /** What it competes with on the shelf. */
  rival: string;
  /** Where it gets sold. */
  channel: string;
  /** What the informant most wants the CEO to know. */
  note: string;
}

export const REGION_NAMES: Record<RegionId, string> = {
  eastasia: '동아시아',
  seasia: '동남아시아',
  southasia: '남아시아',
  mena: '중동·북아프리카',
  westeu: '서유럽',
  easteu: '동유럽·중앙아시아',
  northam: '북미',
  latam: '중남미',
  africa: '아프리카',
  oceania: '오세아니아',
};

const REGION_PROFILE: Record<RegionId, MarketProfile> = {
  eastasia: { spice: 0.55, sour: 0.5, plant: 0.05, comp: 0.7, dish: '밥반찬', rival: '현지 절임 채소', channel: '대형마트, 편의점', note: '김치를 아는 사람이 많은 만큼 현지 업체도 많아요.' },
  seasia: { spice: 0.75, sour: 0.45, plant: 0.1, comp: 0.3, dish: '밥반찬, 볶음 재료', rival: '현지 피클과 고추 양념', channel: '전통시장, 대형마트', note: '한국 음식이 인기지만 더워서 콜드체인이 끊기면 금방 시어져요.' },
  southasia: { spice: 0.9, sour: 0.55, plant: 0.55, comp: 0.2, dish: '커리 곁들임', rival: '아차르', channel: '동네 상점', note: '매운맛은 걱정 없어요. 소득이 낮아 값이 문제예요.' },
  mena: { spice: 0.4, sour: 0.5, plant: 0.1, comp: 0.15, dish: '샐러드, 케밥 곁들임', rival: '투르시', channel: '대형마트', note: '상온 보관과 작은 포장이 맞아요. 새로 열리는 시장이에요.' },
  westeu: { spice: 0.3, sour: 0.6, plant: 0.6, comp: 0.1, dish: '샌드위치, 버거, 샐러드 토핑', rival: '사워크라우트', channel: '대형마트, 비건 식당', note: '현지 김치 업체가 거의 없어요. 표시 규정이 까다로워요.' },
  easteu: { spice: 0.35, sour: 0.8, plant: 0.1, comp: 0.25, dish: '고기 곁들임', rival: '절인 양배추, 당근 김치', channel: '시장, 대형마트', note: '신맛이 친숙해요. 고려인의 당근 김치 덕분에 낯설어하지 않아요.' },
  northam: { spice: 0.4, sour: 0.35, plant: 0.5, comp: 0.55, dish: '샌드위치, 타코, 덮밥', rival: '피클, 나초 소스', channel: '창고형 할인점, 대형마트', note: '포크로 먹기 좋은 썰은 김치와 순한 맛이 잘 나가요.' },
  latam: { spice: 0.85, sour: 0.45, plant: 0.1, comp: 0.15, dish: '타코, 고기 곁들임', rival: '쿠르티도', channel: '시장, 대형마트', note: '매운맛을 좋아해요. 아직 아무도 제대로 들어오지 않았어요.' },
  africa: { spice: 0.7, sour: 0.35, plant: 0.05, comp: 0.1, dish: '밥, 스튜 곁들임', rival: '절임 채소', channel: '전통시장', note: '작은 포장과 상온 보관이 필요해요. 시장은 작아도 경쟁이 없어요.' },
  oceania: { spice: 0.35, sour: 0.45, plant: 0.45, comp: 0.2, dish: '샌드위치, 샐러드', rival: '피클', channel: '대형마트', note: '배로 오래 걸려요. 현지 위탁 생산이 잘 맞는 곳이에요.' },
};

const REGION_OF: Record<RegionId, string[]> = {
  eastasia: ['KOR', 'JPN', 'CHN', 'TWN', 'MNG'],
  seasia: ['VNM', 'THA', 'IDN', 'MYS', 'PHL', 'MMR', 'KHM', 'LAO', 'BRN', 'TLS'],
  southasia: ['IND', 'PAK', 'BGD', 'LKA', 'NPL', 'BTN', 'AFG'],
  mena: ['SAU', 'ARE', 'QAT', 'KWT', 'OMN', 'YEM', 'IRQ', 'IRN', 'JOR', 'SYR', 'LBN', 'ISR', 'PSE', 'TUR', 'CYP', 'EGY', 'LBY', 'TUN', 'DZA', 'MAR', 'ESH', 'MRT', 'SDN'],
  westeu: ['GBR', 'IRL', 'FRA', 'DEU', 'NLD', 'BEL', 'LUX', 'CHE', 'AUT', 'ESP', 'PRT', 'ITA', 'GRC', 'DNK', 'NOR', 'SWE', 'FIN', 'ISL', 'GRL'],
  easteu: ['POL', 'CZE', 'SVK', 'HUN', 'ROU', 'BGR', 'UKR', 'BLR', 'RUS', 'MDA', 'LTU', 'LVA', 'EST', 'SRB', 'HRV', 'SVN', 'BIH', 'MNE', 'MKD', 'ALB', 'XKX', 'GEO', 'ARM', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK'],
  northam: ['USA', 'CAN'],
  latam: ['MEX', 'GTM', 'BLZ', 'HND', 'SLV', 'NIC', 'CRI', 'PAN', 'CUB', 'JAM', 'HTI', 'DOM', 'PRI', 'BHS', 'TTO', 'COL', 'VEN', 'GUY', 'SUR', 'ECU', 'PER', 'BOL', 'BRA', 'PRY', 'URY', 'ARG', 'CHL'],
  africa: ['NGA', 'GHA', 'GAB', 'GMB', 'GIN', 'GNB', 'NAM', 'SSD', 'ZAF', 'NER', 'LBR', 'LSO', 'RWA', 'MDG', 'MWI', 'MLI', 'MUS', 'MOZ', 'BEN', 'BWA', 'BDI', 'BFA', 'SEN', 'SOM', 'SLE', 'AGO', 'ERI', 'SWZ', 'ETH', 'UGA', 'ZMB', 'GNQ', 'CAF', 'DJI', 'ZWE', 'TCD', 'CMR', 'KEN', 'COM', 'CIV', 'COG', 'COD', 'TZA', 'TGO'],
  oceania: ['AUS', 'NZL', 'PNG', 'FJI', 'SLB', 'VUT'],
};

/** Where a market differs from its region. */
const COUNTRY_PROFILE: Record<string, Partial<MarketProfile>> = {
  // The game starts on a unified peninsula: the north is a new market for packaged kimchi.
  KOR: { spice: 0.7, sour: 0.7, comp: 1.2, dish: '매일 밥상', rival: '집김치, 대기업 포장김치', note: '김치의 고향이에요. 통일로 평양에서 부산까지 한 시장이 됐고, 북쪽은 포장김치가 아직 낯설어요.' },
  JPN: { spice: 0.2, sour: 0.15, comp: 0.85, dish: '밥반찬, 낫토 곁들임', rival: '아사즈케, 현지 기무치', note: '달고 덜 매운 현지 기무치가 시장을 쥐고 있어요. 수출 1위지만 줄어드는 시장이에요.' },
  CHN: { spice: 0.6, sour: 0.55, comp: 0.9, rival: '파오차이, 값싼 현지 김치', note: '값싼 현지 김치가 많고 파오차이 표기 문제가 있어요. 현지 생산 없이는 값을 못 맞춰요.' },
  TWN: { spice: 0.45, sour: 0.45, comp: 0.5, note: '달콤한 대만식 김치가 익숙해요.' },
  USA: { spice: 0.45, sour: 0.35, comp: 0.55, note: '가장 빠르게 크는 시장이에요. 순한 썰은 김치, 비건, 글루텐프리가 잘 나가요.' },
  GBR: { spice: 0.45, plant: 0.7, dish: '버거, 타코, 브런치', note: '런던에는 현지식 김치 메뉴가 유난히 많아요.' },
  DEU: { spice: 0.25, sour: 0.9, plant: 0.7, dish: '버거, 감자튀김 토핑', note: '장 건강 때문에 찾아요. 신맛에는 익숙해요.' },
  FRA: { sour: 0.45, note: '지중해 음식이 강해 현지식 김치 메뉴는 적어요.' },
  ITA: { sour: 0.4, note: '지중해 음식이 강해 현지식 김치 메뉴는 적어요.' },
  ESP: { sour: 0.4, note: '지중해 음식이 강해 현지식 김치 메뉴는 적어요.' },
  NLD: { spice: 0.35, plant: 0.65, note: '유럽으로 들어가는 관문 항구예요. 수입이 빠르게 늘어요.' },
  POL: { note: '인건비가 낮고 서유럽이 가까워 유럽 공장 자리로 좋아요.' },
  RUS: { sour: 0.85, note: '절임 채소가 일상이고 당근 김치가 이미 널리 팔려요.' },
  VNM: { spice: 0.6, note: 'K-푸드 인기가 높고 인건비가 낮아 공장 자리로 좋아요.' },
  THA: { spice: 1, note: '아주 맵게 먹어요. 어중간한 매운맛은 싱겁다고 해요.' },
  IDN: { spice: 0.85, note: '할랄 인증이 없으면 큰 매장에 못 들어가요.' },
  MYS: { spice: 0.8, note: '할랄 인증이 없으면 큰 매장에 못 들어가요.' },
  IND: { spice: 1, plant: 0.85, note: '채식 인구가 많아 젓갈 없는 김치가 필요해요.' },
  MEX: { spice: 1, note: '칠리에 익숙해요. 불김치를 낯설어하지 않아요.' },
  AUS: { spice: 0.4, note: '해상 운송이 오래 걸려요. 현지 생산이 잘 맞아요.' },
  ISR: { plant: 0.4, note: '코셔를 따지는 소비자가 많아요.' },
  SAU: { note: '할랄이 기본이에요. 상온 김치와 소포장이 맞아요.' },
  ARE: { note: '외국인이 많아 새 음식에 열려 있어요. 할랄이 기본이에요.' },
  CIV: { note: '김치 수출이 막 시작된 시장이에요.' },
  KEN: { note: '김치 수출이 막 시작된 시장이에요.' },
};

/** Countries where a mainstream retailer will want halal certification. */
const HALAL = new Set(['IDN', 'MYS', 'BRN', 'BGD', 'PAK', 'AFG', 'SAU', 'ARE', 'QAT', 'KWT', 'OMN', 'YEM', 'IRQ', 'IRN', 'JOR', 'SYR', 'PSE', 'TUR', 'EGY', 'LBY', 'TUN', 'DZA', 'MAR', 'ESH', 'MRT', 'SDN', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK', 'SEN', 'MLI', 'NER', 'TCD', 'SOM', 'DJI', 'GMB', 'GIN', 'COM']);

/** Countries with an EU-style labelling regime. */
const STRICT_LABEL = new Set([...REGION_OF.westeu, 'POL', 'CZE', 'SVK', 'HUN', 'ROU', 'BGR', 'LTU', 'LVA', 'EST', 'HRV', 'SVN', 'CYP']);

/**
 * Kimchi a market is known or likely to take to, and kimchi it pushes away, before each game shakes these up.
 * Korea, China (radish, Korean Journal study of Chinese residents) and the US (more fermented, more heat,
 * and radish as the user's own example) lean on sources in docs/조사.md. The rest are game estimates.
 */
export const LEANS: Record<string, { love: KimchiId[]; hate?: KimchiId[] }> = {
  KOR: { love: ['baechu', 'kkakdugi'] },
  JPN: { love: ['baek', 'oisobagi'], hate: ['bul', 'mukeunji'] },
  CHN: { love: ['kkakdugi', 'pa'], hate: ['baek'] },
  TWN: { love: ['geotjeori', 'baek'] },
  USA: { love: ['kkakdugi'], hate: ['geotjeori', 'dongchimi', 'mukeunji', 'gat', 'yeolmu', 'oisobagi'] },
  CAN: { love: ['kkakdugi', 'baek'] },
  MEX: { love: ['bul'], hate: ['baek', 'dongchimi'] },
  BRA: { love: ['kkakdugi', 'bul'] },
  GBR: { love: ['baechu', 'pa'] },
  DEU: { love: ['mukeunji', 'gat'], hate: ['bul', 'geotjeori'] },
  FRA: { love: ['baek', 'oisobagi'], hate: ['bul'] },
  ITA: { love: ['baek', 'geotjeori'] },
  ESP: { love: ['oisobagi', 'baek'] },
  NLD: { love: ['baechu', 'baek'] },
  POL: { love: ['mukeunji', 'chonggak'] },
  RUS: { love: ['mukeunji', 'chonggak'] },
  VNM: { love: ['geotjeori', 'gat'] },
  THA: { love: ['bul', 'pa'], hate: ['baek', 'dongchimi'] },
  IDN: { love: ['bul', 'cup'] },
  MYS: { love: ['bul', 'yeolmu'] },
  PHL: { love: ['kkakdugi', 'pa'] },
  IND: { love: ['bul', 'yeolmu'], hate: ['baek', 'dongchimi'] },
  SAU: { love: ['cup', 'baek'] },
  ARE: { love: ['cup', 'oisobagi'] },
  AUS: { love: ['baechu', 'kkakdugi'] },
  NGA: { love: ['bul', 'cup'] },
  ZAF: { love: ['pa', 'kkakdugi'] },
};

/**
 * Duty on kimchi, as a share of landed cost, for what Korean law and trade deals roughly give.
 * Everything here is a game estimate except the lean toward zero under Korea's FTAs; check a customs table before quoting it.
 */
const TARIFF_REGION: Record<RegionId, number> = { eastasia: 0.08, seasia: 0.05, southasia: 0.3, mena: 0.08, westeu: 0, easteu: 0.1, northam: 0, latam: 0.12, africa: 0.2, oceania: 0 };
const TARIFF_COUNTRY: Record<string, number> = { CHN: 0.2, JPN: 0, TWN: 0.2, IND: 0.3, RUS: 0.15, BRA: 0.2, ARG: 0.25, NGA: 0.3, MEX: 0.2, TUR: 0.2 };
export const tariffOf = (id: string) => TARIFF_COUNTRY[id] ?? TARIFF_REGION[regionOf.get(id)!];

/** War, sanctions or runaway inflation make any investment shaky. */
const UNSTABLE = new Set(['AFG', 'SYR', 'YEM', 'IRQ', 'LBY', 'SDN', 'SSD', 'SOM', 'CAF', 'COD', 'HTI', 'VEN', 'UKR', 'RUS', 'BLR', 'MMR', 'PSE', 'ERI', 'MLI', 'BFA', 'NER', 'TCD']);

/** Where most households still make their own or a local version is everywhere. Game estimates. */
const PACKAGED: Record<string, number> = { KOR: 0.26, CHN: 0.6, JPN: 0.8 };

const regionOf = new Map<string, RegionId>();
for (const [region, ids] of Object.entries(REGION_OF)) for (const id of ids) regionOf.set(id, region as RegionId);

/**
 * The kinds of shop that sell most of the packaged kimchi in each region: the 유통 line of a report
 * turned into the game's channels. A listing in one of them reaches further than the same listing
 * elsewhere (sim/market.ts), so the report pays off when choosing where to sell. 아시아 식품점 stands for
 * the small shops and markets where there are no big chains.
 */
const REGION_CHANNELS: Record<RegionId, ChannelId[]> = {
  eastasia: ['mart', 'club'],
  seasia: ['grocer', 'mart'],
  southasia: ['grocer'],
  mena: ['mart'],
  westeu: ['mart', 'food'],
  easteu: ['grocer', 'mart'],
  northam: ['club', 'mart'],
  latam: ['grocer', 'mart'],
  africa: ['grocer'],
  oceania: ['mart'],
};

export interface Market extends MarketProfile {
  region: RegionId;
  /** The channels that carry most of this market's kimchi. */
  main: ChannelId[];
  halal: boolean;
  strictLabel: boolean;
  unstable: boolean;
  /** Share of the market that buys kimchi rather than making its own at home. */
  packaged: number;
}

export function marketOf(id: string): Market {
  const region = regionOf.get(id);
  if (!region) throw new Error(`no region for ${id}`);
  return {
    ...REGION_PROFILE[region],
    ...COUNTRY_PROFILE[id],
    region,
    main: REGION_CHANNELS[region],
    halal: HALAL.has(id),
    strictLabel: STRICT_LABEL.has(id),
    unstable: UNSTABLE.has(id),
    packaged: PACKAGED[id] ?? 1,
  };
}

export const ALL_MARKET_IDS: string[] = Object.values(REGION_OF).flat();
