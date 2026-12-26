// Cena de pênalti em pixel art (320x180), desenhada à mão em código.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Ctx = CanvasRenderingContext2D;

export interface KickVisual {
  outcome: 'gol' | 'defesa' | 'fora' | 'trave';
  shot: [number, number];
  keeper: number;
  shirt: string;
  shirt2: string;
  num: number;
}

export const W = 320, H = 180;

function rng(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// fonte 5x7 própria
const GLYPH: Record<string, string[]> = {
  'A': ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  'D': ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  'E': ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  'F': ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  'G': ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  'L': ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  'N': ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  'O': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'P': ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  'R': ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  'T': ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  'U': ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'V': ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
const DIG: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'], '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'], '9': ['###', '#.#', '###', '..#', '###'],
};

function px(c: Ctx, x: number, y: number, w: number, h: number, col: string) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }

function bitmap(c: Ctx, rows: string[], x: number, y: number, s: number, col: string) {
  c.fillStyle = col;
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') c.fillRect(x + i * s, y + j * s, s, s); });
}

function text(c: Ctx, str: string, cx: number, y: number, s: number, col: string, shadow: string | null) {
  const w = str.length * 6 * s - s;
  let x = Math.round(cx - w / 2);
  for (const ch of str) {
    const g = GLYPH[ch] || GLYPH[' '];
    if (shadow) { bitmap(c, g, x + s, y + s, s, shadow); }
    x += 6 * s;
  }
  x = Math.round(cx - w / 2);
  for (const ch of str) { bitmap(c, GLYPH[ch] || GLYPH[' '], x, y, s, col); x += 6 * s; }
}

// ---------- cenário fixo (pré-renderizado) ----------
let bg: HTMLCanvasElement | null = null;
function background(): HTMLCanvasElement {
  if (bg) return bg;
  bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  const c = bg.getContext('2d')!;
    // céu noturno
  for (let y = 0; y < 14; y++) px(c, 0, y, W, 1, y < 5 ? '#0d1324' : y < 10 ? '#121a30' : '#17203a');
  // arquibancada
  px(c, 0, 12, W, 50, '#1d2436');
  for (let y = 14; y < 58; y += 4) px(c, 0, y + 3, W, 1, '#161c2b');
  // refletores
  [[18, 2], [282, 2]].forEach(([x, y]) => {
    px(c, x - 1, y - 1, 22, 9, '#2b3346');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) px(c, x + 1 + i * 4, y + 1 + j * 3, 3, 2, '#fff6cf');
    px(c, x + 9, y + 8, 2, 6, '#2b3346');
  });
  return bg;
}

// torcida: cabeças 2x2, algumas pulam
const crowd = (() => {
  const r = rng(42), list: any[] = [];
  const pal = ['#e6e6e6', '#c4302b', '#111111', '#f2c230', '#2f6fd6', '#1f8a4c', '#e6e6e6', '#c4302b'];
  const skin = ['#f1c7a0', '#d9a37a', '#a86f48', '#6e4529'];
  for (let row = 0; row < 11; row++) {
    for (let x = 1 + (row % 2) * 2; x < W; x += 4) {
      if (r() < 0.12) continue;
      list.push({ x: x + Math.floor(r() * 2), y: 16 + row * 4, shirt: pal[Math.floor(r() * pal.length)], skin: skin[Math.floor(r() * skin.length)], ph: r() * 6.28, jump: r() < 0.45 });
    }
  }
  return list;
})();

function drawCrowd(c: Ctx, t: number, celebrate: boolean) {
  crowd.forEach(p => {
    let dy = 0;
    if (celebrate && p.jump) dy = -Math.round(Math.abs(Math.sin(t * 9 + p.ph)) * 2);
    else dy = Math.sin(t * 1.3 + p.ph) > 0.92 ? -1 : 0;
    px(c, p.x, p.y + dy, 2, 2, p.skin);
    px(c, p.x - 1, p.y + 2 + dy, 4, 2, p.shirt);
  });
}

