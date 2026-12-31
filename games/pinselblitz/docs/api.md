# Pinselblitz API

Namespace: `/g/pinselblitz`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, passes, drawSeconds })` — nur Host, nur in `lobby`; `passes` 1–3,
  `drawSeconds` 40–120.
- `startGame({ roomCode })` — nur Host, nur in `lobby`; braucht drei Verbundene.
- `chooseWord({ roomCode, turn, choice })` — nur wer zeichnet, nur in `choosing`; `choice` ist der
  Index in `me.choices`. Höchstens 20 pro Sekunde und Socket.
- `draw({ roomCode, turn, op })` — nur wer zeichnet, nur in `drawing`. `op` ist `start`
  (Farbe, Pinsel, Punkte), `extend` (weitere Punkte; `stroke` ist der Index des
  letzten Strichs), `undo` oder `clear`.
  Höchstens 400 in 10 Sekunden.
- `getBoard({ roomCode })` liefert `{ turn, board }`, die ganze Zeichnung. Höchstens 5 pro Sekunde.
- `submitGuess({ roomCode, turn, text })` — alle außer der zeichnenden Person, nur in `drawing`.
  Antwort: `result` ist `correct`, `close` oder `wrong`. Höchstens 5 pro Sekunde.
- `skipTurn({ roomCode, turn })` — nur Host, in `choosing` und `drawing`.
- `nextTurn({ roomCode, turn })` — nur Host, nur in `reveal`; nach dem letzten Zug folgt `ended`.

`turn` nennt den Zug, den die Person gesehen hat. Ist das Spiel schon weiter, wird die Aktion
abgelehnt. Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `boardOp({ turn, op })` gibt einen geprüften Zeichenschritt an alle außer der zeichnenden Person
  weiter.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. Den Begriff (`me.word`) bekommen vor der Auflösung nur
die zeichnende Person und alle, die ihn erraten haben. Die anderen sehen nur `mask`.
