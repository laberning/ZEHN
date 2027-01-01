// Eine Taste der Bildschirmtastatur zeichnen. Was sie zeigt und welche Farbe sie hat, sagt `keyFace`; hier werden daraus Klassen und Elemente.
// Eigene Komponente, damit eine andere Tastaturform sie mitnutzen kann; die Reihen und das Aussehen der Form liegen im Aufrufer.

import { Fragment } from 'react';
import { PLUS_BREAK } from '../../domain/keynikLabels.ts';
import type { Seal } from '../../domain/mastery.ts';
import { heatColor } from './heat.ts';
import { keyFace, type FaceView, type Tone } from './keyFace.ts';
import { FINGER_COLORS, widthOf, type Cell } from './keyCells.ts';

/**
 * Das Zeichen „eingerastet“ auf der Ebenentaste (nicht nur Farbe): ein kleines Schloss aus Bügel und Körper, das über dem Namen steht. `open`: dasselbe Zeichen
 * mit offenem Bügel und schwächer, auf einer Taste, die ihre Ebene einrastet (`action: "lock"`), solange sie nicht eingerastet ist; sie trägt dasselbe Wort
 * wie die Haltetaste der Ebene, das Schloss unterscheidet sie
 */
function LockMark({ open = false }: { open?: boolean }) {
  return (
    <svg className={open ? 'kb-lock weak' : 'kb-lock'} viewBox="0 0 10 12" role="img" aria-label={open ? 'rastet ein' : 'eingerastet'} focusable="false">
      <path d={open ? 'M2.5 5.2V3.6a2.5 2.5 0 0 1 5 0' : 'M2.5 5.2V3.6a2.5 2.5 0 0 1 5 0v1.6'} fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="0.8" y="5.2" width="8.4" height="6.2" rx="1.2" fill="currentColor" />
    </svg>
  );
}

/** Ein Tastenname mit Umbruchvorschlag nach jedem „+“ („Alt+<wbr>Enter“; der Text bleibt derselbe, `PLUS_BREAK` sagt, warum) */
function Name({ text }: { text: string }) {
  const parts = text.split(PLUS_BREAK);
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/** Ring aus drei Teilen und Haken, wenn das Siegel gesichert ist */
const ringClasses = (seal: Seal): string[] => ['ringed', ...[seal.training, seal.precision, seal.tempo].flatMap((latch, i) => (latch.open ? [`ring-${i + 1}`] : []))];

const toneClass = (tone: Tone): string => (typeof tone === 'object' ? 'heat' : tone === 'deco-learned' ? 'deco learned' : tone);

interface Props extends FaceView {
  cell: Cell;
  /** Hervorgehoben (nächste Taste) */
  target: boolean;
  /** Gerade gedrückt (echte Tastatur) */
  down: boolean;
  /** Treffer oder Fehler dieser Taste vom letzten Anschlag; sonst `null` */
  hit: boolean | null;
  /** Freier Platz statt Reihe (Tastaturen mit freier Form): Lage und Größe in Prozent des Bildes */
  box?: React.CSSProperties;
}

export function KeyCap({ cell: c, target, down, hit, box, ...view }: Props) {
  const face = keyFace(c, view);
  // `--w`: Breite in Tasten, daraus rechnet `keyboard.css` den Platz in der Reihe (`flex-basis`)
  const style: React.CSSProperties & Record<string, string | number> = box ? { ...box } : { flexGrow: widthOf(c), '--w': widthOf(c) };
  if (face.finger) style['--finger'] = FINGER_COLORS[face.finger];
  if (typeof face.tone === 'object') style.background = heatColor(face.tone.heat);
  const cls = [
    'kb-key',
    toneClass(face.tone),
    face.bump && 'bump',
    face.kind === 'name' && box && 'kb-name', // Namen auf einer freien Form: kleine Schrift, die umbrechen darf
    face.active && 'live-on',
    ...(face.seal ? ringClasses(face.seal) : []),
    target && 'target',
    down && 'down',
  ].filter(Boolean);
  const text = face.kind === 'name' ? <Name text={face.main} /> : face.main;
  let label: React.ReactNode = (
    <>
      {face.shift !== undefined && <span className="kb-shift">{face.shift}</span>}
      {face.shift !== undefined ? <span>{text}</span> : text}
      {face.altGr !== undefined && <span className="kb-altgr">{face.altGr}</span>}
    </>
  );
  if (face.hold) label = (<><span>{label}</span><span className="kb-hold">halten</span></>);
  return (
    <div className={`${cls.join(' ')} ${hit === null ? '' : hit ? 'hit' : 'miss'}`} style={style}>
      {face.lock && <LockMark open={face.lock === 'open'} />}
      {label}
      {face.seal?.secured && <span className="kb-check">✓</span>}
      {/* Treffer oder Fehler: ein eigenes Element, der Siegel-Ring belegt `::before` */}
      {hit !== null && <span className="kb-flash" />}
    </div>
  );
}
