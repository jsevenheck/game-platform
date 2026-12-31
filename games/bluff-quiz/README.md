# Bluff Quiz

Bluff Quiz ist ein Bluff-Partyspiel für **3–10 Spieler**: Zu einer kuriosen Frage denken
sich alle eine glaubwürdige falsche Antwort aus und suchen danach unter allen Bluffs die
echte. Das Prinzip ist von Spielen wie „Balderdash“ und „Fibbage“ bekannt; Name, Fragen,
Punkte und Gestaltung sind eigenständig.

## Spielablauf

1. Der Host wählt 1–15 Fragen (Standard: 5) und den Modus und startet ab drei verbundenen Spielern.
2. Alle schreiben gleichzeitig und geheim einen Bluff.
3. Die Bluffs erscheinen gemischt mit der echten Antwort. Alle wählen eine Antwort, der
   eigene Bluff ist gesperrt.
4. Nach der letzten Stimme folgt automatisch die Auflösung. Der Host schaltet weiter.

| Ereignis                               | Punkte |
| -------------------------------------- | ------ |
| Echte Antwort gefunden                 | 2      |
| Pro Person, die auf den Bluff fällt    | 1      |
| Echte Antwort selbst als Bluff notiert | 3      |

Im Modus **Zahlenbluff** ist jede Antwort eine ganze Zahl. Tausenderpunkte sind beim Tippen
erlaubt und werden für alle gleich angezeigt; beim Abstimmen stehen die Zahlen der Größe
nach. Als gewusst zählt nur die exakte Zahl.

Sonderfälle:

- **Echte Antwort geschrieben:** Die Eingabe wird angenommen, die Person setzt bei der
  Abstimmung aus. Eine Ablehnung würde unbegrenztes Raten erlauben.
- **Gleiche Bluffs** werden zusammengelegt; jede beteiligte Person erhält die vollen Punkte.
- **Verbindungsabbruch:** Das Spiel wartet zehn Sekunden, bevor es ohne die Person
  weitergeht. Ist niemand verbunden, pausiert es.
- **Untätige Person:** Der Host kann ohne sie fortfahren, sobald zwei Bluffs bzw. eine
  Stimme vorliegen.
- **Revanche:** Bereits gespielte Fragen kommen in derselben Party erst wieder, wenn der
  Vorrat aufgebraucht ist.

## Fragen pflegen

Die Fragen liegen in `server/data/questions.<en|de>.csv` mit den Spalten
`question,answer,aliases` (weitere Schreibweisen der echten Antwort, getrennt durch `|`).

- Beide Dateien müssen dieselben Fragen in **derselben Zeile** enthalten, denn die
  Zeilennummer ist die ID.
- Die Antwort ist höchstens 60 Zeichen lang und verrät sich weder durch Grammatik noch
  durch Länge. Einen Artikel am Anfang entfernt das Spiel bei Antwort und Bluffs selbst.
- Nur belegbare Fakten verwenden, umstrittene Anekdoten vermeiden.

Der Zahlenbluff hat eigene Dateien `numbers.<en|de>.csv` (`question,answer`), ebenfalls mit
gleicher Reihenfolge. Antworten sind ganze Zahlen ohne Trennzeichen. Keine Jahreszahlen, sie
bekämen einen Tausenderpunkt, und nichts, was sich laufend ändert.

Ungültige Zeilen werden übersprungen; ohne gültige Fragen startet der Server nicht. Nach
Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.

- Core: `core/src/`
- Server: `server/src/`
- Vue-Client: `ui-vue/src/`
- API: `docs/api.md`
- Architektur: `docs/architecture.md`
