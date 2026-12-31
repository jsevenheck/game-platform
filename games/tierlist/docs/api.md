# Tierlist API

Namespace: `/g/tierlist`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, totalRounds })` — nur Host, nur in `lobby`; ganze Zahl 2–10.
- `startGame({ roomCode })` — nur Host, nur in `lobby`, ab drei verbundenen Spielern.
- `submitList({ roomCode, round, list })` — nur in `ranking`; `list` enthält je Eintrag die Stufe
  als Zahl von 0 (S) bis 4 (D) und muss vollständig sein. Ersetzt eine frühere Liste.
  Höchstens 20 Aufrufe pro Sekunde und Socket.
- `skipWaiting({ roomCode, phase, round })` — nur Host, ab zwei Listen.
- `nextRound({ roomCode })` — nur Host, nur in `reveal`; nach der letzten Runde folgt `ended`.

`round` nennt die Runde, die die Person gesehen hat. Ist das Spiel schon weiter, wird die
Aktion abgelehnt. Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. In `ranking` enthält er nur die eigene Liste
(`me.list`) und wer schon fertig ist. Fremde Listen stehen erst ab `reveal` in `result`.
