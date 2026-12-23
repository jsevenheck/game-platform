# Bekannte Einschränkungen

## Admin-Kick während eines aktiven Matches

**Betroffen:** Admin-Konsole und alle integrierten Spiele

**Aktuelles Verhalten:** Wenn ein Admin einen Spieler während eines aktiven Matches kickt,
beendet und bereinigt die Plattform das Match, bringt die übrigen Party-Mitglieder zurück in
die Lobby und entfernt anschließend den gekickten Spieler aus der Party.

**Grund:** Der Game-Server-Vertrag bietet `cleanupMatch(matchKey)`, aber keine generische,
sichere Operation zum Entfernen eines einzelnen Spielers aus einem laufenden Match. Jedes
Spiel besitzt eigene Zugreihenfolge, Karten, Scores, Hidden State, Host-Zuordnung und
Reconnect-Logik.

**Workaround:** Den Admin-Kick in einem aktiven Match als „Kick und Match beenden“ behandeln.
Wenn die übrigen Spieler weiterspielen sollen, starten sie aus der Lobby ein neues Match.

## Neustart und Deployment beenden laufende Partys

**Betroffen:** alle Partys und Matches

**Aktuelles Verhalten:** Der gesamte Zustand liegt im Speicher eines einzigen Prozesses.
Jeder Neustart beendet alle Partys; die Clients zeigen dazu einen Hinweis.

**Status:** Bewusste Entscheidung, siehe [Deployment](deployment.md#runtime-state-and-deploys).
