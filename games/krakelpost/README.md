# Krakelpost

Krakelpost ist „Stille Post“ zum Zeichnen für **4–12 Spieler**: Aus einem Satz wird eine
Zeichnung, daraus eine Beschreibung, daraus wieder eine Zeichnung. Das Prinzip ist von
Spielen wie „Telestrations“ und „Gartic Phone“ bekannt; Name, Texte und Gestaltung sind
eigenständig.

## Spielablauf

1. Der Host wählt die höchste Blattzahl (3–12, Standard 8) und die Zeichenzeit (30–180
   Sekunden, Standard 90) und startet ab vier verbundenen Spielern.
2. Alle schreiben gleichzeitig einen Satz. Wem nichts einfällt, der holt sich einen Vorschlag.
3. Jede Kette wandert reihum weiter. Wer einen Text bekommt, zeichnet ihn; wer eine Zeichnung
   bekommt, beschreibt sie. Zu sehen ist immer nur das letzte Blatt.
4. Am Ende deckt der Host Kette für Kette und Blatt für Blatt auf. Danach können alle die
   Ketten noch einmal durchsehen.

Punkte gibt es nicht. Eine Kette hat nie mehr Blätter als Mitspieler, damit niemand
dieselbe Kette zweimal bekommt.

Sonderfälle:

- **Zeit abgelaufen:** Der angefangene Text oder die angefangene Zeichnung wird abgegeben.
  Für Texte gibt es immer 60 Sekunden.
- **Nichts abgegeben:** Die nächste Person bekommt dasselbe Blatt. Fehlt schon der erste
  Satz, setzt das Spiel einen Vorschlag ein.
- **Verbindungsabbruch:** Nach zehn Sekunden wartet das Spiel nicht mehr auf die Person. Sie
  kann jederzeit zurückkommen; ein Entwurf bleibt im selben Browser-Tab erhalten.
- **Niemand verbunden:** Die Uhr steht. Nach der Rückkehr bleiben mindestens 15 Sekunden.

## Satzvorschläge pflegen

Die Vorschläge liegen in `server/data/ideas.<en|de>.txt`, ein Satz pro Zeile, höchstens 100
Zeichen. Pro Sprache sind mindestens 60 nötig, damit in einer vollen Runde alle fünf
verschiedene bekommen. Eine Party bekommt beim nächsten Spiel zuerst Sätze, die sie noch
nicht gesehen hat. Nach Änderungen muss der Server neu gestartet bzw. neu gebaut werden.

## Entwicklung

Das Spiel ist ein internes Plattformmodul und wird nur über den Party-Ablauf gestartet.

- Core: `core/src/`
- Server: `server/src/`
- Vue-Client: `ui-vue/src/`
- API: `docs/api.md`
- Architektur: `docs/architecture.md`