function drawBoards(c: Ctx) {
  const cols: [string, string][] = [['#c4302b', '#e0574f'], ['#1b4fa8', '#3a72d6'], ['#f2c230', '#ffe07a'], ['#1f8a4c', '#3fb06c'], ['#111827', '#374151']];
  let x = 0, i = 0;
  while (x < W) {
    const [a, b] = cols[i % cols.length];
    px(c, x, 60, 46, 8, a);
    px(c, x + 4, 63, 38, 2, b);
    px(c, x + 45, 60, 1, 8, '#0b0f17');
    x += 46; i++;
  }
  px(c, 0, 68, W, 1, '#0b0f17');
}

function drawPitch(c: Ctx) {
  // faixas de grama com perspectiva
  let y = 69, k = 0, h = 5;
  while (y < H) { px(c, 0, y, W, Math.ceil(h), k % 2 ? '#2e8a3a' : '#338f3f'); y += Math.ceil(h); h *= 1.18; k++; }
  // linhas
  const L = '#e9f1e6';
  px(c, 0, 122, W, 1, L);                       // linha de fundo
  // pequena área
  line(c, 92, 122, 82, 133, L); line(c, 228, 122, 238, 133, L); px(c, 82, 133, 157, 1, L);
  // grande área
  line(c, 50, 122, 22, 164, L); line(c, 270, 122, 298, 164, L); px(c, 22, 164, 277, 1, L);
  // marca do pênalti
  px(c, 158, 151, 4, 2, L);
}

function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, col: string) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) px(c, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1, 1, col);
}

// gol: traves em (100..220, 76..122); rede pode "inchar"
function drawGoal(c: Ctx, bulge: number, bx: number, by: number) {
  const net = 'rgba(225,232,240,0.55)';
  // fundo da rede
  px(c, 106, 70, 108, 46, 'rgba(10,20,14,0.35)');
  for (let x = 106; x <= 214; x += 4) {
    for (let y = 70; y <= 116; y++) {
      let dx = 0;
      if (bulge > 0) { const d = Math.hypot(x - bx, y - by); if (d < 22) dx = Math.round((1 - d / 22) * bulge * Math.sign(x - bx || 1)); }
      px(c, x + dx, y, 1, 1, net);
    }
  }
  for (let y = 70; y <= 116; y += 4) {
    for (let x = 106; x <= 214; x++) {
      let dy = 0;
      if (bulge > 0) { const d = Math.hypot(x - bx, y - by); if (d < 22) dy = -Math.round((1 - d / 22) * bulge * 0.6); }
      px(c, x, y + dy, 1, 1, net);
    }
  }
  // laterais da rede
  for (let i = 0; i < 6; i++) { line(c, 102, 78 + i * 8, 106, 72 + i * 8, net); line(c, 218, 78 + i * 8, 214, 72 + i * 8, net); }
  line(c, 102, 77, 106, 70, net); line(c, 218, 77, 214, 70, net);
  // sombra das traves
  px(c, 101, 122, 4, 1, '#1d5e27'); px(c, 219, 122, 4, 1, '#1d5e27');
  // traves
  px(c, 99, 76, 3, 47, '#f4f6f8'); px(c, 218, 76, 3, 47, '#f4f6f8'); px(c, 99, 75, 122, 3, '#f4f6f8');
  px(c, 101, 78, 1, 44, '#c9d0d8'); px(c, 220, 78, 1, 44, '#c9d0d8'); px(c, 101, 77, 118, 1, '#c9d0d8');
}

