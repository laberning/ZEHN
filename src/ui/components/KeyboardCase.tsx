// Gehäuse der Bildschirmtastatur: ein SVG hinter den Tasten. Der Umriss kommt aus `caseOf`; dieselben Flächen liegen mehrfach übereinander, jede
// etwas kleiner (Schatten, Leuchtkante, dunkle Fuge, Metall), so braucht es keine Vereinigung der Flächen. Das SVG deckt die Tasten ab und ragt
// darüber hinaus; die normale Form streckt sich mit dem Bild (`preserveAspectRatio="none"`), Linienbreiten bleiben dabei gleich.
// Maße und Farben der Schichten stehen in `keyboard.css`; `--kb-power` (0 bis 1) hellt die Leuchtkante auf. Mit `lamps` hat das Gehäuse Krümels drei
// Lampen; geht eine an, läuft einmal ein Licht über die Kante.

import { Fragment, useId, useMemo, useState } from 'react';
import type { KeyboardLayout } from '../../domain/keyboard.ts';
import { CASE_MARGIN, caseOf, type CaseShape } from './keyCase.ts';

/** Von unten nach oben; jede Schicht ist derselbe Umriss */
const LAYERS = ['aura', 'shadow', 'foot', 'edge', 'rim', 'groove', 'body'] as const;
/** `--kb-power` je Zahl der leuchtenden Lampen */
const POWER = [0, 0.3, 0.6, 1];
/** Breite des laufenden Lichts in Tastengrößen */
const RUN_WIDTH = 4.4;

/** Zählt, wie oft eine Lampe angegangen ist, seit das Bild steht (ein Bild, das schon mit Lampen erscheint, zählt nicht) */
function useLampRises(lamps: number | undefined): number {
  const [seen, setSeen] = useState({ lamps, rises: 0 });
  if (seen.lamps !== lamps) setSeen({ lamps, rises: seen.rises + (lamps !== undefined && seen.lamps !== undefined && lamps > seen.lamps ? 1 : 0) });
  return seen.rises;
}

/** Eine runde Lampe: wie die Schrauben aus Strichen der Länge null, so bleibt sie im gestreckten Bild rund (Maße in `keyboard.css`) */
function Lamp({ x, y, on }: { x: number; y: number; on: boolean }) {
  const dot = (cls: string, dx = 0, dy = 0) => <path className={cls} d={`M${x + dx} ${y + dy}h0`} vectorEffect="non-scaling-stroke" />;
  return (
    <g className={`kb-lamp${on ? ' on' : ''}`}>
      {dot('kb-lamp-halo')}
      {dot('kb-lamp-socket')}
      {dot('kb-lamp-led')}
      {dot('kb-lamp-shine', -0.027, -0.032)}
    </g>
  );
}

function Shape({ shape }: { shape: CaseShape }) {
  if (shape.kind === 'polygon') return <polygon points={shape.points.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />;
  const { x, y, w, h, r, rot } = shape;
  return <rect x={x} y={y} width={w} height={h} rx={r} transform={rot ? `rotate(${rot} ${x + w / 2} ${y + h / 2})` : undefined} vectorEffect="non-scaling-stroke" />;
}

export function KeyboardCase({ layout, lamps }: { layout: KeyboardLayout; lamps?: number }) {
  const { cols, rows, shapes, screws, lamps: places } = useMemo(() => caseOf(layout), [layout]);
  // mehrere Tastaturen auf einer Seite (Chat): jede braucht eigene IDs
  const id = useId();
  const [metal, rim, outline] = [`${id}metal`, `${id}rim`, `${id}outline`];
  const [light, ring] = [`${id}light`, `${id}ring`];
  const rises = useLampRises(lamps);
  const fill: Partial<Record<(typeof LAYERS)[number], string>> = { aura: `url(#${rim})`, rim: `url(#${rim})`, body: `url(#${metal})` };
  return (
    <svg className="kb-case" style={{ '--kb-power': POWER[lamps ?? 0] } as React.CSSProperties} viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={metal} gradientUnits="userSpaceOnUse" x1="0" y1={-CASE_MARGIN} x2="0" y2={rows + CASE_MARGIN}>
          <stop className="kb-metal-top" />
          <stop offset="0.16" className="kb-metal-mid" />
          <stop offset="1" className="kb-metal-low" />
        </linearGradient>
        <linearGradient id={rim} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={cols} y2="0">
          <stop className="kb-rim-end" />
          <stop offset="0.5" className="kb-rim-mid" />
          <stop offset="1" className="kb-rim-end" />
        </linearGradient>
        <linearGradient id={light}>
          <stop className="kb-light-end" />
          <stop offset="0.5" className="kb-light-mid" />
          <stop offset="1" className="kb-light-end" />
        </linearGradient>
        <g id={outline}>
          {shapes.map((s, i) => (
            <Shape key={i} shape={s} />
          ))}
        </g>
        {/* nur die Leuchtkante (und was darüber liegt, verdeckt den Rest): Maske für das laufende Licht */}
        {lamps !== undefined && (
          <mask id={ring} maskUnits="userSpaceOnUse" x={-1} y={-1} width={cols + 2} height={rows + 2}>
            <use href={`#${outline}`} className="kb-case-ring" />
          </mask>
        )}
      </defs>
      {LAYERS.filter((layer) => layer !== 'aura' || lamps !== undefined).map((layer) => (
        <Fragment key={layer}>
          <use href={`#${outline}`} className={`kb-case-${layer}`} {...(fill[layer] && { fill: fill[layer], stroke: fill[layer] })} />
          {layer === 'rim' && lamps !== undefined && rises > 0 && (
            <g mask={`url(#${ring})`}>
              <rect key={rises} className="kb-case-run" x={-1 - RUN_WIDTH} y={-1} width={RUN_WIDTH} height={rows + 2} fill={`url(#${light})`} />
            </g>
          )}
        </Fragment>
      ))}
      {screws.map(([x, y]) => (
        // ein Strich der Länge null mit runden Enden bleibt auch im gestreckten Bild rund
        <g key={`${x}-${y}`} className="kb-case-screw">
          <path d={`M${x} ${y}h0`} vectorEffect="non-scaling-stroke" />
          <path d={`M${x} ${y}h0`} vectorEffect="non-scaling-stroke" />
          {/* der Schlitz */}
          <path d={`M${x - 0.04} ${y + 0.04}l0.08 -0.08`} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {lamps !== undefined && places.map(([x, y], i) => <Lamp key={x} x={x} y={y} on={i < lamps} />)}
    </svg>
  );
}
