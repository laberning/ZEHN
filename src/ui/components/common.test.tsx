import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BADGES } from '../../content/badges.ts';
import { findBadge } from '../../domain/badges.ts';
import { BADGE_PICTURES, HIDDEN_BADGE_PICTURE, STAR_PICTURES } from '../pictures/badgePictures.ts';
import { pixelImageUrl } from '../pixel/pixelImage.ts';
import { BadgePlate, Stars } from './common.tsx';

const pictureOf = (root: Element) => root.querySelector('image')?.getAttribute('href');
const coin = (px: Parameters<typeof pixelImageUrl>[0]) => pixelImageUrl(px, 20, 20);
const open = findBadge(BADGES, 'tastsinn')!;
const secret = findBadge(BADGES, 'null-fehler')!;

describe('BadgePlate', () => {
  it('verdient: die eigene Münze', () => {
    const { container } = render(<BadgePlate badge={open} earned />);
    expect(container.firstElementChild).toHaveClass('earned');
    expect(pictureOf(container)).toBe(coin(BADGE_PICTURES.tastsinn!));
  });

  it('noch fehlend: die eigene Münze, ausgegraut', () => {
    const { container } = render(<BadgePlate badge={open} earned={false} />);
    expect(container.firstElementChild).toHaveClass('locked');
    expect(pictureOf(container)).toBe(coin(BADGE_PICTURES.tastsinn!));
  });

  it('geheim und noch fehlend: die graue Münze mit Fragezeichen; verdient ihre eigene', () => {
    const { container, rerender } = render(<BadgePlate badge={secret} earned={false} />);
    expect(pictureOf(container)).toBe(coin(HIDDEN_BADGE_PICTURE));
    rerender(<BadgePlate badge={secret} earned />);
    expect(pictureOf(container)).toBe(coin(BADGE_PICTURES['null-fehler']!));
  });
});

describe('Stars', () => {
  const star = (state: 'on' | 'off') => pixelImageUrl(STAR_PICTURES[state], 16, 16);

  it.each([
    { small: false, width: '48' },
    { small: true, width: '16' },
  ])('sagt die Zahl an und zeigt Pixelsterne in $width px', ({ small, width }) => {
    render(<Stars n={2} small={small} />);
    const row = screen.getByRole('img', { name: '2 von 3 Sternen' });
    const svgs = [...row.querySelectorAll('svg')];
    expect(svgs.map((s) => s.getAttribute('width'))).toEqual([width, width, width]);
    expect(svgs.map(pictureOf)).toEqual([star('on'), star('on'), star('off')]);
  });
});
