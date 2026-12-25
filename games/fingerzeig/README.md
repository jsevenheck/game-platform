# Fingerzeig

Fingerzeig ist ein Partyspiel nach dem Prinzip „Wer würde am ehesten …?“ für
**3–20 Spieler**. Alle zeigen geheim auf eine Person; wer mit der Mehrheit zeigt, punktet.
Das Prinzip ist als Partyspiel weit verbreitet; Name, Fragen, Punkte und Gestaltung sind
eigenständig.

## Spielablauf

1. Der Host wählt 3–20 Runden (Standard: 8) und startet ab drei verbundenen Spielern.
2. Alle tippen auf die Person, die am besten zur Frage passt. Die eigene Person ist erlaubt.
   Bis zur Auflösung lässt sich die Wahl ändern.
3. Nach der letzten Stimme folgt automatisch die Auflösung: Wer hat auf wen gezeigt?
4. Wer auf die Person mit den meisten Stimmen gezeigt hat, bekommt **1 Punkt**.

Sonderfälle:

- **Gleichstand:** Alle Personen mit den meisten Stimmen zählen als Mehrheit.
- **Keine Einigkeit:** Hat niemand mindestens zwei Stimmen, gibt es keine Punkte.
- **Verbindungsabbruch:** Das Spiel wartet zehn Sekunden, bevor es ohne die Person
  weitergeht. Man kann trotzdem auf sie zeigen. Ist niemand verbunden, pausiert das Spiel.
- **Untätige Person:** Der Host kann ohne sie auflösen, sobald zwei Stimmen vorliegen.
- **Revanche:** Gespielte Fragen kommen in derselben Party erst wieder, wenn der Vorrat
  aufgebraucht ist.

Am Ende zeigt das Spiel zusätzlich, wer insgesamt am häufigsten gewählt wurde.

## Fragen pflegen

Die Fragen liegen in `server/data/prompts.<en|de>.txt`, eine pro Zeile, höchstens 160
Zeichen. Zeilen mit `#` am Anfang sind Kommentare. Beide Dateien müssen dieselbe Frage in
**derselben Zeile** enthalten, denn die Zeilennummer ist die ID. Die Fragen sollen necken,
nicht verletzen: keine Themen wie Aussehen, Herkunft, Gesundheit oder Geld.

Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.
API: `docs/api.md`, Architektur: `docs/architecture.md`.
