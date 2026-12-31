# Krakelpost – Architektur

## Zustandsmaschine

```text
lobby → playing (Schritt 1 … n) → reveal → ended
```

Bei `phaseChange: ended` zeigt die Plattform das Overlay für Revanche und Rückkehr.

## Verantwortlichkeiten

- `core/src/drawing.ts`, `core/src/text.ts`: Prüfung und Verkleinerung von Eingaben (rein).
- `server/src/models/`: flüchtige Räume, Spieler, Socket-Zuordnung und Timer pro Raum.
- `server/src/managers/roundManager.ts`: Schritte, Weitergabe, Zeitlimit und Aufdecken.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person ohne fremde Blätter.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/ideaLibrary.ts`: Laden der Satzvorschläge.

## Entscheidungen

**Die Aufgabe folgt aus dem letzten Blatt**, nicht aus der Schrittnummer (`getTask`). Fehlt
eine Abgabe, bekommt die nächste Person dasselbe Blatt, und die Kette reißt nicht. Dadurch
können in einem Schritt manche zeichnen und andere schreiben; dann gilt die längere Zeit.

**Zeitlimit.** Der Server schickt die Restzeit statt einer Uhrzeit, weil die Uhren der Geräte
abweichen. Bei null gibt der Client den Entwurf ab; der Server wartet dafür drei Sekunden
länger. Ein einziger Timer pro Raum deckt Zeitlimit und Wartefrist für Getrennte ab, deshalb
nutzt das Spiel `createAbsentPlayerRecheck` nicht.

**Entwürfe** liegen in `sessionStorage`. Auch ein kurzer Verbindungsabbruch baut die Ansicht
neu auf und würde die Zeichnung sonst verwerfen.

**Satzvorschläge** zieht `startGame` über die Party-Erinnerung (`createPartyMemory`), damit ein
neues Spiel zuerst Sätze bringt, die die Party noch nicht kennt.

**Teilnehmer** stehen beim Start fest. Wer da länger als zehn Sekunden getrennt war, schaut
nach einer Rückkehr nur zu.

**Logs.** Protokolliert wird nur der Lebenszyklus (Beitritt, Start, Schritt, Ende). Texte,
Zeichnungen und Tokens gehören nie ins Log; ein Test prüft das für Texte und Zeichnungen.
