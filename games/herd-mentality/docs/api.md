# Herd Mentality API

Namespace: `/g/herd-mentality`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`.
Der Server autorisiert jede Aktion anhand der Plattform-Party und der Socket-
Handshake-Daten. `playerId`, `name` und `isHost` aus der UI sind keine
Vertrauensquelle.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })`
  registriert oder verbindet eine Party-Mitgliedschaft. Erfolgreich werden
  `roomCode`, `playerId` und ein privater `resumeToken` zurückgegeben.
- `updateSettings({ roomCode, totalRounds?, targetCows? })` — nur der autoritative
  Host, nur in `lobby`. `totalRounds` ist eine ganze Zahl von 1 bis
  `min(20, Anzahl der Fragen der Spielsprache)`, `targetCows` eine ganze Zahl von
  3 bis 15 (Standard 8). Mindestens ein Feld ist Pflicht; `RoomView.totalRounds`
  und `RoomView.targetCows` spiegeln die Wahl sofort. Der gewählte Zielwert bleibt
  bei Neustart erhalten (die Eskalation bei Gleichstand nicht).
- `startGame({ roomCode })` — nur der autoritative Host, nur in `lobby`.
- `submitAnswer({ roomCode, answer })` — eine nichtleere Antwort mit maximal
  80 Zeichen, nur einmal pro Spieler und Runde.
- `skipWaiting({ roomCode, round })` — nur der Host, nur in `answering`: weiter ohne fehlende
  Antworten. Braucht mindestens zwei Antworten; `round` muss die laufende Runde sein.
- `revealAnswers({ roomCode })` — nur der Host, nur in `allSubmitted`.
- `nextRound({ roomCode })` — nur der Host, nur in `reveal`.
- `restartGame({ roomCode })` — nur der Host, nur in `ended`.
- `syncAuthority({ roomCode })` — aktualisiert Host- und Raumstatus.

## Server → Client

- `roomUpdate(RoomView)` wird nach jedem Zustandswechsel gesendet.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

## Datenschutz im Wire-State

Während `answering` und `allSubmitted` ist `RoomView.answers` immer leer und
`result` ist `null`. Öffentlich sind nur Spielernamen, Verbindungsstatus und
`hasSubmitted`. Erst in `reveal` oder `ended` werden Antworten, normalisierte
Gruppen, Gruppengrößen und der Punktestand veröffentlicht. `resumeToken` wird
niemals in `RoomView` oder Logs übertragen.

## RoomView

```ts
interface RoomView {
  roomCode: string;
  phase: 'lobby' | 'answering' | 'allSubmitted' | 'reveal' | 'ended';
  currentRound: number;
  totalRounds: number;
  targetCows: number;
  prompt: { id: string; text: string } | null;
  players: PlayerView[];
  answers: { playerId: string; answer: string }[];
  result: {
    groups: { answer: string; playerIds: string[]; playerNames: string[]; count: number }[];
    unmatchedPlayerIds: string[];
    pinkCowPlayerId: string | null;
    winnerIds: string[];
  } | null;
  winners: { playerId: string; name: string }[]; // leer bis zum Aufdecken
  scores: { playerId: string; name: string; cows: number; hasPinkCow: boolean }[];
}
```
