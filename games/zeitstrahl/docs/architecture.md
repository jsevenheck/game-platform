# Zeitstrahl – Architektur

```text
lobby → placing → reveal → placing …
                         └→ ended
```

- `core/src/rules.ts`: richtige Lücke und Punkte (rein).
- `server/src/managers/roundManager.ts`: Phasenübergänge, Uhr und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person ohne Jahr und fremde Tipps.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/eventLibrary.ts`: Laden der Ereignisse und Auswahl mit Mindestabstand.

## Entscheidungen

**Die Uhr läuft auf dem Server.** `settleRoom` liefert, wann wieder zu prüfen ist; ein Timer pro Raum
deckt Uhr und Wartezeit für Getrennte ab. Clients bekommen die Restzeit statt einer Uhrzeit, weil
Geräteuhren abweichen.

**Jeder Tipp geht an den Server.** So übersteht die Wahl ein Neuladen und zählt bei Zeitablauf. Das
Festlegen ist ein zweiter Tipp, weil man in einer langen Liste leicht danebentippt.

**Drei Ereignisse zu Beginn.** Bei nur einem gäbe es zwei Lücken, und jeder Fehlgriff läge „direkt
daneben“.

**Das neue Ereignis kommt erst mit der nächsten Runde in `timeline`.** Während der Auflösung fügt die
Oberfläche es selbst ein, damit die Lücken in `result` zur gezeigten Reihe passen.

**Logs** enthalten nur den Lebenszyklus, nie Jahre oder Tipps.
