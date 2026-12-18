// Mini-jogo "Chuva de Frutas": arraste a cesta para pegar frutas e fugir das pedras.

import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { INK } from './partArt';

type ItemKind = 'maca' | 'banana' | 'estrela' | 'pedra';

interface Falling {
  readonly view: Graphics;
  readonly kind: ItemKind;
  speed: number;
  spin: number;
}

const DURATION = 30;
const LIVES = 3;
const POINTS: Readonly<Record<ItemKind, number>> = { maca: 1, banana: 1, estrela: 3, pedra: 0 };

function drawItem(kind: ItemKind): Graphics {
  const g = new Graphics();
  const line = { width: 3.5, color: INK };
  switch (kind) {
    case 'maca':
      g.circle(0, 0, 20).fill(0xe8453c).stroke(line);
      g.moveTo(0, -18).lineTo(3, -30).stroke(line);
      g.ellipse(10, -26, 8, 4).fill(0x6dbf5b).stroke({ width: 2.5, color: INK });
      return g;
    case 'banana':
      g.moveTo(-24, -8).quadraticCurveTo(0, 30, 26, -10).quadraticCurveTo(0, 12, -24, -8).closePath().fill(0xf6d23f).stroke(line);
      return g;
    case 'estrela': {
      const points: number[] = [];
      for (let i = 0; i < 10; i++) {
        const radius = i % 2 === 0 ? 24 : 11;
        const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
        points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      return g.poly(points).fill(0xffd86b).stroke(line);
    }
    case 'pedra':
      return g.poly([-20, 10, -16, -12, 2, -20, 20, -8, 18, 14, -4, 18]).fill(0x8a8f98).stroke(line);
  }
}

function drawBasket(color: string): Graphics {
  const g = new Graphics();
  g.moveTo(-52, -18).lineTo(52, -18).lineTo(40, 22).lineTo(-40, 22).closePath().fill(color).stroke({ width: 4, color: INK });
  for (const x of [-30, -10, 10, 30]) g.moveTo(x, -18).lineTo(x * 0.8, 22).stroke({ width: 2.5, color: INK, alpha: 0.5 });
  g.moveTo(-52, -4).lineTo(52, -4).stroke({ width: 2.5, color: INK, alpha: 0.5 });
  return g;
}

export class FruitRain {
  readonly view = new Container();
  private readonly basket: Graphics;
  private readonly hud: Text;
  private readonly hudBack = new Graphics();
  private readonly items: Falling[] = [];
  private width = 400;
  private height = 600;
  private score = 0;
  private lives = LIVES;
  private remaining = DURATION;
  private spawnTimer = 0;
  private running = false;
  private onEnd: ((score: number) => void) | null = null;

  constructor(basketColor: string) {
    this.basket = drawBasket(basketColor);
    this.hud = new Text({
      text: '',
      style: { fontFamily: 'system-ui, sans-serif', fontSize: 22, fontWeight: '700', fill: INK },
    });
    this.hud.position.set(26, 64);
    this.view.addChild(this.basket, this.hudBack, this.hud);
    this.view.eventMode = 'static';
    this.view.on('globalpointermove', (event) => {
      if (!this.running) return;
      const local = this.view.toLocal(event.global);
      this.basket.x = Math.max(52, Math.min(this.width - 52, local.x));
    });
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.view.hitArea = new Rectangle(0, 0, width, height);
    this.basket.y = height - 50;
    if (!this.running) this.basket.x = width / 2;
  }

  start(onEnd: (score: number) => void): void {
    for (const item of this.items.splice(0)) item.view.destroy();
    this.score = 0;
    this.lives = LIVES;
    this.remaining = DURATION;
    this.spawnTimer = 0;
    this.onEnd = onEnd;
    this.running = true;
    this.basket.x = this.width / 2;
    this.renderHud();
  }

  stop(): void {
    this.running = false;
    for (const item of this.items.splice(0)) item.view.destroy();
  }

  update(deltaSeconds: number): void {
    if (!this.running) return;
    this.remaining -= deltaSeconds;
    const progress = 1 - this.remaining / DURATION;

    this.spawnTimer -= deltaSeconds;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.75 - progress * 0.4;
      const roll = Math.random();
      const kind: ItemKind = roll < 0.22 + progress * 0.12 ? 'pedra' : roll < 0.3 + progress * 0.12 ? 'estrela' : roll < 0.65 ? 'maca' : 'banana';
      const view = drawItem(kind);
      view.position.set(30 + Math.random() * (this.width - 60), -30);
      this.view.addChildAt(view, 0);
      this.items.push({ view, kind, speed: 180 + progress * 200 + Math.random() * 60, spin: (Math.random() - 0.5) * 3 });
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i]!;
      item.view.y += item.speed * deltaSeconds;
      item.view.rotation += item.spin * deltaSeconds;
      const caught = Math.abs(item.view.x - this.basket.x) < 58 && Math.abs(item.view.y - (this.basket.y - 10)) < 26;
      if (caught) {
        if (item.kind === 'pedra') this.lives--;
        else this.score += POINTS[item.kind];
      }
      if (caught || item.view.y > this.height + 40) {
        item.view.destroy();
        this.items.splice(i, 1);
      }
    }

    this.renderHud();
    if (this.remaining <= 0 || this.lives <= 0) {
      this.stop();
      this.onEnd?.(this.score);
    }
  }

  private renderHud(): void {
    const hearts = '♥'.repeat(Math.max(0, this.lives));
    this.hud.text = `Pontos: ${this.score}    ${hearts}    ${Math.max(0, Math.ceil(this.remaining))}s`;
    this.hudBack
      .clear()
      .roundRect(14, 56, this.hud.width + 24, this.hud.height + 16, 14)
      .fill({ color: 0xffffff, alpha: 0.92 })
      .stroke({ width: 3, color: INK });
  }
}
