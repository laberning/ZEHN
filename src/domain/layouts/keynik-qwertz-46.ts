// Die Belegung keynik-qwertz-46 (ADR-0009): die drei JSON-Dateien aus dem Ordner `share` des Projekts Keynik (Kopien unter `layouts/keynik/`), gelesen von `readKeynik`.
// Dateinamen der Quelle stehen nur in den Dateien dieses Ordners, eine je Belegung; `layoutRegistry.ts` listet die Belegungen auf.

import { readKeynik } from '../keynikReader.ts';
import identity from '../../../layouts/keynik/keynik-qwertz-46.identity.json';
import board from '../../../layouts/keynik/keynik-qwertz-46.board.json';
// Die Tasten-Datei wird feldweise eingeführt, nur die Felder, die der Leser braucht: `pc` (was ein Rechner aus dem Tastaturbericht macht) braucht nur der Adapter für den
// Emulator (`dev/emulatorPc.ts`), und was das Spiel nicht liest, gehört nicht in sein Bündel (der Bündler lässt unbenutzte Felder weg, wenn man sie einzeln einführt).
import { format, layout_id, os, layers, layer_keys, double_tap_lock, keys, chars, layer_send, shifted, typing, required } from '../../../layouts/keynik/keynik-qwertz-46.keys.json';

export default readKeynik(
  { identity, board, keys: { format, layout_id, os, layers, layer_keys, double_tap_lock, keys, chars, layer_send, shifted, typing, required } },
  'keynik-qwertz-46.identity.json',
);
