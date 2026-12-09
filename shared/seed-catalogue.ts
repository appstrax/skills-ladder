import type {
  CatalogueCourse,
  CourseCategory,
  OnboardingCourse,
  StoredLadder,
  StoredRung,
} from './catalogue';

// The starting catalogue and ladders. The API seeds an empty database with them, and the browser
// shows them until the API answers. Admins add, change and archive from here.

/** Every path starts with the same four rungs. */
export const DEFAULT_RUNGS: readonly Omit<StoredRung, 'courseIds'>[] = [
  { name: 'Foundation', tagline: 'The basics everyone on this path needs' },
  { name: 'Junior', tagline: 'Do the everyday work, with support' },
  { name: 'Intermediate', tagline: 'Own the work end to end' },
  { name: 'Senior', tagline: 'Lead the work and teach others' },
];

/** Which rung each of a path's five courses sits on: two on Foundation, then one per rung. */
const RUNG_OF_COURSE = [0, 0, 1, 2, 3];

export const SEED_CATEGORIES: CourseCategory[] = [
  { id: 'architecture', name: 'Architecture' },
  { id: 'cloud-fundamentals', name: 'Cloud fundamentals' },
  { id: 'containers', name: 'Containers and Kubernetes' },
  { id: 'customer-delivery', name: 'Customer delivery' },
  { id: 'infrastructure-as-code', name: 'Infrastructure as code' },
  { id: 'reliability', name: 'Reliability and operations' },
  { id: 'security', name: 'Security' },
];

type SeedCourse = Omit<CatalogueCourse, 'id' | 'archived'>;

const search = {
  coursera: (q: string) => `https://www.coursera.org/search?query=${encodeURIComponent(q)}`,
  linkedin: (q: string) =>
    `https://www.linkedin.com/learning/search?keywords=${encodeURIComponent(q)}`,
  pluralsight: (q: string) => `https://www.pluralsight.com/search?q=${encodeURIComponent(q)}`,
  udemy: (q: string) => `https://www.udemy.com/courses/search/?q=${encodeURIComponent(q)}`,
};

const INTERNAL = 'Appstrax (internal)';

interface SeedPath extends Omit<StoredLadder, 'rungs' | 'milestones' | 'categoryIds' | 'people'> {
  /** Five courses, in ladder order (see RUNG_OF_COURSE). */
  courses: [slug: string, course: SeedCourse][];
}

