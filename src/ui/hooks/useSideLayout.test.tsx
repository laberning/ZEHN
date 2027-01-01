// Wann die Tippphase eine Seitenleiste hat: quer und niedrig immer, breit nur mit drei und mehr Siegeln. Die Regel selbst ist `sideLayoutFor`;
// der Hook folgt der Fenstergröße.

import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { stubMedia } from '../../test/media.ts';
import { SIDE_LOW, SIDE_MIN_SEALS, SIDE_WIDE, sideLayoutFor, useSideLayout } from './useSideLayout.ts';

const only = (...queries: string[]) => (q: string) => queries.includes(q);

describe('sideLayoutFor', () => {
  it('quer und niedrig: Seitenleiste, auch ohne Siegel und mit einem oder zwei', () => {
    for (const seals of [0, 1, 2, 3, 4]) expect(sideLayoutFor(seals, only(SIDE_LOW))).toBe(true);
  });

  it('breit: Seitenleiste erst ab drei Siegeln', () => {
    for (const seals of [0, 1, SIDE_MIN_SEALS - 1]) expect(sideLayoutFor(seals, only(SIDE_WIDE))).toBe(false);
    for (const seals of [SIDE_MIN_SEALS, 4]) expect(sideLayoutFor(seals, only(SIDE_WIDE))).toBe(true);
  });

  it('weder niedrig noch breit (schmal, Tablet hochkant): nie', () => {
    for (const seals of [0, 3, 4]) expect(sideLayoutFor(seals, only())).toBe(false);
  });

  it('ohne matchMedia (kein Browser) gilt „nein“', () => {
    expect(sideLayoutFor(4)).toBe(false);
  });
});

function Probe({ seals }: { seals: number }) {
  return <span data-testid="side">{String(useSideLayout(seals))}</span>;
}

describe('useSideLayout', () => {
  it('folgt der Fenstergröße und der Zahl der Siegel', () => {
    const media = stubMedia([SIDE_WIDE]);
    const { getByTestId, rerender } = render(<Probe seals={4} />);
    expect(getByTestId('side')).toHaveTextContent('true');
    rerender(<Probe seals={2} />);
    expect(getByTestId('side')).toHaveTextContent('false');
    rerender(<Probe seals={4} />);
    act(() => media.set([])); // das Fenster wird schmaler
    expect(getByTestId('side')).toHaveTextContent('false');
    act(() => media.set([SIDE_LOW])); // und niedrig
    expect(getByTestId('side')).toHaveTextContent('true');
  });
});
