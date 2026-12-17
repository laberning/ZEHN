---
id: ADR-0009
status: accepted
date: 2026-12-17
superseded_by: null
---
# ADR-0009: Tastaturen als Daten, Form und Belegung getrennt

## Kontext und Problem

Das Spiel kennt genau eine Tastatur: Plätze, Finger und deutsche Zeichen stehen zusammen in einer festen Tabelle, die Domain und Oberfläche direkt lesen. Andere Tastaturformen (zum Beispiel geteilte Tastaturen mit weniger Tasten und Ebenen) und später andere Sprachen sollen möglich werden, ohne dass sich für die normale deutsche Tastatur etwas ändert.

## Erwogene Optionen

1. **Feste Tabelle behalten, Sonderfälle einbauen**: wenig Arbeit am Anfang, aber jede weitere Tastatur verteilt Abfragen über den Code.
2. **Ein Datensatz je Tastatur**: einfach, aber dieselbe Form mit einer anderen Sprache wäre eine Kopie.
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

## Folgen

- Eine neue Tastaturform oder Belegung ist ein neuer Datensatz; Kurs, Siegel und Übungstexte ändern sich nicht.
- Eine weitere Sprache braucht trotzdem einen eigenen Kurs, eigene Wörter und eine eigene Geschichte. Die Zuordnung der Großbuchstaben zu den Umschalttasten steht an einer Stelle und gehört dann zum Kurs.
- Finger-Erklärungen in den Dialogen nennen die normale Tastatur. Eine Tastatur mit anderen Griffen braucht eigene Fassungen dieser Zeilen.
