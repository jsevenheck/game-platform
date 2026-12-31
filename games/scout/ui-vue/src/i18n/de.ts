import type { ScoutMessages } from './en';

export const de: ScoutMessages = {
  connecting: 'Verbinde…',
  retry: 'Erneut versuchen',
  you: '(du)',
  playerFallback: 'Spieler',
  kinds: { single: 'Einzelkarte', set: 'Gruppe', run: 'Folge' },
  cards: 'keine Karten | {count} Karte | {count} Karten',
  card: {
    play: 'Spiel',
  },
  lobby: {
    title: 'Mach deine Reihe bereit',
    intro:
      'Spiele zusammenhängende Kartenfolgen aus, scoute vom Tisch und sichere dir die wertvollsten Stiche.',
    players: 'Spieler ({count})',
    range: '{min}–{max} Spieler',
    host: 'Host',
    ready: 'Bereit',
    offline: 'Offline',
    start: 'Spiel starten',
    waitingForHost: 'Warte darauf, dass der Host startet…',
  },
  setup: {
    label: 'Vorbereitung',
    title: 'Drehen oder behalten?',
    intro:
      'Du darfst einmalig deine ganze Reihe umdrehen und dabei die Spiel- und Scout-Werte aller Karten tauschen.',
    yourRow: 'Deine ausgeteilte Reihe',
    count: '{count} Karten',
    keep: 'Reihe behalten',
    flip: 'Reihe drehen',
    skipHelp: 'Wer noch nicht gewählt hat, behält die Reihe wie ausgeteilt.',
    locked:
      'Wahl gespeichert. Warte auf {count} Spieler… | Wahl gespeichert. Warte auf {count} Spieler…',
  },
  table: {
    roundTurn: 'Runde {round} / {total} · Set {turn}',
    yourTurn: 'Du bist dran',
    turnOf: '{name} ist dran',
    taken: 'Genommen: {count}',
    scoutTokens: 'Scout-Marker: {count}',
    scoutAndShow: 'Scout & Ausspielen: {count}',
    inRow: '{count} in der Reihe',
    playerStats: '{taken} Karten · {tokens} Scout-Marker · gesamt {score}',
    priorSet: 'Aktuelles Set',
    beat: 'Übertreffe {kind} · {count} · niedrig {low} · hoch {high}',
    priorSetSummary: '{kind} / {count} / niedrig {low}',
    skipHelp:
      'Die Person nimmt die linke Karte des Sets. Liegt keins, spielt sie ihre erste Karte aus.',
    skipHelpTwoPlayer:
      'Die Person spielt aus, wenn sie kann. Sonst scoutet sie, solange sie Marker hat.',
    setGone: 'Das Set ist weg. Spiele beliebige Karten aus.',
    leaderOpens: 'Der Startspieler eröffnet mit dem ersten Set.',
    roundScoring: 'Rundenwertung',
    scoringRulesTwoPlayer:
      'Zu zweit: +1 pro genommener Karte, +1 pro übrigem Scout-Marker, −1 pro Karte auf der Hand. Jedes Scouten kostet einen Marker, und du bleibst am Zug, bis du ausspielst. Kann jemand weder ausspielen noch scouten, endet die Runde ohne Handabzug für den Besitzer des aktuellen Sets.',
    scoringRules:
      '+1 pro genommener Karte, +1 pro Scout-Marker, −1 pro Karte auf der Hand. Scouten alle anderen nur, bekommt der Besitzer des aktuellen Sets keinen Handabzug.',
  },
  controls: {
    yourRow: 'Deine Reihe',
    selectAdjacent: 'Wähle nebeneinanderliegende Karten zum Ausspielen.',
    summary: '{kind} · {count} · Niedrig {low} · Hoch {high}',
    show: 'Auswahl ausspielen',
    scout: 'Scouten',
    notContiguous: 'Die Auswahl muss zusammenhängend sein.',
    invalidSet: 'Die Auswahl muss aus gleichen Zahlen oder einer geordneten Folge bestehen.',
    doesNotBeat: 'Die Auswahl schlägt das aktuelle Set nicht.',
  },
  dialog: {
    title: 'Karte scouten',
    intro:
      'Nimm eine Endkarte aus dem Set von {owner}, füge sie beliebig ein und wähle ihre Ausrichtung.',
    close: 'Schließen',
    edgeCards: 'Endkarten des aktuellen Sets',
    insertPosition: 'Einfügeposition',
    beforeIndex: 'Vor {index}',
    end: 'Ans Ende',
    orientation: 'Ausrichtung',
    keep: 'Ausrichtung behalten',
    flip: 'Karte drehen',
    preview: 'Vorschau Scout & Ausspielen',
    useToken: 'Marker einsetzen ({count} übrig)',
    invalidShow:
      'Die Auswahl für Scout & Ausspielen muss zusammenhängend, gültig sein und das restliche Set schlagen.',
    confirmScout: 'Scouten bestätigen',
    confirmScoutAndShow: 'Scout & Ausspielen bestätigen',
  },
  history: {
    takenSets: 'Genommene Sets',
    takenBy: 'genommen von',
    cardPoints: '{count} Kartenpunkt(e)',
    noneTaken: 'Noch keine Sets genommen.',
    rounds: 'Rundenverlauf',
    round: 'Runde {round}',
    endedBy: 'beendet von',
    reasons: { handEmpty: 'Hand leer', allScouted: 'niemand konnte das Set schlagen' },
    noRounds: 'Noch keine Runde beendet.',
  },
  gameOver: {
    label: 'Spiel vorbei',
    win: 'Du gewinnst!',
    finalScores: 'Endstand',
    scoring:
      'Offizielle Wertung: genommene Karten + Scout-Marker − Karten auf der Hand, über alle Runden.',
    lastRound: 'Letzte Runde {score} · {taken} Karten genommen · {tokens} Scout-Marker',
    playAgain: 'Nochmal spielen',
  },
  errors: {
    already_scouted_this_prior_set: 'Du hast dieses Set schon gescoutet.',
    invalid_scout_show_card_selection: 'Ungültige Kartenauswahl für Scout & Ausspielen.',
    invalid_card_selection: 'Ungültige Kartenauswahl.',
    invalid_insert_position: 'Ungültige Einfügeposition.',
    leader_must_play_cards: 'Der Startspieler muss Karten ausspielen.',
    no_scout_token_remaining: 'Kein Scout-Marker mehr übrig.',
    no_scout_show_token_remaining: 'Kein Scout-&-Ausspielen-Marker mehr übrig.',
    no_prior_set_to_scout_from: 'Es gibt kein Set zum Scouten.',
    no_scout_card_available: 'Keine Karte zum Scouten verfügbar.',
    not_your_turn: 'Du bist nicht dran.',
    scout_show_cards_do_not_beat_the_remaining_prior_set:
      'Die Karten für Scout & Ausspielen schlagen das restliche Set nicht.',
    selected_card_is_not_in_the_current_play: 'Diese Karte gehört nicht zum aktuellen Set.',
    selected_cards_do_not_beat_the_current_play:
      'Die gewählten Karten schlagen das aktuelle Set nicht.',
    selected_cards_must_be_contiguous_in_your_row:
      'Die gewählten Karten müssen in deiner Reihe nebeneinanderliegen.',
    setup_choice_already_made: 'Du hast deine Wahl schon getroffen.',
    trick_has_not_started: 'Der Stich hat noch nicht begonnen.',
    you_can_only_scout_a_card_from_either_end_of_the_prior_set:
      'Du kannst nur eine Karte von einem der beiden Enden des Sets scouten.',
    you_cannot_scout_your_own_prior_set: 'Du kannst dein eigenes Set nicht scouten.',
    all_players_must_be_connected_to_start: 'Zum Start müssen alle Spieler verbunden sein.',
    game_is_not_over: 'Das Spiel ist noch nicht vorbei.',
    unsupported_player_count: 'Diese Spielerzahl wird nicht unterstützt.',
  },
};
