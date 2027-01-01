# Tastaturen: wie der Code mit ihnen arbeitet

ZEHN kennt die normale deutsche Tastatur und die geteilte Keynik-Tastatur (für Kinder: die Corne). Diese Seite beschreibt den Code.

| Frage | Quelle |
| --- | --- |
| Welche Dateien, welches Format, wie kommt eine Belegung oder Tastatur dazu? | [layouts/keynik/README.md](../../layouts/keynik/README.md) |
| Wie steuert man das Spiel mit dem Emulator? | [Emulator-Eingabe](emulator.md) |
| Warum so? | [ADR-0009](../adr/0009-tastaturen-als-daten.md), [ADR-0010](../adr/0010-tastatur-meldet-ihre-ebene.md) |
| Wo liegt welche Funktion? | [Wegweiser](wegweiser.md) |

## Form und Belegung

Eine Tastatur ist im Code ein `KeyboardLayout` (`domain/keyboard.ts`). `createLayout` setzt es zusammen aus:

- der **Form** (`Board`): Tasten, Reihe, Finger, Hubbel und Grundstellung; bei freier Form dazu `shape` mit den Plätzen.
- der **Belegung** (`Charmap`): die Zeichen jeder Taste.
- bei Tastaturen mit Ebenen: Zeichen je Ebene, Griffe, Zusatztasten zum Wählen von Antworten und einrastbare Ebenen.

`STANDARD` ist die normale Form mit der Belegung `GERMAN`. Alle eingebauten Tastaturen listet `ALL_KEYBOARD_LAYOUTS` (`domain/keyboards.ts`): die normale und jede Belegung des Registers.

Ein Griff (`Keystroke`) nennt Taste, Umschalt-Hand, Alt Gr und höchstens eine Haltetaste (`layer`). Bei der normalen Tastatur nimmt `createLayout` die Umschalttaste der anderen Hand. Bei der Keynik-Tastatur nennen die Daten die Umschalttaste.

**Welche Tastatur gilt?** Der Agent wählt sie bei der Rekrutierung (`Profile.keyboard`: `standard` oder `corne`; Startwert `standard`). `corne` meint die Keynik-Tastatur des Registers. `layoutOf(profile, identity)` macht daraus das `KeyboardLayout`:

- `identity` ist der Ausweis der verbundenen Tastatur, `null` ohne Verbindung. Der Parameter ist Pflicht.
- Bei `corne` gilt die Belegung mit der gemeldeten Kennzahl (`builtFor`). Ohne Ausweis oder mit unbekannter Kennzahl gilt die Standardbelegung, die erste im Register. Eine Meldung dazu gibt es nicht.

Domain, Texte und Ansichten bekommen die Tastatur als ausdrücklichen Parameter. Bildschirme fragen den Hook `useKeyboardLayout()`, der Store beim Speichern `layoutOf`. `STANDARD` benutzen nur `domain/keyboard.ts`, `domain/keyboards.ts` und der Hook; der Architektur-Test prüft das.

Im Spielstand stehen weder Ebenen- noch Platznamen, nur die Kennungen der Zeichen (ADR-0005).

## Vom Ordner `share` zum Bild

```mermaid
---
config:
  look: handDrawn
---
flowchart TB
  subgraph R1 [" "]
    direction LR
    copy["Kopien in layouts/keynik/"] --> file["Belegung in domain/layouts/:<br/>readKeynik"] --> reg["Register layoutRegistry.ts"]
  end
  subgraph R2 [" "]
    direction LR
    build["buildKeynik"] --> choose["layoutOf mit dem Ausweis"] --> image["Tastaturbild Keyboard"]
  end
  R1 --> R2
```

