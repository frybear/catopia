// How a cat looks: coat color, pattern and size. Saved with each cat.

export type CoatId = 'orange' | 'cream' | 'gray' | 'brown' | 'black' | 'white';
export type Pattern = 'tabby' | 'solid';
/** 'derp' is a rare face: googly eyes, a blep and a floppy ear. */
export type Face = 'cute' | 'derp';

export interface CatLook {
  coat: CoatId;
  pattern: Pattern;
  face: Face;
  /** 1 = the drawing's normal size. */
  size: number;
}

export interface Coat {
  label: string;
  fur: string;
  /** Legs on the far side of the walking cat. */
  shade: string;
  belly: string;
  innerEar: string;
  blush: string;
  /** Stripe color for tabbies, or null if this coat is always solid. */
  stripes: string | null;
  eyes: string;
  /** The whites of the derpy face's googly eyes. */
  eyeWhites: string;
}

const INK = '#2b2b2b';

export const COATS: Record<CoatId, Coat> = {
  orange: { label: 'Orange', fur: '#ffd9a8', shade: '#eebf86', belly: '#fff3e0', innerEar: '#ffb3c1', blush: '#ffadbb', stripes: INK, eyes: INK, eyeWhites: '#ffffff' },
  cream: { label: 'Cream', fur: '#fff0d4', shade: '#eadbb9', belly: '#fffaf0', innerEar: '#ffc4cf', blush: '#ffb8c4', stripes: '#c9a46c', eyes: INK, eyeWhites: '#ffffff' },
  gray: { label: 'Gray', fur: '#c9ccd6', shade: '#aeb2bf', belly: '#eceef3', innerEar: '#f2b6c3', blush: '#f5a9b8', stripes: '#5d6170', eyes: INK, eyeWhites: '#ffffff' },
  brown: { label: 'Brown', fur: '#c8956a', shade: '#ae7c53', belly: '#ecd3b8', innerEar: '#f0a8b4', blush: '#f29aa8', stripes: '#6e4628', eyes: INK, eyeWhites: '#ffffff' },
  black: { label: 'Black', fur: '#55505c', shade: '#423e48', belly: '#6d6875', innerEar: '#c98fa0', blush: '#d98a9c', stripes: null, eyes: '#f2c94c', eyeWhites: '#f7d56b' },
  white: { label: 'White', fur: '#ffffff', shade: '#e8e4de', belly: '#fff6ec', innerEar: '#ffbfcb', blush: '#ffb0bf', stripes: null, eyes: INK, eyeWhites: '#ffffff' },
};

export const DEFAULT_LOOK: CatLook = { coat: 'orange', pattern: 'tabby', face: 'cute', size: 1 };

/** Chance that a new cat has the derpy face. */
export const DERP_CHANCE = 1 / 15;

export const MIN_SIZE = 0.85;
export const MAX_SIZE = 1.15;

export function randomLook(rng: () => number = Math.random): CatLook {
  const ids = Object.keys(COATS) as CoatId[];
  const coat = ids[Math.floor(rng() * ids.length)];
  const pattern: Pattern = COATS[coat].stripes && rng() < 0.65 ? 'tabby' : 'solid';
  const face: Face = rng() < DERP_CHANCE ? 'derp' : 'cute';
  const size = Math.round((MIN_SIZE + rng() * (MAX_SIZE - MIN_SIZE)) * 100) / 100;
  return { coat, pattern, face, size };
}

/** Reads a look from untrusted data. Cats saved before looks existed become orange tabbies. */
export function parseLook(raw: unknown): CatLook {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const coat = typeof obj.coat === 'string' && obj.coat in COATS ? (obj.coat as CoatId) : DEFAULT_LOOK.coat;
  const pattern: Pattern = obj.pattern === 'solid' || !COATS[coat].stripes ? 'solid' : 'tabby';
  const size = Number(obj.size);
  return {
    coat,
    pattern,
    face: obj.face === 'derp' ? 'derp' : 'cute',
    size: Number.isFinite(size) ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, size)) : DEFAULT_LOOK.size,
  };
}

export function describeLook(look: CatLook): string {
  const coat = COATS[look.coat].label.toLowerCase();
  const text = look.pattern === 'tabby' ? `${coat} tabby` : coat;
  return look.face === 'derp' ? `derpy ${text}` : text;
}
