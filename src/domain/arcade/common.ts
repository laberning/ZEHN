// Gemeinsame Bausteine der Spielhallen-Spiele.

import { pickOne, type Rng } from '../rng.ts';

/**
 * Gruppen der Zeichen: je Zeichen die Haltetaste seiner Ebene (Grundebene: leer; Umschalt und Alt Gr zählen nicht). Die Oberfläche berechnet
 * sie aus der Tastatur des Agenten (`holdGroups`); die Spielhalle kennt keine Tastatur. Ein fehlendes Zeichen gehört zur leeren Gruppe.
 */
export type HoldGroups = Readonly<Record<string, string>>;

const groupOf = (groups: HoldGroups, c: string): string => groups[c] ?? '';
const makesTriple = (code: string, c: string): boolean => code.length >= 2 && code.at(-1) === c && code.at(-2) === c;

/** Zufälliger Code aus den erlaubten Tasten, ohne dreimal dasselbe Zeichen hintereinander (außer es gibt nur eine Taste). */
export function makeCode(keys: readonly string[], length: number, rng: Rng, groups?: HoldGroups): string {
  if (keys.length === 0) throw new Error('makeCode: keine Tasten');
  // Nur eine Gruppe (die normale Tastatur): der Weg ohne Ebenen, mit denselben Zufallszügen wie ohne `groups`
  if (groups && new Set(keys.map((k) => groupOf(groups, k))).size > 1) return makeBlockCode(keys, length, rng, groups);
  let code = '';
  while (code.length < length) {
    const c = pickOne(keys, rng);
    if (makesTriple(code, c) && keys.length > 1) continue;
    code += c;
  }
  return code;
}

/**
 * Code in Blöcken (mindestens zwei Gruppen unter den Tasten): Das erste Zeichen ist frei, die folgenden haben dieselbe Haltetaste. Ab Länge 3
 * gibt es eine zufällige Wechselstelle: Dort wird wieder aus allen Tasten gezogen, und der Code bleibt in der Gruppe des gezogenen Zeichens,
 * also höchstens ein Wechsel. Weil jeder Block seine Gruppe so zieht wie ein freies Zeichen, kommt jede Taste an jeder Stelle so oft vor wie
 * beim freien Mischen; Ziffern und Sonderzeichen werden nicht häufiger.
 * Eine Gruppe mit nur einem Zeichen taugt als Ziel nur für die letzten zwei Zeichen (sonst gäbe es einen Dreier); gäbe die aktuelle Gruppe nur
 * einen Dreier her, wechselt der Code früher. Nur wenn es nicht anders geht, wird ein Zeichen dreimal wiederholt. Ein solches Einzelzeichen
 * kommt in langen Codes seltener vor als beim freien Mischen (im Kurs bringt jede Ebene mindestens zwei Zeichen auf einmal).
 */
function makeBlockCode(keys: readonly string[], length: number, rng: Rng, groups: HoldGroups): string {
  if (length <= 0) return '';
  const size = new Map<string, number>();
  for (const k of keys) size.set(groupOf(groups, k), (size.get(groupOf(groups, k)) ?? 0) + 1);
  // Stelle, an der der Code wechseln darf (0: nie, bei Länge 2)
  const switchAt = length >= 3 ? 1 + Math.floor(rng() * (length - 1)) : 0;
  let code = pickOne(keys, rng);
  let group = groupOf(groups, code);
  let switched = false;
  while (code.length < length) {
    const remaining = length - code.length;
    const inside = keys.filter((k) => groupOf(groups, k) === group);
    const outside = switched ? [] : keys.filter((k) => groupOf(groups, k) !== group);
    const outsideFit = outside.filter((k) => remaining <= 2 || size.get(groupOf(groups, k))! >= 2);
    const noTriple = inside.filter((k) => !makesTriple(code, k));
    let pool = code.length === switchAt ? keys.filter((k) => noTriple.includes(k) || outsideFit.includes(k)) : noTriple;
    if (pool.length === 0) pool = outsideFit.length > 0 ? outsideFit : outside;
    if (pool.length === 0) pool = inside;
    const c = pickOne(pool, rng);
    if (groupOf(groups, c) !== group) {
      group = groupOf(groups, c);
      switched = true;
    }
    code += c;
  }
  return code;
}