// goleiro de frente (24x34), pés em y
function keeperSprite(): HTMLCanvasElement {
  const s = document.createElement('canvas'); s.width = 24; s.height = 34;
  const c = s.getContext('2d')!;
  const K = '#f2c230', K2 = '#c99b13', SK = '#d9a37a', HA = '#2a1a10', SH = '#14171c', GL = '#f4f6f8', SO = '#1f2937';
  px(c, 9, 0, 6, 2, HA); px(c, 9, 2, 6, 5, SK); px(c, 9, 2, 6, 1, HA);
  px(c, 10, 7, 4, 1, SK);
  px(c, 7, 8, 10, 12, K); px(c, 7, 19, 10, 1, K2); px(c, 11, 9, 2, 9, K2);
  px(c, 4, 9, 3, 4, K); px(c, 17, 9, 3, 4, K);
  px(c, 2, 12, 3, 4, K); px(c, 19, 12, 3, 4, K);
  px(c, 1, 16, 4, 4, GL); px(c, 19, 16, 4, 4, GL); px(c, 1, 19, 4, 1, '#c9d0d8'); px(c, 19, 19, 4, 1, '#c9d0d8');
  px(c, 7, 20, 10, 5, SH);
  px(c, 7, 25, 4, 3, SK); px(c, 13, 25, 4, 3, SK);
  px(c, 7, 28, 4, 4, SO); px(c, 13, 28, 4, 4, SO);
  px(c, 6, 32, 5, 2, '#0b0b0b'); px(c, 13, 32, 5, 2, '#0b0b0b');
  return s;
}
let KS: HTMLCanvasElement | null = null;

function drawKeeper(c: Ctx, x: number, y: number, ang: number) {
  KS = KS || keeperSprite();
  px(c, x - 8, 122, 16, 1, 'rgba(0,0,0,0.25)');
  c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(ang);
  c.drawImage(KS, -12, -34);
  c.restore();
}

// batedor de costas (20x40), pés em y
function drawKicker(c: Ctx, x: number, y: number, shirt: string, shirt2: string, num: number, phase: number) {
  x = Math.round(x); y = Math.round(y);
  const SK = '#d9a37a', HA = '#24170e', SH = '#f4f6f8';
  const o = x - 10, t = y - 40;
  px(c, o + 1, y - 1, 18, 2, 'rgba(0,0,0,0.25)');
  const a = Math.round(phase * 2), b = -a;
  // pernas
  px(c, o + 5, t + 27 + Math.min(0, a), 4, 6, SK); px(c, o + 11, t + 27 + Math.min(0, b), 4, 6, SK);
  px(c, o + 5, t + 33 + Math.min(0, a), 4, 4, shirt); px(c, o + 11, t + 33 + Math.min(0, b), 4, 4, shirt);
  px(c, o + 4, t + 37 + Math.min(0, a), 5, 3, '#0b0b0b'); px(c, o + 11, t + 37 + Math.min(0, b), 5, 3, '#0b0b0b');
  // calção
  px(c, o + 4, t + 21, 12, 6, SH); px(c, o + 9, t + 22, 1, 5, '#d5dbe2');
  // tronco e número
  px(c, o + 3, t + 8, 14, 13, shirt); px(c, o + 3, t + 8, 14, 2, shirt2); px(c, o + 3, t + 20, 14, 1, shirt2);
  const n = String(num);
  let nx = o + 10 - (n.length * 8 - 2) / 2;
  for (const d of n) { bitmap(c, DIG[d], Math.round(nx), t + 11, 2, '#ffffff'); nx += 8; }
  // braços
  px(c, o, t + 9, 3, 5, shirt); px(c, o + 17, t + 9, 3, 5, shirt);
  px(c, o, t + 14, 3, 5, SK); px(c, o + 17, t + 14, 3, 5, SK);
  // cabeça
  px(c, o + 7, t, 7, 7, HA); px(c, o + 6, t + 3, 1, 2, SK); px(c, o + 14, t + 3, 1, 2, SK);
  px(c, o + 8, t + 7, 4, 1, SK);
}

