# Peilung

Peilung ist ein Hinweis- und Einschätzungsspiel für **2–12 Spieler**. Eine Person sieht
eine geheime Stelle auf einer Skala zwischen zwei Gegensätzen und gibt einen Hinweis, die
anderen peilen die Stelle an. Das Prinzip ist vom Brettspiel „Wavelength“ bekannt; Name,
Skalen, Punkte und Gestaltung sind eigenständig.

## Spielablauf

1. Der Host wählt den Modus und 1–3 Hinweise pro Person (Standard: 1).
2. Reihum sieht eine Person die geheime Stelle, etwa zwischen „Kalt“ und „Heiß“, und gibt
   einen Hinweis: höchstens 40 Zeichen, keine Zahlen. Eine unpassende Skala darf sie einmal
   pro Runde tauschen.
3. Die anderen schieben ihren Regler an die vermutete Stelle und legen ihn fest.
4. Nach dem letzten Tipp folgt automatisch die Auflösung.

| Abstand zur Stelle (Skala 0–100) | Punkte |
| -------------------------------- | ------ |
| 0–4                              | 4      |
| 5–9                              | 3      |
| 10–15                            | 2      |
| 16–22                            | 1      |
| mehr                             | 0      |

- **Gemeinsam** (Standard): Jede Runde bringt dem Team den gerundeten Durchschnitt aller
  Tipps. Am Ende steht eine Bewertung anhand der möglichen Punkte.
- **Gegeneinander** (ab 3 Personen): Alle sammeln eigene Punkte. Wer den Hinweis gibt,
  bekommt den gerundeten Durchschnitt der anderen.

Sonderfälle:

- **Hinweisgeber weg oder ohne Idee:** Nach zehn Sekunden Trennung wird die Runde
  übersprungen; der Host kann sie auch selbst überspringen. Sie zählt dann nicht.
- **Fehlende Tipps:** Getrennte Personen werden nach zehn Sekunden nicht mehr abgewartet.
  Ab einem Tipp kann der Host ohne die übrigen auflösen. Ohne Verbindung pausiert das Spiel.
- **Revanche:** Gespielte Skalen kommen in derselben Party erst wieder, wenn der Vorrat
  aufgebraucht ist.

## Skalen pflegen

Die Skalen liegen in `server/data/scales.<en|de>.csv`, eine pro Zeile als `links,rechts`,
je Seite höchstens 40 Zeichen und ohne weiteres Komma. Beide Dateien müssen dieselbe Skala
in **derselben Zeile** enthalten, denn die Zeilennummer ist die ID.

Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.
API: `docs/api.md`, Architektur: `docs/architecture.md`.
