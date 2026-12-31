# Tierlist

Alle sortieren dieselben acht Dinge geheim in Stufen von S (am besten) bis D. Wer den Geschmack der
Gruppe am besten trifft, gewinnt. Für **3–12 Spieler**. Themen, Punkte und Gestaltung sind eigenständig.

## Spielablauf

1. Der Host wählt 2–10 Runden (Standard: 4) und startet ab drei verbundenen Spielern.
2. Eintrag für Eintrag erscheint oben, ein Tipp auf die Stufe ordnet ihn ein. Zum Verschieben tippt
   man den Eintrag an und dann die neue Stufe.
3. „Liste abgeben“ schickt die fertige Liste ab. Bis zur Auflösung lässt sie sich ändern.
4. Aus allen Listen entsteht die Gruppenliste: Je Eintrag zählt die mittlere Einordnung (Median).
5. Genau getroffen: **2 Punkte**, eine Stufe daneben: **1 Punkt**. Höchstens 16 pro Runde.

Sonderfälle:

- **Mitte zwischen zwei Stufen** (gerade Personenzahl): Beide Stufen gelten als Treffer. Der Eintrag
  steht in der besseren und trägt den Hinweis „A/B“.
- **Nur eine Liste:** Es gibt keine Punkte, weil der Vergleich fehlt.
- **Neu laden:** Die angefangene Liste bleibt im Browser-Tab erhalten.
- **Verbindungsabbruch:** Das Spiel wartet zehn Sekunden. Ist niemand verbunden, pausiert es.
- **Untätige Person:** Der Host kann ohne sie auflösen, sobald zwei Listen vorliegen.
- **Revanche:** Gespielte Themen kommen in derselben Party erst wieder, wenn alle dran waren.

Die Auflösung zeigt den größten Streitpunkt, das Endergebnis die zwei Personen mit den ähnlichsten
Listen. Dafür zählen nur Paare, die beide in mindestens der Hälfte der Runden abgegeben haben.

## Themen pflegen

`server/data/topics.<en|de>.csv`: je Zeile Titel (bis 60 Zeichen) und acht verschiedene Einträge (bis
28 Zeichen), durch Kommas getrennt, ohne Anführungszeichen. Zeilen mit `#` sind Kommentare. Beide
Dateien müssen dasselbe Thema in **derselben Zeile** haben, denn die Zeilennummer ist die ID. Keine
echten Personen und nichts, was Anwesende bewertet.

Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.
API: `docs/api.md`, Architektur: `docs/architecture.md`.
