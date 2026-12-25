# Wortsperre

Wortsperre ist ein Erklärspiel für zwei Teams und **4–16 Spieler**: Eine Person erklärt laut
Begriffe und darf dabei fünf Wörter nicht benutzen. Das Prinzip ist vom Gesellschaftsspiel
„Tabu“ bekannt; Name, Karten, Punkte und Gestaltung sind eigenständig. Alle müssen sich hören
können, also am selben Ort sein oder miteinander telefonieren.

## Spielablauf

1. Die Teams werden automatisch gleichmäßig besetzt. Jede Person kann wechseln, der Host kann
   mischen. Jedes Team braucht mindestens zwei Verbundene.
2. Der Host wählt 1–3 Züge pro Person (Standard: 2) und 30–120 Sekunden pro Zug (Standard: 60).
3. Die Teams wechseln sich ab. Wer erklärt, startet die Uhr selbst und sieht dann die Karte.
   Das andere Team sieht sie auch, das eigene nicht.
4. Nach Ablauf der Zeit zeigt eine Übersicht alle Karten. Der Host kann strittige Ergebnisse
   korrigieren, auch die Karte, die beim Ablauf noch offen war.

| Ergebnis                                    | Punkte |
| ------------------------------------------- | ------ |
| Richtig (drückt die erklärende Person)      | +1     |
| Übersprungen (drückt die erklärende Person) | 0      |
| „Verboten!“ (drückt das andere Team)        | −1     |

Der Punktestand kann negativ werden. Bei Gleichstand endet das Spiel unentschieden.

Sonderfälle:

- **Ungleiche Teams:** Beide Teams haben gleich viele Züge; im kleineren kommt jemand öfter dran.
- **Erklärende Person weg:** Vor dem Start der Uhr übernimmt nach zehn Sekunden Trennung
  jemand aus demselben Team. Ist dort niemand verbunden, entfällt der Zug. Der Host kann auch
  selbst jemand anderes erklären lassen. Eine laufende Uhr läuft weiter.
- **Revanche:** Gespielte Karten kommen in derselben Party erst wieder, wenn der Vorrat
  aufgebraucht ist.

## Karten pflegen

Die Karten liegen in `server/data/cards.<en|de>.csv`, eine pro Zeile: der Begriff, dann genau
fünf verbotene Wörter, durch Kommas getrennt, je höchstens 30 Zeichen. Beide Sprachen haben
eigene Karten. Ungültige und doppelte Zeilen werden beim Start mit einer Warnung übersprungen.

Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.
API: `docs/api.md`, Architektur: `docs/architecture.md`.
