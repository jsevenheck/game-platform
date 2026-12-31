# Spielideen: Priorität, Machbarkeit und Integration

Stand: 31.12.2026. Planungsgrundlage, noch nichts davon ist gebaut.

Bewertet sind 19 Spiele einer verglichenen Partyspiel-Seite anhand ihrer dort veröffentlichten
Kurzregeln (gespielt wurden sie nicht) und vier Kandidaten aus der früheren Recherche. Alle Titel
sind Arbeitstitel. Übernommen würden nur Spielprinzipien, nie Texte, Grafiken, Namen oder
Fragenlisten.

## Ergebnis auf einen Blick

**Empfohlene Reihenfolge:** Tierlist → Zeitstrahl → Wie gut kennst du mich? → Ein-Wort-Hinweise →
Kritzel-Galerie. Zahlenbluff und der Undercover-Modus sind kleine Erweiterungen vorhandener Spiele
und passen jederzeit dazwischen.

- **Nutzen:** Wie viel bringt es der Sammlung neu? (5 = echte Lücke, 1 = haben wir schon)
- **Machbarkeit:** Wie gut geht es mit unserer Technik und unseren Inhalten? (5 = problemlos)
- **Aufwand:** **S** = Modus in einem vorhandenen Spiel · **M** = neues Spiel in der Größe von
  Fingerzeig oder Herd Mentality (rund 2.000–2.500 Zeilen ohne Tests) · **L** = Größe von Pinselblitz
  (rund 3.400 Zeilen) oder ungewöhnlich viel Inhalt

Die Punkte sind Einschätzungen, keine Messwerte.

| Rang | Spiel                                            | Nutzen | Machbarkeit | Aufwand | Form                  |
| ---: | ------------------------------------------------ | :----: | :---------: | :-----: | --------------------- |
|    1 | Tierlist                                         |   5    |      5      |    M    | neues Spiel           |
|    2 | Zeitstrahl                                       |   4    |      4      |    M    | neues Spiel           |
|    3 | Wie gut kennst du mich?                          |   5    |      5      |    M    | neues Spiel           |
|    4 | Ein-Wort-Hinweise                                |   5    |      5      |    M    | neues Spiel           |
|    5 | Kritzel-Galerie                                  |   4    |      4      |    M    | neues Spiel           |
|    6 | Zahlenbluff                                      |   3    |      5      |    S    | Modus in Bluff Quiz   |
|    7 | Undercover-Modus                                 |   3    |      5      |    S    | Modus in Imposter     |
|    8 | Pointen-Duell                                    |   4    |      4      |    M    | neues Spiel           |
|    9 | Buchstabe für Buchstabe                          |   3    |      5      |    M    | neues Spiel           |
|   10 | Schnapp die Gruppe                               |   4    |      3      |    L    | neues Spiel           |
|   11 | Stadt, Land, Fluss                               |   4    |      3      |    M    | neues Spiel           |
|   12 | Würfelbluff                                      |   3    |      4      |    M    | neues Spiel           |
|   13 | Kartenreihen                                     |   3    |      4      |    M    | neues Spiel           |
|   14 | Kartenduell                                      |   3    |      3      |    L    | neues Spiel           |
|   15 | Eingekreist                                      |   3    |      3      |    L    | neues Spiel           |
|   16 | Heiß oder Kalt                                   |   4    |      2      |    L    | neues Spiel           |
|   17 | Höher oder Tiefer                                |   2    |      3      |    M    | nur mit eigenen Daten |
|    – | KI überlisten, Nicht auf der Liste               |   4    |      1      |    L    | zurückgestellt        |
|    – | Preis-Check, Song-Duelle                         |   2    |      1      |    L    | nicht umsetzen        |
|    – | Näher dran, Wellenlänge, Schwindler (Grundspiel) |   1    |      –      |    –    | vorhanden             |

## Was für jedes neue Spiel gilt

Der Einbau folgt [adding-a-new-game.md](adding-a-new-game.md) und ist für alle gleich:

- **Spielmodul** `games/<id>/` mit `core`, `server`, `ui-vue`, Tests und Dokumentation.
- **Anmeldung** in Server- und Client-Registry, Vite, Metriken, Dockerfile, CI, Akzentfarbe,
  Kartentexten und Regeln (de/en). Bei Pinselblitz waren das rund 20 Dateien außerhalb des
  Spielordners.
