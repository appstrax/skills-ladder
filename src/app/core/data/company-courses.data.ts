import { CompanyCourse } from '../models';

// Placeholder: company onboarding courses. Lesson titles are stand-ins until the real
// course content exists.
export const COMPANY_COURSES: CompanyCourse[] = [
  {
    id: 'time-tracker',
    title: 'Time Tracker',
    icon: 'clock',
    summary: 'Log your hours against the right client and project, every day.',
    minutes: 20,
    lessons: [
      'Why we track time',
      'Logging a day',
      'Choosing the right project and task',
      'Fixing and submitting your week',
    ],
  },
  {
    id: 'code-capsules',
    title: 'Code Capsules',
    icon: 'servers',
    summary: 'Deploy and run apps on Code Capsules, the platform we build and use.',
    minutes: 45,
    lessons: [
      'Spaces, capsules and teams',
      'Deploying your first capsule',
      'Environment variables and logs',
      'Connecting a database',
    ],
  },
  {
    id: 'cadence',
    title: 'Cadence',
    icon: 'calendar',
    summary: 'Work with sprints, tickets and the board the way the team does.',
    minutes: 30,
    lessons: [
      'Projects, sprints and swimlanes',
      'Writing a ticket from the template',
      'Moving work across the board',
      'Reading a sprint report',
    ],
  },
  {
    id: 'appstrax-policy',
    title: 'Appstrax Policy',
    icon: 'shield',
    summary: 'The company policies everyone at Appstrax agrees to follow.',
    minutes: 25,
    lessons: [
      'Code of conduct',
      'Security and acceptable use',
      'Leave and working hours',
      'Confirm you have read the policies',
    ],
  },
];
