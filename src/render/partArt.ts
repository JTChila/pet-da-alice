// Desenho vetorial das partes do catálogo. Cada função desenha a parte em
// coordenadas locais, com a origem no ponto de encaixe da parte no esqueleto.
// Estilo: contorno preto grosso e preenchimento chapado, próximo do traço da Alice.

import { Graphics } from 'pixi.js';
import type { EyeState, MouthState } from '../domain/mood';

export const INK = 0x2b2b2b;
const OUTLINE = { width: 5, color: INK, join: 'round', cap: 'round' } as const;
const THIN = { width: 4, color: INK, join: 'round', cap: 'round' } as const;

export interface Ellipse {
  readonly rx: number;
  readonly ry: number;
}

// ---------- Corpo ----------

export const BODY_SIZE: Readonly<Record<string, Ellipse>> = {
  redondo: { rx: 85, ry: 78 },
  gota: { rx: 88, ry: 82 },
  fofo: { rx: 88, ry: 80 },
};

function scallop(g: Graphics, rx: number, ry: number, bumps: number, puff: number, cy = 0): Graphics {
  const point = (angle: number, scale: number) => ({
    x: Math.cos(angle) * rx * scale,
    y: cy + Math.sin(angle) * ry * scale,
  });
  const start = point(0, 1);
  g.moveTo(start.x, start.y);
  for (let i = 0; i < bumps; i++) {
    const a1 = ((i + 0.5) / bumps) * Math.PI * 2;
    const a2 = ((i + 1) / bumps) * Math.PI * 2;
    const control = point(a1, puff);
    const end = point(a2, 1);
    g.quadraticCurveTo(control.x, control.y, end.x, end.y);
  }
  return g.closePath();
}

/** Traça o contorno do corpo, sem preencher; serve para o corpo e para a máscara do padrão. */
export function traceBody(g: Graphics, id: string): Graphics {
  switch (id) {
    case 'gota':
      return g
        .moveTo(0, -84)
        .bezierCurveTo(55, -84, 98, 8, 88, 44)
        .bezierCurveTo(80, 84, -80, 84, -88, 44)
        .bezierCurveTo(-98, 8, -55, -84, 0, -84)
        .closePath();
    case 'fofo':
      return scallop(g, 82, 74, 11, 1.17);
    default:
      return g.ellipse(0, 0, 85, 78);
  }
}

export function drawBody(id: string, color: string): Graphics {
  const g = traceBody(new Graphics(), id).fill(color);
  g.ellipse(0, 18, 48, 40).fill({ color: 0xffffff, alpha: 0.35 });
  return g;
}

export function drawBodyOutline(id: string): Graphics {
  return traceBody(new Graphics(), id).stroke(OUTLINE);
}

export function drawPattern(id: string, color: string): Graphics | null {
  const g = new Graphics();
  switch (id) {
    case 'manchas':
      g.ellipse(-45, -30, 26, 20).fill(color);
      g.ellipse(40, -45, 18, 14).fill(color);
      g.ellipse(55, 25, 24, 18).fill(color);
      g.ellipse(-60, 40, 18, 22).fill(color);
      return g;
    case 'listras':
      for (const y of [-55, -22, 11, 44]) {
        g.moveTo(-110, y).quadraticCurveTo(0, y + 18, 110, y).stroke({ width: 13, color });
      }
      return g;
    case 'bolinhas':
      for (let row = -3; row <= 3; row++) {
        for (let col = -4; col <= 4; col++) {
          const x = col * 26 + (row % 2 === 0 ? 0 : 13);
          g.circle(x, row * 26, 6).fill(color);
        }
      }
      return g;
    default:
      return null;
  }
}

// ---------- Cabeça ----------

export const HEAD_SIZE: Readonly<Record<string, Ellipse>> = {
  redonda: { rx: 74, ry: 68 },
  larga: { rx: 90, ry: 62 },
  quadradinha: { rx: 72, ry: 64 },
};

export function drawHead(id: string, color: string): Graphics {
  const g = new Graphics();
  if (id === 'quadradinha') g.roundRect(-72, -64, 144, 128, 42);
  else if (id === 'larga') g.ellipse(0, 0, 90, 62);
  else g.ellipse(0, 0, 74, 68);
  g.fill(color).stroke(OUTLINE);
  const size = HEAD_SIZE[id] ?? HEAD_SIZE.redonda!;
  const cheekX = size.rx * 0.62;
  const cheekY = size.ry * 0.3;
  g.ellipse(-cheekX, cheekY, 13, 8).fill({ color: 0xff7f96, alpha: 0.45 });
  g.ellipse(cheekX, cheekY, 13, 8).fill({ color: 0xff7f96, alpha: 0.45 });
  return g;
}

// ---------- Orelhas (desenhadas como a orelha esquerda; a direita é espelhada) ----------

