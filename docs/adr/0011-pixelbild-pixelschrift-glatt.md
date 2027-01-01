---
id: ADR-0011
status: accepted
date: 2027-01-01
superseded_by: null
---
# ADR-0011: Was Pixelbild ist, was Pixelschrift und was glatt

## Kontext und Problem

Figuren, Kulissen, Gadgets und Beweisstücke sind Pixelbilder. Sterne, Abzeichen und Medaillen waren dagegen Schriftzeichen auf glatten Kreisen, und Pixelschrift stand auch auf Knöpfen und in ganzen Sätzen. Nebeneinander wirkte das zufällig, und kleine Pixelschrift ist schwer zu lesen. Für neue Bildschirme fehlte eine Regel.

## Erwogene Optionen

1. **Alles Pixel**: einheitlich, aber Sätze und Knöpfe werden schlecht lesbar, und die Bildschirmtastatur kann ihre Größe nicht mehr stufenlos ändern.
2. **Nach Rolle trennen**: Dinge der Spielwelt sind Pixelbilder, Bedienung ist glatt, Pixelschrift steht nur auf kurzen Aufschriften.
3. **Nur die Figuren sind Pixel**: wenig Arbeit, aber Belohnungen sehen nicht aus wie Fundstücke aus der Spielwelt.

## Entscheidung

Option 2.

- **Pixelbild** ist, was man findet, bekommt oder besitzt, dazu Figuren und Kulisse: Gadgets, Beweisstücke, Sterne, Abzeichen, Medaillen.
- **Glatt** ist, was man bedient oder abliest: Fenster, Knöpfe, Balken, Siegel, Bildschirmtastatur.
- **Pixelschrift** tragen Aufschriften mit höchstens etwa drei Wörtern in lesbarer Größe (ab etwa 11 px): Überschriften, Namen, Ränge, große Zahlen, Stempel, „Neu“, Schilder der Kulisse.
- **Normale Schrift** trägt alles, was man lesen muss, und jeder Knopf.
- Pixelbilder folgen den Regeln in `docs/design/grafik.md`: gemeinsame Palette, Kontur, ganzzahliger Maßstab.

## Folgen

- Neue Abzeichen brauchen ein gezeichnetes Bild; ein Test meldet ein fehlendes.
- Die Palette bekommt eine achte Farbfamilie (Magenta) und hat höchstens 26 statt 24 Farben.
- Wer einen neuen Bildschirm baut, entscheidet nach der Rolle, nicht nach Geschmack.
