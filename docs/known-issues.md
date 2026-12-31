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

## Host kann Personen nur in der Lobby entfernen

**Betroffen:** Party-Lobby

**Aktuelles Verhalten:** Der Host kann andere nur entfernen, solange kein Match läuft. Wer
entfernt wurde und den Party-Code noch kennt, kann als neues Mitglied wieder beitreten.

**Grund:** Im laufenden Match gilt dieselbe Einschränkung wie beim Admin-Kick (siehe oben).
Eine Sperre gibt es nicht, weil die Plattform keine Konten kennt und ein neuer Browser sie
umgehen würde.

**Workaround:** Zurück zur Lobby und dort entfernen. Kommt die Person wieder, eine neue Party
mit neuem Code eröffnen.

## Untätige Person hält Flip 7 und Scout auf

**Betroffen:** Flip 7 und Scout

**Aktuelles Verhalten:** Ist eine Person am Zug, verbunden, aber untätig, wartet das Match
unbegrenzt. Erst wenn sie länger als zehn Sekunden getrennt ist, geht es ohne sie weiter.

**Grund:** Beide Spiele haben keine Host-Aktion zum Überspringen. Dafür fehlt eine Regel, was
statt des Zuges passiert, etwa in Flip 7 automatisch aufhören oder in Scout automatisch eine
Karte nehmen.

**Workaround:** Die Person verlässt das Match oder schließt den Tab.

## Neustart und Deployment beenden laufende Partys

**Betroffen:** alle Partys und Matches

**Aktuelles Verhalten:** Der gesamte Zustand liegt im Speicher eines einzigen Prozesses.
Jeder Neustart beendet alle Partys; die Clients zeigen dazu einen Hinweis.

**Status:** Bewusste Entscheidung, siehe [Deployment](deployment.md#runtime-state-and-deploys).
