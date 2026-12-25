# Wortsperre API

Namespace: `/g/wortsperre`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle. `switchTeam`, `startTurn` und `markCard` sind zusammen auf 20
Aufrufe pro Sekunde und Socket begrenzt.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, rounds, turnSeconds })` — nur Host, nur in `lobby`; `rounds` 1–3,
  `turnSeconds` 30–120.
- `switchTeam({ roomCode, team })` — nur in `lobby`; `team` ist `a` oder `b`.
- `shuffleTeams({ roomCode })` — nur Host, nur in `lobby`.
- `startGame({ roomCode })` — nur Host, nur in `lobby`; jedes Team braucht zwei Verbundene.
- `startTurn({ roomCode, turn })` — nur wer erklärt, nur in `ready`; startet die Uhr.
- `markCard({ roomCode, cardId, outcome })` — nur in `explaining`. `correct` und `skipped` darf
  nur melden, wer erklärt, `buzzed` nur das andere Team.
- `correctCard({ roomCode, cardId, outcome })` — nur Host, nur in `turnEnd`.
- `skipExplainer({ roomCode, turn, explainerId })` — nur Host, nur in `ready`; jemand anderes
  aus dem Team übernimmt.
- `nextTurn({ roomCode })` — nur Host, nur in `turnEnd`; nach dem letzten Zug folgt `ended`.

`cardId`, `turn` und `explainerId` nennen, was die Person gesehen hat. Ist das Spiel schon
weiter, wird die Aktion abgelehnt. Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. Die laufende Karte (`me.card`) bekommen nur die
erklärende Person und das andere Team.
