# Peilung – Architektur

```text
lobby → clue → guessing → reveal → clue …
         └→ clue (übersprungen)  └→ ended
```

- `core/src/rules.ts`: Hinweisprüfung, Ziel und Punkte (rein).
- `server/src/models/`: flüchtige Räume, Spieler und Socket-Zuordnung.
- `server/src/managers/roundManager.ts`: Phasenübergänge und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person ohne fremde Geheimnisse.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/scaleLibrary.ts`: Laden der CSV-Dateien und Auswahl der Skalen.
- `ui-vue/src/components/ScaleTrack.vue`: Skala mit Regler, Zonen und Markierungen.

## Entscheidungen

**Punktezonen nur an einer Stelle.** `SCORE_BANDS` bestimmt Wertung und Zeichnung. So kann
die Skala nie etwas anderes zeigen, als gezählt wird.

**Teampunkte als Durchschnitt.** Eine Summe würde große Gruppen bevorzugen. Übersprungene
Runden und Runden ohne Tipp zählen nicht zum möglichen Maximum.

**Abwesende Personen.** Gewartet wird nur auf die Personen, die in der Phase etwas tun
müssen. `settleRoom` läuft in einer Schleife, weil mehrere Hinweisgeber hintereinander fehlen
können.

**Regler.** Ein natives `input type="range"` ist mit Tastatur und Screenreader bedienbar.
`touch-action: pan-y` erlaubt, die Seite trotz des großen Reglers senkrecht zu scrollen.

**Logs** enthalten nur den Lebenszyklus, nie Hinweis, Stelle oder Tipps.
