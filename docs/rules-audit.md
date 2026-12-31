# Regel-Audit der bestehenden Spiele

## Umfang

Dieser Audit beschreibt den aktuellen Regelstand der sechzehn integrierten Spiele. Er trennt
regelnahe Adaptionen von eigenständigen Plattformvarianten und kennzeichnet bekannte
Abweichungen ausdrücklich. Das ist keine juristische Marken- oder Copyright-Bewertung.

## Ergebnisübersicht

| Spiel          | Einordnung                                   | Aktueller Status                                    |
| -------------- | -------------------------------------------- | --------------------------------------------------- |
| Flip 7         | Regelnahe Adaption von The Op                | Regelnahe Umsetzung; Deck-/Kartenfluss dokumentiert |
| Scout          | Regelnahe Adaption von Oink Games            | Regelnahe Umsetzung einschließlich 2-Spieler-Modus  |
| Herd Mentality | Regelnahe Adaption von Big Potato            | Gleichstand und Tiebreaker implementiert            |
| Secret Signals | Eigenständige Codenames-inspirierte Variante | Bewusste Plattformvariante                          |
| Blackout       | Eigenständiges Plattformspiel                | Keine externe Regelvorlage                          |
| Imposter       | Eigenständige Social-Deduction-Variante      | Maximal ein Hochstapler unterstützt                 |
| Estimate       | Eigenständiges Schätzspiel                   | Keine externe Regelvorlage                          |
| Kritzelagent   | Eigenständiges Zeichen-/Deduktionsspiel      | Keine externe Regelvorlage                          |
| Bluff Quiz     | Eigenständiges Bluff-Quiz                    | Keine externe Regelvorlage                          |
| Krakelpost     | Eigenständige Stille-Post-Variante           | Keine externe Regelvorlage                          |
| Fingerzeig     | Eigenständiges „Wer würde eher“-Spiel        | Keine externe Regelvorlage                          |
| Peilung        | Eigenständiges Skalen-Ratespiel              | Keine externe Regelvorlage                          |
| Wortsperre     | Eigenständiges Team-Erklärspiel              | Keine externe Regelvorlage                          |
| Pinselblitz    | Eigenständiges Zeichen-Ratespiel             | Keine externe Regelvorlage                          |
| Tierlist       | Eigenständiges Meinungsspiel                 | Keine externe Regelvorlage                          |
| Zeitstrahl     | Eigenständiges Ordnungsspiel                 | Keine externe Regelvorlage                          |

## Quellen und Prüfpunkte

### Flip 7

