// The result as a picture to keep or send to friends (1200 x 630, the size link previews use): the end
// photo behind a dark wash, the company, how it ended, and the numbers worth comparing. Drawn on a
// canvas with the game's own fonts.
import { KIMCHIS } from '../data/kimchis';
import { DIFFICULTY } from '../sim/constants';
import { netOf, trailing } from '../sim/finance';
import { hasProduct } from '../sim/market';
import { scenarioOf } from '../sim/scenarios';
import type { GameState } from '../sim/types';
import { asset, eok, people } from './util';

const W = 1200;
const H = 630;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function resultCard(game: GameState, title: string, image: string): Promise<Blob> {
  const end = game.end!;
  await Promise.all([document.fonts.load('80px "Black Han Sans"'), document.fonts.load('700 30px "IBM Plex Sans KR"'), document.fonts.load('400 24px "IBM Plex Sans KR"')]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#1a0306';
  g.fillRect(0, 0, W, H);
  const photo = await loadImage(asset(`images/moments/${image}.webp`));
  if (photo) {
    // Cover the right two thirds, fading into the red on the left.
    const scale = Math.max((W * 0.7) / photo.width, H / photo.height);
    const pw = photo.width * scale;
    const ph = photo.height * scale;
    g.drawImage(photo, W - pw, (H - ph) / 2, pw, ph);
  }
  const fade = g.createLinearGradient(0, 0, W * 0.75, 0);
  fade.addColorStop(0, 'rgba(44, 4, 10, 1)');
  fade.addColorStop(0.55, 'rgba(44, 4, 10, 0.92)');
  fade.addColorStop(1, 'rgba(44, 4, 10, 0.15)');
  g.fillStyle = fade;
  g.fillRect(0, 0, W, H);

  const sans = '"IBM Plex Sans KR", "Malgun Gothic", sans-serif';
  const display = '"Black Han Sans", "IBM Plex Sans KR", sans-serif';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#e0bd74';
  g.font = `700 24px ${sans}`;
  const tags = [DIFFICULTY[game.difficulty]?.name, scenarioOf(game).id !== 'classic' ? scenarioOf(game).name : '', game.daily ? `오늘의 도전 ${game.daily}` : ''].filter(Boolean).join(' · ');
  g.fillText(`김치 주식회사  ·  ${tags}`, 64, 82);
  g.fillStyle = '#ffffff';
  g.font = `400 34px ${sans}`;
  g.fillText(`주식회사 ${game.name}`, 64, 146);
  g.font = `400 92px ${display}`;
  g.fillStyle = end.won ? '#ffffff' : '#ffb3a6';
  g.fillText(title, 60, 248);
  if (end.won) {
    g.font = `400 54px ${display}`;
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i < end.stars ? '#f6c14a' : 'rgba(255,255,255,0.18)';
      g.fillText('★', 64 + i * 60, 318);
    }
  }
  const t = game.totals;
  const y = trailing(game);
  const cells: [string, string][] = [
    ['걸린 시간', `${(end.day / 360).toFixed(1)}년`],
    ['연 매출', eok(y.revenue)],
    ['연 순이익', eok(netOf(y))],
    ['진출 국가', `${t.active}개국`],
    ['세계 고객', `${people(t.i + t.d)}명`],
    ['개발한 김치', `${KIMCHIS.filter((p) => hasProduct(game, p.id)).length}종`],
  ];
  cells.forEach(([label, value], i) => {
    const x = 64 + (i % 3) * 230;
    const top = 382 + Math.floor(i / 3) * 96;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = `400 20px ${sans}`;
    g.fillText(label, x, top);
    g.fillStyle = '#ffffff';
    g.font = `700 36px ${sans}`;
    g.fillText(value, x, top + 42);
  });
  g.fillStyle = '#e0bd74';
  g.font = `700 26px ${sans}`;
  g.fillText(`점수 ${end.score.toLocaleString('ko-KR')}`, 64, 590);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.font = `400 20px ${sans}`;
  g.textAlign = 'right';
  g.fillText('kimchi-company.vercel.app', W - 40, 596);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
}

/** Saves the picture as a file. */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Copies the picture, for pasting into a chat. False where the browser does not allow it. */
export async function copyImage(blob: Blob): Promise<boolean> {
  try {
    if (!('ClipboardItem' in window) || !navigator.clipboard?.write) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
