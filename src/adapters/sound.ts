// Efeitos sonoros sintetizados na hora (Web Audio), sem arquivos de som.

type Note = readonly [frequency: number, duration: number, type?: OscillatorType];

const SOUNDS = {
  feliz: [[660, 0.08], [880, 0.08], [1180, 0.12]],
  comer: [[300, 0.05, 'square'], [220, 0.05, 'square'], [300, 0.05, 'square'], [220, 0.06, 'square']],
  banho: [[900, 0.05, 'sine'], [1200, 0.05, 'sine'], [1500, 0.08, 'sine']],
  nao: [[300, 0.12, 'triangle'], [220, 0.18, 'triangle']],
  moeda: [[988, 0.06], [1319, 0.14]],
  toque: [[740, 0.05]],
  chocar: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.22]],
  ponto: [[880, 0.05]],
} as const satisfies Record<string, readonly Note[]>;

export type SoundName = keyof typeof SOUNDS;

export class Sound {
  private context: AudioContext | null = null;
  enabled = true;

  play(name: SoundName): void {
    if (!this.enabled) return;
    try {
      this.context ??= new AudioContext();
      const ctx = this.context;
      if (ctx.state === 'suspended') void ctx.resume();
      let start = ctx.currentTime;
      for (const [frequency, duration, type] of SOUNDS[name] as readonly Note[]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type ?? 'sine';
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.18, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
        start += duration * 0.9;
      }
    } catch {
      // Áudio indisponível: o jogo segue sem som.
    }
  }
}
