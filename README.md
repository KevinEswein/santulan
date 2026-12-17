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

## Veröffentlichung (GitHub Pages)

Jeder Push auf `main` startet `.github/workflows/deploy-pages.yml`: Tests, Build, Deployment von
`dist/` auf GitHub Pages. Der Build nutzt relative Asset-Pfade (`base: './'` in
`vite.config.ts`) und läuft daher unter jedem Unterpfad, z. B. `https://<user>.github.io/santulan/`.

In den Repository-Einstellungen muss unter **Settings → Pages → Source** „GitHub Actions“
ausgewählt sein.

## Früheres Backend

Eine Zwischenversion mit Express/PostgreSQL-Backend, Login und mehreren Vereinen liegt archiviert
im Branch `archive/backend`. Sie wird nicht weiterentwickelt.
