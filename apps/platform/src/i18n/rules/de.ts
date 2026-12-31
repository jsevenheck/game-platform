import type { RulesMessages } from './en';

export const rulesDe: RulesMessages = {
  blackout: `Eine Person liest die Aufgabe laut vor: eine Kategorie, manchmal mit Anfangsbuchstaben.
Alle anderen rufen eine passende Antwort. Die erste richtige gewinnt die Runde und 1 Punkt.
Wer vorliest, entscheidet, wer zuerst war, und markiert diese Person.
Wer gewonnen hat, liest die nächste Aufgabe vor. Nach allen Runden gewinnen die meisten Punkte.`,
  imposter: `Alle sehen dasselbe geheime Wort, nur der Hochstapler nicht. Je nach Einstellung gibt es auch keinen.
Im Undercover-Modus bekommt der Hochstapler ein ähnliches Wort und weiß nicht, dass er es ist.
Reihum gibt jede Person einen kurzen Hinweis, der zeigt, dass sie das Wort kennt, ohne es zu verraten.
Nach einer Diskussion stimmen alle ab, wen sie verdächtigen.
Ein ertappter Hochstapler darf das Wort noch raten. Stimmt es, gewinnt er die Runde.
Der Hochstapler bekommt für einen Sieg 2 Punkte, sonst alle anderen je 1 Punkt. Wer zuerst das Punkteziel erreicht, gewinnt.`,
  'secret-signals': `Gespielt wird in Teams. Jedes Team hat einen Spielleiter, alle anderen sind Agenten.
Nur die Spielleiter sehen, welche Wörter auf dem Feld zu welchem Team gehören.
Wer als Spielleiter dran ist, nennt ein Wort und eine Zahl: Auf so viele eigene Wörter passt der Hinweis.
Die Agenten decken Wörter auf. Ein Wort, das nicht ihnen gehört, beendet den Zug.
Das Team, das zuerst alle eigenen Wörter findet, gewinnt. Wer den Attentäter trifft, verliert sofort oder scheidet aus, je nach Einstellung.`,
  flip7: `Wenn du dran bist, ziehst du noch eine Karte oder hörst auf und sicherst deine Punkte.
Ziehst du eine Zahl, die du schon hast, bist du raus und bekommst in dieser Runde nichts.
Sieben verschiedene Zahlen beenden die Runde sofort und bringen 15 Punkte extra.
Sonderkarten geben Punkte, verdoppeln deine Zahlen, frieren jemanden ein, erzwingen drei Karten oder retten dich einmal vor einer doppelten Zahl.
Wer zuerst das Punkteziel erreicht, gewinnt, normalerweise 200 Punkte.`,
  scout: `Deine Handkarten darfst du nicht umsortieren. Nur am Anfang wählst du, wie herum du sie hältst.
Wenn du dran bist, spielst du nebeneinanderliegende Karten aus, die das Set auf dem Tisch schlagen: gleiche Zahlen oder eine Reihe.
Oder du nimmst eine Karte vom Rand des Sets und steckst sie an eine beliebige Stelle deiner Hand.
Einmal pro Runde darfst du beides direkt nacheinander tun (nicht zu zweit).
Geschlagene Karten und Scout-Marker bringen Punkte, übrige Handkarten kosten Punkte.`,
  estimate: `Alle schätzen geheim die Antwort auf dieselbe Frage als Zahl.
Nach der letzten Schätzung löst der Host auf.
Wer am nächsten dran ist, bekommt 1 Punkt. Bei Gleichstand bekommen ihn alle Beteiligten.
Mit der Wertung „Treppchen“ gibt es 3, 2 und 1 Punkt für die drei besten Schätzungen.
Nach allen Fragen gewinnen die meisten Punkte.`,
  kritzelagent: `Alle kennen das Thema, nur der Kritzelagent sieht bloß die Kategorie.
Reihum fügt jede Person dem gemeinsamen Bild einen einzigen Strich hinzu, zwei Durchgänge lang.
Dann stimmen alle ab: Wer hat ahnungslos gezeichnet?
Ein ertappter Agent darf das Thema noch raten. Ein kleiner Tippfehler schadet dabei nicht.
Der Agent bekommt 2 Punkte, wenn er unentdeckt bleibt oder richtig rät, sonst alle anderen je 1 Punkt.`,
  'herd-mentality': `Alle beantworten geheim dieselbe Frage. Ziel ist, so zu denken wie die anderen.
Wer die häufigste Antwort gegeben hat, bekommt je eine Kuh. Bei Gleichstand gibt es keine.
Steht genau eine Person allein gegen die Mehrheit, bekommt sie die Pink Cow und kann damit nicht gewinnen.
Wer zuerst das Kuhziel ohne Pink Cow erreicht, gewinnt.`,
  'bluff-quiz': `Alle erfinden zu einer kuriosen Frage eine glaubwürdige falsche Antwort.
Dann erscheinen alle Bluffs gemischt mit der echten Antwort. Wähle die, der du glaubst.
Echte Antwort gefunden: 2 Punkte.
Jede Person, die auf deinen Bluff hereinfällt: 1 Punkt.
Echte Antwort selbst geschrieben: 3 Punkte, dafür setzt du bei der Abstimmung aus.
Im Zahlenbluff ist jede Antwort eine ganze Zahl, und beim Abstimmen stehen sie der Größe nach.`,
  krakelpost: `Alle schreiben einen Satz und geben ihn weiter.
Wer einen Text bekommt, zeichnet ihn. Wer eine Zeichnung bekommt, beschreibt sie.
Du siehst immer nur das letzte Blatt, nie, was davor war.
Am Ende deckt der Host jede Kette Blatt für Blatt auf. Punkte gibt es nicht, nur Überraschungen.`,
  fingerzeig: `Jede Frage will wissen, auf wen in der Gruppe sie am besten passt.
Alle zeigen geheim auf eine Person. Auf dich selbst zu zeigen ist erlaubt.
Wer mit der Mehrheit zeigt, bekommt 1 Punkt. Eine Mehrheit braucht mindestens zwei Stimmen.
Nach allen Runden gewinnen die meisten Punkte.`,
  peilung: `Eine Person sieht eine geheime Stelle auf einer Skala zwischen zwei Gegensätzen und gibt einen Hinweis ohne Zahlen.
Die anderen schieben ihren Regler dorthin, wo der Hinweis ihrer Meinung nach liegt.
Je näher an der Stelle, desto mehr Punkte: bis zu 4 pro Tipp.
Gemeinsam sammelt ihr als ein Team. Gegeneinander spielen alle für sich, und wer den Hinweis gibt, bekommt den Durchschnitt.`,
  wortsperre: `Zwei Teams wechseln sich ab. Eine Person erklärt ihrem Team laut Begriffe gegen die Uhr.
Der Begriff selbst und die fünf verbotenen Wörter auf der Karte sind tabu.
Das andere Team sieht die Karte auch und drückt „Verboten!“, wenn eines davon fällt.
Ein richtiger Begriff bringt 1 Punkt, ein verbotenes Wort kostet 1 Punkt. Überspringen kostet nur Zeit.
Nach jedem Zug kann der Host strittige Karten korrigieren. Die meisten Punkte gewinnen.`,
  pinselblitz: `Eine Person wählt einen von drei Begriffen und zeichnet ihn. Buchstaben und Zahlen sind verboten.
Alle anderen tippen gleichzeitig ihre Tipps. Großschreibung, Leerzeichen und Artikel sind egal.
Ein richtiger Tipp bringt sofort 100 Punkte, am Ende der Zeit noch 40.
Wer zeichnet, bekommt den Durchschnitt der anderen. Ein klares Bild lohnt sich also.
Nach der halben Zeit und nach drei Vierteln erscheint bei längeren Wörtern je ein Buchstabe.
Alle zeichnen gleich oft. Die meisten Punkte gewinnen.`,
  tierlist: `Alle ordnen dieselben acht Dinge geheim in die Stufen S, A, B, C und D ein. S ist die beste.
Aus allen Listen entsteht die Gruppenliste: Für jeden Eintrag zählt die mittlere Einordnung.
Genau getroffen bringt 2 Punkte, eine Stufe daneben 1 Punkt.
Liegt die Mitte zwischen zwei Stufen, zählen beide als Treffer.
Danach seht ihr, worüber ihr am meisten streitet. Die meisten Punkte gewinnen.`,
  zeitstrahl: `Auf dem Zeitstrahl liegen am Anfang drei Ereignisse mit Jahr.
Jede Runde kommt ein neues dazu. Alle wählen geheim die Lücke, in die es gehört.
Die richtige Lücke bringt 2 Punkte, die Lücke direkt daneben 1 Punkt.
Danach kommt das Ereignis mit seinem Jahr in die Reihe, und die Lücken werden enger.
Mit Zeitlimit zählt am Ende die zuletzt angetippte Lücke. Die meisten Punkte gewinnen.`,
};
