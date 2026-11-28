# CLAUDE.md

Project rules live in [AGENTS.md](AGENTS.md); read it first. Constitution: `.specify/memory/constitution.md` (local, not committed).

- Angular 20 standalone, zoneless, OnPush, signals, `inject()`, control-flow blocks.
- Every i18n key goes in both `src/assets/i18n/ar.json` and `en.json`; Arabic is the default.
- Every API feature needs the interface + HTTP service + mock service + InjectionToken (switched by `environment.useMocks`).
- Branch from `origin/main` with `--no-track`; conventional commits with a scope.
- Before finishing: `npm run lint`, `npm test`, `npm run format:check`, `npm run build`.

## Company frontend toolkit rules (pending from team lead)