1. **Kopie.** Die JSON-Dateien aus dem Projekt Keynik liegen unverändert unter `layouts/keynik/`.
2. **Lesen.** Je Belegung führt eine kleine Datei unter `domain/layouts/` die drei JSON-Dateien ein. `readKeynik` (`domain/keynikReader.ts`) prüft sie und liefert `KeynikData` (`domain/keynikData.ts`).
3. **Register.** `domain/layoutRegistry.ts` listet die Belegungen, die das Spiel kennt, prüft, dass sie sich nicht widersprechen (`createRegistry`), und findet sie nach der Kennzahl (`layoutByHash`). Die erste ist `DEFAULT_LAYOUT`.
4. **Bauen.** `buildKeynik` (`domain/keynikBoard.ts`) setzt aus den Daten Form und Belegung zusammen. Gebaut wird beim Start jede eingetragene Belegung (`BUILT_LAYOUTS`).
5. **Wählen.** `layoutOf` nimmt die passende. `builtOf` findet zum `KeyboardLayout` wieder Daten und Plätze.
6. **Zeichnen.** `Keyboard` zeichnet die Plätze. Was eine Taste zeigt, entscheidet `keyFace` (`ui/components/keyFace.ts`); `KeyCap` zeichnet es.

Der Leser prüft unter anderem: Format, Ausweis gegen die beiden Dateien, dieselben Ebenen in beiden, jede Taste auflösbar, jeder Griff auf einer vorhandenen Taste, jedes Pflichtzeichen mit Griff. Fehler nennen Datei und Stelle. Prüfsummen rechnet er nicht; das tun `npm run keyboards:check` und `src/keynikCopies.test.ts`.

### Was der Bau annimmt und was nicht

Er nimmt weder eine Zahl von Tasten noch von Reihen oder Daumentasten an. Finger, Ruhetasten und Lage stehen in den Daten. Daumentasten sind die mit dem Finger `thumb`. Hubbel bekommen die Ruhetasten der Zeigefinger; die Daten nennen sie nicht. Ein Platz heißt nach dem `KeyboardEvent.code`, den seine Taste auf der Grundebene sendet. Steht ein Zeichen dort auf mehreren Tasten (etwa ein zweites ß), behält die erste den Code und jede weitere bekommt eine Nummer (`Minus#2`). Das Bild zeigt alle; gelehrt und beim Üben hervorgehoben wird die, deren Griff die Daten zuerst nennen. Sie sinkt auch ein, wenn eine andere gedrückt wird: Der Browser kann die Tasten nicht unterscheiden.

Das verlangt er, sonst bricht er mit der Stelle ab:

- Jede Taste der Grundebene ist eine Zeichen-, benannte oder Halte-Taste. Zeichen- und benannte Tasten haben einen Code ohne Umschalter. Nur Zeichen dürfen auf mehreren Tasten liegen, benannte Tasten (Umschalt, Enter, Leertaste …) nicht: Bild und Gespräche erkennen sie am Code.
- Die Finger ohne Daumen ruhen in einer Reihe, der Grundreihe. Fingertasten liegen höchstens zwei Reihen darüber oder darunter.
- Jeder Finger, der ein Zeichen tippt, hat genau eine Ruhetaste.
- Jede Ebene hat höchstens eine Haltetaste auf der Grundebene, und jede Haltetaste hat einen Platznamen in `LAYER_PLACES`.

Weil die Firmware Umschalt und Alt Gr selbst sendet, bestimmt das Bild eine gedrückte Taste aus dem Zeichen und nicht aus dem Code des Ereignisses (`placeOfEvent`).

## Welcher Griff gilt

Die Daten nennen unter `typing` je Zeichen alle Griffe, die besten zuerst. ZEHN nimmt den ersten, den es kennt, und führt keine eigene Vorrangregel. `gripProblem` (`domain/keynikRules.ts`) nennt den Grund, warum ein Griff nicht gilt:

- Tottaste.
- Am Rechner muss etwas eingeschaltet sein (`needs`, etwa NumLock).
- Das Zeichen kommt nicht auf jedem System der Belegung an.
- Mehrere Tasten zugleich (`together`).
- Die Ebene geht nur über andere Ebenen an (`when`).
- Mehr als eine Haltetaste nacheinander (`layer_keys`).
- Die Umschalttaste, die `press` zuerst nennt, ist keine eigene Taste, die `ShiftLeft` oder `ShiftRight` sendet.

Ein Zeichen ohne gültigen Griff ist nicht tippbar. Steuerzeichen (Enter, Tab) sind für das Spiel Tasten und keine Zeichen.