const PATHS: SeedPath[] = [
  {
    id: 'customer-rollout',
    name: 'Customer Rollout',
    short: 'CR',
    icon: 'people',
    blurb:
      'Take customers from signed contract to confident, self-sufficient teams on the platform.',
    roles: ['Implementation specialist', 'Customer success engineer', 'Rollout programme lead'],
    courses: [
      [
        'platform-tour',
        {
          title: 'The platform, as a customer sees it',
          categoryId: 'customer-delivery',
          weight: 1,
          provider: INTERNAL,
          link: '',
          description:
            'A guided tour of the platform from the customer’s side: spaces, teams, deploys and the questions new customers ask first.',
          price: 0,
          hours: '1h 30m',
          lessons: 6,
          certificate: false,
        },
      ],
      [
        'discovery-calls',
        {
          title: 'Running a discovery call',
          categoryId: 'customer-delivery',
          weight: 2,
          provider: INTERNAL,
          link: '',
          description:
            'Prepare for, run and write up a discovery call, so the rollout plan starts from what the customer actually needs.',
          price: 0,
          hours: '2h',
          lessons: 7,
          certificate: false,
        },
      ],
      [
        'cloud-migration',
        {
          title: 'Planning an application migration',
          categoryId: 'cloud-fundamentals',
          weight: 3,
          provider: 'Coursera',
          link: search.coursera('cloud migration'),
          description:
            'Assess what a customer runs today, choose a migration approach for each application and plan the cut-over.',
          price: 750,
          hours: '6h',
          lessons: 12,
          certificate: true,
        },
      ],
      [
        'onboarding-projects',
        {
          title: 'Managing customer onboarding projects',
          categoryId: 'customer-delivery',
          weight: 5,
          provider: 'LinkedIn Learning',
          link: search.linkedin('customer onboarding'),
          description:
            'Run an onboarding as a project: milestones, risks, stakeholder updates and a clean hand-over to the customer’s team.',
          price: 1200,
          hours: '4h',
          lessons: 14,
          certificate: true,
        },
      ],
      [
        'enterprise-rollouts',
        {
          title: 'Leading enterprise rollouts',
          categoryId: 'customer-delivery',
          weight: 8,
          provider: 'Coursera',
          link: search.coursera('change management'),
          description:
            'Lead a multi-team rollout at a large customer: change management, executive reporting and building their in-house champions.',
          price: 2800,
          hours: '14h',
          lessons: 22,
          certificate: true,
        },
      ],
    ],
  },
  {
    id: 'platform-engineering',
    name: 'Platform Engineering',
    short: 'PE',
    icon: 'servers',
    blurb: 'Build the internal platform engineers ship on, from containers to golden paths.',
    roles: ['Platform engineer', 'Site reliability engineer', 'Internal developer platform lead'],
    courses: [
      [
        'git-workflows',
        {
          title: 'Git and pull request workflows',
          categoryId: 'infrastructure-as-code',
          weight: 1,
          provider: 'GitHub Skills',
          link: 'https://skills.github.com/',
          description:
            'Branches, pull requests, reviews and merge strategies: the everyday workflow every platform change goes through.',
          price: 0,
          hours: '2h',
          lessons: 6,
          certificate: false,
        },
      ],
      [
        'docker-essentials',
        {
          title: 'Docker essentials',
          categoryId: 'containers',
          weight: 2,
          provider: 'Docker Docs',
          link: 'https://docs.docker.com/get-started/',
          description:
            'Build, run and share container images, and understand the layers and caching behind every build.',
          price: 0,
          hours: '3h',
          lessons: 9,
          certificate: false,
        },
      ],
      [
        'kubernetes-basics',
        {
          title: 'Kubernetes for beginners',
          categoryId: 'containers',
          weight: 4,
          provider: 'Udemy',
          link: search.udemy('kubernetes for beginners'),
          description:
            'Pods, deployments, services and config: run and update an application on a Kubernetes cluster with hands-on labs.',
          price: 450,
          hours: '6h',
          lessons: 13,
          certificate: true,
        },
      ],
      [
        'terraform',
        {
          title: 'Infrastructure as code with Terraform',
          categoryId: 'infrastructure-as-code',
          weight: 6,
          provider: 'Udemy',
          link: search.udemy('terraform'),
          description:
            'Describe infrastructure in code, plan and apply changes safely, and structure modules a whole team can reuse.',
          price: 650,
          hours: '9h',
          lessons: 17,
          certificate: true,
        },
      ],
      [
        'developer-platform',
        {
          title: 'Building an internal developer platform',
          categoryId: 'architecture',
          weight: 8,
          provider: 'Pluralsight',
          link: search.pluralsight('platform engineering'),
          description:
            'Design golden paths, self-service environments and the platform team practices that make engineers faster.',
          price: 2400,
          hours: '7h',
          lessons: 15,
          certificate: true,
        },
      ],
    ],
  },
  {
    id: 'cloud-operations',
    name: 'Cloud Operations',
    short: 'CO',
    icon: 'cloud',
    blurb: 'Keep customer workloads healthy, observable and cost-efficient around the clock.',
    roles: ['Cloud operations engineer', 'NOC and on-call lead', 'FinOps analyst'],
    courses: [
      [
        'linux-basics',
        {
          title: 'Linux command line basics',
          categoryId: 'cloud-fundamentals',
          weight: 1,
          provider: INTERNAL,
          link: '',
          description:
            'Find your way around a server: files, processes, logs, permissions and the commands you reach for during an incident.',
          price: 0,
          hours: '2h',
          lessons: 8,
          certificate: false,
        },
      ],
      [
        'cloud-practitioner',
        {
          title: 'Cloud practitioner essentials',
          categoryId: 'cloud-fundamentals',
          weight: 2,
          provider: 'AWS Skill Builder',
          link: 'https://skillbuilder.aws/',
          description:
            'Core cloud concepts, pricing and the shared responsibility model, using AWS as the worked example.',
          price: 0,
          hours: '6h',
          lessons: 10,
          certificate: false,
        },
      ],
      [
        'prometheus-monitoring',
        {
          title: 'Monitoring and alerting with Prometheus',
          categoryId: 'reliability',
          weight: 4,
          provider: 'Udemy',
          link: search.udemy('prometheus monitoring'),
          description:
            'Collect metrics, build dashboards that answer real questions and write alerts that page for the right reasons.',
          price: 450,
          hours: '7h',
          lessons: 14,
          certificate: true,
        },
      ],
      [
        'incident-response',
        {
          title: 'Incident response and on-call',
          categoryId: 'reliability',
          weight: 5,
          provider: 'Pluralsight',
          link: search.pluralsight('incident response'),
          description:
            'Clear roles, calm communication and blameless reviews: run an incident from first page to follow-up actions.',
          price: 1500,
          hours: '4h',
          lessons: 11,
          certificate: true,
        },
      ],
      [
        'sre-practice',
        {
          title: 'Site reliability engineering in practice',
          categoryId: 'reliability',
          weight: 8,
          provider: 'Coursera',
          link: search.coursera('site reliability engineering'),
          description:
            'Service level objectives, error budgets and toil reduction: the practices that let a team balance reliability with change.',
          price: 2600,
          hours: '12h',
          lessons: 20,
          certificate: true,
        },
      ],
    ],
  },
  {
    id: 'security',
    name: 'Security',
    short: 'S',
    icon: 'shield',
    blurb: 'Protect people, code and infrastructure, from identity to detection and compliance.',
    roles: ['Security engineer', 'Cloud security analyst', 'Security architect'],
    courses: [
      [
        'security-awareness',
        {
          title: 'Security awareness for engineers',
          categoryId: 'security',
          weight: 1,
          provider: INTERNAL,
          link: '',
          description:
            'Phishing, secrets, access and reporting: the habits that keep customer data safe in day-to-day engineering work.',
          price: 0,
          hours: '1h 30m',
          lessons: 6,
          certificate: false,
        },
      ],
      [
        'owasp-top-ten',
        {
          title: 'The OWASP Top 10',
          categoryId: 'security',
          weight: 2,
          provider: 'OWASP',
          link: 'https://owasp.org/www-project-top-ten/',
          description:
            'The ten most critical web application risks, with how each is exploited and how to prevent it in code review.',
          price: 0,
          hours: '3h',
          lessons: 10,
          certificate: false,
        },
      ],
      [
        'identity-access',
        {
          title: 'Identity and access management',
          categoryId: 'security',
          weight: 4,
          provider: 'Pluralsight',
          link: search.pluralsight('identity and access management'),
          description:
            'Users, roles and least privilege across cloud accounts, plus single sign-on and the audits that prove it works.',
          price: 1100,
          hours: '5h',
          lessons: 12,
          certificate: true,
        },
      ],
      [
        'kubernetes-security',
        {
          title: 'Securing Kubernetes clusters',
          categoryId: 'containers',
          weight: 6,
          provider: 'Udemy',
          link: search.udemy('kubernetes security'),
          description:
            'Harden clusters, lock down workloads with policies and network rules, and scan images before they ship.',
          price: 650,
          hours: '9h',
          lessons: 18,
          certificate: true,
        },
      ],
      [
        'threat-modelling',
        {
          title: 'Threat modelling and security architecture',
          categoryId: 'architecture',
          weight: 8,
          provider: 'Coursera',
          link: search.coursera('threat modeling'),
          description:
            'Model threats against a design, choose controls that fit the risk, and review architectures with other teams.',
          price: 2600,
          hours: '10h',
          lessons: 16,
          certificate: true,
        },
      ],
    ],
  },
  {
    id: 'solutions-architecture',
    name: 'Solutions Architecture',
    short: 'SA',
    icon: 'blocks',
    blurb: "Design solutions that fit the customer's problem, budget and future.",
    roles: ['Solutions architect', 'Pre-sales engineer', 'Enterprise architect'],
    courses: [
      [
        'twelve-factor',
        {
          title: 'The twelve-factor app',
          categoryId: 'architecture',
          weight: 1,
          provider: '12factor.net',
          link: 'https://12factor.net/',
          description:
            'Twelve principles for building applications that deploy cleanly and scale on any cloud platform.',
          price: 0,
          hours: '1h 30m',
          lessons: 12,
          certificate: false,
        },
      ],
      [
        'cloud-architecture-basics',
        {
          title: 'Cloud architecture fundamentals',
          categoryId: 'cloud-fundamentals',
          weight: 2,
          provider: 'Microsoft Learn',
          link: 'https://learn.microsoft.com/training/',
          description:
            'Compute, storage, networking and identity building blocks, and how they fit together in a reference architecture.',
          price: 0,
          hours: '4h',
          lessons: 9,
          certificate: false,
        },
      ],
      [
        'requirements-to-design',
        {
          title: 'From requirements to a solution design',
          categoryId: 'architecture',
          weight: 3,
          provider: 'LinkedIn Learning',
          link: search.linkedin('solution architecture'),
          description:
            'Turn a customer brief into requirements, options and a recommended design you can explain and defend.',
          price: 900,
          hours: '3h 30m',
          lessons: 10,
          certificate: true,
        },
      ],
      [
        'aws-solutions-architect',
        {
          title: 'AWS Solutions Architect Associate',
          categoryId: 'cloud-fundamentals',
          weight: 6,
          provider: 'Udemy',
          link: search.udemy('aws solutions architect associate'),
          description:
            'Design resilient, secure and cost-effective systems on AWS, preparing for the Associate certification exam.',
          price: 650,
          hours: '14h',
          lessons: 22,
          certificate: true,
        },
      ],
      [
        'enterprise-architecture',
        {
          title: 'Enterprise architecture',
          categoryId: 'architecture',
          weight: 9,
          provider: 'Coursera',
          link: search.coursera('enterprise architecture'),
          description:
            'Shape a customer’s architecture across many systems and teams: capability maps, roadmaps and governance that lasts.',
          price: 3200,
          hours: '16h',
          lessons: 24,
          certificate: true,
        },
      ],
    ],
  },
];