export function drawEar(id: string, color: string, detail: string): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'coelho':
      g.ellipse(0, -55, 19, 56).fill(color).stroke(OUTLINE);
      g.ellipse(0, -52, 8, 40).fill(detail);
      return g;
    case 'urso':
      g.circle(0, -14, 27).fill(color).stroke(OUTLINE);
      g.circle(0, -14, 13).fill(detail);
      return g;
    default:
      g.poly([-30, 6, -8, -62, 28, 6]).fill(color).stroke(OUTLINE);
      g.poly([-16, 0, -7, -38, 12, 0]).fill(detail);
      return g;
  }
}

// ---------- Chifres (origem no topo da cabeça) ----------

export function drawHorns(id: string, detail: string): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'chifrinhos':
      g.poly([-44, 14, -34, -30, -20, 10]).fill(0xf3e2c0).stroke(OUTLINE);
      g.poly([20, 10, 34, -30, 44, 14]).fill(0xf3e2c0).stroke(OUTLINE);
      return g;
    case 'antenas':
      g.moveTo(-16, 8).quadraticCurveTo(-24, -30, -42, -58).stroke(THIN);
      g.moveTo(16, 8).quadraticCurveTo(24, -30, 42, -58).stroke(THIN);
      g.circle(-42, -60, 10).fill(detail).stroke(THIN);
      g.circle(42, -60, 10).fill(detail).stroke(THIN);
      return g;
    default:
      g.poly([-16, 10, 0, -72, 16, 10]).fill(0xffd86b).stroke(OUTLINE);
      g.moveTo(-10, -10).lineTo(10, -20).stroke({ width: 3, color: INK });
      g.moveTo(-7, -32).lineTo(7, -42).stroke({ width: 3, color: INK });
      return g;
  }
}

// ---------- Asas (desenhadas como a asa direita, crescendo para +x) ----------

export function drawWing(id: string, detail: string): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'morcego':
      g.poly([0, -22, 46, -64, 104, -56, 88, -24, 100, 4, 72, -2, 62, 26, 40, 4, 0, 16])
        .fill(detail)
        .stroke(OUTLINE);
      return g;
    case 'borboleta':
      g.ellipse(52, -30, 52, 38).fill(detail).stroke(OUTLINE);
      g.ellipse(38, 26, 34, 26).fill(detail).stroke(OUTLINE);
      g.circle(62, -34, 12).fill({ color: 0xffffff, alpha: 0.8 });
      g.circle(40, 26, 8).fill({ color: 0xffffff, alpha: 0.8 });
      return g;
    default:
      g.ellipse(46, 18, 44, 22).fill(0xffffff).stroke(OUTLINE);
      g.ellipse(54, -14, 58, 30).fill(0xffffff).stroke(OUTLINE);
      g.moveTo(30, -14).lineTo(84, -18).stroke({ width: 3, color: INK });
      return g;
  }
}

// ---------- Olhos (desenhados como o olho esquerdo) ----------

export function drawEye(style: string, state: EyeState, lidColor: string): Graphics {
  const g = new Graphics();
  if (state === 'fechado') {
    return g.moveTo(-12, 0).quadraticCurveTo(0, 9, 12, 0).stroke({ ...THIN, width: 5 });
  }
  if (state === 'feliz') {
    return g.moveTo(-12, 5).quadraticCurveTo(0, -11, 12, 5).stroke({ ...THIN, width: 5 });
  }
  if (state === 'cansado') {
    g.ellipse(0, 2, 11, 10).fill(INK);
    g.arc(0, 2, 13, Math.PI, Math.PI * 2).closePath().fill(lidColor);
    g.moveTo(-13, 2).lineTo(13, 2).stroke(THIN);
    return g;
  }
  switch (style) {
    case 'bolinha':
      g.circle(0, 0, 10).fill(INK);
      g.circle(3, -3, 3.5).fill(0xffffff);
      break;
    case 'sonolento':
      g.ellipse(0, 0, 12, 13).fill(INK);
      g.circle(3, 3, 3).fill(0xffffff);
      g.arc(0, 0, 14, Math.PI, Math.PI * 2).closePath().fill(lidColor);
      g.moveTo(-14, 0).lineTo(14, 0).stroke(THIN);
      break;
    default:
      g.ellipse(0, 0, 13, 16).fill(INK);
      g.circle(4, -6, 5).fill(0xffffff);
      g.circle(-4, 6, 2.5).fill(0xffffff);
  }
  if (state === 'bravo') {
    g.moveTo(-14, -26).lineTo(12, -16).stroke({ ...THIN, width: 5 });
  }
  return g;
}

// ---------- Boca ----------

