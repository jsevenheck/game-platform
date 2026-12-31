# Bluff Quiz API

Namespace: `/g/bluff-quiz`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle. `submitBluff` und `submitVote` sind zusammen auf 20 Aufrufe
pro Sekunde und Socket begrenzt.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, totalRounds, mode? })` — nur Host, nur in `lobby`; ganze Zahl 1–15,
  `mode` ist `words` oder `numbers` (ohne Angabe bleibt der Modus).
- `startGame({ roomCode })` — nur Host, nur in `lobby`, ab drei verbundenen Spielern.
- `submitBluff({ roomCode, bluff })` — einmal pro Runde, höchstens 60 Zeichen, nur in
  `writing`.
- `submitVote({ roomCode, optionId })` — einmal pro Runde, nicht für den eigenen Bluff,
  nur in `voting`.
- `skipWaiting({ roomCode, phase, round })` — nur Host. `phase` und `round` nennen den
  Schritt, den der Host gesehen hat. Ist das Spiel schon weiter, wird die Aktion abgelehnt.
- `nextRound({ roomCode })` — nur Host, nur in `reveal`; nach der letzten Frage folgt
  `ended`.

Ein `restartGame` gibt es nicht: Eine Revanche startet die Plattform als neues Match.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

## Was wann sichtbar ist

`RoomView` steht in `core/src/types.ts`.

| Phase             | Für alle                                   | Nur für die Person selbst (`me`)        |
| ----------------- | ------------------------------------------ | --------------------------------------- |
| `writing`         | Frage, wer fertig ist                      | eigener Bluff, `knewAnswer`             |
| `voting`          | Antworttexte mit IDs, wer fertig ist       | zusätzlich eigene Antwort-ID und Stimme |
| `reveal`, `ended` | echte Antwort, Autoren, Stimmen und Punkte | —                                       |

Bekannte Einschränkung: Wer die echte Antwort geschrieben hat, gilt in `voting` sofort als
fertig. Andere können daran ablesen, dass die Person die Antwort kannte, aber nicht, welche
es ist.
