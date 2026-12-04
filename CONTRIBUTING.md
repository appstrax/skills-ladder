# Contributing

These are the conventions the codebase already follows. Please keep to them so every page and
every person (and every AI agent) writes code the same way.

## Workflow

1. Pick a ticket from the Cadence board (project `SLHD`). Read its acceptance criteria first.
2. Branch from `main`: `feature/SLHD-31-sign-up-page`, `fix/SLHD-60-leaderboard-tie`.
3. Keep changes small and focused on one ticket.
4. Check off the ticket's subtasks as you finish them and move it on the board.
5. Open a pull request that links the ticket key and explains what changed and how to test it.

### Commit messages

Use the imperative and name the change: `Add sign in page`, `Fix leaderboard tie ordering`.
Put the ticket key in the body when it helps. One logical change per commit.

## Before you push

```bash
npx prettier --write .     # formatting
npm run build              # must pass with no errors
npm test                   # when tests exist for your change
```

Check the page in all three themes (light, dark, retro) and at mobile width.

## Angular conventions

- **Standalone components only.** No NgModules.
- **`ChangeDetectionStrategy.OnPush`** on every component.
- **Signals first.** Use `signal`, `computed`, `input()`, `output()` and `inject()`. Avoid manual
  subscriptions; reach for RxJS only for genuinely async streams.
- **Modern template syntax.** Use `@if`, `@for` (with `track`) and `@switch`, not `*ngIf` or `*ngFor`.
- **Lazy-load features** through `loadChildren` in `app.routes.ts`. Give every page a route `title`.
- **State** lives in `@ngrx/signals` stores (`core/state` for app-wide, `<feature>/state` for local).
  Components read signals and call store methods; they do not mutate state directly.
- **Keep components thin.** Put logic in pure functions under `utils/` or in a service, and make it
  easy to test.
- **Selector prefix** is `app-`. One component per file. File names are kebab-case:
  `course-card.ts`, `course-card.html`, `course-card.scss`.
- **Use `host` metadata** instead of `@HostBinding` and `@HostListener`.

## TypeScript

- Strict mode is on. Do not weaken it, and avoid `any`; use `unknown` and narrow.
- Model data with interfaces in `models/`. Export shared ones through `core/models/index.ts`.
- Prefer `readonly`, `const` and immutable updates. Do not mutate store state in place.
- Name things for what they are: `isDone`, `hasPath`, `pathPercent()`. No abbreviations.
- Comments explain *why*, not *what*. Delete commented-out code.
- Keep imports ordered: Angular, third party, then relative paths.

## Styling and themes

- **Use design tokens.** Colours, spacing, radii, shadows and fonts come from the CSS custom
  properties in `src/themes/`. Never hard-code a hex colour in a component.
- Put shared styles in `src/styles/`. Component styles stay in the component's own `.scss`.
- Retro-only visuals go in `src/styles/_retro.scss` under `[data-theme='retro']`. Nothing in the
  retro theme is rounded.
- Design mobile first and keep layouts working down to 360px wide.

## Accessibility

- Use real elements: `<button>` for actions, `<a>` for navigation, labels for every input.
- Give icons and images a text alternative, or mark them decorative with `aria-hidden="true"`.
- Keep keyboard focus visible and make every interaction work without a mouse.
- Do not rely on colour alone to show state (rank, tier, success or error).
- Respect `prefers-reduced-motion` for animations such as the glitch effect.

## Testing

- Unit test pure logic first: utilities, stores and guards.
- Name test files `*.spec.ts` next to the code they cover.
- A bug fix should come with a test that fails without the fix.
- Test behaviour a user would notice, not implementation details.

## SQL and database

- **Migrations only.** Change the schema with a new numbered file in `db/migrations/`, for example
  `0007_add_mentors.sql`. Never edit a migration that has been merged; add a new one.
- **Parameterised queries always.** Never build SQL by joining strings with user input. This is
  how SQL injection happens.
- Use `snake_case` for tables and columns, plural table names (`courses`), and `id`, `created_at`
  and `updated_at` on every table.
- Add primary keys, foreign keys and `NOT NULL` where they apply, and index columns used in
  joins and filters.
- Keep SQL readable: uppercase keywords, one clause per line, no `SELECT *` in application code.
- Make migrations safe to review: small, one purpose each, and include how to roll back.
- Seed data goes in `db/seeds/`. Never put real employee data or passwords in a seed.
- Connection strings and passwords live in environment variables, never in code or SQL files.
- Give the app's database user only the permissions it needs.

## Security and data

- Never commit secrets, tokens or `.env` files. `.gitignore` blocks the common ones, but check
  your diff before you commit. Every pull request is scanned for secrets by CI
  (`.github/workflows/security.yml`). If it flags something, rotate the secret first, then remove it.
- Treat user input as untrusted. Validate it, and never bind raw HTML.
- Do not log personal data to the console.
- API changes need tests in `server/*.test.ts` (`npm run test:api`). They run against the
  `skills_ladder_test` database and refuse to run against any other.

## Working with AI agents

- Agents follow this file and the ticket template in Cadence (Goal, Description, Acceptance
  criteria, Testing & verification, Additional context).
- An agent must read the ticket and the code it will touch before changing anything, keep to the
  ticket's scope, and run the checks above before saying work is done.
- Full agent rules are tracked in ticket SLHD-47.
