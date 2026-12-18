// Esqueleto do pet: monta as partes nos pontos de encaixe e anima por código
// (respirar, balançar, piscar, pular). Nenhuma animação depende da arte da parte,
// por isso uma parte desenhada pela Alice anima igual a uma parte do catálogo.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import type { Category } from '../domain/catalog';
import { NONE, isCustomPartId } from '../domain/catalog';
import type { PetAppearance } from '../domain/appearance';
import { expressionFor, isBlinking, type EyeState, type Mood, type MouthState } from '../domain/mood';
import {
  BODY_SIZE,
  HEAD_SIZE,
  INK,
  drawBody,
  drawBodyOutline,
  drawEar,
  drawEye,
  drawFoot,
  drawHead,
  drawHeart,
  drawHorns,
  drawMouth,
  drawPattern,
  drawTail,
  drawWing,
  traceBody,
} from './partArt';
import { CUSTOM_SLOTS } from './customSlots';

interface Floating {
  readonly view: Container;
  vx: number;
  vy: number;
  life: number;
  readonly maxLife: number;
}

const JUMP_DURATION = 0.55;
const JUMP_HEIGHT = 60;

export class PetRig {
  readonly view = new Container();

  private readonly shadow = new Graphics();
  private readonly pet = new Container();
  private readonly effects = new Container();

  private bodyGroup = new Container();
  private headGroup = new Container();
  private tail: Container | null = null;
  private wings: Container[] = [];
  private ears: Container[] = [];
  private eyes: Container[] = [];
  private mouth = new Container();

  private appearance: PetAppearance | null = null;
  private headBaseY = 0;
  private bodyRy = 78;

  private time = 0;
  private mood: Mood = 'feliz';
  private eyeKey = '';
  private mouthKey = '';
  private jumpProgress = -1;
  private nextZ = 0;
  private readonly floating: Floating[] = [];

  constructor() {
    this.shadow.ellipse(0, 0, 90, 16).fill({ color: INK, alpha: 0.12 });
    this.view.addChild(this.shadow, this.pet, this.effects);
    this.pet.eventMode = 'static';
    this.pet.cursor = 'pointer';
    this.pet.on('pointertap', () => this.jump());
  }

  setMood(mood: Mood): void {
    this.mood = mood;
  }

