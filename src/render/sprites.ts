// Small textures drawn with canvas at startup, so they stay crisp and need no image files.
import { CanvasSource, Texture } from 'pixi.js';

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear' }) });
}

function planePath(g: CanvasRenderingContext2D) {
  g.beginPath();
  g.moveTo(30, 0);
  g.quadraticCurveTo(26, -3.4, 18, -3.6);
  g.lineTo(4, -3.8);
  g.lineTo(-8, -26);
  g.lineTo(-14, -26);
  g.lineTo(-7, -3.8);
  g.lineTo(-20, -3.2);
  g.lineTo(-27, -12);
  g.lineTo(-31, -12);
  g.lineTo(-28, 0);
  g.lineTo(-31, 12);
  g.lineTo(-27, 12);
  g.lineTo(-20, 3.2);
  g.lineTo(-7, 3.8);
  g.lineTo(-14, 26);
  g.lineTo(-8, 26);
  g.lineTo(4, 3.8);
  g.lineTo(18, 3.6);
  g.quadraticCurveTo(26, 3.4, 30, 0);
  g.closePath();
}

/** Top-down airliner pointing right, white with a dark edge so it reads on any ground. */
export function planeTexture(): Texture {
  return canvasTexture(72, 72, (g) => {
    g.translate(36, 36);
    g.lineJoin = 'round';
    g.lineWidth = 3.5;
    g.strokeStyle = 'rgba(0,18,30,0.75)';
    planePath(g);
    g.stroke();
    g.fillStyle = '#fff';
    planePath(g);
    g.fill();
  });
}

/** Top-down ship as a simple rounded capsule pointing right. */
export function shipTexture(): Texture {
  return canvasTexture(72, 32, (g) => {
    g.translate(36, 16);
    g.lineJoin = 'round';
    const hull = () => {
      g.beginPath();
      g.moveTo(32, 0);
      g.quadraticCurveTo(22, -9, 8, -10);
      g.lineTo(-26, -10);
      g.quadraticCurveTo(-32, -10, -32, -5);
      g.lineTo(-32, 5);
      g.quadraticCurveTo(-32, 10, -26, 10);
      g.lineTo(8, 10);
      g.quadraticCurveTo(22, 9, 32, 0);
      g.closePath();
    };
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,18,30,0.7)';
    hull();
    g.stroke();
    g.fillStyle = '#fff';
    hull();
    g.fill();
    g.fillStyle = 'rgba(0,30,50,0.28)';
    for (let i = 0; i < 4; i++) g.fillRect(-24 + i * 11, -6, 9, 12);
  });
}

/** A plain white pixel, stretched into straight route lines. */
export function pixelTexture(): Texture {
  return canvasTexture(4, 4, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 4, 4);
  });
}

export function dotTexture(): Texture {
  return canvasTexture(32, 32, (g) => {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  });
}

export function ringTexture(): Texture {
  return canvasTexture(128, 128, (g) => {
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.stroke();
  });
}

function badge(g: CanvasRenderingContext2D, fill: string, line: string) {
  g.fillStyle = fill;
  g.strokeStyle = line;
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(4, 4, 56, 56, 11);
  g.fill();
  g.stroke();
}

function anchorPath(g: CanvasRenderingContext2D) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 5.4;
  g.beginPath();
  g.arc(32, 16.5, 4.6, 0, Math.PI * 2);
  g.moveTo(32, 21);
  g.lineTo(32, 49);
  g.moveTo(23, 27);
  g.lineTo(41, 27);
  g.moveTo(15, 37);
  g.quadraticCurveTo(17, 49, 32, 50);
  g.quadraticCurveTo(47, 49, 49, 37);
  g.stroke();
}

function closedCross(g: CanvasRenderingContext2D) {
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(14, 14);
  g.lineTo(50, 50);
  g.moveTo(50, 14);
  g.lineTo(14, 50);
  g.stroke();
}

/** Airport badge: white plane on navy. A closed airport goes red with a cross through it. */
export function airportBadge(closed: boolean): Texture {
  return canvasTexture(64, 64, (g) => {
    badge(g, closed ? '#c8102e' : '#0b2a3f', closed ? '#ffd5d5' : 'rgba(210,235,245,0.75)');
    g.save();
    g.translate(32, 32);
    g.rotate(-Math.PI / 2);
    g.scale(0.72, 0.72);
    g.fillStyle = closed ? '#ffe6e6' : '#fff';
    planePath(g);
    g.fill();
    g.restore();
    if (closed) closedCross(g);
  });
}

export function portBadge(closed: boolean): Texture {
  return canvasTexture(64, 64, (g) => {
    badge(g, closed ? '#c8102e' : '#0b2a3f', closed ? '#ffd5d5' : 'rgba(210,235,245,0.75)');
    g.strokeStyle = closed ? '#ffe6e6' : '#fff';
    anchorPath(g);
    if (closed) closedCross(g);
  });
}

/** A round badge on the map: a building the company owns, or an informant on the road. */
export function siteBadgeTexture(glyph: ImageBitmap, ring: string): Texture {
  return canvasTexture(96, 96, (g) => {
    g.fillStyle = '#10141c';
    g.strokeStyle = ring;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(48, 48, 42, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.drawImage(glyph, 16, 14, 64, 64);
  });
}

const PIN_COLORS = {
  orange: { rim: '#ffd27a', body: '#ef8b16', deep: '#7c3200' },
  red: { rim: '#ff9a8c', body: '#d9142b', deep: '#590110' },
  blue: { rim: '#b4f4ff', body: '#1aa7d6', deep: '#043d5e' },
} as const;

/** A map pin: glossy ball on a white teardrop tail, whose tip marks the exact spot. */
export function pinTexture(kind: keyof typeof PIN_COLORS, glyph?: ImageBitmap): Texture {
  const c = PIN_COLORS[kind];
  return canvasTexture(128, 160, (g) => {
    const cx = 64;
    const cy = 62;
    g.shadowColor = 'rgba(0,10,20,0.45)';
    g.shadowBlur = 7;
    g.shadowOffsetY = 3;
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(cx, 154);
    g.lineTo(cx - 25, 104);
    g.arc(cx, cy, 53, Math.PI * 0.72, Math.PI * 0.28);
    g.closePath();
    g.fill();
    g.shadowColor = 'transparent';

    const body = g.createRadialGradient(cx - 16, cy - 20, 5, cx, cy, 47);
    body.addColorStop(0, c.rim);
    body.addColorStop(0.5, c.body);
    body.addColorStop(1, c.deep);
    g.fillStyle = body;
    g.beginPath();
    g.arc(cx, cy, 46, 0, Math.PI * 2);
    g.fill();

    g.save();
    g.translate(cx, cy);
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (kind === 'orange') {
      // A won coin: money coming in.
      g.lineWidth = 5.5;
      g.beginPath();
      g.moveTo(-22, -26);
      g.lineTo(-11, 26);
      g.lineTo(0, -8);
      g.lineTo(11, 26);
      g.lineTo(22, -26);
      g.stroke();
      g.lineWidth = 4.5;
      for (const y of [-4, 9]) {
        g.beginPath();
        g.moveTo(-30, y);
        g.lineTo(30, y);
        g.stroke();
      }
    } else if (glyph) {
      // Red is a chili for a new market, blue the rival's jar for a stolen secret.
      g.drawImage(glyph, -35, -35, 70, 70);
    }
    g.restore();

    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.beginPath();
    g.ellipse(cx - 18, cy - 26, 16, 8, -0.6, 0, Math.PI * 2);
    g.fill();
  });
}
