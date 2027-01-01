import { describe, expect, it } from 'vitest';
import { BADGES } from '../../content/badges.ts';
import { MEDALS } from '../../domain/arcade/levels.ts';
import { BADGE_PICTURES, HIDDEN_BADGE_PICTURE, MEDAL_PICTURES } from './badgePictures.ts';

describe('Pixelbilder der Belohnungen', () => {
  it('jedes Abzeichen hat ein Bild, und kein Bild ist übrig', () => {
    expect(Object.keys(BADGE_PICTURES).sort()).toEqual(BADGES.map((b) => b.id).sort());
  });

  it('jedes Bild ist ein eigenes, auch die verdeckte Münze und die Medaillen', () => {
    const pictures = [...Object.values(BADGE_PICTURES), HIDDEN_BADGE_PICTURE, ...MEDALS.map((m) => MEDAL_PICTURES[m])];
    expect(new Set(pictures.map((px) => JSON.stringify(px))).size).toBe(pictures.length);
  });
});