function drawBall(c: Ctx, x: number, y: number, s: number) {
  const r = Math.max(1, Math.round(s));
  px(c, x - r, y - r + 1, r * 2, r * 2 - 2, '#f7f7f7');
  px(c, x - r + 1, y - r, r * 2 - 2, r * 2, '#f7f7f7');
  if (r >= 2) { px(c, x - 1, y - 1, 2, 2, '#1c1c1c'); px(c, x + r - 2, y + r - 2, 1, 1, '#9aa3ad'); }
}

const ease = (t: number) => t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 2);

// kick: {shot:[x,y], keeper:-1|0|1, outcome:'gol'|'defesa'|'fora'|'trave', shirt, shirt2, num}
export function draw(c: Ctx, t: number, kick: KickVisual) {
  c.imageSmoothingEnabled = false;
  c.drawImage(background(), 0, 0);
  const celebrate = kick.outcome === 'gol' && t > 1.45;
  drawCrowd(c, t, celebrate);
  drawBoards(c);
  drawPitch(c);

  const RUN = 0.9, FLY = 0.55;
  const [tx, ty] = kick.shot;
  // bola
  let bx = 160, by = 150, bs = 3;
  if (t > RUN) {
    const k = ease((t - RUN) / FLY);
    bx = 160 + (tx - 160) * k;
    by = 150 + (ty - 150) * k - Math.sin(k * Math.PI) * 10;
    bs = 3 - k * 1.4;
    if (kick.outcome === 'defesa' && k >= 1) { const e = Math.min(1, (t - RUN - FLY) / 0.4); bx = tx + (tx < 160 ? -1 : 1) * 18 * e; by = ty + 26 * e; }
    if (kick.outcome === 'trave' && k >= 1) { const e = Math.min(1, (t - RUN - FLY) / 0.4); by = ty + 34 * e; bx = tx + (tx < 160 ? 1 : -1) * 6 * e; }
  }
  const bulge = kick.outcome === 'gol' && t > RUN + FLY ? Math.max(0, 4 - (t - RUN - FLY) * 5) : 0;
  drawGoal(c, bulge, tx, ty);

  // goleiro
  let kx = 160, ky = 122, ang = 0;
  if (t > RUN + 0.05) {
    const e = ease((t - RUN - 0.05) / 0.45);
    kx = 160 + kick.keeper * 38 * e;
    ky = 122 - (kick.keeper ? 8 * Math.sin(e * Math.PI) + 4 * e : 6 * Math.sin(e * Math.PI));
    ang = kick.keeper * 1.25 * e;
  }
  const ballBehindKeeper = t > RUN + FLY * 0.8;
  if (ballBehindKeeper && kick.outcome !== 'defesa') drawBall(c, bx, by, bs);
  drawKeeper(c, kx, ky, ang);
  if (!ballBehindKeeper || kick.outcome === 'defesa') drawBall(c, bx, by, bs);

  // batedor
  const run = Math.min(1, t / RUN);
  const kxp = 120 + run * 26, kyp = 184 - run * 16;
  const phase = t < RUN ? Math.sin(t * 22) : Math.max(-1, 1 - (t - RUN) * 4);
  drawKicker(c, kxp, kyp, kick.shirt, kick.shirt2, kick.num, phase);

  // resultado
  if (t > RUN + FLY + 0.1) {
    const label = ({ gol: 'GOL!', defesa: 'DEFENDEU!', fora: 'PRA FORA!', trave: 'NA TRAVE!' } as Record<string, string>)[kick.outcome];
    const col = ({ gol: '#ffd84a', defesa: '#ffffff', fora: '#ff6b5e', trave: '#ff6b5e' } as Record<string, string>)[kick.outcome];
    const sc = kick.outcome === 'gol' ? 4 : 3;
    const top = 24, h = 7 * sc + 14;
    px(c, 0, top, W, h, 'rgba(6,9,16,0.78)');
    px(c, 0, top, W, 1, col); px(c, 0, top + h - 1, W, 1, col);
    text(c, label, 160, top + 7, sc, col, null);
  }
}

export const RUN_S = 0.9, FLY_S = 0.55;
