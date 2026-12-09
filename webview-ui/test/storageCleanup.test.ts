import { describe, expect, it } from 'vitest';

import { forgetGoneKeys } from '../src/storageCleanup.js';

describe('forgetGoneKeys', () => {
  it('drops what the gone screens kept and leaves the rest', () => {
    const data = new Map<string, string>([
      ['oficina.vista', 'grafo'],
      ['oficina.espacios', '[]'],
      ['oficina.tema', 'oscuro'],
      ['oficina.visto', '{}'],
    ]);
    forgetGoneKeys({ removeItem: (k) => void data.delete(k) });
    expect([...data.keys()].sort()).toEqual(['oficina.tema', 'oficina.visto']);
  });

  it('copes with storage that refuses', () => {
    expect(() =>
      forgetGoneKeys({
        removeItem: () => {
          throw new Error('blocked');
        },
      }),
    ).not.toThrow();
  });
});