Ein Platz, auf dem irgendein gültiger Griff liegt, ist eine Zeichentaste. Die übrigen zeigen nur eine Aufschrift. Die Zusatztasten zum Wählen von Antworten sind die Plätze, auf denen eine Ebene mit Haltetaste ↑ und ↓ trägt.

`lockableLayers` rechnet aus den Daten, welche Ebenen einrasten und was sie dann überdecken. Einrastbar ist eine Ebene mit Einrast-Taste (`action: "lock"`) oder, bei `double_tap_lock: true` in der Tasten-Datei (fehlt das Feld, gilt `false`), eine mit Haltetaste oder `when`. Löse-Tasten sind dann die Haltetasten der Ebene, bei `when` die der dort genannten Ebenen; höchstens eine Ebene ist eingerastet. Ein verworfener Ziffernblock-Anschlag belegt nur die Ebene, deren Platz dort den Ziffernblock sendet (`LayerLock.numpad`). Passen die Fehlanschläge zu mehreren Ebenen, liefert `lockExplaining` alle (kleinste Nummer zuerst), und der Hinweis nennt sie; er wird enger, sobald nur noch ein Teil passt (`nextLockHint`). Den Hinweis dazu berechnet `domain/layerLock.ts`, ohne Verbindung aus den Fehlanschlägen, mit Verbindung aus dem gemeldeten Zustand.

## Was im Code steht

Alles andere kommt aus den Daten. Diese Festlegungen trifft ZEHN selbst (`domain/keynikLabels.ts`):

- **`LAYER_PLACES`:** je Ebene mit Haltetaste ein Name für deren Platz (`LayerSymbols`, `LayerNumbers`, `ThumbArrows`). Die Geschichte nennt diese Namen. Die Medien haben keine Haltetaste und brauchen keinen. Die Kennungen der Ebenen, denen die Namen zugeordnet sind, sind Arbeitsnamen der Quelle.
- **`SYMBOL_LABELS`:** Umschalt, Enter und Rücktaste zeigen ein Zeichen statt eines Wortes, die Leertaste zeigt nichts. Sonst zeigt eine Taste `legend.tap`, in Sätzen heißt sie `legend.name`.
- **`PLUS_BREAK`:** Ein langer Tastenname darf nach „+“ umbrechen.

Eine Taste, die eine Ebene einrastet (`action: "lock"`), trägt im Bild dasselbe Wort wie die Haltetaste und dazu ein kleines offenes Schloss. So bleibt das längste Wort kurz und die Tasten bleiben groß.

`faceOf` und `faceOn` beantworten für Bau und Bild dieselbe Frage: Was schreibt oder zeigt diese Taste auf dieser Ebene? So sieht das Bild mit und ohne Verbindung gleich aus.

Außerhalb dieser Datei stehen im Code: der Profilwert `corne` und was an ihm hängt. Eine zweite Tastatur mit eigener Wahl braucht dieselben vier Stellen:

- `KeyboardId` (`domain/keyboard.ts`): die Kennung. Danach nennt der Typ jede Textzeile mit `on`, der ein Eintrag fehlt.
- `BY_ID` (`domain/keyboards.ts`): welche Tastatur zur Kennung gehört und ob sie ihre Ebenen meldet (`reportsLayers`; nur dann sucht das Spiel nach ihr).
- `buildKeynik` (`domain/keynikBoard.ts`): gibt jeder gebauten Belegung fest die Kennung `corne`. Hier muss sie je Belegung kommen.
- `EQUIPMENT` in `features/profiles/Create.tsx`: die Auswahl beim Rekrutieren.

## Verbindung

Die Tastatur meldet ihre Ebenen über Raw HID (ADR-0010).

