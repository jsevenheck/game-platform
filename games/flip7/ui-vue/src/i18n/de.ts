import type { Flip7Messages } from './en';

export const de: Flip7Messages = {
  connecting: 'Verbinde…',
  retry: 'Erneut versuchen',
  actions: {
    freeze: 'Einfrieren',
    flipThree: 'Drei ziehen',
    secondChance: 'Zweite Chance',
    secondChanceShort: '2. Chance',
    freezeDescription: 'Zwinge einen Spieler, sofort zu halten',
    flipThreeDescription: 'Zwinge einen Spieler, 3 Karten zu ziehen',
    secondChanceDescription: 'Gib einem Spieler einen Schutz vor dem Bust',
  },
  announcement: {
    freeze: '{drawer} friert {target} ein!',
    freezeSelf: '{drawer} friert sich selbst ein!',
    flipThree: '{drawer} lässt {target} drei Karten ziehen!',
    flipThreeSelf: '{drawer} zieht selbst drei Karten!',
    secondChance: '{drawer} gibt {target} eine Zweite Chance!',
    secondChanceSelf: '{drawer} gibt sich selbst eine Zweite Chance!',
  },
  toast: {
    you: 'Du hast gezogen',
    other: '{name} hat gezogen',
    number: 'Zahlenkarte',
    bonus: 'Bonus',
    double: 'Verdoppeln!',
  },
  targetPicker: {
    choose: 'Wähle ein Ziel:',
    you: 'du',
  },
  controls: {
    hit: 'Ziehen',
    stay: 'Halten',
  },
  lobby: {
    tagline: 'Wag dein Glück — wer zuerst {score} Punkte erreicht, gewinnt',
    players: 'Spieler ({count})',
    host: 'Host',
    you: 'Du',
    targetScore: 'Zielpunktzahl',
    start: 'Spiel starten',
    needPlayers: 'Zum Start braucht es mindestens {min} Spieler',
    waitingForHost: 'Warte darauf, dass der Host startet…',
  },
  table: {
    deck: 'Stapel: {count}',
    discard: 'Ablage: {count}',
    target: 'Ziel: {score}',
    yourTurn: 'Du bist dran!',
    turnOf: '{name} ist dran',
    scores: 'Punkte',
    flipThreePrompt:
      'Drei ziehen! Ziehe noch {count} Karte. | Drei ziehen! Ziehe noch {count} Karten.',
    skipHelp:
      'Die Person hält und behält ihre Punkte. Offene Aktionen treffen sie selbst; Pflichtkarten werden für sie gezogen.',
    drawCard: 'Karte ziehen',
  },
  board: {
    you: '(du)',
    liveScore: 'Aktuelle Rundenpunkte',
    pts: '{score} Pkt.',
    stayed: 'Hält',
    bust: 'Bust',
    turn: '▶ Am Zug',
    secondChance: 'Zweite Chance',
    flip: 'Ziehen {count}',
    noCards: 'Noch keine Karten',
  },
  round: {
    flip7: 'Flip 7!',
    over: 'Runde vorbei',
    nextSoon: 'Die nächste Runde beginnt gleich…',
    results: 'Ergebnisse Runde {round}',
    bonus: '(+{bonus} Bonus)',
  },
  gameOver: {
    winner: '{name} gewinnt!',
    title: 'Spiel vorbei!',
    reached: '{score} Punkte erreicht!',
    multiple: 'Mehrere Gewinner',
    finalScores: 'Endstand',
    playAgain: 'Nochmal spielen',
    waiting: 'Warte auf den Host…',
    reviewing: 'Punkte werden ausgewertet…',
  },
  errors: {
    only_host_can_change_the_target_score: 'Nur der Host kann die Zielpunktzahl ändern.',
    target_score_must_be_a_multiple_of_n_between_n_and_n:
      'Die Zielpunktzahl muss ein Vielfaches von {0} zwischen {1} und {2} sein.',
  },
};
