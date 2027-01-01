---
id: ADR-0010
status: accepted
date: 2026-12-18
superseded_by: null
---
# ADR-0010: Die Tastatur meldet ihre Ebene über WebHID, nur auf Klick

## Kontext und Problem

Auf einer Tastatur mit Ebenen (ADR-0009) schreibt eine Taste je nach gehaltener oder eingerasteter Ebene etwas anderes. Der Browser erfährt davon nichts: Die Tastatur verarbeitet die Ebenentasten selbst. Das Tastaturbild kann deshalb nur zeigen, was ein Griff braucht, nicht was die Tasten gerade schreiben. Eine passende Firmware kann ihre aktiven Ebenen und Umschalter melden. Dafür muss das Spiel mit dem Gerät sprechen, und das Spiel hat bisher keinen Zugriff auf Geräte, keinen Server und fragt nie nach Erlaubnissen.

## Erwogene Optionen

1. **Nichts lesen**: Das Bild bleibt statisch. Kein Zugriff auf Geräte, aber auf Tasten ohne Beschriftung fehlt die Orientierung auf den Ebenen.
2. **Ebene aus den getippten Zeichen erraten**: ohne Erlaubnis, aber erst nach dem Tastendruck bekannt und bei eingerasteten Ebenen falsch.
3. **WebHID, vom Spiel angeboten, sobald eine passende Tastatur gewählt ist**: Der Browser zeigt seinen Dialog nur nach einem Klick, ein aufdringliches Angebot stört aber alle, die es nicht brauchen.
4. **WebHID nur nach einem ausdrücklichen Klick an einer unauffälligen Stelle**: Wer es nicht braucht, sieht fast nichts davon.

## Entscheidung

Option 4.

- Das Spiel ruft den Dialog des Browsers nur aus einem Klick auf „Tastatur verbinden“ auf. Der Knopf erscheint nur, wenn der Agent eine Tastatur mit Ebenen gewählt hat und der Browser WebHID kann.
- Einmal erlaubt, darf das Spiel die Tastatur später still wiederfinden. Wer trennt, bleibt getrennt, bis er wieder verbindet.
- Gelesen werden der Ausweis (Name, Fassungsnummer und Kennzahl der Belegung) und der Zustand (aktive und eingerastete Ebenen, Umschalter). Nur eine Tastatur, die sich ausweist und einen Zustand meldet, gilt als verbunden. Bleiben die Antworten später aus, gilt der Zustand als veraltet, bis wieder einer kommt.
- Die Kennzahl wählt die Belegung aus dem Register (ADR-0009). Die Belegung selbst wird nicht von der Tastatur gelesen.
- Meldungen werden nur bestellt, solange etwas im Spiel dem Zustand folgt und die Seite sichtbar ist. Das Spiel bestellt nie ab, sondern lässt die Bestellung auslaufen: Die Tastatur kennt nur eine für alle Programme, ein Abbestellen träfe auch die anderen.
- Die Verbindung ändert das Tastaturbild, die Belegung und den Hinweis zur eingerasteten Ebene. Mit Zustand kommen Ebenen und Umschalter im Bild nur aus der Meldung, ohne Zustand aus den Tastendrücken. Getippte Zeichen kommen immer aus den Tastatur-Ereignissen des Browsers.
- Das Protokoll steht einmal als Daten im Repository, als unveränderte Kopie der Beschreibung der Firmware. Die Protokollfassung wird nie auf einen Wert geprüft; Unbekanntes wird überlesen.
- Nichts davon verlässt den Browser.

## Folgen

- Das Spiel hat zum ersten Mal einen Port zu einem Gerät. Er liegt hinter einer Schnittstelle, damit Anwendung und Bild ohne Gerät testbar bleiben.
- WebHID gibt es nicht in jedem Browser. Dort fehlt der Knopf, und das Spiel geht wie ohne Verbindung.
- Eine Tastatur mit anderer Firmware antwortet nicht. Das Spiel sagt das im Bild und bleibt beim Bild ohne Zustand.
- Eine Tastatur mit unbekannter Kennzahl bekommt das Bild der Standardbelegung, ohne Meldung. Es kann falsch sein.
- Eingerastete und nur gehaltene Ebenen sind unterscheidbar: Der Hinweis zur eingerasteten Ebene kommt mit Verbindung sofort und nie bei einer nur gehaltenen. Eine Ebene, die jemand mit einer anderen Art Taste feststellt, meldet die Firmware nur als aktiv; das Bild zeigt sie dann als gehalten.
- Echte Hardware lässt sich in den automatischen Tests nicht prüfen; geprüft wird gegen einen nachgebauten Transport.
