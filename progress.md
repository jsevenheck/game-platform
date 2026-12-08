# Game-Platform: Fortschritt und Verifikation

Historische Review-Basis: `origin/main` `ad8cee9f4a365bde53770b1996b57cb2eb7f9e27` (03.11.2026), damals Branch `fix/secret-signals-header-spacing`. Der aktuelle Checkpoint steht im folgenden Abschnitt. Merge und Deployment sind nicht Teil dieses Checkpoints.

Historische Review-Gates (04.11.2026): Unit-Tests 658/658, Chromium-E2E 73/73 ohne Retries, Lint, Format, Typecheck, Game-Typecheck, Build und `pnpm audit --audit-level=high` bestanden. Ein moderates Advisory in der Dev-Abhängigkeit `minimatch` war damals noch offen. Produktionsbuild lokal per HTTP und Desktop-/Mobile-Browser geprüft; kein Deployment. Docker-Build/-Runtime weiterhin nicht verifiziert.

## Gezielte Browser-Abnahme für PR #30

- Die CI führt zusätzlich zur vollständigen Chromium-Suite zwei markierte Tests unter WebKit aus:
  Kritzelagent behält den bestätigten Strich nach Reconnect und akzeptiert den nächsten Zug;
  Secret Signals bleibt bei verzögerten Serverbestätigungen ohne falschen Timeout spielbar.
- Kritzelagent nutzt in Chromium Touch-Gesten, in WebKit Touch-Taps und einen Pointer-Drag
  im mobilen Browserkontext. Ein echter iPhone-Test bleibt offen.
- Lokal gezielt: `pnpm exec playwright test --project=webkit-smoke`.

## Dependency-Refresh und Mehrspieler-Abnahme (08.12.2026)

- Bestehender PR #30: pnpm-Workspace und Lockfile aktualisiert, einschließlich Vue Router 5,
  Vite 8, Playwright und SQLite. TypeScript bleibt auf 6.0.3 (`typescript-eslint` unterstützt
  nur `<6.1`), Node-Typen auf der 24er-Linie passend zur CI-/Docker-Runtime.
- GitHub Actions auf verifizierte Release-SHAs aktualisiert; Auslöser, Freigaben und
  Veröffentlichung unverändert. Vier Vue-Dateien an den neuen Formatter angepasst.
- Lokal: format, lint, Plattform- und Game-Typechecks, Produktionsbuild und beide pnpm-Audits
  bestanden. Keine bekannten Findings im Gesamt- oder Produktionsgraphen beim Audit.
- 718 Unit-Tests, 81 Chromium-E2E und 18 separate Tests gegen den gebauten Server bestanden.
  Die Produktionssuite prüft Kritzelagent-Zeichnen mit nativen Pointer-Ereignissen und
  Reconnect sowie die Secret-Signals-Flows mit verlorenen/verzögerten Bestätigungen.
- Keine neue gehostete CI, kein Docker-Build (Daemon nicht erreichbar), kein Merge oder Deployment.

## Double-Check-Nachbesserungen (08.11.2026)

Aktueller Branch: `fix/kritzelagent-turn-feedback`, unverändert von der unten
festgehaltenen Main-Basis. Die Gates dieses Abschnitts ersetzen keine historischen
Messwerte und sind kein Merge-, Hosted-CI-, Docker- oder Deployment-Nachweis.

- **Kritzelagent / Sampling:** Geometrische Reduktion statt Auswahl nach Event-Index;
  kurze geschlossene Auslenkungen mit stationärem Ende und alternierende Schleifen
  bleiben erhalten, auch bei lokaler Pufferkomprimierung. Sämtliche Rohpunkte werden
  vor der Reduktion geprüft; der strikte serverseitige 80-Punkte-Vertrag bleibt erhalten.
