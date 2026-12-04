import { WeeklyChallengeDef } from '../models/challenge.model';

// Placeholder: this week's challenge. Swap for a challenges API later.
export const WEEKLY_CHALLENGE: WeeklyChallengeDef = {
  title: 'Fix a failing build pipeline before it blocks the team',
  minutes: 15,
  xp: 200,
  lives: 3,
  stages: ['Checkout', 'Install', 'Lint', 'Test', 'Build', 'Deploy'],
  faults: [
    {
      stage: 'Install',
      log: [
        '$ npm ci',
        'npm ERR! code EUSAGE',
        'npm ERR! `npm ci` can only install packages when your package.json and',
        'npm ERR! package-lock.json are in sync.',
        'npm ERR! Missing: zod@3.23.8 from lock file',
      ],
      question: 'A teammate added a package yesterday. What gets the install step green?',
      fixes: [
        {
          label: 'Run npm install locally and commit the updated package-lock.json',
          correct: true,
          explain: 'The lock file was never committed with the new package. Syncing it keeps installs reproducible.',
        },
        {
          label: 'Change the CI step to npm install --force',
          correct: false,
          explain: 'That hides the mismatch and lets CI resolve different versions from what developers run.',
        },
        {
          label: 'Delete package-lock.json from the repo',
          correct: false,
          explain: 'Without a lock file every build can pull different dependency versions.',
        },
        {
          label: 'Re-run the job and hope it passes',
          correct: false,
          explain: 'Nothing changed, so it fails the same way. This error is deterministic.',
        },
      ],
    },
    {
      stage: 'Test',
      log: [
        '$ npm test',
        ' FAIL  src/billing/invoice.spec.ts',
        '  ● formats the due date',
        '    Expected: "2026-11-28"',
        '    Received: "2026-11-27"',
        '',
        'Tests: 1 failed, 214 passed',
        '(Passes on every laptop in the Johannesburg office)',
      ],
      question: 'The test passes locally but fails on the CI runner. What is the real fix?',
      fixes: [
        {
          label: 'Build the date in UTC in the code and pin TZ=UTC for the test run',
          correct: true,
          explain: 'CI runs in UTC while laptops run in SAST (UTC+2). Making the code timezone-safe fixes the bug, not only the test.',
        },
        {
          label: 'Mark the test as skipped for now',
          correct: false,
          explain: 'The test caught a real bug: customers outside SAST would get the wrong due date.',
        },
        {
          label: 'Raise the Jest timeout to 30 seconds',
          correct: false,
          explain: 'Nothing timed out. The assertion failed on a value.',
        },
        {
          label: 'Add a retry so flaky tests run three times',
          correct: false,
          explain: 'It is not flaky. It fails every time on the runner, so retries only slow the pipeline down.',
        },
      ],
    },
    {
      stage: 'Build',
      log: [
        '$ docker build -t app:${GIT_SHA} .',
        'Step 7/12 : RUN npm run build',
        '> vite build',
        'Error: Missing required environment variable API_BASE_URL',
        '    at loadConfig (config.ts:14:11)',
        'The command returned a non-zero code: 1',
      ],
      question: 'The build needs API_BASE_URL. Where should it come from?',
      fixes: [
        {
          label: 'Add API_BASE_URL as a pipeline variable and pass it in as a build argument',
          correct: true,
          explain: 'Configuration belongs to the environment. Each stage can get its own value without changing code.',
        },
        {
          label: 'Hardcode the production URL in config.ts',
          correct: false,
          explain: 'Then staging and preview builds talk to production.',
        },
        {
          label: 'Commit the .env file to the repo',
          correct: false,
          explain: '.env files often hold secrets. Keep them out of git.',
        },
        {
          label: 'Comment out the check in loadConfig',
          correct: false,
          explain: 'The build passes, but the app breaks at runtime with an undefined URL.',
        },
      ],
    },
  ],
};
