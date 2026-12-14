# gatecrasher

Web version of Job Spammer Pro. npm workspaces monorepo, TypeScript strict.

```
design/     Design system: tokens, styles, UI primitives, assets
web/        Web app (React + Vite): app shell, routing, feature screens
database/   Supabase: migrations, edge functions, seed, generated types
extension/  Chrome extension (MV3): autofills application forms (script first, AI for the rest); zipped by GET /api/extension/download
scripts/    Automation pipeline
  src/shared/        errors, Result, retry, logger, config, db/http/ai clients, domain types
  src/job-search/    1. find jobs on company websites
  src/cv/            2. create / tailor CVs
  src/application/   3. apply to jobs
  src/pipeline/      orchestrator chaining the 3 steps with checkpoints
```

Each step: `types.ts` (contracts), `functions/` (one function per file), `__tests__/`, `index.ts` (public API — import only from here).