  rebuild(appearance: PetAppearance, customTextures: ReadonlyMap<string, Texture>): void {
    this.appearance = appearance;
    for (const child of this.pet.removeChildren()) child.destroy({ children: true });
    this.eyeKey = '';
    this.mouthKey = '';

    const { parts, bodyColor, detailColor } = appearance;
    const body = BODY_SIZE[parts.body] ?? BODY_SIZE.redondo!;
    const head = HEAD_SIZE[parts.head] ?? HEAD_SIZE.redonda!;
    this.bodyRy = body.ry;

    const custom = (category: Category): Sprite | null => {
      const id = parts[category];
      if (!isCustomPartId(id)) return null;
      const texture = customTextures.get(id);
      const slot = CUSTOM_SLOTS[category];
      if (!texture || !slot) return null;
      const sprite = new Sprite(texture);
      sprite.anchor.set(slot.anchorX, slot.anchorY);
      sprite.scale.set(slot.size / texture.width);
      return sprite;
    };

    // Rabo e asas ficam atrás do corpo.
    this.tail = null;
    if (parts.tail !== NONE) {
      const tail = new Container();
      tail.addChild(custom('tail') ?? drawTail(parts.tail, bodyColor, detailColor));
      tail.position.set(-body.rx * 0.88, body.ry * 0.3);
      this.pet.addChild(tail);
      this.tail = tail;
    }

    this.wings = [];
    if (parts.wings !== NONE) {
      for (const side of [-1, 1] as const) {
        const wing = new Container();
        wing.addChild(custom('wings') ?? drawWing(parts.wings, detailColor));
        wing.position.set(side * body.rx * 0.5, -body.ry * 0.35);
        wing.scale.x = side;
        this.pet.addChild(wing);
        this.wings.push(wing);
      }
    }

    // Corpo com padrão recortado pelo formato do corpo. O grupo respira a partir da base.
    this.bodyGroup = new Container();
    this.bodyGroup.pivot.y = body.ry;
    this.bodyGroup.y = body.ry;
    this.bodyGroup.addChild(drawBody(parts.body, bodyColor));
    const pattern = drawPattern(parts.pattern, detailColor);
    if (pattern) {
      const mask = traceBody(new Graphics(), parts.body).fill(0xffffff);
      pattern.mask = mask;
      this.bodyGroup.addChild(mask, pattern);
    }
    this.bodyGroup.addChild(drawBodyOutline(parts.body));
    this.pet.addChild(this.bodyGroup);

    for (const side of [-1, 1] as const) {
      const foot = drawFoot(parts.feet, bodyColor, detailColor);
      foot.position.set(side * body.rx * 0.48, body.ry - 4);
      this.pet.addChild(foot);
    }

    // Cabeça: orelhas e chifres atrás, rosto na frente.
    this.headGroup = new Container();
    this.headBaseY = -body.ry - head.ry * 0.55;
    this.headGroup.y = this.headBaseY;

    this.ears = [];
    if (parts.ears !== NONE) {
      for (const side of [-1, 1] as const) {
        const ear = new Container();
        ear.addChild(custom('ears') ?? drawEar(parts.ears, bodyColor, detailColor));
        ear.position.set(side * head.rx * 0.58, -head.ry * 0.7);
        ear.scale.x = -side;
        ear.rotation = side * 0.22;
        this.headGroup.addChild(ear);
        this.ears.push(ear);
      }
    }
    if (parts.horns !== NONE) {
      const horns = custom('horns') ?? drawHorns(parts.horns, detailColor);
      horns.y = -head.ry * 0.88;
      this.headGroup.addChild(horns);
    }

    this.headGroup.addChild(drawHead(parts.head, bodyColor));

    this.eyes = [];
    for (const side of [-1, 1] as const) {
      const eye = new Container();
      eye.position.set(side * head.rx * 0.36, -head.ry * 0.08);
      eye.scale.x = -side;
      this.headGroup.addChild(eye);
      this.eyes.push(eye);
    }
    this.mouth = new Container();
    this.mouth.y = head.ry * 0.4;
    this.headGroup.addChild(this.mouth);

    this.pet.addChild(this.headGroup);
    this.shadow.y = body.ry + 10;
    this.pet.hitArea = {
      contains: (x: number, y: number) => x * x + (y + body.ry * 0.5) ** 2 < (body.rx + head.ry * 1.6) ** 2,
    };
  }

  jump(): void {
    if (this.jumpProgress >= 0 || this.mood === 'sono') return;
    this.jumpProgress = 0;
    for (let i = 0; i < 4; i++) {
      const heart = drawHeart();
      heart.position.set((Math.random() - 0.5) * 80, -this.bodyRy - 60);
      this.spawn(heart, (Math.random() - 0.5) * 60, -90 - Math.random() * 60, 1.2);
    }
  }

