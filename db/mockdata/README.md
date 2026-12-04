# Mock data (local development only)

Made-up people and content so every developer sees the same, believable screens while features
move from TypeScript mock data to the database. It is **not** seed data: nothing here ships.

- Every mock account uses an `@mockdata.test` email and a password hash that is not a real hash,
  so nobody can sign in as a mock person.
- Files run in name order (`001_mentors.sql`, `002_…`). Each run first deletes every
  `@mockdata.test` account; foreign keys cascade, so their mentor profiles, builds, questions and
  notifications go too. Running it twice is safe.
- The runner refuses to run when `NODE_ENV=production` or against the `_test` database.

```bash
npm run db:migrate
npm run db:mockdata         # load (or reload) everything in this folder
npm run db:mockdata:clear   # remove only the mock accounts and what hangs off them
```

## Adding mock data for a feature

Add a new numbered `.sql` file. Create people as `@mockdata.test` users and link rows to them by
email (see `001_mentors.sql`), never by hard-coded ids. Never use real employee data.

## Removing this folder later

Once real data exists, delete `db/mockdata/`, `server/mockdata.ts` and the two `db:mockdata`
scripts in `package.json`, after running `npm run db:mockdata:clear` on any database that has it.
