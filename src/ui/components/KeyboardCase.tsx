// Gehäuse der Bildschirmtastatur: ein SVG hinter den Tasten. Der Umriss kommt aus `caseOf`; dieselben Flächen liegen mehrfach übereinander, jede
// etwas kleiner (Schatten, Leuchtkante, dunkle Fuge, Metall), so braucht es keine Vereinigung der Flächen. Das SVG deckt die Tasten ab und ragt
// darüber hinaus; die normale Form streckt sich mit dem Bild (`preserveAspectRatio="none"`), Linienbreiten bleiben dabei gleich.
// Maße und Farben der Schichten stehen in `keyboard.css`; `--kb-power` (0 bis 1) hellt die Leuchtkante auf.

import { useId, useMemo } from 'react';
import type { KeyboardLayout } from '../../domain/keyboard.ts';
import { CASE_MARGIN, caseOf, type CaseShape } from './keyCase.ts';

/** Von unten nach oben; jede Schicht ist derselbe Umriss */
const LAYERS = ['shadow', 'foot', 'edge', 'rim', 'groove', 'body'] as const;

function Shape({ shape }: { shape: CaseShape }) {
  if (shape.kind === 'polygon') return <polygon points={shape.points.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />;
  const { x, y, w, h, r, rot } = shape;
  return <rect x={x} y={y} width={w} height={h} rx={r} transform={rot ? `rotate(${rot} ${x + w / 2} ${y + h / 2})` : undefined} vectorEffect="non-scaling-stroke" />;
}

export function KeyboardCase({ layout }: { layout: KeyboardLayout }) {
  const { cols, rows, shapes, screws } = useMemo(() => caseOf(layout), [layout]);
  // mehrere Tastaturen auf einer Seite (Chat): jede braucht eigene IDs
  const id = useId();
  const [metal, rim, outline] = [`${id}metal`, `${id}rim`, `${id}outline`];
  const fill: Partial<Record<(typeof LAYERS)[number], string>> = { rim: `url(#${rim})`, body: `url(#${metal})` };
  return (
    <svg className="kb-case" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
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
        <g id={outline}>
          {shapes.map((s, i) => (
            <Shape key={i} shape={s} />
          ))}
        </g>
      </defs>
      {LAYERS.map((layer) => (
        <use key={layer} href={`#${outline}`} className={`kb-case-${layer}`} {...(fill[layer] && { fill: fill[layer], stroke: fill[layer] })} />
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
    </svg>
  );
}
