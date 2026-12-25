# Krakelpost API

Namespace: `/g/krakelpost`

## Client → Server

Alle Aktionen antworten per Ack mit `{ ok: true }` oder `{ ok: false, error }`. Der Server
prüft bei jeder Aktion die Party-Mitgliedschaft; `playerId`, `name` und `isHost` aus der UI
sind keine Vertrauensquelle. `submitText`, `submitDrawing` und `getChain` sind zusammen auf 5
Aufrufe pro Sekunde und Socket begrenzt, `revealNext` auf 20.

- `autoJoinRoom({ sessionId, playerId?, joinToken?, resumeToken? })` erstellt den Raum,
  tritt bei oder verbindet neu. Antwort: `roomCode`, `playerId` und ein privater
  `resumeToken`.
- `syncAuthority({ roomCode })` gleicht die Host-Rolle mit der Party ab.
- `updateSettings({ roomCode, chainLength, drawSeconds })` — nur Host, nur in `lobby`;
  3–12 Blätter, 30–180 Sekunden in 30er-Schritten.
- `startGame({ roomCode })` — nur Host, nur in `lobby`, ab vier verbundenen Spielern.
- `submitText({ roomCode, step, text })` — einmal pro Schritt, höchstens 100 Zeichen.
- `submitDrawing({ roomCode, step, strokes })` — einmal pro Schritt.
- `revealNext({ roomCode, chainIndex, shown })` — nur Host, nur in `reveal`.
- `getChain({ roomCode, chainIndex })` — nur in `ended`; Antwort: `{ ok: true, sheets }`.

`step` sowie `chainIndex` und `shown` nennen den Stand, den der Client gesehen hat. Ist das
Spiel schon weiter, wird die Aktion abgelehnt.

## Format einer Zeichnung

`strokes` ist eine Liste aus `{ color, brush, points }`. `color` und `brush` sind Indizes in
`COLORS` und `BRUSHES` (`core/src/constants.ts`), Farbe 0 ist der Radierer. `points` enthält
abwechselnd x und y als ganze Zahlen von 0 bis 999; ein einzelner Punkt ist ein Tupfer.

Erlaubt sind 300 Striche, 400 Punkte pro Strich und 5000 Punkte insgesamt. Damit bleibt die
größte Zeichnung unter dem Nachrichtenlimit der Plattform von 64 KB; ein Test prüft das.

## Server → Client

- `roomUpdate(RoomView)` nach jedem Zustandswechsel, für jede Person einzeln erstellt.
- `phaseChange({ phase })` begleitet jedes `roomUpdate`.
- `error({ message })` ist für Fehler außerhalb eines Acks reserviert; der Server sendet es
  derzeit nicht.

`RoomView` steht in `core/src/types.ts`. Während des Spiels enthält sie nur die eigene
Aufgabe, beim Aufdecken nur die schon gezeigten Blätter der aktuellen Kette. In `ended` holt
der Client Ketten einzeln per `getChain`, weil alle Zeichnungen zusammen groß werden können.