export function drawMouth(style: string, state: MouthState): Graphics {
  const g = new Graphics();
  switch (state) {
    case 'aberta':
      g.ellipse(0, 4, 13, 15).fill(0x7a2e3a).stroke(THIN);
      g.ellipse(0, 12, 7, 5).fill(0xff8fa3);
      return g;
    case 'triste':
      return g.moveTo(-15, 8).quadraticCurveTo(0, -7, 15, 8).stroke(THIN);
    case 'neutra':
      return g.moveTo(-10, 3).lineTo(10, 3).stroke(THIN);
    case 'sorriso':
      if (style === 'gatinho') {
        return g.moveTo(-18, 0).quadraticCurveTo(-9, 11, 0, 0).quadraticCurveTo(9, 11, 18, 0).stroke(THIN);
      }
      g.moveTo(-17, -2).quadraticCurveTo(0, 17, 17, -2).stroke(THIN);
      if (style === 'dentinho') g.rect(-5, 5, 10, 8).fill(0xffffff).stroke({ width: 2.5, color: INK });
      return g;
  }
}

// ---------- Rabo (origem na lateral esquerda do corpo, crescendo para -x) ----------

export function drawTail(id: string, color: string, detail: string): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'pompom':
      scallop(g, 26, 26, 9, 1.22, 0).fill(color).stroke(OUTLINE);
      g.position.set(-18, -4);
      return g;
    case 'raposa':
      g.moveTo(0, -14)
        .bezierCurveTo(-60, -30, -100, -70, -116, -96)
        .bezierCurveTo(-96, -40, -60, 20, 0, 14)
        .closePath()
        .fill(color)
        .stroke(OUTLINE);
      g.moveTo(-96, -70)
        .bezierCurveTo(-104, -80, -111, -88, -116, -96)
        .bezierCurveTo(-112, -80, -106, -68, -98, -60)
        .closePath()
        .fill(0xffffff)
        .stroke(THIN);
      return g;
    default:
      g.moveTo(0, 0).bezierCurveTo(-40, 10, -72, -8, -62, -62).stroke({ width: 24, color: INK, cap: 'round' });
      g.moveTo(0, 0).bezierCurveTo(-40, 10, -72, -8, -62, -62).stroke({ width: 14, color, cap: 'round' });
      g.circle(-62, -62, 7).fill(detail);
      return g;
  }
}

// ---------- Patas ----------

export function drawFoot(id: string, color: string, detail: string): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'compridas':
      g.ellipse(0, 0, 33, 13).fill(color).stroke(OUTLINE);
      return g;
    case 'cascos':
      g.roundRect(-17, -14, 34, 28, 9).fill(color).stroke(OUTLINE);
      g.roundRect(-15, 3, 30, 9, 4).fill(detail);
      return g;
    default:
      g.ellipse(0, 0, 25, 16).fill(color).stroke(OUTLINE);
      g.moveTo(-7, 4).lineTo(-7, 12).stroke({ width: 3, color: INK });
      g.moveTo(7, 4).lineTo(7, 12).stroke({ width: 3, color: INK });
      return g;
  }
}

// ---------- Efeitos ----------

export function drawHeart(color = 0xff5d7a): Graphics {
  return new Graphics()
    .moveTo(0, 6)
    .bezierCurveTo(-14, -6, -8, -18, 0, -9)
    .bezierCurveTo(8, -18, 14, -6, 0, 6)
    .closePath()
    .fill(color)
    .stroke({ width: 2.5, color: INK });
}

// ---------- Ovo, cocô, efeitos ----------

export function drawEgg(detail: string): Graphics {
  const g = new Graphics();
  g.moveTo(0, -95)
    .bezierCurveTo(52, -95, 78, -10, 70, 30)
    .bezierCurveTo(62, 78, -62, 78, -70, 30)
    .bezierCurveTo(-78, -10, -52, -95, 0, -95)
    .closePath()
    .fill(0xfffaf0)
    .stroke(OUTLINE);
  g.circle(-28, -30, 12).fill(detail);
  g.circle(22, 5, 16).fill(detail);
  g.circle(-12, 40, 9).fill(detail);
  g.circle(36, -48, 8).fill(detail);
  return g;
}

export function drawCrack(): Graphics {
  return new Graphics()
    .moveTo(-40, -20)
    .lineTo(-22, -32)
    .lineTo(-8, -16)
    .lineTo(8, -34)
    .lineTo(24, -18)
    .lineTo(40, -30)
    .stroke({ width: 4, color: INK, join: 'round' });
}

export function drawPoop(): Graphics {
  const g = new Graphics();
  const brown = 0x8b5a2b;
  g.ellipse(0, 0, 22, 10).fill(brown).stroke({ width: 3, color: INK });
  g.ellipse(0, -10, 16, 9).fill(brown).stroke({ width: 3, color: INK });
  g.ellipse(0, -19, 9, 7).fill(brown).stroke({ width: 3, color: INK });
  return g;
}