| Teil | Aufgabe |
| --- | --- |
| `layouts/keynik/protocol.json` | das Protokoll als Daten, für alle Belegungen gleich |
| `domain/keyboardProtocol.ts` | Befehle bauen und Pakete lesen (`request`, `readPacket`, `identityOf`, `stateOf`; `writePacket` für die Tests) |
| `domain/keyboardState.ts` | `KeyboardState`, `KeyboardIdentity` und die Schnittstellen `KeyboardTransport` und `KeyboardDevice` |
| `app/keyboardLink.ts` | Ablauf und Takt: `openLink`, `keepConnected` |
| `platform/webHid.ts` | der Weg über WebHID (`browserWebHid`) |
| `dev/emulatorLink.ts` | der Weg zum Emulator, nur in der Entwicklung; `firstDevice` reiht beide hintereinander |
| `platform/linkEnv.ts` | Zeit und Sichtbarkeit (`LinkEnv`) |
| `ui/components/KeyboardLink.tsx` | „Tastatur verbinden“ und „Ebenen live“ in der freien Ecke rechts unten im Bild (`cornerOf` in `keyGrid.ts` rechnet sie aus der Form; ein Test verlangt sie für jede eingebaute Tastatur) |

Im Code stehen keine Platzzahlen des Protokolls. Ein Feld, das neuer ist als die gemeldete Protokollfassung oder hinter dem Ende des Pakets liegt, ist unbekannt.

### Ablauf

1. `keepConnected` sucht still (nie mit Dialog), solange ein Agent mit Corne gewählt ist: alle 10 Sekunden, nicht bei verstecktem Tab, sofort bei einem neu angesteckten Gerät.
2. `openLink` sendet `identify`. Kommt in 2 Sekunden kein Ausweis, ist es eine fremde Firmware (`foreign`).
3. Danach `get_state`. Ohne Zustand in 2 Sekunden steht ebenfalls `foreign`; beim nächsten Bild wird es einmal neu versucht.
4. Mit dem ersten Zustand ist die Verbindung `live`.
5. Bestellt (`subscribe`) wird nur, solange ein Bild oder der Hinweis zur eingerasteten Ebene den Zustand braucht und die Seite sichtbar ist: für 10 Sekunden, alle 5 erneuert.
6. ZEHN bestellt nie ab, denn die Tastatur kennt nur eine Bestellung für alle Programme. Ohne Bedarf läuft sie aus, und der Zustand wird gelöscht.
7. Bleibt die Antwort auf eine Bestellung 2 Sekunden aus, ist der Zustand veraltet. Die Verbindung bleibt offen, im Bild steht „Verbinde …“.

Den Dialog des Browsers öffnet nur der Klick auf „Tastatur verbinden“ (`connectKeyboard`). „Trennen“ wird im Profil gemerkt (`settings.keyboardDetached`) und gilt bis zum nächsten Verbinden. WebHID bietet nur Geräte mit der USB-Kennung aus den Ausweisen an (`usbIdsOf`).

Im Store liegen `keyboardIdentity`, `keyboardState`, `keyboardLink` (`LinkStatus`) und `keyboardWanted`. Nichts davon wird gespeichert.

### Bild

Bildschirme lesen den Zustand mit `useKeyboardState` und geben ihn als Prop `state` an `Keyboard`. `stateLabels` (`domain/keynikState.ts`) rechnet daraus die Beschriftung aller Plätze. Unter den aktiven Ebenen gewinnt die mit der höchsten Nummer der Firmware; eine durchlässige Taste fällt zur nächsttieferen. Die Reihenfolge `order` ordnet nur Listen.

Ist bei `double_tap_lock` eine Ebene mit `when` eingerastet, meldet die Tastatur nur sie; die Haltetasten der dort genannten Ebenen gelten dann im Bild als an und eingerastet. Das offene Schloss tragen nur Einrast-Tasten.

Mit Zustand kommen Ebenen und Umschalt aus der Meldung, ohne Zustand folgt das Bild den Tastendrücken. Gewertet werden immer die Zeichen der Tastendrücke.

### Gehäuse und Kappen

Das Gehäuse zeichnet `KeyboardCase` als SVG hinter den Tasten. Den Umriss rechnet `caseOf` (`ui/components/keyCase.ts`) aus den Daten, in Tastengrößen:

