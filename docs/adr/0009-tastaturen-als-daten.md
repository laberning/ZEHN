---
id: ADR-0009
status: accepted
date: 2026-12-17
superseded_by: null
---
# ADR-0009: Tastaturen als Daten: Form, Belegung und Lage getrennt

## Kontext und Problem

Das Spiel kennt genau eine Tastatur: Plätze, Finger und deutsche Zeichen stehen zusammen in einer festen Tabelle, die Domain und Oberfläche direkt lesen. Andere Tastaturformen (zum Beispiel geteilte Tastaturen mit weniger Tasten und Ebenen), mehrere Belegungen für solche Tastaturen und später andere Sprachen sollen möglich werden, ohne dass sich für die normale deutsche Tastatur etwas ändert. Belegungen programmierbarer Tastaturen entstehen außerhalb des Spiels und ändern sich dort; das Spiel soll ihnen folgen können, ohne dass jemand Zahlen abtippt.

## Erwogene Optionen

1. **Feste Tabelle behalten, Sonderfälle einbauen**: wenig Arbeit am Anfang, aber jede weitere Tastatur verteilt Abfragen über den Code.
2. **Ein Datensatz je Tastatur**: einfach, aber dieselbe Form mit einer anderen Sprache oder Belegung wäre eine Kopie.
3. **Form und Belegung getrennt, zusammengesetzt zu einer Tastatur**: Beide Teile lassen sich einzeln austauschen.
4. **Vom Kind ladbare Belegungen**: am flexibelsten, aber Finger-Erklärungen und Geschichte passen dann nicht sicher.

## Entscheidung

Option 3.

- Die **Form** nennt die Tasten (`KeyboardEvent.code`), ihre Reihe, ihren Finger und die Grundstellung. Die **Belegung** nennt je Taste die Zeichen. Zusammengesetzt ergeben sie eine Tastatur.
- Eine Tastatur ist ein Wert und wird hineingereicht. Es gibt keinen stillen Vorgabewert.
- Tastaturen sind eingebaute Datensätze. Laden von außen gibt es nicht.
- Ein Griff nennt die Taste und, falls nötig, was gehalten wird: Umschalt, Alt Gr oder die Haltetaste einer Ebene.
- Gemessen wird je Lerneinheit, also je Zeichen, nicht je Taste. Liegen mehrere Zeichen auf einer Taste, hat jedes seine eigenen Werte. Die Kennungen im Spielstand (ADR-0005) sind für alle Tastaturen gleich.
- Für den deutschen Kurs gilt eine Bedingung: Jeder Großbuchstabe liegt auf derselben Hand wie bei QWERTZ, und jedes Zeichen des Kurses ist tippbar. Ein Test prüft das für jede eingebaute Tastatur.

Belegungen programmierbarer Tastaturen kommen aus dem Projekt Keynik. Für sie gilt zusätzlich:

- **Die Quelle entscheidet, das Spiel liest.** Im Repository liegen unveränderte Kopien, mit Prüfsummen belegt. Finger, Ruhetasten, Lage, Tastencodes, Beschriftung und jeder Griff stehen in den Daten; das Spiel rechnet nichts davon selbst und führt keine eigene Tabelle.
- **Ein festes Format.** Das Spiel liest genau ein Format und lehnt jedes andere ab. Unbekannte Felder überliest es, ein fehlendes meldet es mit Datei und Stelle.
- **Ein Register** nennt die Belegungen, die das Spiel kennt. Alles andere bekommt eine Belegung als Wert und nennt weder ihren Namen noch ihre Dateien.
- **Tastatur und Belegung sind getrennt.** Mehrere Belegungen dürfen dieselbe Tastatur nennen. Der Code nimmt keine Zahl von Tasten, Reihen oder Daumentasten an.
- **Kennungen der Quelle sind Arbeitsnamen** und stehen nicht im Code. Einzige Ausnahme ist die Zuordnung der Ebenen zu den Platznamen ihrer Haltetasten: Die Geschichte braucht feste Namen. Der Bau prüft sie gegen die Daten.
- **Ein Zeichen ist tippbar**, wenn die Daten einen Griff nennen, der das Zeichen sofort schreibt, unter jedem System der Belegung ankommt und höchstens eine Ebenentaste braucht. Es gilt der erste solche Griff.
- **Die Tastatur sagt, welche Belegung gilt:** die mit der Kennzahl, mit der sie sich ausweist (ADR-0010). Ohne Ausweis und bei unbekannter Kennzahl gilt die erste im Register, die Standardbelegung.

Aufbau und Felder stehen in `docs/technik/tastaturen.md` und `layouts/keynik/README.md`.

## Folgen

- Eine neue Tastaturform oder Belegung ist ein neuer Datensatz; Kurs, Siegel und Übungstexte ändern sich nicht.
- Eine weitere Belegung kommt durch Kopieren ihrer Dateien und einen Eintrag im Register dazu. Tests laufen über jede Belegung des Registers.
- Unterstützt wird zurzeit nur die Corne mit 46 Tasten; Tests prüfen weitere Formen an abgewandelten Daten.
- Die Dialoge erklären Finger für die normale Tastatur; eine Tastatur mit anderen Griffen braucht für diese Zeilen einen eigenen Text. Diese Texte nennen Plätze und Finger der Standardbelegung. Eine weitere Belegung passt nur dann dazu, wenn die genannten Zeichen dort gleich liegen.
- Eine weitere Sprache braucht trotzdem einen eigenen Kurs, eigene Wörter und eine eigene Geschichte. Die Zuordnung der Großbuchstaben zu den Umschalttasten steht an einer Stelle und gehört dann zum Kurs.
