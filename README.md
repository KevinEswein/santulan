# Santulan

Eine App, die beim Vereinstraining Doppel- und Einzel-Spiele einteilt. Der Trainer wählt die
anwesenden Spieler, legt eine Stärken-Reihenfolge fest, und die App teilt jede Runde fair auf die
Felder auf (ausgeglichene Teamstärke, wechselnde Partner und Gegner).

Die App ist eine reine Browser-App ohne Backend, Datenbank oder Login und wird über GitHub Pages
bereitgestellt. Alle Daten (Mitglieder, Trainingstage) liegen im `localStorage` des Browsers, in
dem die App benutzt wird. Ein anderes Gerät oder ein anderer Browser sieht sie nicht. Als Backup
und zum Umziehen auf ein anderes Gerät gibt es Export und Import als JSON-Datei (Reiter „Daten“).

Details stehen in `SPEC.md` (Spezifikation) und `CLAUDE.md` (Architektur und Entscheidungen).

## Voraussetzungen

- Node.js (getestet mit v24)
- [pnpm](https://pnpm.io/). Die Version ist über `packageManager` in `package.json` festgelegt;
  meist reicht `corepack enable`, um automatisch die passende zu bekommen.

## Entwicklung

```bash
pnpm install
pnpm dev          # Entwicklungsserver, üblicherweise http://localhost:5173
pnpm test         # alle Tests (Vitest)
pnpm build        # Typprüfung + Produktions-Build nach dist/
pnpm preview      # den Build lokal ansehen
pnpm simulate     # Fairness-Simulation der SPEC.md-Szenarien, optional: -- --tolerance=<Punkte>
```

## Aufbau (Stand 2026-12-18)

```mermaid
flowchart TD
  main["main.ts"] --> App["App.vue<br/>Tab-Leiste"]

  subgraph views["src/views/ – Reiter"]
    TDV["TrainingDayView<br/>Training"]
    DOV["DayOverviewView<br/>Übersicht"]
    DV["DataView<br/>Daten: Export / Import"]
  end

  subgraph components["src/components/"]
    AL["AttendanceList<br/>Anwesenheit + Stärken-Reihenfolge"]
    PSP["PauseSinglesPicker<br/>Pause / Einzel wählen"]
    RP["RoundProposal<br/>Vorschlag, Retry, Tausch"]
    CD["ConfirmDialog"]
    HN["HighlightableName"]
  end

  subgraph stores["src/stores/ – Pinia"]
    MS["members"]
    TDS["trainingDay"]
    RDS["roundDraft<br/>aktuelle Runde, nicht gespeichert"]
  end

  subgraph scheduler["src/scheduler/ – reines TypeScript, ohne Vue"]
    SD["scheduleDoubles<br/>Doppel-Einteilung"]
    AT["attendance<br/>Anzahl Pause / Einzel"]
    HI["history<br/>Partner- / Gegner-Zähler"]
    HELP["balance · penalties · rng · config"]
  end

  subgraph types["src/types/"]
    TY["index.ts<br/>Datenmodell"]
    VA["validation.ts<br/>Import-Prüfung"]
  end

  LS[("localStorage")]
  SIM["scripts/simulate.ts"]

  App --> TDV & DOV & DV
  TDV --> AL & PSP & RP & CD
  DOV --> HN

  views --> stores
  components --> stores

  RDS --> SD & AT
  SD --> HI & HELP
  DOV --> HI
  SIM --> scheduler

  DV --> VA
  VA --> TY
  stores -.-> TY

  MS & TDS -- persistiert --> LS
```

Tests liegen jeweils in einem `__tests__/`-Ordner neben dem getesteten Code; `src/test/` enthält
gemeinsame Test-Hilfen.

## Veröffentlichung (GitHub Pages)

Jeder Push auf `main` startet `.github/workflows/deploy-pages.yml`: Tests, Build, Deployment von
`dist/` auf GitHub Pages. Der Build nutzt relative Asset-Pfade (`base: './'` in
`vite.config.ts`) und läuft daher unter jedem Unterpfad, z. B. `https://<user>.github.io/santulan/`.

In den Repository-Einstellungen muss unter **Settings → Pages → Source** „GitHub Actions“
ausgewählt sein.

## Früheres Backend

Eine Zwischenversion mit Express/PostgreSQL-Backend, Login und mehreren Vereinen liegt archiviert
im Branch `archive/backend`. Sie wird nicht weiterentwickelt.