- Reihen: eine Platte mit schrägen Ecken, der Erhebung oben in der Mitte und vier Schrauben.
- Freie Form: je Taste ein gerundetes Rechteck mit Rand und der Drehung der Taste, dazu über der innersten, nicht gedrehten Spalte jeder Hälfte eine Erhöhung. Die Hälften sind die Tasten links und rechts der Bildmitte.

Die Flächen werden nicht vereinigt, sondern mehrfach übereinander gezeichnet, jedes Mal etwas kleiner (Schatten, Leuchtkante, Fuge, Metall; Strichbreiten in `keyboard.css`). Die Helligkeit der Kante steuert die Variable `--kb-power` (0 bis 1).

**Krümels Lampen.** Mit der Prop `lamps` (0 bis 3) von `Keyboard` hat das Gehäuse drei runde Lampen, ohne sie keine. `caseOf` legt die Plätze fest: bei Reihen in der Erhebung, bei einer freien Form in der Erhöhung der linken Hälfte. Die Lampen sind wie die Schrauben Striche der Länge null und bleiben so auch im gestreckten Bild rund. Mit jeder Lampe steigt `--kb-power`, ein Schein um das Gehäuse wird stärker, und geht eine an, läuft einmal ein Licht über die Kante (ein Rechteck hinter einer Maske aus dem Umriss; nur `transform` wird bewegt). Wann wie viele leuchten, rechnet `domain/streak.ts` aus der Serie richtiger Anschläge (`MissionState.streak`, `ExamRunState.streak`, nicht gespeichert); `TypingPanel` gibt `lamps` nur weiter, wenn Krümels Szene `l1-lampen` im Story-Log steht und die Tastatur zu sehen ist, und `useLampSound` spielt den Ton dazu.

Eine Kappe ist rundum um `--kb-inset` kleiner als ihr Platz; die Mitte der Taste bleibt am selben Ort. Zur Mindestgröße hin geht der Einzug auf null. `--kb-space` ist der Zwischenraum, und jedes Leuchten nach außen ist daraus berechnet, damit es nie die Nachbartaste erreicht.

## Tests mit abgewandelten Daten

Unterstützt wird nur die Corne mit 46 Tasten. Was das Format darüber hinaus erlaubt (eine Reihe mehr, ein Zeichen auf zwei Tasten, eine Ebene nur über zwei Haltetasten, Einrast-Tasten), prüfen die Tests an Daten, die sie im Speicher aus der Standardbelegung ableiten (`src/test/keynikVariants.ts`, `src/domain/keynikVariants.test.ts`).

## Offene Punkte

Beschrieben, nicht entschieden:

- **Zweite Belegung ohne Verbindung.** Ohne Ausweis oder mit unbekannter Kennzahl gilt die Standardbelegung. Bild und Finger können dann falsch sein, und das Spiel sagt nichts.
- **Texte der Geschichte.** Es gibt je Zeile einen Text für `corne`, mit Plätzen und Fingern der Standardbelegung. Die Tests prüfen sie gegen jede Belegung des Registers. Was gilt, wenn eine weitere Belegung abweicht, ist offen.
- **Name der Auswahl.** „Corne46-Tastatur“ und „Corne mit 46 Tasten“ stehen in `Create.tsx`, nicht im Ausweis. Von dort kommt nur der Name der Belegung.
- **Verbindung endet mitten in der Runde** (abgezogen oder „Trennen“). Ausweis und Zustand werden gelöscht, und so geht es weiter:
  - Bild, Finger-Sätze und Wahl-Tasten wechseln sofort zur Standardbelegung. Der Hinweis zur eingerasteten Ebene stützt sich dann auf die Tastendrücke.
  - Ein laufender Auftrag rechnet Siegel, Tastenprofil und Rundenhinweis weiter mit der Belegung vom Start (`MissionState.layout`).
  - Gespeichert wird am Ende mit der Belegung, die beim Speichern gilt, also der Standardbelegung.
  - In der Spielhalle bleiben die Blöcke der Codes (`holdGroups`), wie sie beim Start berechnet wurden.

  Solange das Register nur eine Belegung hat, ist davon nichts zu sehen. Ein nur veralteter Zustand ändert die Belegung nicht.