Quellen: [The Op – Flip 7](https://theop.games/products/flip-7) und
[The Op – Flip 7 FAQs](https://theop.games/pages/flip-7-faqs).

Die Umsetzung verwendet das 94-Karten-Deck, 3–18 Spieler, das Ziel von 200 Punkten,
doppelte Nummern als Bust, Flip 7, Modifier, Freeze, Flip Three und Second Chance.
Der Kartenfluss folgt dabei diesen Regeln:

- Die erste Runde startet mit einem gemischten Deck. In späteren Runden wird der
  verbleibende Stapel weitergereicht; die Karten der abgeschlossenen Runde werden nicht
  vollständig zurückgemischt.
- Ist der Nachziehstapel leer, werden nur eligible Karten aus dem Ablagestapel gemischt.
  Karten vor Spielern — auch vor bereits gebusteten Spielern — bleiben außerhalb des
  Nachziehstapels.
- Nach einem Flip Three für eine andere Person geht es links von der Person weiter, die die
  Karte gezogen hat ([Dized-FAQ](https://rules.dized.com/game/dPDRM857TU-BFRF7LzGE0g/faq)).
- Zurückgestellte Action-Karten werden bei Bust oder Flip 7 in den Ablagestapel gelegt.
- Wenn während der Startausteilung alle Spieler eingefroren sind, wird die Runde beendet,
  statt in einer nicht spielbaren Phase zu verbleiben.

Diese Sonderfälle sind durch Servertests abgedeckt. 200 Punkte sind der
Standard; der Host kann das Ziel in der Lobby von 100 bis 500 Punkten einstellen.

### Scout

Quelle: [Oink Games – Scout](https://oinkgames.com/en/games/analog/scout).

Spielerzahl, doppelseitige Karten, Spielerzahl-spezifische Deckauswahl, Handgrößen,
Reihenfolge der Karten, Set-vor-Run bei gleicher Kartenzahl, Scout/Scout & Show,
Rundenrotation und Scoring mit Handkartenstrafe sind im Code dokumentiert und getestet.

**2-Spieler-Modus** nach der [Regelübersicht für zwei Personen](https://www.boardgamesbot.com/assets/games-library/scout/manual_eng.pdf)
und dem [Regelheft auf RulesPal](https://www.rulespal.com/scout/rulebook): drei Scout-Marker
pro Runde, kein Scout & Show. Jedes Scouten kostet einen Marker, der andere bekommt nichts,
und wer scoutet, bleibt bis zum Ausspielen am Zug. Kann jemand weder ausspielen noch
scouten, endet die Runde. Übrige Marker zählen je einen Punkt. Die zweite Runde nutzt die 22
beiseitegelegten Karten.

### Herd Mentality

Quellen: [Big Potato – How to Play](https://bigpotato.co.uk/blogs/how-to-play/herd-mentality)
und [offizielles Regelblatt](https://c.tabletopia.com/games/herd-mentality/rules/hm-usa-rules-4-mar-2020/en).

Die digitale Variante vergibt Kühe nur an eine eindeutige häufigste Antwort. Bei einem
Gleichstand der häufigsten Antworten gibt es keine Kühe und keine Pink Cow. Eine einzelne
Antwort außerhalb einer eindeutigen Mehrheit erhält die Pink Cow. Erreichen mehrere
Spieler das aktuelle Kuhziel in derselben Runde, wird das Ziel gemäß dem Tiebreaker um eine
Kuh erhöht.

Die Plattformvariante verwendet einen konfigurierten Fragenvorrat und eine begrenzte
Matchlänge. Ist die letzte Frage gespielt, gewinnt, wer die meisten Kühe und nicht die Pink
Cow hat; Gleichstände werden geteilt. Antworten werden deterministisch normalisiert (NFKC,
Trim, Leerraum und Kleinschreibung); semantische Synonyme werden nicht automatisch erkannt.

### Secret Signals

Quelle für den Mechanikvergleich: [Asmodee – Codenames Rules](https://www.asmodee.co.uk/blogs/news/codenames-rules).

Secret Signals ist ausdrücklich eine eigene Variante: 2–4 Teams, ein 5×5-Board, eine
mehrsprachige Wortliste, wechselnder Start, konfigurierbare Assassin-Strafe und
Mehrteam-Elimination. Diese Unterschiede sind Spielregeln der Plattformvariante und keine
unbeabsichtigten Regelabweichungen.

### Imposter

Imposter ist eine eigenständige Social-Deduction-Variante. Das Spiel unterstützt aktuell
null oder einen Hochstapler. Mehrere Hochstapler sind absichtlich deaktiviert, weil die
aktuelle Rundenauflösung nur einen gefangenen Hochstapler pro Runde verfolgt und sonst kein
verlässlicher ziviler Sieg garantiert werden kann. Im Undercover-Modus bekommt der Hochstapler ein
ähnliches Wort; bis zur Auflösung verrät die Ansicht niemandem, wer es hat. Beim Raten des Wortes
sind Artikel, Umlautschreibweise und ein Tippfehler in längeren Wörtern erlaubt.

### Blackout, Estimate, Kritzelagent, Bluff Quiz, Krakelpost, Fingerzeig, Peilung, Wortsperre, Pinselblitz, Tierlist und Zeitstrahl

Für diese Spiele wurde keine eindeutige externe Vorlage als verbindlicher Regelstandard
festgelegt. Sie werden gegen ihre eigenen README-, Core- und Server-Verträge geprüft:

- **Blackout:** Prompt-Reveal, optionale Buchstabenbedingung, Host-/Reader-Wechsel,
  Gewinnerpunkt und Rundenende.
- **Estimate:** geheime Schätzwerte bis zur vollständigen Abgabe, absolute Distanz,
  geteilte Siege und ein Punkt pro Gewinner, wahlweise 3, 2 und 1 Punkt für die drei nächsten.
- **Kritzelagent:** private Rollen-/Themenzuweisung, zwei Zeichenrunden pro Person,
  Voting, Guess-Phase, Disconnect-Quorum und Score-Deltas.
- **Bluff Quiz:** geheime Bluffs bis zur Abstimmung, gesperrter eigener Bluff,
  zusammengelegte gleiche Bluffs, stilles Annehmen der echten Antwort und Punkte
  (2 für die echte Antwort, 1 pro getäuschter Person, 3 fürs Selbstwissen). Im Zahlenbluff
  sind alle Antworten ganze Zahlen, und nur die exakte Zahl gilt als gewusst. Das Prinzip
  ist von Spielen wie Balderdash und Fibbage bekannt; ein Abgleich mit deren offiziellen
  Regeln fand nicht statt.
- **Krakelpost:** gleichzeitige Weitergabe, nur das letzte Blatt sichtbar, jede Kette
  höchstens einmal pro Person, Zeitlimit mit Abgabe des Entwurfs, fehlende Blätter ohne
  Kettenriss und Aufdecken durch den Host. Punkte gibt es nicht. Das Prinzip ist von
  Telestrations und Gartic Phone bekannt; ein Regelabgleich fand nicht statt.
- **Fingerzeig:** geheime, bis zur Auflösung änderbare Stimmen, Selbstwahl erlaubt, 1 Punkt
  für alle, die mit der Mehrheit zeigen, und eine Mehrheit erst ab zwei Stimmen. Das Prinzip
  ist als „Wer würde eher …?“ verbreitet; ein Regelabgleich fand nicht statt.
- **Peilung:** geheime Zielstelle auf einer Skala, Hinweis ohne Zahlen, bis zu 4 Punkte je
  Tipp nach Abstand, gemeinsame oder einzelne Wertung. Das Prinzip ist von Wavelength
  bekannt; ein Regelabgleich fand nicht statt.
- **Wortsperre:** zwei Teams, Züge gegen die Uhr, fünf verbotene Wörter je Karte, +1 für
  richtig, −1 für verboten, Überspringen ohne Abzug, Korrektur durch den Host nach dem Zug.
  Das Prinzip ist von Tabu bekannt; ein Regelabgleich fand nicht statt.
- **Pinselblitz:** Auswahl aus drei Begriffen, Zeichnen gegen die Uhr, gleichzeitiges Raten,
  100 bis 40 Punkte nach Tempo, Durchschnitt der anderen fürs Zeichnen, Buchstabenhilfen in
  der zweiten Hälfte. Das Prinzip ist von Montagsmaler, Pictionary und skribbl.io bekannt;
  ein Regelabgleich fand nicht statt.
- **Tierlist:** acht Einträge in fünf Stufen, geheim und bis zur Auflösung änderbar, die mittlere
  Einordnung als Gruppenliste, 2 Punkte für die Mitte und 1 für eine Stufe daneben. Tierlisten
  sind ein verbreitetes Internetformat; ein Regelabgleich fand nicht statt.
- **Zeitstrahl:** drei Startereignisse, je Runde ein neues für alle gleichzeitig, 2 Punkte für
  die richtige Lücke und 1 für die direkt daneben, wahlweise mit Uhr. Das Prinzip ist von
  Timeline bekannt; ein Regelabgleich fand nicht statt.

## Verifikation

Der Regelstatus ist von einer vollständigen Produktions-, Browser- und
Live-Multiplayer-Verifikation getrennt. Für Änderungen an Regelkern oder State-Machine
müssen mindestens die betroffenen Spieltests, `pnpm typecheck`,
`pnpm typecheck:games`, Lint, Build und die relevanten E2E-Szenarien ausgeführt werden.
Bei einer externen Regelreferenz soll die Quelle zusammen mit der Änderung aktualisiert
werden.
