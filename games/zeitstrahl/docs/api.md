# Zeitstrahl API

Namespace: `/g/zeitstrahl`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, totalRounds, answerSeconds })` — nur Host, nur in `lobby`;
  4–12 Runden, 0 (aus), 30 oder 60 Sekunden.
- `startGame({ roomCode })` — nur Host, nur in `lobby`, ab zwei verbundenen Spielern.
- `placeEvent({ roomCode, round, gap, confirmed })` — nur in `placing`. Lücke `n` liegt vor dem
  `n`-ten Ereignis (ab 0), die letzte hinter allen. Jeder Tipp wird gesendet; `confirmed: true` legt
  die Wahl fest, ein neuer Tipp nimmt das zurück.
  Höchstens 20 Aufrufe pro Sekunde und Socket.
- `skipWaiting({ roomCode, phase, round })` — nur Host, sobald eine Person festgelegt hat.
- `nextRound({ roomCode })` — nur Host, nur in `reveal`; nach der letzten Runde folgt `ended`.

`round` nennt die Runde, die die Person gesehen hat. Ist das Spiel schon weiter, wird die
Aktion abgelehnt. Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. In `placing` enthält er das Ereignis ohne Jahr,
die eigene Lücke (`me.gap`), wer schon fertig ist und die Restzeit (`remainingMs`). Jahr und fremde
Lücken stehen erst ab `reveal` in `result`.
