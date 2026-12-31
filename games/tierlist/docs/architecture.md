# Tierlist – Architektur

```text
lobby → ranking → reveal → ranking …
                         └→ ended
```

- `core/src/rules.ts`: Mitte, Punkte, Uneinigkeit und ähnlichstes Paar (rein). Die Oberfläche
  berechnet damit auch die Punkte je Eintrag.
- `server/src/managers/roundManager.ts`: Phasenübergänge und Prüfung jeder Aktion.
- `server/src/managers/broadcastManager.ts`: Sicht pro Person ohne fremde Listen.
- `server/src/socketHandlers.ts`: Autorisierung, Acks, Host-Abgleich, Trennung, Rückkehr.
- `server/src/utils/topicLibrary.ts`: Laden und Prüfen der Themen.
- `ui-vue/src/composables/useDraft.ts`: angefangene Liste im `sessionStorage`.

## Entscheidungen

**Median statt Durchschnitt.** Eine einzelne extreme Meinung verschiebt die Gruppenliste nicht. Sind
sich zwei Lager völlig uneinig (S und D), liegt die Mitte bei B und niemand punktet. Das ist gewollt:
Es gibt dann keine Gruppenmeinung.

**Die eigene Liste zählt mit.** So gibt es eine einzige Gruppenliste für alle. In kleinen Runden hat
die eigene Stimme dadurch mehr Gewicht.

**Antippen statt Ziehen.** Es funktioniert auf dem Handy, mit Tastatur und mit großer Schrift gleich.
Nach jedem Tipp rückt der nächste offene Eintrag nach.

**Der Entwurf bleibt lokal.** Der Server kennt nur vollständige Listen. Wer übersprungen wird, bekommt
deshalb keine Punkte, auch wenn schon etwas einsortiert war.

**Logs** enthalten nur den Lebenszyklus, nie Listen.
