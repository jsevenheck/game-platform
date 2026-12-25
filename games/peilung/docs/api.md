# Peilung API

Namespace: `/g/peilung`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle. `swapScale`, `submitClue` und `submitGuess` sind zusammen auf 20
Aufrufe pro Sekunde und Socket begrenzt.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, passes, mode })` — nur Host, nur in `lobby`; `passes` 1–3,
  `mode` `coop` oder `versus`.
- `startGame({ roomCode })` — nur Host, nur in `lobby`; ab zwei Verbundenen, in `versus` ab drei.
- `swapScale({ roomCode, round })` — nur wer den Hinweis gibt, nur in `clue`, einmal pro Runde.
- `submitClue({ roomCode, round, clue })` — nur wer den Hinweis gibt, nur in `clue`.
- `submitGuess({ roomCode, round, value })` — ganze Zahl 0–100, einmal pro Runde, nur in
  `guessing`, nicht für die hinweisgebende Person.
- `skipWaiting({ roomCode, phase, round })` — nur Host. In `clue` überspringt es die Runde,
  in `guessing` löst es ab einem Tipp auf.
- `nextRound({ roomCode })` — nur Host, nur in `reveal`; nach der letzten Runde folgt `ended`.

`round` nennt die Runde, die die Person gesehen hat. Ist das Spiel schon weiter, wird die
Aktion abgelehnt. Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. Die geheime Stelle (`me.target`) bekommt bis zur
Auflösung nur, wer den Hinweis gibt. Fremde Tipps stehen erst ab `reveal` in `result`.
