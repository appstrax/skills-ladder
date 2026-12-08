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
| Database | MySQL 8 (local in development, a Code Capsules MySQL capsule when deployed) |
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

### Production

The API also serves the built app, so one process and one origin handle everything.

- Build: `npm ci && npm run build`. Start: `npm run db:migrate && npm run api:start`. The migration
  runner skips files it has already applied, so running it on every start is safe, and a failed
  migration stops the API from starting against a half-updated database.
- Set `NODE_ENV=production`, the `DB_*` values (`DB_SSL=true` if the database requires TLS),
  `PUBLIC_ORIGIN` (the public https URL; the API refuses to start without it, and rejects sign ups
  from any other origin) and `TRUST_PROXY=true` (so rate limits see each visitor's address and
  not the platform proxy's).
- MySQL 8. If binary logging is on, `binlog_format` must be `ROW` (the MySQL 8 default) or
  `MIXED`: the mentor actions run at READ COMMITTED, which InnoDB refuses to log as `STATEMENT`.

For the exact Code Capsules setup, see [Deploying to Code Capsules](#deploying-to-code-capsules).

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

## Deploying to Code Capsules

The `dev` branch runs on Code Capsules in the **Skills Ladder Staging** space. It needs two
capsules:

| Capsule | Type | Job |
|---|---|---|
| `skills-ladder-dev` | Backend Capsule (Node.js) | Builds the Angular app and runs the API, which serves the app too |
| MySQL | Data Capsule (MySQL 8) | The database, bound to `skills-ladder-dev` |

Do not use a static Frontend Capsule. The app calls `/api/...` on its own address and relies on
same-site cookies and a CSRF check, so a static site loads the pages but every sign in and data
call fails.

### Backend Capsule settings

- **Repo and branch:** `appstrax/skills-ladder`, branch `dev`, Project Path `/`.
- **Run Command:** `npm run db:migrate && npm run api:start`.
- **Network Port:** `3000`.
- **Build command:** leave it alone. Code Capsules ignores it and runs its own `npm ci` and
  `npm run build`.

### Environment variables

Set these in the Backend Capsule's **Config** tab. Saving redeploys the capsule.

| Variable | Value | Why |
|---|---|---|
| `NODE_ENV` | `production` | Turns on secure cookies, HSTS and the startup check for `PUBLIC_ORIGIN`. Use `production` on dev and staging too: any other value runs a public site in development mode. |
| `NPM_CONFIG_INCLUDE` | `dev` | With `NODE_ENV=production`, `npm ci` skips devDependencies and the build fails with `ng: not found`. This keeps the Angular build tools installed. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | From the MySQL capsule | The app does not read `DATABASE_URL`. Bind the MySQL capsule, then copy the user, password, host, port and database name out of its connection string into these five. |
| `PUBLIC_ORIGIN` | The capsule's public URL, e.g. `https://<name>-<suffix>.codecapsules.co.za` | Requests from any other origin are rejected. Copy it from the capsule's **Details** tab: a capsule keeps its original address after a rename. |
| `TRUST_PROXY` | `true` | Code Capsules puts a proxy in front of the app. Without this, every visitor shares one rate limit. |
| `DB_SSL` | `true` only if needed | Leave it unset unless the database rejects the connection with *"Connections using insecure transport are prohibited"*. The staging MySQL capsule runs without it. |

Never put real values in the repo, including in this README or `.env.example`.

### Healthy logs

After a deploy, the capsule's **Logs** tab should show:

1. `Applied: 0001_create_users.sql, ...` on the first start, or `Nothing to apply.` after that.
2. `Skill Ladder API listening on http://0.0.0.0:3000`.

`npm error signal SIGTERM` straight after a deploy is Code Capsules stopping the old replica, not a
crash. `GET /me 401` is the app checking whether a visitor is signed in.

| Log message | Cause |
|---|---|
| `Missing DB_HOST` (or another variable) | That variable is not set |
| `ng: not found` during the build | `NPM_CONFIG_INCLUDE=dev` is missing |
| `Migration failed: ... ECONNREFUSED` or `ETIMEDOUT` | Wrong `DB_HOST` or `DB_PORT`, or the MySQL capsule is not bound |
| `Access denied for user` | Wrong `DB_USER`, `DB_PASSWORD` or `DB_NAME` |
| Sign up is rejected while the site loads | `PUBLIC_ORIGIN` does not match the address in the browser |

### One-off commands (making an admin)

Backend Capsules have no console. To run a command such as `admin:grant` against the hosted
database, open a tunnel to the MySQL capsule from your laptop with the Code Capsules CLI:

1. Install the CLI and run `codecaps login`.
2. Copy the proxy command from the MySQL capsule's **Details** tab and leave it running. It looks
   like `codecaps proxy capsule -s <space-slug> -c <capsule-id> -P 50001`.
3. In another terminal, point the command at the tunnel. The values come from the MySQL capsule's
   **Details** tab under **Connection Details**. Variables set on the command line win over your
   local `.env`, so it stays untouched, and `read -s` keeps the password out of your shell history:

   ```bash
   read -s DB_PASSWORD && export DB_PASSWORD
   DB_HOST=127.0.0.1 DB_PORT=50001 DB_NAME=<database> DB_USER=<username> \
     npm run admin:grant -- someone@appstrax.tech
   ```

The account has to exist first, so sign up on the site before granting admin.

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
