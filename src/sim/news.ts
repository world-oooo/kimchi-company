import { NEWS_LOG_MAX } from './constants';
import type { GameState, NewsItem, NewsLevel } from './types';

export function pushNews(s: GameState, text: string, level: NewsLevel, country?: number): NewsItem {
  const item: NewsItem = { id: s.nextId++, day: s.day, text, level, country };
  s.newsLog.push(item);
  if (s.newsLog.length > NEWS_LOG_MAX) s.newsLog.shift();
  s.feed.push({ t: 'news', item });
  return item;
}