export function drawStink(): Graphics {
  const g = new Graphics();
  for (const x of [-10, 4, 18]) {
    g.moveTo(x, 0).bezierCurveTo(x - 8, -10, x + 8, -18, x, -28).stroke({ width: 3, color: 0x7f9b4a, cap: 'round' });
  }
  return g;
}

export function drawSweat(): Graphics {
  return new Graphics()
    .moveTo(0, -12)
    .bezierCurveTo(8, 0, 8, 8, 0, 8)
    .bezierCurveTo(-8, 8, -8, 0, 0, -12)
    .closePath()
    .fill(0x8fd3ff)
    .stroke({ width: 2.5, color: INK });
}

export function drawBubble(): Graphics {
  return new Graphics().circle(0, 0, 9).fill({ color: 0xffffff, alpha: 0.85 }).stroke({ width: 2, color: 0x7fb8f0 });
}

export function drawBandage(): Graphics {
  const g = new Graphics();
  g.roundRect(-20, -7, 40, 14, 7).fill(0xf3d2a8).stroke({ width: 3, color: INK });
  g.rect(-6, -7, 12, 14).fill(0xe9bd8a);
  return g;
}

// ---------- Acessórios ----------

/** Acessórios de cabeça: origem no topo da cabeça. */
export function drawHeadAccessory(id: string): Graphics {
  const g = new Graphics();
  switch (id) {
    case 'laco':
      g.poly([0, 0, -34, -18, -34, 18]).fill(0xff5d7a).stroke(OUTLINE);
      g.poly([0, 0, 34, -18, 34, 18]).fill(0xff5d7a).stroke(OUTLINE);
      g.circle(0, 0, 9).fill(0xff8fa3).stroke(THIN);
      g.position.set(40, 6);
      g.rotation = 0.3;
      return g;
    case 'chapeu':
      g.poly([-30, 6, 0, -70, 30, 6]).fill(0x7fb8f0).stroke(OUTLINE);
      g.circle(-8, -24, 5).fill(0xffd86b);
      g.circle(9, -6, 5).fill(0xff5d7a);
      g.circle(0, -72, 9).fill(0xffd86b).stroke(THIN);
      return g;
    case 'bone':
      g.moveTo(-58, 8).bezierCurveTo(-58, -50, 58, -50, 58, 8).closePath().fill(0xc8453a).stroke(OUTLINE);
      g.roundRect(30, -2, 54, 14, 7).fill(0xc8453a).stroke(OUTLINE);
      g.circle(0, -36, 5).fill(INK);
      return g;
    case 'coroa':
      g.poly([-34, 8, -38, -32, -18, -12, 0, -40, 18, -12, 38, -32, 34, 8]).fill(0xffd86b).stroke(OUTLINE);
      g.circle(0, -8, 6).fill(0xff5d7a);
      g.circle(-20, -4, 4).fill(0x7fb8f0);
      g.circle(20, -4, 4).fill(0x8fd18b);
      return g;
    default:
      return g;
  }
}

/** Acessórios de rosto: origem entre os olhos; `eyeGap` é a distância do centro a cada olho. */
export function drawFaceAccessory(id: string, eyeGap: number): Graphics {
  const g = new Graphics();
  const dark = id === 'oculos-sol';
  for (const side of [-1, 1]) {
    g.circle(side * eyeGap, 0, 21).fill(dark ? { color: INK, alpha: 0.85 } : { color: 0xffffff, alpha: 0.25 }).stroke(OUTLINE);
  }
  g.moveTo(-eyeGap + 21, -4).quadraticCurveTo(0, -12, eyeGap - 21, -4).stroke(OUTLINE);
  if (dark) g.moveTo(-eyeGap - 8, -8).lineTo(-eyeGap + 4, -14).stroke({ width: 3, color: 0xffffff });
  return g;
}

/** Acessórios de pescoço: origem na junção da cabeça com o corpo. */
export function drawNeckAccessory(id: string): Graphics {
  const g = new Graphics();
  if (id === 'gravata') {
    g.poly([0, 0, -22, -12, -22, 12]).fill(0x7fb8f0).stroke(OUTLINE);
    g.poly([0, 0, 22, -12, 22, 12]).fill(0x7fb8f0).stroke(OUTLINE);
    g.circle(0, 0, 7).fill(0x5d9be0).stroke(THIN);
  } else if (id === 'cachecol') {
    g.roundRect(-62, -12, 124, 24, 12).fill(0xc8453a).stroke(OUTLINE);
    g.roundRect(20, 4, 20, 46, 8).fill(0xc8453a).stroke(OUTLINE);
    for (const x of [-40, -10, 20, 50]) g.moveTo(x, -12).lineTo(x - 6, 12).stroke({ width: 3, color: 0xffffff, alpha: 0.6 });
  }
  return g;
}