- **Kritzelagent / Reconnect:** Der Teilnehmerkreis und die beiden Zeichendurchgänge
  stehen je Runde fest. Bei Disconnect übersprungene Slots verfallen; Resume erzeugt
  keine Nachholschuld. Nach dem letzten Slot folgt Voting auch bei weniger als zwei
  tatsächlich abgegebenen Strichen. Beim Rundenstart abwesende Spieler beobachten
  bis zur nächsten Runde, ohne geheime Zuteilung, Stimme, Zielberechtigung oder
  Künstlerpunkte dieser Runde. Öffentliche Views und UI verwenden `participating`.
  Sind weniger als zwei Rundenteilnehmer verbunden, wird ohne erfundene Stimme
  aus vorhandenen Stimmen aufgelöst, auch direkt nach dem letzten Strich.
- **Secret Signals / Aktionen:** Passender autoritativer Zustand kann eine verlorene
  Bestätigung ersetzen; beliebige Präsenzupdates lösen Pending nicht auf. Späte
  Bestätigungen, Disconnect und Unmount sind durch Generationswechsel abgesichert.
  Hinweise werden beim Abgleich wie auf dem Server getrimmt und großgeschrieben.
  Pending ist in Lobby, Spiel und Ergebnisansicht konsistent; temporär gesperrte
  Buttons behalten durch bewachtes `aria-disabled` den Tastaturfokus.
- **Dependency-Audit:** Begrenzter Workspace-Override ersetzt betroffenes transitives
  `minimatch` durch die veröffentlichte behobene Version `11.0.1`. Keine anderen
  direkten Paketversionen geändert; Lockfile und eingefrorene Installation abgeglichen.
- **Lokale Gates:** Typecheck, Game-Typecheck, ESLint, Format, Build und Audit über
  alle Schweregrade bestanden; **718/718 Unit-Tests** (Kritzelagent **66/66**, Secret
  Signals **67/67**) und **81/81 Chromium-E2E**, ohne Retries.
- **Produktionsbuild:** Zusätzlich **18/18** Browser-Tests beider Spiele, einschließlich
  nativer geschlossener Zeichengesten, echter zurückgehaltener Socket-Bestätigungen,
  Team→Rolle, Start→Hinweis, Tastaturfokus und Transport-Reconnect/Resume. Lokaler
  Produktionsserver mit `E2E_TESTS=1` für deterministische Testbretter, kein Vite-Proxy.
- Die ursprünglichen Runtime-, Canvas-, Socket-, Fokus- und Privacy-Probes wurden
  erneut ausgeführt und diesmal mit positiven Assertions auf Fortsetzung, erhaltene
  Geometrie und Fokus geprüft. Aktuelle Belege:
  [Gate-Receipts](tools/reports/feedback-remediation-2026-11-08/gates.json).
- Unabhängiger Nachcheck: ursprüngliche Findings und beide Restvarianten geschlossen.
  Acht Quorum-/Stimmerhaltungs-Probes und drei normalisierte Hinweise durch den
  registrierten Server-Handler erneut vom Hauptagenten verifiziert, einschließlich
  realer Wartezeit über der Timeout-Grenze.
- Keine Behauptung vollständiger WCAG-/Screenreader-, echter Mobilgeräte- oder
  Cross-Browser-Abnahme; kein Merge, Image-Publishing oder Live-Deployment.

## Kritzelagent-Feedback (07.11.2026)

Branch `fix/kritzelagent-turn-feedback`, erstellt von `origin/main`
`9ece1aad315cc8b8bae42f947845cd77a8348b7f`.

- Zeichenreihenfolge wird pro Runde serverseitig gemischt; beide Zeichendurchgänge
  verwenden dieselbe Rundenreihenfolge. Zufällige Wiederholungen sind möglich.
- Lange Pointer-Gesten werden vor dem Versand auf maximal 80 Punkte reduziert,
  statt wegen ihrer Länge als ungültig abgelehnt zu werden. Taps/degenerierte
  Striche bleiben lokal und verbrauchen keinen Zug; Servervalidierung bleibt strikt.
