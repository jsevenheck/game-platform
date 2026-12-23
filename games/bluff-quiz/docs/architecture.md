# Bluff Quiz – Architektur

## Zustandsmaschine

```text
lobby → writing → voting → reveal → writing …
                                  └→ ended
```

`writing` springt direkt zu `reveal`, wenn alle Verbundenen die echte Antwort geschrieben
haben. Bei `phaseChange: ended` zeigt die Plattform das Overlay für Revanche und Rückkehr.

## Verantwortlichkeiten

- `core/src/rules.ts`: Textbereinigung, Antwortvergleich, Zusammenlegen und Punkte (rein).
- `server/src/models/`: flüchtige Räume, Spieler und Socket-Zuordnung.
- `server/src/managers/roundManager.ts`: Phasenübergänge und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person ohne fremde Geheimnisse.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/questionLibrary.ts`: Laden der CSV-Dateien und Auswahl der Fragen.

## Entscheidungen

**Form darf nichts verraten.** `formatAnswer` entfernt bei Bluffs und echten Antworten
gleichermaßen Artikel, Anführungszeichen und Satzendezeichen. Die Oberfläche zeigt alle
Antworten in Großbuchstaben. Options-IDs werden erst nach dem Mischen vergeben.

**Antwortvergleich.** `answerKey` ignoriert Groß-/Kleinschreibung, Satzzeichen, Akzente,
Umlautschreibweise und Artikel. Synonyme erkennt er nur über die Spalte `aliases`.

**Abwesende Personen.** `settleRoom` beendet eine Phase, sobald niemand mehr aussteht. Wer
die Verbindung verliert, zählt zehn Sekunden weiter mit (`createAbsentPlayerRecheck`).
Waren alle getrennt, beginnt die Frist bei der ersten Rückkehr für die übrigen neu.

**Revanche ohne Wiederholung.** Gesehene Frage-IDs hängen per `WeakMap` an der Party und
verschwinden mit ihr.

**Logs.** Protokolliert wird nur der Lebenszyklus (Beitritt, Start, Phase, Runde). Bluffs,
Stimmen, die echte Antwort und Tokens gehören nie ins Log; ein Test prüft das für Bluffs
und Antwort.
