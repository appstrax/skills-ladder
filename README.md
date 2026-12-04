# Skill Ladder

A personal-growth app for Appstrax. Employees pick a career path, finish courses and challenges,
earn XP, climb a ladder of levels and collect badges. It has a retro 90s arcade look: pixel type,
hard shadows, CRT scanlines and a coin, ladder and girder colour palette.

## Tech stack

| Area | Choice |
|---|---|
| Framework | Angular 21 (standalone components, signals, lazy routes) |
| State | `@ngrx/signals` signal stores |
| Language | TypeScript 5.9, strict mode |
| Styling | SCSS with design tokens and three themes: light, dark and retro |
| API | Express 5 (`server/`), argon2id password hashing, cookie sessions |
| Database | MySQL (local for now, a Code Capsules MySQL capsule later) |
| Formatting | Prettier and EditorConfig |

## Getting started

You need Node.js 22 or newer and npm 10.

```bash
npm install
npm start          # dev server at http://localhost:4200
```

Sign up needs the API and a MySQL database as well:

```bash
cp .env.example .env     # then fill in the DB_* values (never commit .env)
npm run db:migrate       # create the tables
npm run api              # API at http://localhost:3000 (the dev server proxies /api to it)
```

For a local database, an admin runs `db/setup/local-dev.sql` once (see the comment at the top of
that file). It creates `skills_ladder`, `skills_ladder_test` and one app user limited to them.
Only `@appstrax.tech` emails can sign up (change with `ALLOWED_EMAIL_DOMAINS`).

### Production (for example a Code Capsules backend capsule)

The API also serves the built app, so one process and one origin handle everything.

- Build: `npm ci && npm run build`. Start: `npm run api:start`. Run `npm run db:migrate` once per
  release.
- Set `NODE_ENV=production`, the `DB_*` values (`DB_SSL=true` if the database requires TLS),
  `PUBLIC_ORIGIN` (the public https URL; the API refuses to start without it, and rejects sign ups
  from any other origin) and `TRUST_PROXY=true` (so rate limits see each visitor's address and
  not the platform proxy's).
- MySQL 8. If binary logging is on, `binlog_format` must be `ROW` (the MySQL 8 default) or
  `MIXED`: the mentor actions run at READ COMMITTED, which InnoDB refuses to log as `STATEMENT`.

| Command | What it does |
|---|---|
| `npm start` | Run the dev server with live reload |
| `npm run build` | Production build into `dist/` |
| `npm run watch` | Development build that rebuilds on change |
| `npm test` | Run the Angular unit tests (vitest) |
| `npm run test:api` | Run the API and validation tests against `skills_ladder_test` |
| `npm run db:migrate` | Apply new files in `db/migrations/` |
| `npm run admin:grant -- <email>` | Make an account an admin (`--revoke` makes it an employee again) |
| `npm run api` | Run the API with reload (`api:start` runs it once) |
| `npx prettier --check .` | Check formatting (add `--write` to fix) |

## Project structure

```
src/
├── app/
│   ├── core/            App-wide logic with no UI
│   │   ├── data/        Seed and mock data (courses, paths, characters, quiz)
│   │   ├── guards/      Route guards (onboarding, career path)
│   │   ├── models/      Shared TypeScript interfaces
│   │   ├── services/    Shared services
│   │   ├── state/       Global signal stores (session)
│   │   ├── theme/       Theme switching
│   │   └── utils/       Pure helper functions
│   ├── features/        One folder per area of the product
│   │   ├── onboarding/  Welcome, personality test, character, path, ready
│   │   ├── dashboard/   Home page
│   │   ├── courses/     Course list and details
│   │   ├── company-onboarding/
│   │   ├── my-path/     Career path tree
│   │   ├── challenge/   Daily challenge
│   │   ├── leaderboard/
│   │   └── profile/
│   ├── layout/          App shell, top bar, notification menu
│   └── shared/          Reusable UI components used by several features
├── styles/              Global SCSS partials (buttons, cards, forms, retro effects)
└── themes/              Design tokens per theme (light, dark, retro)
server/                  Express API: auth routes, sessions, password hashing, migrations runner
shared/                  Validation rules used by both the API and the sign up form
db/                      SQL: migrations (`migrations/`), local setup (`setup/`), seed data
public/                  Static assets: favicon and logo files
```

Each feature follows the same layout, using only the folders it needs:
`pages/`, `components/`, `services/`, `state/`, `models/`, `utils/`, plus a `<feature>.routes.ts`
file that is lazy loaded from `app.routes.ts`.

## Database

Skill Ladder is moving from mock data in `src/app/core/data/` to a SQL database. The plan:

- Schema changes are **migrations**: numbered `.sql` files in `db/migrations/` that are applied in
  order and never edited once merged.
- Starting data (paths, courses, characters) goes in `db/seeds/`.
- Connection details come from environment variables. Copy `.env.example` to `.env` and fill it in.
  `.env` is ignored by git and must never be committed.

See the SQL section of [CONTRIBUTING.md](CONTRIBUTING.md) for the rules.

## Security checks

Every pull request runs `.github/workflows/security.yml`:

- **Secret scan** (gitleaks) checks every commit in the pull request for API keys, tokens,
  private keys and database connection strings with passwords. Rules are in `.gitleaks.toml`.
- **Dependency audit** (`npm audit`) fails on high or critical vulnerabilities.
- **Dependency review** flags newly added packages with known vulnerabilities.

If the secret scan fails, rotate the exposed secret first, then remove it from the commit.
Deleting it in a later commit is not enough, because it stays in the history.

## Themes

Themes are set with `data-theme` on `<html>` and switched by `ThemeService`. All colours, radii,
type and shadows come from CSS custom properties in `src/themes/`, so components never hard-code
them. Retro-only effects (scanlines, glitch titles, square corners) live in `src/styles/_retro.scss`.

## Logo

The logo files are in `public/`:

- `logo-mark-round.svg` is the round icon for avatars and the favicon.
- `logo-mark.svg` is the square icon.
- `logo.svg` is the icon with the wordmark.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Work is tracked on the
Skills Ladder Hack Day board in Cadence (ticket keys look like `SLHD-31`).