- Jeder eigene Zeichenzug öffnet ein DE/EN-Popup mit Bestätigung und Escape.
  Fokus bleibt im Popup statt zur Phasenüberschrift zu springen.
- Aktuell verifiziert: Typecheck, Game-Typecheck, Lint, Format, Unit-Tests
  665/665 (Kritzelagent 44/44), Chromium-E2E 74/74 ohne Retries und Produktionsbuild.
  Zusätzlicher Lauf gegen den echten lokalen Produktionsbuild: Kritzelagent 2/2,
  einschließlich fünf Runden, langer Gesten, Taps, wiederkehrender Popups sowie
  320-Pixel-Layout mit doppelter Schriftgröße und Tastaturbedienung.
- Keine Dependencies geändert. Historische Audit-/Docker-Nachweise des Reviews
  sind keine neuen Gates dieses Slices. Kein Merge oder Deployment.

## Secret-Signals-Mobile-UX (07.11.2026)

Fortsetzung auf demselben Branch `fix/kritzelagent-turn-feedback`; Kritzelagent
bleibt enthalten. Spielregeln, Server und 2–4-Team-Unterstützung unverändert.

- Neues board-first UI für Lobby, Team-/Rollenwahl, laufendes Spiel und Ergebnis:
  dunkler Spieltisch, helle Wortkarten, kompakte Restkartenanzeige und klarer Hinweis.
- Keine sichtbaren Farbnamen auf Wortkarten; autorisierte Screenreader-Namen
  bleiben erhalten, geheime Agenten-Karten erhalten keine Eigentumsdarstellung.
- Vom Nutzer bestätigter Ablauf: antippen zum Markieren, separater Aufdecken-Button.
  Mehrfachmarkierungen und Löschen eigener Markierungen bleiben möglich.
- Teams, Protokoll und Host-Steuerung sind aufklappbar statt über dem Spielfeld.
  Aktionsfehler sichtbar; Hinweisentwürfe bleiben bei Ablehnung erhalten.
- Verifiziert: Typecheck, Game-Typecheck, Lint, Format, Build, 676/676 Unit-Tests
  (Secret Signals 47/47) und 77/77 Chromium-E2E ohne Retries. Handy-Regressionen
  decken Touch, 2/3/4 Teams, 320 Pixel mit doppelter Schrift, Rollengeheimhaltung,
  Markieren/Löschen/Aufdecken und abgelehnte Hinweise ab.
- Lokaler Produktionsbuild: `/health` und `/` HTTP 200; zusätzlich Secret Signals
  12/12 Browser-Tests mit `E2E_TESTS=1` für deterministische Testbretter. Kein
  Vite-Devserver und keine gemockten App-Antworten; eigener Server beendet.
- Offizielle Online-/App-Seiten und App-Screenshot als UI-Referenz geprüft.
  Direkter Zugriff auf `codenames.game` lieferte HTTP 403; kein behaupteter
  Hands-on-Abgleich des fremden Online-Spiels. Keine Grafiken/Marken übernommen.
- Unabhängiger UI-Abschlusscheck: `ship` für die drei Desktop-/Mobile-Captures
  und den geprüften UI-Quellcode; keine materiellen Korrekturen. Zusätzliches
  TypeScript-Gate für die Secret-Signals-E2E-Datei bestanden. Produkt-/Design-Doku
  und game-lokales Design-Sidecar abgeschlossen; Auslieferung auf demselben Branch.
  Kein Merge oder Deployment.

## Findings

