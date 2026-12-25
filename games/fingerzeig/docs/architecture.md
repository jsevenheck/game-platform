# Fingerzeig – Architektur

```text
lobby → voting → reveal → voting …
                        └→ ended
```

- `core/src/rules.ts`: Auszählung und Punkte (rein).
- `server/src/models/`: flüchtige Räume, Spieler und Socket-Zuordnung.
- `server/src/managers/roundManager.ts`: Phasenübergänge und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person ohne fremde Stimmen.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/promptLibrary.ts`: Laden der Textdateien und Auswahl der Fragen.

## Entscheidungen

**Ein Tipp genügt.** Die Wahl zählt sofort und bleibt bis zur Auflösung änderbar. Das ist
schneller als Auswählen und Bestätigen und verzeiht trotzdem Fehltipps. Nur die letzte
Stimme löst sofort auf.

**`round` in jeder Stimme.** Die Ziele sind in jeder Runde dieselben Personen. Ohne die
Rundennummer würde ein verspäteter Tipp in der nächsten Runde zählen.

**Abwesende Personen** zählen zehn Sekunden weiter mit (`createAbsentPlayerRecheck`). Waren
alle getrennt, beginnt die Frist bei der ersten Rückkehr für die übrigen neu.

**Logs** enthalten nur den Lebenszyklus, nie wer auf wen gezeigt hat.
