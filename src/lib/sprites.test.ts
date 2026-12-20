import { describe, expect, it } from 'vitest';
import idleSvg from '../assets/cat/cat-idle.svg?raw';
import { COATS, DERP_CHANCE, randomLook } from './look';
import { recolor } from './sprites';

describe('sprite recoloring', () => {
  it('replaces every base color for each coat', () => {
    for (const coat of Object.keys(COATS) as (keyof typeof COATS)[]) {
      const svg = recolor(idleSvg, { coat, pattern: 'solid', face: 'cute', size: 1 });
      if (coat !== 'orange') expect(svg).not.toContain('#ffd9a8');
      expect(svg).toContain(COATS[coat].fur);
      expect(svg).toContain('.stripes { display: none; }');
    }
  });

  it('keeps stripes for tabbies', () => {
    const svg = recolor(idleSvg, { coat: 'gray', pattern: 'tabby', face: 'cute', size: 1 });
    expect(svg).toContain(`.stripes { stroke: ${COATS.gray.stripes}; }`);
  });

  it('never makes a striped coat out of a solid-only one', () => {
    for (let i = 0; i < 500; i++) {
      const look = randomLook();
      if (!COATS[look.coat].stripes) expect(look.pattern).toBe('solid');
    }
  });

  it('shows the derpy face only for derpy cats', () => {
    const cute = recolor(idleSvg, { coat: 'orange', pattern: 'tabby', face: 'cute', size: 1 });
    const derp = recolor(idleSvg, { coat: 'orange', pattern: 'tabby', face: 'derp', size: 1 });
    expect(cute).toContain('.derp { display: none; }');
    expect(cute).not.toContain('.cute { display: none; }');
    expect(derp).toContain('.cute { display: none; }');
    expect(derp).toContain('.derp { display: inline; }');
  });

  it('makes derpy cats rare', () => {
    let derps = 0;
    const n = 6000;
    for (let i = 0; i < n; i++) if (randomLook().face === 'derp') derps++;
    expect(derps / n).toBeGreaterThan(DERP_CHANCE / 2);
    expect(derps / n).toBeLessThan(DERP_CHANCE * 2);
  });
});
