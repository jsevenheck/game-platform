# Zeitstrahl

Was war zuerst? Alle ordnen gleichzeitig Ereignisse in eine gemeinsame Reihe ein, die mit jeder Runde
enger wird. Für **2–12 Spieler**. Das Prinzip ist weit verbreitet; Name, Ereignisse, Punkte und
Gestaltung sind eigenständig.

## Spielablauf

1. Der Host wählt 4–12 Runden (Standard: 8) und ein Zeitlimit: aus, 30 oder 60 Sekunden (Standard: 60).
2. Zu Beginn liegen drei Ereignisse mit Jahr auf dem Zeitstrahl.
3. Jede Runde erscheint ein neues Ereignis ohne Jahr. Alle tippen auf eine Lücke und legen sie mit
   „Hier einordnen“ fest. Bis zur Auflösung kann man sich umentscheiden.
4. Richtige Lücke: **2 Punkte**, die Lücke direkt daneben: **1 Punkt**.
5. Danach kommt das Ereignis mit seinem Jahr in die Reihe.

Sonderfälle:

- **Zeit abgelaufen oder übersprungen:** Eine angetippte Lücke zählt auch, wenn sie nicht festgelegt war.
- **Nahe Jahre:** In einer Partie liegen alle Ereignisse mindestens zwei Jahre auseinander. So kostet
  es keine Punkte, wenn Quellen um ein Jahr abweichen (etwa Premiere und Kinostart).
- **Verbindungsabbruch:** Das Spiel wartet zehn Sekunden. Ist niemand verbunden, pausiert es; nach der
  Rückkehr bleiben mindestens 15 Sekunden.
- **Untätige Person:** Der Host kann auflösen, sobald eine Person festgelegt hat.
- **Revanche:** Gespielte Ereignisse kommen in derselben Party erst wieder, wenn nicht mehr genug
  passende neue da sind.

## Ereignisse pflegen

`server/data/events.<en|de>.csv`: je Zeile `Jahr,Text` (bis 100 Zeichen, Kommas erlaubt), Jahre vor
Christus negativ. Zeilen mit `#` sind Kommentare. Beide Dateien müssen dasselbe Ereignis mit demselben
Jahr in **derselben Zeile** haben, denn die Zeilennummer ist die ID.

- Nur Ereignisse mit eindeutigem Jahr. Den Bezug nennen, wenn er wichtig ist („in den US-Kinos“).
- Das Jahr darf nicht im Text stehen.
- Keine Ereignisse, deren Jahr schon in Estimate abgefragt wird.

**Faktenprüfung (31.12.2026):** Die Jahre wurden automatisch mit den Datumsfeldern und Kategorien der
passenden DBpedia-Einträge abgeglichen. Das bestätigt, dass das Jahr dort vorkommt, nicht jede
Formulierung. Die Ereignisse ohne Treffer wurden einzeln per Websuche geprüft.

Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.
API: `docs/api.md`, Architektur: `docs/architecture.md`.