  update(deltaSeconds: number): void {
    if (!this.appearance) return;
    const expression = expressionFor(this.mood);
    this.time += deltaSeconds * Math.max(expression.energy, 0.5);
    const t = this.time;
    const energy = expression.energy;

    // Respiração
    const breath = Math.sin((t * Math.PI * 2) / 2.6);
    this.bodyGroup.scale.set(1 - 0.015 * breath, 1 + 0.03 * breath);

    // Pulo (toque) e pulinho espontâneo quando feliz
    let lift = 0;
    let squash = 0;
    if (this.jumpProgress >= 0) {
      this.jumpProgress += deltaSeconds / JUMP_DURATION;
      if (this.jumpProgress >= 1) {
        this.jumpProgress = -1;
      } else {
        lift = Math.sin(Math.PI * this.jumpProgress) * JUMP_HEIGHT;
        squash = this.jumpProgress > 0.85 ? (this.jumpProgress - 0.85) * 0.6 : 0;
      }
    } else if (this.mood === 'feliz') {
      const hopPhase = t % 5.5;
      if (hopPhase < 0.35) lift = Math.sin((Math.PI * hopPhase) / 0.35) * 12;
    }
    this.pet.y = -lift;
    this.pet.scale.set(1 + squash, 1 - squash);
    const shadowScale = 1 - Math.min(lift / (JUMP_HEIGHT * 2.2), 0.45);
    this.shadow.scale.set(shadowScale);

    // Cabeça
    const shake = this.mood === 'bravo' && t % 2.4 < 0.4 ? Math.sin(t * 40) * 0.07 : 0;
    const sleepDroop = this.mood === 'sono' ? 0.12 : 0;
    this.headGroup.y = this.headBaseY + 3 * breath + (this.mood === 'sono' ? 8 : 0);
    this.headGroup.rotation = 0.045 * Math.sin(t * 0.9) + shake + sleepDroop;

    // Orelhas, rabo e asas
    const twitch = t % 4.3 < 0.2 ? Math.sin(t * 50) * 0.12 : 0;
    this.ears.forEach((ear, index) => {
      const side = index === 0 ? -1 : 1;
      ear.rotation = side * (0.22 + 0.07 * Math.sin(t * 1.7 + index)) + (index === 1 ? twitch : 0);
    });
    if (this.tail) this.tail.rotation = 0.28 * Math.sin(t * 2.3 * energy);
    this.wings.forEach((wing, index) => {
      const side = index === 0 ? -1 : 1;
      wing.rotation = side * (-0.2 * Math.sin(t * 4.2 * energy) - 0.05);
    });

    this.renderFace(expression.eyes, expression.mouth, t);
    this.updateEffects(deltaSeconds);
  }

  private renderFace(eyes: EyeState, mouth: MouthState, t: number): void {
    const appearance = this.appearance;
    if (!appearance) return;
    const blinking = (eyes === 'aberto' || eyes === 'bravo') && isBlinking(t);
    const eyeState: EyeState = blinking ? 'fechado' : eyes;
    const eyeKey = `${appearance.parts.eyes}|${eyeState}`;
    if (eyeKey !== this.eyeKey) {
      this.eyeKey = eyeKey;
      for (const eye of this.eyes) {
        for (const child of eye.removeChildren()) child.destroy();
        eye.addChild(drawEye(appearance.parts.eyes, eyeState, appearance.bodyColor));
      }
    }
    const mouthKey = `${appearance.parts.mouth}|${mouth}`;
    if (mouthKey !== this.mouthKey) {
      this.mouthKey = mouthKey;
      for (const child of this.mouth.removeChildren()) child.destroy();
      this.mouth.addChild(drawMouth(appearance.parts.mouth, mouth));
    }
  }

  private spawn(view: Container, vx: number, vy: number, life: number): void {
    this.effects.addChild(view);
    this.floating.push({ view, vx, vy, life, maxLife: life });
  }

  private updateEffects(deltaSeconds: number): void {
    if (this.mood === 'sono') {
      this.nextZ -= deltaSeconds;
      if (this.nextZ <= 0) {
        this.nextZ = 1.1;
        const z = new Text({
          text: 'z',
          style: { fontFamily: 'Fredoka, Nunito, sans-serif', fontSize: 34, fontWeight: '700', fill: INK },
        });
        z.anchor.set(0.5);
        z.position.set(60, this.headBaseY - 60);
        this.spawn(z, 22, -38, 2.2);
      }
    }
    for (let i = this.floating.length - 1; i >= 0; i--) {
      const item = this.floating[i]!;
      item.life -= deltaSeconds;
      item.view.x += item.vx * deltaSeconds;
      item.view.y += item.vy * deltaSeconds;
      const progress = 1 - item.life / item.maxLife;
      item.view.alpha = Math.max(0, 1 - progress * progress);
      item.view.scale.set(0.8 + progress * 0.5);
      if (item.life <= 0) {
        item.view.destroy();
        this.floating.splice(i, 1);
      }
    }
  }
}
