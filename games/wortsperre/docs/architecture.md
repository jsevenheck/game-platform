# Wortsperre – Architektur

```text
lobby → ready → explaining → turnEnd → ready …
                                     └→ ended
```

- `core/src/rules.ts`: Punkte, Zugzahl und Teamregeln (rein).
- `server/src/models/`: flüchtige Räume, Spieler, Zeitgeber und Socket-Zuordnung.
- `server/src/managers/roundManager.ts`: Phasenübergänge und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person; entscheidet, wer die Karte sieht.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/cardLibrary.ts`: Laden der CSV-Dateien und Auswahl der Karten.

## Entscheidungen

**Die Uhr läuft auf dem Server.** Clients bekommen die Restzeit (`remainingMs`) statt einer
Uhrzeit, weil Handyuhren abweichen. `settleRoom` liefert, wann erneut geprüft werden muss; ein
Zeitgeber pro Raum deckt damit das Zugende und das Warten auf Getrennte ab.

**Aktionen nennen die Karte.** Zwei Personen können gleichzeitig drücken. Die `cardId`
verhindert, dass der zweite Druck die nächste Karte trifft. Zusätzlich sperrt die UI die Knöpfe
kurz, sobald eine neue Karte erscheint.

**Korrektur nach dem Zug.** Während die Uhr läuft, würde Streit Zeit kosten. Deshalb zählt
erst jeder Druck, und der Host korrigiert in der Übersicht.

**Eigene Karten je Sprache.** Verbotene Wörter lassen sich nicht eins zu eins übersetzen. Die
IDs enthalten deshalb die Sprache.

**Logs** enthalten nur den Lebenszyklus, nie Begriffe oder verbotene Wörter.