| ID   | Finding                                                                                                                                                                                                                                         | Plan                                                                                                                                  | Status                                   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| F-01 | Deployment-Workflow kann einen veralteten erfolgreichen Main-Stand zuletzt ausrollen (`.github/workflows/deploy.yml`).                                                                                                                          | Deployments serialisieren und Runs überspringen, deren SHA nicht mehr `origin/main` entspricht.                                       | Behoben                                  |
| F-02 | Nicht-numerisches `maxRounds` kann `NaN` speichern und das normale Match-Ende verhindern (`games/blackout/server/src/socketHandlers.ts`).                                                                                                       | Payload serverseitig als endliche Ganzzahl validieren; ungültige Werte unverändert ablehnen.                                          | Behoben                                  |
| F-03 | Schnelle Blackout-Runden-Stepper-Klicks berechnen mehrfach aus demselben Server-Snapshot und können Änderungen verlieren (`games/blackout/ui-vue/src/components/Lobby.vue`).                                                                    | Änderungswünsche als serverseitig angewandte Schritte behandeln und Regressionstests ergänzen.                                        | Behoben                                  |
| F-04 | Runtime-Stage des Produktions-Dockerfiles setzt keinen unprivilegierten Benutzer (`Dockerfile`).                                                                                                                                                | Dedizierten Runtime-User verwenden und benötigte Schreibpfade gezielt freigeben.                                                      | Lokal behoben; Runtime nicht verifiziert |
| F-05 | Flip 7-Dokumentation behauptet ein festes Punktziel; Known-Issues beschreibt eine inzwischen geänderte Overlay-Schichtung (`games/flip7/README.md`, `games/flip7/docs/api.md`, `docs/known-issues.md`, `apps/platform/src/views/GameView.vue`). | Veraltete Aussagen anhand der aktuellen Implementierung und Tests korrigieren.                                                        | Behoben                                  |
| F-06 | Plattform-Controls können den Secret-Signals-Turn-Indikator an größeren Breakpoints überdecken (`apps/platform/src/views/GameView.vue`).                                                                                                        | Game-Shell auf allen Viewports unter den teleportierten Controls beginnen lassen; Browser-Regression für Desktop und Tablet ergänzen. | Behoben                                  |
| F-07 | High-Advisories in `body-parser` und Vue-I18n/`@intlify` verhindern einen grünen Security-Gate.                                                                                                                                                 | Gezielte Patch-Updates, kompatibler `qs`-Pin, Audit sowie vollständige lokale Gates und Produktionssmoke.                             | Lokal behoben und verifiziert            |

## Ausführung / Nachweise

