# Keynik: die Belegungen der Corne

Die Dateien hier sind **unveränderte Kopien** des Ordners `share` aus dem Projekt Keynik (Lizenz MIT), Stand der Kopie 2027-01-01, Commit `96e198b` des Projekts (Format 6), dort unter `build/<Belegung>/share/`. Das Projekt Keynik ist die Quelle der Belegungen und beschreibt auch Firmware und Ausdruck. Bei uns liegt die Belegung `keynik-qwertz-46` für die Corne mit 46 Tasten. Nur sie wird unterstützt.

**Nicht hier ändern.** `.gitattributes` schützt die Bytes, und die Prüfsummen im Ausweis belegen sie. Wie der Code die Dateien benutzt, steht in [Tastaturen](../../docs/technik/tastaturen.md).

## Dateien

| Datei | Inhalt | liest ZEHN |
| --- | --- | --- |
| `<Belegung>.identity.json` | die Ausweis-Datei und der Einstieg: `format`, `this_layout` (Name, Fassungsnummer und Kennzahl, die die Firmware meldet), `layout`, `keyboard` (mit USB-Kennung `usb` und `press_count`), Dateinamen (`files`) und Prüfsummen (`sha256`) aller anderen Dateien | ja |
| `<Belegung>.board.json` | die Tastatur: jede Taste mit Hand, Reihe, Lage, Finger und Ruhetaste, die Ebenen mit je einem Kürzel pro Taste, die Maße (auch Angaben, die ZEHN nicht liest) | ja |
| `<Belegung>.keys.json` | was jede Taste sendet und schreibt, Beschriftungen, Ergebnisse mit Shift, Ebenentasten, ob zweimal Tippen einrastet (`double_tap_lock`) und alle Griffe je Zeichen (`typing`); `pc` (was ein Rechner aus dem Tastaturbericht macht) liest nur der Adapter für den Emulator | ja |
| `protocol.json` | das Protokoll der Zustandsmeldungen, für alle Belegungen gleich | ja |
| `families/keynik-qwertz.yaml`, `layouts/<Belegung>.yaml`, `keyboards/<Tastatur>.yaml` | Familie, Belegung und Tastatur für Menschen | nein, nur die Prüfsumme |
| `<Belegung>.README.md` | Beschreibung aus der Quelle | nein |

## Format

`format: 6` in den drei JSON-Dateien gilt für den ganzen Ordner. Neue Felder lassen die Zahl, wie sie ist. Wird ein Feld umbenannt, fällt weg oder bedeutet etwas anderes, steigt `format`. ZEHN liest nur Format 6, überliest unbekannte Felder und meldet ein fehlendes mit Datei und Feld.

Kennungen und Dateinamen der Quelle sind Arbeitsnamen und können sich ändern. ZEHN nimmt sie aus den Dateien.

## Neue Kopien ziehen

1. Den Ordner `share` der Quelle hierher kopieren, samt Unterordnern, und mit `cmp` gegen die Quelle prüfen.
2. Oben Datum und Commit eintragen.
3. `npm run keyboards:check` (Prüfsummen, Format, Lesen), dann `npm run check`.
4. Wird eine Soll-Tabelle rot (`keynikBoard.test.ts`, `keynikGeometry.test.ts`), hat sich die Belegung geändert: Tabelle von Hand am Layoutblatt prüfen und nachziehen. Werden Tests der Briefings rot (`story.test.ts`), die Texte für die Corne anpassen.
5. Heißt eine Ebene anders: `LAYER_PLACES` in `src/domain/keynikLabels.ts`. Heißt eine Datei anders: die alte löschen und die Einfuhr unter `src/domain/layouts/` nachziehen.

## Weitere Belegung

Für eine Belegung, die das Spiel kennen soll:

1. Den Ordner `share` hierher kopieren. Dateien, die mehrere Belegungen teilen (Familie, `protocol.json`, Tastatur-Datei), müssen Byte für Byte gleich sein, sonst ist eine Kopie veraltet.
2. Eine Datei `src/domain/layouts/<Belegung>.ts` anlegen, wie die vorhandene. Sie führt die Tasten-Datei Feld für Feld ein, ohne `pc`, damit das Feld nicht ins gebaute Spiel kommt:

   ```ts
   import { readKeynik } from '../keynikReader.ts';
   import identity from '../../../layouts/keynik/<Belegung>.identity.json';
   import board from '../../../layouts/keynik/<Belegung>.board.json';
   import { format, layout_id, os, layers, layer_keys, double_tap_lock, keys, chars, layer_send, shifted, typing, required } from '../../../layouts/keynik/<Belegung>.keys.json';

   export default readKeynik(
     { identity, board, keys: { format, layout_id, os, layers, layer_keys, double_tap_lock, keys, chars, layer_send, shifted, typing, required } },
     '<Belegung>.identity.json',
   );
   ```

3. Die Datei im Register `src/domain/layoutRegistry.ts` einführen und am Ende der Liste eintragen. Die erste Belegung bleibt die Standardbelegung.

   ```ts
   import neu from './layouts/<Belegung>.ts';

   export const KEYNIK_LAYOUTS: readonly KeynikData[] = createRegistry([keynikQwertz46, neu]);
   ```

4. `npm run keyboards:check`, dann `npm run check`.
5. Wird `story.test.ts` rot, liegen Zeichen anders, als es die Texte der Geschichte sagen (siehe unten). Dann passt die Belegung noch nicht ins Spiel: den Eintrag im Register weglassen, bis entschieden ist, welche Texte für sie gelten ([Tastaturen](../../docs/technik/tastaturen.md), „Offene Punkte“).

Belegungen mit derselben Tastatur (gleiche Kennung) müssen sie gleich beschreiben. Eine Belegung, die nur kopiert, aber nicht eingetragen ist, kennt das Spiel nicht.

**Die Texte der Geschichte nennen Plätze und Finger der Standardbelegung.** Eine weitere Belegung passt nur, wenn die im Text genannten Zeichen dort gleich liegen.

## Weitere Tastatur

Jede Belegung bringt ihre Tastatur in `board.json` mit. ZEHN nimmt weder die Zahl der Tasten noch der Reihen an. Was der Bau verlangt und welche Griffe das Spiel kennt, steht in [Tastaturen](../../docs/technik/tastaturen.md).

- **A. Andere Keynik-Tastatur, dieselben Texte:** wie eine weitere Belegung. Im Profil bleibt `corne`. Die Belegung gilt, sobald sich die Tastatur mit ihrer Kennzahl ausweist. Ohne Verbindung gilt die Standardbelegung, auch in der Akte und beim Speichern. Die Auswahl beim Rekrutieren nennt weiter die Corne mit 46 Tasten.
- **B. Eigene Wahl beim Rekrutieren oder eigene Texte:** zusätzlich eine neue Kennung an den vier Stellen, die [Tastaturen](../../docs/technik/tastaturen.md), „Was im Code steht“, nennt. Für die Texte siehe [Story](../../docs/design/story.md), „Texte je Tastatur“.
