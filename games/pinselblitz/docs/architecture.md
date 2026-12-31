# Pinselblitz – Architektur

```text
lobby → choosing → drawing → reveal → choosing …
                                   └→ ended
```

- `core/src/board.ts`: Prüfen und Anwenden von Zeichenschritten (Server und Client).
- `core/src/rules.ts`: Vergleich der Tipps, Punkte, Buchstabenhilfen (rein).
- `server/src/models/`: flüchtige Räume, Spieler, Zeitgeber und Socket-Zuordnung.
- `server/src/managers/roundManager.ts`: Phasenübergänge und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person; entscheidet, wer den Begriff sieht.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/wordLibrary.ts`: Laden der Wortlisten und Auswahl der Begriffe.

## Entscheidungen

**Zeichenschritte statt ganzer Bilder.** Die Zeichnung ist nicht Teil von `RoomView`, sonst
würde jeder Tipp das ganze Bild an alle schicken. Server und Clients wenden dieselbe Funktion
`applyBoardOp` in derselben Reihenfolge an. Wer beitritt oder einen Schritt nicht anwenden kann,
holt sich mit `getBoard` den ganzen Stand.

**Die zeichnende Person sieht ihren Strich sofort.** Der Client wendet jeden Schritt zuerst selbst
an und schickt laufende Striche in Stücken alle 70 ms. Lehnt der Server einen ab, lädt der Client
das Bild neu.

**Die Uhr läuft auf dem Server.** Clients bekommen die Restzeit (`remainingMs`) statt einer
Uhrzeit, weil Handyuhren abweichen. `settleRoom` liefert, wann erneut geprüft werden muss; ein
Zeitgeber pro Raum deckt Zugende, Buchstabenhilfen und das Warten auf Getrennte ab.

**Der Durchschnitt fürs Zeichnen.** Eine Summe würde große Gruppen bevorzugen und das Zeichnen
wichtiger machen als das Raten. Wer die ganze Zeit getrennt war, zählt nicht mit.

**Knappe Tipps bleiben verborgen.** Sonst verriete ein Tippfehler den Begriff allen anderen.

**Logs** enthalten nur den Lebenszyklus, nie Begriffe oder Tipps.
