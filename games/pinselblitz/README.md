# Pinselblitz

Pinselblitz ist ein Zeichen-Ratespiel für **3–16 Spieler**: Eine Person zeichnet live einen
Begriff, alle anderen tippen gleichzeitig ihre Tipps. Das Prinzip ist von Montagsmaler,
Pictionary und skribbl.io bekannt; Name, Begriffe, Punkte und Gestaltung sind eigenständig.

## Spielablauf

1. Der Host wählt 1–3 Bilder pro Person (Standard: 2) und 40–120 Sekunden Zeichenzeit
   (Standard: 80).
2. Reihum bekommt jemand drei Begriffe zur Auswahl. Nach 15 Sekunden wählt das Spiel.
3. Die Zeichnung erscheint Strich für Strich bei allen. Die Zahl der Buchstaben ist sichtbar;
   nach der halben Zeit und nach drei Vierteln wird je ein Buchstabe aufgedeckt (ab drei bzw.
   sechs Buchstaben).
4. Der Zug endet, wenn alle richtig liegen oder die Zeit um ist. Die Auflösung läuft nach
   12 Sekunden von selbst weiter, der Host kann früher weiterschalten.

| Ergebnis        | Punkte                                           |
| --------------- | ------------------------------------------------ |
| Richtig geraten | 100, gleichmäßig fallend bis 40 am Ende          |
| Gezeichnet      | Durchschnitt der anderen (nicht erraten zählt 0) |

Tipps:

- Groß- und Kleinschreibung, Leerzeichen, Bindestriche, Artikel und `ä`/`ae` sind egal.
- Fehlt nur ein Buchstabe oder steckt der Begriff in einem längeren Tipp, heißt es „knapp“.
  Solche Tipps sehen nur die Person selbst und alle, die den Begriff schon kennen.

Sonderfälle:

- **Zeichnende Person weg:** Nach zehn Sekunden Trennung endet der Zug; bereits erratene Punkte
  bleiben. Vor der Wortwahl entfällt der Zug.
- **Alle weg:** Das Spiel wartet. Wer zurückkommt, hat noch mindestens etwas Restzeit.
- **Unpassendes Bild oder Begriff:** Der Host kann den Zug überspringen.
- **Revanche:** Angebotene Begriffe kommen in derselben Party erst wieder, wenn der Vorrat
  aufgebraucht ist.

## Begriffe pflegen

Die Begriffe liegen in `server/data/words.<en|de>.txt`, einer pro Zeile, weitere akzeptierte
Antworten mit `|` getrennt: `Fahrrad|Rad`. Zeilen mit `#` sind Kommentare. Dieselbe Zeile muss in
beiden Dateien denselben Begriff enthalten, weil die Zeilennummer die ID ist. Ungültige und
doppelte Zeilen werden beim Start mit einer Warnung übersprungen.

Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.
API: `docs/api.md`, Architektur: `docs/architecture.md`.