- **Geschenkt von der Plattform:** Lobby, Einladung, QR-Code, Wiedereinstieg, Host-Wechsel,
  Revanche, Regeldialog, Zwischenstand (`ScoreStandings`) und Einstellregler (`SettingStepper`).
- **Inhalte** immer als zwei Dateien (de/en). Sie sind bei den meisten Ideen die eigentliche Arbeit.
- **Fairness:** Der Server verschickt nie, was noch geheim ist (Jahr, Wort, Tipps der anderen).
- **Verbindungsabbruch:** Erst nach zehn Sekunden geht es ohne die Person weiter.
- **Bedienung** muss bei 320 px Breite und 200 % Schrift funktionieren, also Antippen statt
  zwingendem Ziehen.

Spiele importieren keinen Code voneinander. „Vorlage“ heißt unten deshalb: Aufbau übernehmen und
anpassen. Wird etwas zum dritten oder vierten Mal gebraucht, lohnt sich ein gemeinsames Modul.

## Empfohlene Spiele

### 1. Tierlist

**Ablauf:** Alle ordnen dieselben Einträge (etwa „Pizzabeläge“) geheim von S bis F ein. Die mittlere
Einordnung der Gruppe ist die Lösung. Je näher daran, desto mehr Punkte.

- **Warum:** Völlig neu in der Sammlung, alle spielen gleichzeitig, und die gemeinsame Rangliste
  liefert Gesprächsstoff.
- **Abgrenzung:** Auch bei Herd Mentality denkt man wie die Gruppe, gibt aber nur eine Antwort.
- **Integration:** Vorlage ist Herd Mentality (Eingabe, Auflösung, nächste Runde). Neu sind die
  Einordnung und die Berechnung der Mitte.
- **Oberfläche:** Eintrag antippen, Stufe antippen. Ziehen höchstens als Zusatz am Desktop.
- **Inhalte:** rund 60 Themen mit je 8 Einträgen pro Sprache. Es sind Meinungen, also keine
  Faktenprüfung.
- **Personen:** 3–12. Zu zweit gibt es keine sinnvolle Gruppenmeinung.
- **Risiko:** gering. Vorab zu klären: die Mitte bei gerader Personenzahl und ob die eigene Stimme
  mitzählt.

### 2. Zeitstrahl

**Ablauf:** Eine gemeinsame Reihe beginnt mit einem Ereignis samt Jahr. Jede Runde sehen alle dasselbe
neue Ereignis ohne Jahr und wählen geheim die passende Lücke. Danach kommt es in die Reihe, und die
Lücken werden enger.

- **Warum:** Schnell verstanden, alle spielen gleichzeitig, und es wird von selbst schwerer.
- **Abgrenzung:** Estimate enthält viele Jahresfragen (39 von 135 nach Stichwortsuche). Das Prinzip
  ist anders, das Thema ähnlich. Deshalb auch Filme, Erfindungen, Spiele und Marken aufnehmen und
  Ereignisse aus Estimate weglassen.
- **Integration:** Vorlage ist Fingerzeig (alle wählen, dann Auflösung), dazu die serverseitige Uhr
  aus Pinselblitz.
- **Oberfläche:** senkrechte Liste mit antippbaren Lücken, auf dem Handy scrollbar.
- **Inhalte:** mindestens 150 Ereignisse. Jedes Jahr muss belegt sein, strittige Datierungen fallen
  weg. In einer Partie darf kein Jahr doppelt vorkommen.
- **Personen:** 2–12.
- **Abweichung vom Vorbild:** Dort scheidet nach drei Fehlern aus, wer keine Leben mehr hat. Besser:
  feste Kartenzahl und Punkte, damit niemand zusehen muss. Leben höchstens als Option.
- **Risiko:** mittel, wegen der Faktenprüfung.

### 3. Wie gut kennst du mich?

**Ablauf:** Eine Person beantwortet geheim eine Frage über sich und darf die Antwortmöglichkeiten
vorher anpassen. Die anderen raten, was sie gewählt hat. Dann wechselt der Stuhl.

- **Warum:** Das persönlichste Spiel der Liste, geht auch zu zweit.
- **Abgrenzung:** Fingerzeig fragt „Wer von uns …?“, hier geht es um eine einzelne Person.
- **Integration:** Vorlage ist Peilung (wechselnde Rolle, geheime Vorgabe, alle anderen tippen).
- **Inhalte:** rund 120 Fragen mit je 4 Antworten. Keine Faktenprüfung, aber Fingerspitzengefühl:
  nichts, was bloßstellt. Eine Frage muss sich austauschen lassen.
