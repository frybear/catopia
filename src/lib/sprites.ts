import idleSvg from '../assets/cat/cat-idle.svg?raw';
import walkSvg from '../assets/cat/cat-walk.svg?raw';
import sleepSvg from '../assets/cat/cat-sleep.svg?raw';
import type { Activity } from './cat';
import { COATS, type CatLook } from './look';

// The sprites are drawn as an orange tabby. Other looks are made by swapping
// those colors in the SVG text, so the art only has to be drawn once.
const BASE = {
  fur: '#ffd9a8',
  shade: '#eebf86',
  belly: '#fff3e0',
  innerEar: '#ffb3c1',
  blush: '#ffadbb',
} as const;

const SOURCES: Record<Activity, string> = { idle: idleSvg, walk: walkSvg, sleep: sleepSvg };

export function recolor(svg: string, look: CatLook): string {
  const coat = COATS[look.coat];
  let out = svg;
  for (const key of Object.keys(BASE) as (keyof typeof BASE)[]) {
    out = out.replaceAll(BASE[key], coat[key]);
  }
  const rules: string[] = [];
  if (look.pattern === 'solid' || !coat.stripes) rules.push('.stripes { display: none; }');
  else rules.push(`.stripes { stroke: ${coat.stripes}; }`);
  rules.push(`.eye { fill: ${coat.eyes}; }`);
  return out.replace('</style>', `${rules.join('\n')}\n</style>`);
}

const cache = new Map<string, string>();

/** A URL for the cat's drawing for one activity, cached per look. */
export function spriteUrl(activity: Activity, look: CatLook): string {
  const key = `${activity}:${look.coat}:${look.pattern}`;
  let url = cache.get(key);
  if (!url) {
    url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(recolor(SOURCES[activity], look));
    cache.set(key, url);
  }
  return url;
}
