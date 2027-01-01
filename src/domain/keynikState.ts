// Was jede Taste der Keynik-Tastatur gerade schreibt oder tut, nach dem Zustand, den die Tastatur meldet (ADR-0010).
// Was eine Taste auf einer Ebene zeigt, sagt `faceOn` (`keynikLabels.ts`); hier kommt dazu, welche Ebenen nach der Meldung gelten und
// ob eine Ebenentaste an oder eingerastet ist.

import type { BuiltPlace } from './keynikBoard.ts';
import { faceOn, type LayerFace } from './keynikLabels.ts';
import type { Finger } from './keyboard.ts';
import { layerActive, layerLocked, type KeyboardState } from './keyboardState.ts';
import { layerStack, type KeynikData } from './keynikData.ts';

/** Was eine Taste gerade zeigt (`LayerFace`), mit ihrem Finger und dem Stand ihrer Ebene */
export interface PlaceLabel {
  kind: LayerFace['kind'];
  text: string;
  /** Eine Ebenentaste, deren Ebene gerade aktiv ist */
  active: boolean;
  /** Eine Ebenentaste, deren Ebene eingerastet ist (nicht nur gehalten); gilt nur zusammen mit `active` */
  locked?: true;
  /** Eine Ebenentaste, die ihre Ebene einrastet (`action: "lock"`): Das Bild zeigt ein kleines offenes Schloss, eingerastet das geschlossene */
  lockKey?: true;
  /** Die Taste zeigt, was auf einer anderen als der Grundebene liegt (nicht, was durchlässig von unten kommt) */
  onLayer?: true;
  finger: Finger;
}

/** Die Beschriftung aller Plätze (Schlüssel: Code des Platzes). `shift`: Shift wird gehalten oder wartet als gemerkter Umschalter. */
export function stateLabels(keynik: KeynikData, places: readonly BuiltPlace[], state: KeyboardState, shift: boolean): ReadonlyMap<string, PlaceLabel> {
  const stack = layerStack(keynik, (l) => layerActive(state, l.number));
  const active = new Set(stack.map((l) => l.id));
  const locked = new Set(keynik.layers.filter((l) => l.id !== keynik.base && layerLocked(state, l.number)).map((l) => l.id));
  // Durch zweimal Tippen eingerastet (`double_tap_lock`), meldet eine Ebene mit `when` nur sich selbst. Die Haltetasten der dort genannten Ebenen lösen sie und gelten deshalb als an und eingerastet
  if (keynik.doubleTapLock) {
    for (const id of keynik.layers.filter((l) => locked.has(l.id)).flatMap((l) => l.when)) {
      active.add(id);
      locked.add(id);
    }
  }
  const out = new Map<string, PlaceLabel>();
  for (const { index, code, finger } of places) {
    const { face, layer } = faceOn(keynik, stack, index, shift) ?? {};
    const label: PlaceLabel = { kind: face?.kind ?? 'off', text: face?.text ?? '', active: false, finger };
    if (layer && layer.id !== keynik.base) label.onLayer = true;
    if (face?.layerKey) {
      label.active = active.has(face.layerKey.layer);
      if (label.active && locked.has(face.layerKey.layer)) label.locked = true;
      if (face.layerKey.action === 'lock') label.lockKey = true;
    }
    out.set(code, label);
  }
  return out;
}