- **Personen:** 2–10. In großen Runden dauert ein Durchgang lange.
- **Risiko:** gering. Eigene Texte werden wie bei Bluff Quiz geprüft und nicht gespeichert.

### 4. Ein-Wort-Hinweise

**Ablauf:** Eine Person soll ein Wort erraten. Alle anderen schreiben je einen Ein-Wort-Hinweis, und
gleiche Hinweise fallen weg.

- **Warum:** Gemeinsam statt gegeneinander. Das gibt es bisher nur als Modus in Peilung.
- **Integration:** Ablauf wie Peilung, Vergleich gleicher Hinweise wie in Herd Mentality, Prüfung des
  geratenen Worts wie in Pinselblitz.
- **Inhalte:** rund 300 Wörter. Die Pinselblitz-Wortliste taugt als Ausgangspunkt.
- **Personen:** 3–10.
- **Risiko:** gering. „Hund“ und „Hunde“ erkennt der Computer nicht sicher als gleich, deshalb darf
  die Gruppe Hinweise selbst streichen.

### 5. Kritzel-Galerie

**Ablauf:** Alle zeichnen dasselbe Thema. In einer anonymen Galerie stimmen alle für das beste fremde
Bild ab und vergeben Sticker wie „am lustigsten“.

- **Warum:** Alle zeichnen gleichzeitig, und auch schlechte Bilder können gewinnen.
- **Abgrenzung:** Mit Kritzelagent, Krakelpost und Pinselblitz wäre es das vierte Zeichenspiel.
  Deshalb nur Platz 5.
- **Integration:** Vorlage ist Krakelpost, weil dort fertige Bilder abgeschickt werden. Die
  Live-Übertragung aus Pinselblitz wird nicht gebraucht. Beim vierten Zeichenspiel sollte die
  Zeichenfläche in ein gemeinsames Modul wandern.
- **Inhalte:** rund 120 Themen, dazu Sonderregeln wie „nur ein Strich“.
- **Personen:** 3–12. Zu zweit steht der Urheber fest.
- **Risiko:** mittel. Bei 12 Personen kommen 12 Bilder auf einmal, also einzeln nachladen wie bei
  Krakelpost.

## Kleine Erweiterungen vorhandener Spiele

### 6. Zahlenbluff (Modus in Bluff Quiz)

Alle erfinden eine glaubwürdige falsche Zahl und suchen danach die echte.

- **Integration:** Bluff Quiz kann diesen Ablauf schon. Neu sind Zahleneingabe, Sortierung nach Größe
  und ein Schalter in der Lobby.
- **Inhalte:** eigene Fragen mit überraschenden Zahlen. Teile von Estimate passen, bekannte Jahre
  nicht.
- **Offen:** Zu ähnliche Zahlen brauchen eine Regel, und bei zwei bis drei Personen müsste das Spiel
  eigene Bluffs ergänzen.

### 7. Undercover-Modus (Imposter)

Der Infiltrator bekommt statt nichts ein ähnliches Wort und weiß nicht, dass er es ist.

- **Integration:** neuer Lobby-Schalter und geänderte Rollenanzeige. Vor der Auflösung darf die
  Oberfläche keinen Hinweis auf die Rolle geben.
- **Inhalte:** rund 150 Wortpaare. Die gemeinsame Wortliste hat keine Paare, von Personen
  eingereichte Wörter fallen in diesem Modus also weg.

### Estimate: Nähe belohnen

Kein eigenes Spiel, aber eine brauchbare Idee: Heute bekommt nur der nächste Tipp einen Punkt.
Optional könnten alle nach Nähe punkten, dann lohnt sich auch ein guter zweiter Platz.

## Zweite Reihe

