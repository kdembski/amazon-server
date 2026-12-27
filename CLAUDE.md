# CLAUDE.md

Express + Prisma (MySQL) backend for Amazon price monitoring: Docker scrapers pull ASINs, post prices and metrics; the
server detects price anomalies and reports them to Discord.

## Commands

```bash
npm start                 # src/index.ts (vite-node); `npm run watch` with watching
npm run worker            # src/worker.ts (crons, no HTTP)
npm run build             # bundle to dist/ (pkgroll)
npx prisma generate       # after editing prisma/schema/*.prisma and before tests
npx tsc --noEmit          # type-check; no linter
npm run test:unit         # tests/unit, no database
npm run test:coverage     # unit tests with coverage
npm run test:integration  # tests/integration, needs Docker running
```

## Tests

- `vi.mock` only for external modules, private-constructor
  singletons (`resetSingleton()`) and composition roots.
- Integration seed: `tests/support`.
- Integration tests mirror `src/`; `http/` has one file per router (supertest on `createApp()`). Set env in
  `tests/integration/env.ts` with plain `process.env`.

## Architecture

- `src/shared/` holds cross-cutting code, `src/modules/` the feature modules, `src/modules/marketplaces/<name>` the
  marketplaces.
- Module layers: `routes/` → `controllers/` → `services/` → `repositories/`.
- Each module exports `create<Name>Module()` from its `index.ts`, registered in `src/modules.ts`.
- Dependencies: `marketplaces/*` → other modules → `shared`, never the other way.
- `src/index.ts` runs HTTP and `crons`, `src/worker.ts` runs `workerCrons`.