/** Course ids are `<path>.<slug>`, so each is unique and says where it started. */
export const SEED_COURSES: CatalogueCourse[] = PATHS.flatMap((p) =>
  p.courses.map(([slug, course]) => ({ ...course, id: `${p.id}.${slug}`, archived: false }))
);

export const SEED_LADDERS: StoredLadder[] = PATHS.map(({ courses, ...path }) => ({
  ...path,
  categoryIds: [...new Set(courses.map(([, c]) => c.categoryId))].sort(),
  milestones: [],
  people: DEFAULT_RUNGS.map(() => []),
  rungs: DEFAULT_RUNGS.map((rung, ri) => ({
    ...rung,
    courseIds: courses
      .filter((_, ci) => RUNG_OF_COURSE[ci] === ri)
      .map(([slug]) => `${path.id}.${slug}`),
  })),
}));

export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const DEFAULT_PATH_ID = 'platform-engineering';

/** The company onboarding courses everyone starts with. Admins change them from here. */
export const SEED_ONBOARDING: OnboardingCourse[] = [
  {
    id: 'time-tracker',
    title: 'Time Tracker',
    icon: 'clock',
    summary: 'Log your hours against the right client and project, every day.',
    minutes: 20,
    steps: [
      {
        id: 'add-entry',
        title: 'Add a time entry',
        instructions: 'Sign in to Time Tracker and log the time you spent on onboarding today.',
        expected:
          'A screenshot of Time Tracker showing your entry for today, against a client and project, with the hours filled in.',
        proof: 'screenshot',
      },
    ],
    archived: false,
  },
  {
    id: 'code-capsules',
    title: 'Code Capsules',
    icon: 'servers',
    summary: 'Deploy and run apps on Code Capsules, the platform we build and use.',
    minutes: 45,
    steps: [
      {
        id: 'host-capsule',
        title: 'Host a capsule',
        instructions: 'Create a capsule in your team space and deploy any small app to it.',
        expected: 'The public link to your capsule. Opening it shows your app running.',
        proof: 'link',
      },
    ],
    archived: false,
  },
  {
    id: 'cadence',
    title: 'Cadence',
    icon: 'calendar',
    summary: 'Work with sprints, tickets and the board the way the team does.',
    minutes: 30,
    steps: [
      {
        id: 'install-skill',
        title: 'Install the Cadence skill',
        instructions: 'Add the Cadence skill to Claude Code and connect it to your account.',
        expected: 'A screenshot of Claude Code listing the Cadence skill as installed.',
        proof: 'screenshot',
      },
      {
        id: 'add-ticket',
        title: 'Add a ticket',
        instructions: 'Write a ticket from the project template.',
        expected:
          'The link to your ticket in Cadence, with every section of the template filled in.',
        proof: 'link',
      },
      {
        id: 'implement-ticket',
        title: 'Implement a ticket',
        instructions: 'Build a ticket with the skill and move it on the board.',
        expected: 'A screenshot of the board with your ticket in the PR lane or later.',
        proof: 'screenshot',
      },
    ],
    archived: false,
  },
  {
    id: 'appstrax-policy',
    title: 'Appstrax Policy',
    icon: 'shield',
    summary: 'The company policies everyone at Appstrax agrees to follow.',
    minutes: 25,
    steps: [
      {
        id: 'wiki-access',
        title: 'Open the Appstrax wiki',
        instructions: 'Sign in to the Appstrax wiki and find the policy documents.',
        expected: 'You can open the policy pages on the wiki.',
        proof: 'confirm',
      },
      {
        id: 'read-policies',
        title: 'Read the policies',
        instructions: 'Read the code of conduct, security and acceptable use, and leave policies.',
        expected: 'You have read every policy and agree to follow them.',
        proof: 'confirm',
      },
    ],
    archived: false,
  },
];
