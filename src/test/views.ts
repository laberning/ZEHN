// Die Ansichten, die eine Tastatur verlangen, für Tests ohne Verbindung: die Tastatur des Profils mit der Standardbelegung.

import { akteView } from '../app/views/akte.ts';
import { hqView } from '../app/views/hq.ts';
import { layoutOf } from '../domain/keyboards.ts';

type HqArgs = Parameters<typeof hqView>;
export const hqOf = (p: HqArgs[0], rules: HqArgs[1], story: HqArgs[2], time?: HqArgs[4]) => hqView(p, rules, story, layoutOf(p, null), time);
export const akteOf = (p: Parameters<typeof akteView>[0], rules: Parameters<typeof akteView>[1], now: number) => akteView(p, rules, now, layoutOf(p, null));