- F-01: Workflow-weite Concurrency-Gruppe verhindert überlappende Produktionsdeployments; ein Freshness-Schritt lässt nur den SHA von `origin/main` deployen und failt geschlossen, falls die Abfrage fehlschlägt. Prettier und `git diff --check` bestanden. Der Freshness-Zweig wurde mit dem aktuellen Main-SHA (akzeptiert) und einem synthetischen veralteten SHA (abgelehnt) geprüft. Hosted GitHub-Workflow nicht ausgelöst.
- F-02: Der Runden-Handler validiert Eingaben zur Laufzeit vor jeder Zustandsänderung; F-03 begrenzt sie auf die Ganzzahlschritte `-1 | 1`. Fokussierte `socketHandlers.test.ts`-Tests: 15/15, einschließlich acht ungültiger Payloads und fünf schneller Änderungen; Blackout-Suite: 34/34.
- F-03: Der Client sendet Schritte statt aus einem eventuell veralteten Broadcast einen absoluten Wert abzuleiten; der Server wendet sie auf den aktuellen Rundenwert an und begrenzt das Ergebnis. Der Playwright-Lauf mit dem Runden-/Ende-Flow bestand mit 14/14 Tests; Plattform- und Game-Typecheck sowie Prettier und `git diff --check` bestanden.
- F-04: Runtime-Image setzt `USER node`; die App erhält eigene schreibbare Mounts für Blackout-SQLite und Imposter-Wörter. Ein kurzer Root-Setup-Service repariert auch Ownership bestehender Named Volumes, bevor die App startet. Prettier-YAML/Markdown-Parse und `git diff --check` bestanden; `docker compose config` war mangels Compose-CLI-Plugin nicht ausführbar, Image-Build/Containerlauf mangels Docker-Runtime nicht verifiziert.
- F-05: Flip-7-README nennt nun das Standardziel 200 und die Host-Einstellung 100–500 in 50er-Schritten. `docs/api.md` deckte das bereits korrekt ab und blieb unverändert. Known Issues dokumentiert weiterhin die gültige Overlay-Schichtung; die separate Secret-Signals-Turn-Indikator-Kollision wird in F-06 behandelt. Gegen `GameView.vue` abgeglichen: `.ui-overlay` 9999, Controls 10000, Leave-Dialog 10001. Keine F-05-Codeänderung.
- F-06: `.game-shell` reserviert auf allen Viewports `3.5rem` Platz für die teleportierten Plattform-Controls. Der Secret-Signals-E2E-Test misst die tatsächlichen Bounding-Boxen und prüft den Ausgangs-Viewport sowie `1024×768`; der fokussierte Lauf bestand mit 1/1, der vollständige Chromium-Lauf mit 73/73. `pnpm run typecheck`, `pnpm run typecheck:games`, `pnpm test` (63 Dateien/658 Tests), `pnpm run build`, `pnpm lint`, `pnpm format:check`, `git diff --check` und `trail build` bestanden.
- F-07 (04.11.2026): Vue-I18n-Mindestversion in Root und Plattform auf `^11.4.14` angehoben; Lockfile löst Vue-I18n und `@intlify/*` konsistent auf `11.4.18` auf. Ein auf die betroffene 2.x-Linie beschränkter Workspace-Override setzt `body-parser` auf `2.4.0`. Der bestehende `qs`-Pin steigt auf `6.16.1`, um dessen neue Mindestanforderung zu erfüllen. Keine anderen Paket-Majors geändert. Offizielle Advisories: [body-parser GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828), [Vue-I18n GHSA-83rm-6c8r-g728](https://github.com/intlify/vue-i18n/security/advisories/GHSA-83rm-6c8r-g728).
- Historische Abschluss-Gates des Reviews (04.11.2026): Unit-Tests 63 Dateien/658 Tests, Chromium-E2E 73/73 mit `--retries=0`, Typecheck, Game-Typecheck, Lint, Format, Build und High-Audit bestanden. Audit damals: 0 High/Critical/Low, 1 Moderate (`minimatch` 10.2.6 über ESLint/TypeScript-ESLint; GHSA-g3hv-75wg-m249, behobene Linie >=11.0.1). Ein erzwungener Major-Wechsel der Dev-Toolchain ist nicht Teil dieses Patch-Slices; kein Null-Advisory-Claim.
- Lokaler Produktionssmoke: `/health` und `/` HTTP 200; gültiger gzip-JSON-Body erreicht die bewusst deaktivierte Admin-Route (503), defektes gzip und gzip mit angehängten Bytes werden mit 400 abgelehnt, anschließender Healthcheck bleibt 200. Vue-I18n neutralisiert `srcdoc` im Advisory-Beispiel. Echter Produktionsbrowser: vier Spieler erstellen/joinen eine Party und öffnen die Secret-Signals-Lobby; bei `1280×800` und `390×844` keine Seitenüberbreite oder Page-Errors, Plattform-Controls sichtbar. Nur externe Font-Requests wurden blockiert, keine App-/API-Antworten gemockt. Eigener Testserver beendet. Dies ist kein vollständiger Angriffsnachweis, keine Multiplayer-Spielrundenabnahme und kein Deployment.
- Belege: [Dependency-Security-Receipts](tools/reports/dependency-security-2026-11-04/receipt.json) mit Hashmanifest, Audit-JSON, Unit-/E2E-Logs, Produktionssmoke und Screenshots. Docker-Compose-Konfiguration, Image-Build und Containerlauf bleiben unverifiziert; kein Hosted-Deploy ausgelöst.
