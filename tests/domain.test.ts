import { describe, expect, it } from 'vitest';
import { CATALOG, CATEGORIES, NONE, isValidPartId } from '../src/domain/catalog';
import {
  DEFAULT_NAME,
  NAME_MAX_LENGTH,
  defaultAppearance,
  deserialize,
  normalizeName,
  randomAppearance,
  serialize,
  withPart,
  type CustomPart,
} from '../src/domain/appearance';
import { expressionFor, isBlinking, MOODS } from '../src/domain/mood';

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('catálogo', () => {
  it('toda categoria tem pelo menos 3 opções', () => {
    for (const category of CATEGORIES) {
      expect(CATALOG[category].options.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('categoria obrigatória não aceita ficar sem parte', () => {
    expect(isValidPartId('body', NONE, new Set())).toBe(false);
    expect(isValidPartId('tail', NONE, new Set())).toBe(true);
  });

  it('parte desenhada só vale em categoria desenhável e se existir', () => {
    const ids = new Set(['custom:abc']);
    expect(isValidPartId('ears', 'custom:abc', ids)).toBe(true);
    expect(isValidPartId('ears', 'custom:xyz', ids)).toBe(false);
    expect(isValidPartId('body', 'custom:abc', ids)).toBe(false);
  });
});

describe('aparência', () => {
  it('nome é limpo, limitado e nunca vazio', () => {
    expect(normalizeName('   Pipoca   ')).toBe('Pipoca');
    expect(normalizeName('   ')).toBe(DEFAULT_NAME);
    expect(normalizeName('x'.repeat(50))).toHaveLength(NAME_MAX_LENGTH);
  });

  it('troca de parte inválida é recusada', () => {
    expect(() => withPart(defaultAppearance(), 'head', 'nao-existe', new Set())).toThrow();
  });

  it('sorteio sempre gera aparência válida', () => {
    const random = seeded(42);
    for (let i = 0; i < 200; i++) {
      const appearance = randomAppearance(defaultAppearance(), random);
      for (const category of CATEGORIES) {
        expect(isValidPartId(category, appearance.parts[category], new Set())).toBe(true);
      }
    }
  });

  it('salvar e carregar preserva a aparência e as partes desenhadas', () => {
    const custom: CustomPart = { id: 'custom:1', category: 'ears', imageDataUrl: 'data:image/png;base64,AAA' };
    const appearance = withPart(defaultAppearance(), 'ears', 'custom:1', new Set(['custom:1']));
    const loaded = deserialize(serialize(appearance, [custom]));
    expect(loaded.appearance).toEqual(appearance);
    expect(loaded.customParts).toEqual([custom]);
  });

  it('save corrompido ou de versão desconhecida volta ao padrão sem quebrar', () => {
    expect(deserialize('{isso não é json').appearance).toEqual(defaultAppearance());
    expect(deserialize(JSON.stringify({ version: 99 })).appearance).toEqual(defaultAppearance());
    expect(deserialize(null).customParts).toEqual([]);
  });

  it('parte desenhada que sumiu do save não quebra a aparência', () => {
    const appearance = withPart(defaultAppearance(), 'ears', 'custom:1', new Set(['custom:1']));
    const loaded = deserialize(serialize(appearance, []));
    expect(loaded.appearance.parts.ears).toBe(defaultAppearance().parts.ears);
  });
});

describe('humor', () => {
  it('todo humor tem expressão', () => {
    for (const mood of MOODS) {
      expect(expressionFor(mood).energy).toBeGreaterThan(0);
    }
  });

  it('dormindo fica de olho fechado', () => {
    expect(expressionFor('sono').eyes).toBe('fechado');
  });

  it('pisca de vez em quando, não o tempo todo', () => {
    let closed = 0;
    const samples = 3700;
    for (let i = 0; i < samples; i++) if (isBlinking(i / 100)) closed++;
    const ratio = closed / samples;
    expect(ratio).toBeGreaterThan(0.02);
    expect(ratio).toBeLessThan(0.1);
  });
});
