# Fingerzeig API

Namespace: `/g/fingerzeig`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, totalRounds })` — nur Host, nur in `lobby`; ganze Zahl 3–20.
- `startGame({ roomCode })` — nur Host, nur in `lobby`, ab drei verbundenen Spielern.
- `submitVote({ roomCode, round, targetId })` — nur in `voting`; ersetzt eine frühere Stimme.
  Höchstens 20 Aufrufe pro Sekunde und Socket.
- `skipWaiting({ roomCode, phase, round })` — nur Host, ab zwei Stimmen.
- `nextRound({ roomCode })` — nur Host, nur in `reveal`; nach der letzten Runde folgt `ended`.

`round` nennt die Runde, die die Person gesehen hat. Ist das Spiel schon weiter, wird die
Aktion abgelehnt. Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. In `voting` enthält er nur die eigene Stimme
(`me.targetId`) und wer schon gewählt hat. Fremde Stimmen stehen erst ab `reveal` in `result`.
