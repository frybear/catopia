import { describe, expect, it } from 'vitest';
import idleSvg from '../assets/cat/cat-idle.svg?raw';
import { COATS, randomLook } from './look';
import { recolor } from './sprites';

describe('sprite recoloring', () => {
  it('replaces every base color for each coat', () => {
    for (const coat of Object.keys(COATS) as (keyof typeof COATS)[]) {
      const svg = recolor(idleSvg, { coat, pattern: 'solid', size: 1 });
      if (coat !== 'orange') expect(svg).not.toContain('#ffd9a8');
      expect(svg).toContain(COATS[coat].fur);
      expect(svg).toContain('.stripes { display: none; }');
    }
  });

  it('keeps stripes for tabbies', () => {
    const svg = recolor(idleSvg, { coat: 'gray', pattern: 'tabby', size: 1 });
    expect(svg).toContain(`.stripes { stroke: ${COATS.gray.stripes}; }`);
  });

  it('never makes a striped coat out of a solid-only one', () => {
    for (let i = 0; i < 500; i++) {
      const look = randomLook();
      if (!COATS[look.coat].stripes) expect(look.pattern).toBe('solid');
    }
  });
});
