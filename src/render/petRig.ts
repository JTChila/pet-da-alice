// Esqueleto do pet: monta as partes nos pontos de encaixe e anima por código
// (respirar, balançar, piscar, pular). Nenhuma animação depende da arte da parte,
// por isso uma parte desenhada pela Alice anima igual a uma parte do catálogo.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import type { Category } from '../domain/catalog';
import { NONE, isCustomPartId } from '../domain/catalog';
import type { PetAppearance } from '../domain/appearance';
import type { Stage } from '../domain/pet';
import type { AccessorySlot } from '../domain/shop';
import { expressionFor, isBlinking, type EyeState, type Mood, type MouthState } from '../domain/mood';
import {
  BODY_SIZE,
  HEAD_SIZE,
  INK,
  drawBandage,
  drawBody,
  drawBodyOutline,
  drawBubble,
  drawCrack,
  drawEar,
  drawEgg,
  drawEye,
  drawFaceAccessory,
  drawFoot,
  drawHead,
  drawHeadAccessory,
  drawHeart,
  drawHorns,
  drawMouth,
  drawNeckAccessory,
  drawPattern,
  drawPoop,
  drawStink,
  drawSweat,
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

export type Reaction = 'feliz' | 'comer' | 'banho' | 'nao' | 'chocar';

const JUMP_DURATION = 0.55;
const JUMP_HEIGHT = 60;
const STAGE_SCALE: Readonly<Record<Stage, number>> = { ovo: 1, bebe: 0.72, crianca: 0.86, adulto: 1 };

export class PetRig {
  readonly view = new Container();

  private readonly shadow = new Graphics();
  private readonly poopLayer = new Container();
  private readonly egg = new Container();
  private readonly crack = drawCrack();
  private readonly growth = new Container();
  private readonly pet = new Container();
  private readonly overlay = new Container();
  private readonly effects = new Container();

  private bodyGroup = new Container();
  private headGroup = new Container();
  private tail: Container | null = null;
  private wings: Container[] = [];
  private ears: Container[] = [];
  private eyes: Container[] = [];
  private mouth = new Container();
  private stink: Graphics | null = null;
  private sickMarks: Container | null = null;

  private appearance: PetAppearance | null = null;
  private headBaseY = 0;
  private bodyRy = 78;
  private bodyRx = 85;

  private time = 0;
  private mood: Mood = 'feliz';
  private stage: Stage = 'adulto';
  private fled = false;
  private eggProgress = 0;
  private eyeKey = '';
  private mouthKey = '';
  private jumpProgress = -1;
  private chompTimer = 0;
  private shakeTimer = 0;
  private nextZ = 0;
  private readonly floating: Floating[] = [];

  onTap: (() => void) | null = null;

  constructor() {
    this.shadow.ellipse(0, 0, 90, 16).fill({ color: INK, alpha: 0.12 });
    this.growth.addChild(this.pet, this.overlay);
    this.view.addChild(this.shadow, this.poopLayer, this.egg, this.growth, this.effects);
    for (const target of [this.pet, this.egg]) {
      target.eventMode = 'static';
      target.cursor = 'pointer';
      target.on('pointertap', () => this.onTap?.());
    }
  }

  setMood(mood: Mood): void {
    this.mood = mood;
  }

  setStage(stage: Stage, eggProgress = 0): void {
    this.stage = stage;
    this.eggProgress = eggProgress;
    this.egg.visible = stage === 'ovo' && !this.fled;
    this.growth.visible = stage !== 'ovo' && !this.fled;
    this.growth.scale.set(STAGE_SCALE[stage]);
    this.growth.y = (1 - STAGE_SCALE[stage]) * this.bodyRy;
  }

  setFled(fled: boolean): void {
    this.fled = fled;
    this.shadow.visible = !fled;
    this.setStage(this.stage, this.eggProgress);
  }

  setPoops(count: number): void {
    if (this.poopLayer.children.length === count) return;
    for (const child of this.poopLayer.removeChildren()) child.destroy();
    const spots = [
      [-this.bodyRx - 60, 0],
      [this.bodyRx + 60, 4],
      [-this.bodyRx - 110, 8],
      [this.bodyRx + 110, -2],
    ] as const;
    for (let i = 0; i < count; i++) {
      const spot = spots[i];
      if (!spot) break;
      const poop = drawPoop();
      poop.position.set(spot[0], this.bodyRy + 6 + spot[1]);
      this.poopLayer.addChild(poop);
    }
  }

  react(kind: Reaction): void {
    switch (kind) {
      case 'feliz':
      case 'chocar':
        this.jump(true);
        break;
      case 'comer':
        this.chompTimer = 1.1;
        break;
      case 'banho':
        for (let i = 0; i < 10; i++) {
          const bubble = drawBubble();
          bubble.position.set((Math.random() - 0.5) * 180, this.bodyRy - Math.random() * 120);
          this.spawn(bubble, (Math.random() - 0.5) * 30, -60 - Math.random() * 60, 1.4 + Math.random());
        }
        break;
      case 'nao':
        this.shakeTimer = 0.5;
        break;
    }
  }

  rebuild(
    appearance: PetAppearance,
    customTextures: ReadonlyMap<string, Texture>,
    equipped: Partial<Readonly<Record<AccessorySlot, string>>> = {},
  ): void {
    this.appearance = appearance;
    for (const child of this.pet.removeChildren()) child.destroy({ children: true });
    for (const child of this.egg.removeChildren()) {
      if (child !== this.crack) child.destroy();
    }
    this.eyeKey = '';
    this.mouthKey = '';

    const { parts, bodyColor, detailColor } = appearance;
    const body = BODY_SIZE[parts.body] ?? BODY_SIZE.redondo!;
    const head = HEAD_SIZE[parts.head] ?? HEAD_SIZE.redonda!;
    this.bodyRy = body.ry;
    this.bodyRx = body.rx;

    const eggArt = drawEgg(detailColor);
    eggArt.y = body.ry - 70;
    this.crack.y = body.ry - 70;
    this.egg.addChild(eggArt, this.crack);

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
    const eyeGap = head.rx * 0.36;
    for (const side of [-1, 1] as const) {
      const eye = new Container();
      eye.position.set(side * eyeGap, -head.ry * 0.08);
      eye.scale.x = -side;
      this.headGroup.addChild(eye);
      this.eyes.push(eye);
    }
    this.mouth = new Container();
    this.mouth.y = head.ry * 0.4;
    this.headGroup.addChild(this.mouth);

    // Acessórios comprados na loja.
    if (equipped.pescoco) {
      const neck = drawNeckAccessory(equipped.pescoco);
      neck.y = -body.ry + 6;
      this.pet.addChild(neck);
    }
    if (equipped.rosto) {
      const face = drawFaceAccessory(equipped.rosto, eyeGap);
      face.y = -head.ry * 0.08;
      this.headGroup.addChild(face);
    }
    if (equipped.cabeca) {
      const hat = drawHeadAccessory(equipped.cabeca);
      hat.y += -head.ry * 0.82;
      this.headGroup.addChild(hat);
    }

    this.sickMarks = new Container();
    const bandage = drawBandage();
    bandage.position.set(-head.rx * 0.45, -head.ry * 0.55);
    bandage.rotation = -0.5;
    const sweat = drawSweat();
    sweat.position.set(head.rx * 0.75, -head.ry * 0.35);
    this.sickMarks.addChild(bandage, sweat);
    this.headGroup.addChild(this.sickMarks);

    this.pet.addChild(this.headGroup);

    this.stink = drawStink();
    this.stink.position.set(body.rx * 0.55, -body.ry * 0.2);
    this.pet.addChild(this.stink);

    this.shadow.y = body.ry + 10;
    this.pet.hitArea = {
      contains: (x: number, y: number) => x * x + (y + body.ry * 0.5) ** 2 < (body.rx + head.ry * 1.6) ** 2,
    };
    this.egg.hitArea = { contains: (x: number, y: number) => x * x + (y - (body.ry - 70)) ** 2 < 100 ** 2 };
    this.setPoops(this.poopLayer.children.length);
    this.setStage(this.stage, this.eggProgress);
  }

  private jump(hearts: boolean): void {
    if (this.jumpProgress >= 0) return;
    this.jumpProgress = 0;
    if (!hearts) return;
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

    if (this.stage === 'ovo') {
      // Ovo balança mais forte perto de chocar e ganha uma rachadura.
      const intensity = 0.04 + this.eggProgress * 0.18;
      const wobble = Math.sin(t * (4 + this.eggProgress * 10)) * intensity * (t % 2 < 1 ? 1 : 0.3);
      this.egg.rotation = wobble;
      this.crack.visible = this.eggProgress > 0.5;
      this.updateEffects(deltaSeconds);
      return;
    }

    // Respiração
    const breath = Math.sin((t * Math.PI * 2) / 2.6);
    this.bodyGroup.scale.set(1 - 0.015 * breath, 1 + 0.03 * breath);

    // Pulo e pulinho espontâneo quando feliz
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
    this.shadow.scale.set(1 - Math.min(lift / (JUMP_HEIGHT * 2.2), 0.45));

    // Cabeça
    this.shakeTimer = Math.max(0, this.shakeTimer - deltaSeconds);
    const angryShake = (this.mood === 'bravo' || this.mood === 'manha') && t % 2.4 < 0.4 ? Math.sin(t * 40) * 0.07 : 0;
    const noShake = this.shakeTimer > 0 ? Math.sin(this.shakeTimer * 45) * 0.12 : 0;
    const droop = this.mood === 'sono' || this.mood === 'doente' ? 0.12 : this.mood === 'triste' ? 0.06 : 0;
    this.headGroup.y = this.headBaseY + 3 * breath + (this.mood === 'sono' ? 8 : 0);
    this.headGroup.rotation = 0.045 * Math.sin(t * 0.9) + angryShake + noShake + droop;

    // Orelhas, rabo e asas
    const twitch = t % 4.3 < 0.2 ? Math.sin(t * 50) * 0.12 : 0;
    const earDroop = this.mood === 'triste' || this.mood === 'doente' ? 0.35 : 0;
    this.ears.forEach((ear, index) => {
      const side = index === 0 ? -1 : 1;
      ear.rotation = side * (0.22 + earDroop + 0.07 * Math.sin(t * 1.7 + index)) + (index === 1 ? twitch : 0);
    });
    if (this.tail) this.tail.rotation = 0.28 * Math.sin(t * 2.3 * energy);
    this.wings.forEach((wing, index) => {
      const side = index === 0 ? -1 : 1;
      wing.rotation = side * (-0.2 * Math.sin(t * 4.2 * energy) - 0.05);
    });

    if (this.stink) {
      this.stink.visible = this.mood === 'sujo';
      this.stink.alpha = 0.6 + 0.4 * Math.sin(t * 3);
      this.stink.y = -this.bodyRy * 0.2 - ((t * 20) % 12);
    }
    if (this.sickMarks) this.sickMarks.visible = this.mood === 'doente';

    this.chompTimer = Math.max(0, this.chompTimer - deltaSeconds);
    const chewing = this.chompTimer > 0;
    const mouth: MouthState = chewing ? (Math.floor(this.chompTimer * 8) % 2 === 0 ? 'aberta' : 'neutra') : expression.mouth;
    const eyes: EyeState = chewing ? 'feliz' : expression.eyes;

    this.renderFace(eyes, mouth, t);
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
    if (this.mood === 'sono' && this.stage !== 'ovo' && !this.fled) {
      this.nextZ -= deltaSeconds;
      if (this.nextZ <= 0) {
        this.nextZ = 1.1;
        const z = new Text({
          text: 'z',
          style: { fontFamily: 'system-ui, sans-serif', fontSize: 34, fontWeight: '700', fill: INK },
        });
        z.anchor.set(0.5);
        z.position.set(60, this.headBaseY * this.growth.scale.y - 60);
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
