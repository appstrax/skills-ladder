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
| Formatting | Prettier and EditorConfig |

## Getting started

You need Node.js 22 or newer and npm 10.

```bash
npm install
npm start          # dev server at http://localhost:4200
```

| Command | What it does |
|---|---|
| `npm start` | Run the dev server with live reload |
| `npm run build` | Production build into `dist/` |
| `npm run watch` | Development build that rebuilds on change |
| `npm test` | Run unit tests |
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
public/                  Static assets: favicon and logo files
```

Each feature follows the same layout, using only the folders it needs:
`pages/`, `components/`, `services/`, `state/`, `models/`, `utils/`, plus a `<feature>.routes.ts`
file that is lazy loaded from `app.routes.ts`.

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