| Spiel                       | Ablauf                                                            | Integration                                                                    | Was dagegen spricht                                                                                                      |
| --------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| **Pointen-Duell**           | Zwei Personen ergänzen dieselbe Vorlage, der Rest stimmt ab.      | Vorlage Bluff Quiz, neu ist die Paarung.                                       | Steht und fällt mit guten Vorlagen, etwa 150 pro Sprache.                                                                |
| **Buchstabe für Buchstabe** | Ein Wort deckt sich auf, wer früh rät, punktet mehr. Ein Versuch. | Verdecktes Wort, Uhr und Wortvergleich nach Pinselblitz.                       | Nahe an der Raterolle von Pinselblitz. Kaum Austausch untereinander.                                                     |
| **Schnapp die Gruppe**      | Vier zusammengehörige Wörter im Raster zuerst finden.             | Neue Logik für gleichzeitige Zugriffe, der Server entscheidet die Reihenfolge. | Jedes Raster braucht Handarbeit und genau eine Lösung, und zwar pro Sprache neu. Langsame Verbindungen sind im Nachteil. |
| **Stadt, Land, Fluss**      | Ein Buchstabe, fünf Kategorien, dann STOPP.                       | Eingabe neu, Vergleich gleicher Antworten wie Herd Mentality.                  | Das Vorbild prüft per KI. Ohne sie muss die Gruppe über strittige Antworten abstimmen. Viel Tippen am Handy.             |
| **Würfelbluff**             | Verdeckt würfeln, überbieten oder anzweifeln.                     | Zugfolge wie Scout, keine Inhalte nötig.                                       | Wer ausscheidet, wartet.                                                                                                 |
| **Kartenreihen**            | Alle legen gleichzeitig eine Karte an vier Reihen an.             | Kartenlogik nach Scout, keine Inhalte nötig.                                   | Vier Reihen auf 320 px sind eng. Eigener Name und eigene Gestaltung nötig.                                               |

## Dritte Reihe: möglich, aber teuer

| Spiel                 | Machbarer Weg                                                                         | Warum so weit hinten                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Kartenduell**       | Tiere und Länder mit eigenen Datensätzen, ohne Fotos.                                 | Rund 40 Karten mit je fünf geprüften Werten pro Satz, die teils veralten.                                                                      |
| **Eingekreist**       | Nur Länder: Kontinent, Einwohner, Fläche, Entfernung.                                 | Vollständige Daten nötig. Jeder rätselt eher für sich. Quellenangaben je nach Lizenz.                                                          |
| **Heiß oder Kalt**    | Wortnähe vorab berechnen und als Dateien ausliefern, damit im Betrieb keine KI läuft. | Große Dateien, zwei Sprachen, und die Rangfolge wirkt oft unlogisch. Lizenz der Wortdaten vorher prüfen. Erst ein Versuch mit wenigen Wörtern. |
| **Höher oder Tiefer** | Mit eigenen, stabilen Zahlen statt Streamingdaten, etwa Flächen und Höhen.            | Dann sehr nah an Estimate und Zeitstrahl.                                                                                                      |

## Nicht umsetzen oder zurückstellen

- **KI überlisten, Nicht auf der Liste:** Beide leben von einer KI. Das bedeutet laufende Kosten, einen
  API-Schlüssel im Betrieb, Wartezeiten, Ausfälle und die Weitergabe von Spielertexten an einen
  Dienst. Erst sinnvoll nach einer Grundsatzentscheidung für KI.
- **Preis-Check:** Preise veralten und unterscheiden sich je Land. Produktfotos brauchen Rechte.
- **Song-Duelle:** Musik braucht Lizenzen oder die Anbindung eines Musikdienstes. Unsere
  Sicherheitsregeln (CSP) lassen außerdem keine fremden Medien zu.

## Bereits vorhanden

| Vorbild     | Bei uns  | Unterschied                                                                          |
| ----------- | -------- | ------------------------------------------------------------------------------------ |
| Näher dran  | Estimate | Dort Punkte nach Nähe und 30 Sekunden Zeit, bei uns ein Punkt für den nächsten Tipp. |
| Wellenlänge | Peilung  | Gleiches Prinzip. Bei uns zusätzlich gemeinsam als Team.                             |
| Schwindler  | Imposter | Dort zusätzliche Modi, siehe Undercover-Modus.                                       |

## Vorschlag für die Umsetzung

1. **Tierlist** bauen und in einer echten Runde ausprobieren.
2. **Zeitstrahl**, parallel dazu die Ereignisliste prüfen.
3. **Wie gut kennst du mich?** und **Ein-Wort-Hinweise**. Beide teilen sich den Ablauf mit Peilung.
4. **Zahlenbluff** und **Undercover-Modus** als kleine Ergänzungen.
5. Danach neu bewerten: Was wurde wirklich gespielt? Erst dann über das vierte Zeichenspiel und die
   zweite Reihe entscheiden.
