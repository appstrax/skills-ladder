import type { CatalogueCourse, CourseCategory, Milestone, StoredLadder } from './catalogue';

// Placeholder data lifted from the Skill Ladder designs: the starting catalogue and ladders.
// The API seeds an empty database with it, and the browser shows it until the API answers.

type RawGroup = [title: string, description: string, courses: [string, number][]];
type RawRung = [name: string, tagline: string, groups: RawGroup[]];

interface RawPath extends Omit<StoredLadder, 'rungs' | 'milestones' | 'categoryIds'> {
  /** Career stage titles reached after rungs 2, 4 and 6. */
  stages: [string, string, string];
  rungs: RawRung[];
}

const STAGE_AFTER_RUNG = [1, 3, 5];
const STAGE_REWARD_XP = [250, 500, 1000];

const PROVIDERS = [
  'Udemy',
  'KodeKloud',
  'Pluralsight',
  'A Cloud Guru',
  'LinkedIn Learning',
  'Coursera',
];
const COURSE_HOURS = ['1h 30m', '2h', '3h', '3h 30m', '4h', '5h', '6h', '7h', '9h', '14h'];
const COURSE_LESSONS = [6, 7, 9, 10, 12, 13, 14, 15, 17, 22];

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Placeholder details for a seeded course, until the real catalogue comes from the API. */
function seedCourse(
  id: string,
  title: string,
  weight: number,
  categoryId: string,
  description: string
): CatalogueCourse {
  const internal = weight <= 2;
  return {
    id,
    title,
    categoryId,
    weight,
    provider: internal ? 'Appstrax (internal)' : PROVIDERS[hash(title) % PROVIDERS.length],
    link: '',
    description,
    price: internal ? 0 : Math.round((weight * 350) / 50) * 50,
    hours: COURSE_HOURS[weight - 1],
    lessons: COURSE_LESSONS[weight - 1],
    certificate: weight >= 6,
    archived: false,
  };
}

function milestones(pathId: string, stages: string[]): Milestone[] {
  return stages.map((title, i) => ({
    id: `${pathId}.stage-${i}`,
    title,
    afterRung: STAGE_AFTER_RUNG[i],
    xp: STAGE_REWARD_XP[i],
  }));
}

const RAW_PATHS: RawPath[] = [
  {
    id: 'customer-rollout',
    name: 'Customer Rollout',
    short: 'CR',
    icon: 'people',
    blurb:
      'Take customers from signed contract to confident, self-sufficient teams on the platform.',
    roles: ['Implementation specialist', 'Customer success engineer', 'Rollout programme lead'],
    stages: ['Rollout Engineer', 'Senior Rollout Engineer', 'Rollout Lead'],
    people: [['BM', 'ZN', 'TK'], ['LS', 'RD', 'MK'], ['GN', 'PS'], ['NM', 'TS'], ['NK'], []],
    rungs: [
      [
        'Foundations',
        'Know the platform the way a customer will',
        [
          [
            'Platform fundamentals for customer teams',
            'The core concepts every rollout depends on, explained the way customers experience them.',
            [
              ['Product tour and core concepts', 1],
              ['Capsules, spaces and teams', 1],
              ["Reading a customer's stack", 2],
            ],
          ],
        ],
      ],
      [
        'Discovery',
        'Understand before you deploy',
        [
          [
            'Customer discovery and scoping',
            'Run discovery calls, capture requirements and turn them into a realistic rollout plan.',
            [
              ['Running a discovery call', 2],
              ['Mapping requirements to Capsules', 3],
              ['Writing a rollout plan', 3],
            ],
          ],
          [
            'Migration readiness',
            'Assess what the customer runs today and what it takes to move it safely.',
            [
              ['Auditing an existing application', 3],
              ['Data migration options', 4],
              ['Building a risk register', 3],
            ],
          ],
        ],
      ],
      [
        'Delivery',
        'Get customers live',
        [
          [
            'Onboarding and implementation',
            'Hands-on delivery from kick-off to first production deploy.',
            [
              ['Kick-off to first deploy', 4],
              ['Domains, SSL and DNS cutover', 3],
              ['Handing over secrets and environment config', 4],
            ],
          ],
          [
            'Change management',
            'Help customer teams adopt new ways of working, not just new tools.',
            [
              ['Training customer developers', 3],
              ['Writing runbooks customers use', 4],
              ['Handling resistance to change', 5],
            ],
          ],
        ],
      ],
      [
        'Scale',
        'Grow adoption across the account',
        [
          [
            'Multi-team rollouts',
            'Roll out across business units without losing control of access or timelines.',
            [
              ['Phased cutovers', 6],
              ['Permissions at scale', 5],
              ['Rolling out across business units', 6],
            ],
          ],
          [
            'Adoption and account health',
            'Measure whether the rollout is working and act on what you see.',
            [
              ['Usage signals and health scores', 5],
              ['Running quarterly business reviews', 6],
              ['Expansion conversations', 6],
            ],
          ],
        ],
      ],
      [
        'Mastery',
        'Lead complex programmes',
        [
          [
            'Enterprise rollout programmes',
            'Plan and steer large migrations with many stakeholders.',
            [
              ['Stakeholder management in large organisations', 7],
              ['Enterprise migration playbooks', 8],
              ['Recovering a troubled rollout', 9],
            ],
          ],
          [
            'Escalations and incident communication',
            'Stay calm and clear when things go wrong for a customer.',
            [
              ['Root cause communication', 7],
              ['Post-incident reviews with customers', 7],
              ['Running an incident alongside the customer', 8],
            ],
          ],
        ],
      ],
      [
        'Capstone',
        'Prove it end to end',
        [
          [
            'Lead a full customer rollout',
            'Plan, deliver and review a complete rollout for a realistic customer scenario.',
            [['Capstone: Lead a full customer rollout', 10]],
          ],
        ],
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
    stages: ['Platform Engineer', 'Senior Platform Engineer', 'Platform Lead'],
    people: [['TB', 'AL'], ['LB', 'DM', 'HS'], ['SN', 'FA', 'JD'], ['JP'], ['KR'], []],
    rungs: [
      [
        'Foundations',
        'The tools every platform sits on',
        [
          [
            'Linux and networking',
            'Command line confidence, core networking and version control.',
            [
              ['Linux command line', 1],
              ['Git workflows for teams', 2],
              ['Networking essentials', 2],
            ],
          ],
        ],
      ],
      [
        'Building blocks',
        'Package and ship software',
        [
          [
            'Containers',
            'Build small, secure, reproducible images.',
            [
              ['Docker fundamentals', 3],
              ['Image registries', 3],
              ['Writing efficient Dockerfiles', 4],
            ],
          ],
          [
            'CI/CD pipelines',
            'Automate the path from commit to production.',
            [
              ['Build pipelines', 3],
              ['GitHub integration', 4],
              ['Deployment strategies', 4],
            ],
          ],
        ],
      ],
      [
        'Orchestration',
        'Run workloads reliably',
        [
          [
            'Kubernetes core',
            'Pods, deployments, services and how they fit together.',
            [
              ['Pods, deployments and services', 5],
              ['Config and secrets', 5],
              ['Packaging with Helm', 6],
            ],
          ],
          [
            'Infrastructure as code',
            'Describe infrastructure in versioned, reviewable code.',
            [
              ['Terraform basics', 5],
              ['Terraform modules and state', 6],
              ['Policy as code', 6],
            ],
          ],
        ],
      ],
      [
        'Developer experience',
        'Make the right way the easy way',
        [
          [
            'Internal developer platforms',
            'Golden paths and self-service that cut onboarding time.',
            [
              ['Designing golden paths', 6],
              ['Self-service templates', 7],
              ['Platform APIs', 7],
            ],
          ],
          [
            'Observability',
            'See what the platform is doing and know when to act.',
            [
              ['Metrics, logs and traces', 6],
              ['Defining SLOs', 7],
              ['Alerting that matters', 7],
            ],
          ],
        ],
      ],
      [
        'Mastery',
        'Run platforms at scale',
        [
          [
            'Multi-tenancy and fleets',
            'Isolate teams safely and manage many clusters as one.',
            [
              ['Multi-tenant isolation', 8],
              ['Cost allocation', 8],
              ['Cluster fleet management', 9],
            ],
          ],
          [
            'Platform reliability',
            'Keep the platform up through growth and change.',
            [
              ['Capacity planning', 8],
              ['Zero-downtime upgrades', 9],
              ['Chaos engineering', 9],
            ],
          ],
        ],
      ],
      [
        'Capstone',
        'Prove it end to end',
        [
          [
            'Ship a platform capability',
            'Design, build and launch a new self-service capability for a realistic engineering team.',
            [['Capstone: Ship a platform capability', 10]],
          ],
        ],
      ],
    ],
  },
  {
    id: 'cloud-operations',
    name: 'Cloud Operations',
    short: 'CO',
    icon: 'cloud',
    blurb:
      'Keep production healthy with monitoring, incident response, automation and cost control.',
    roles: ['Cloud operations engineer', 'NOC and on-call lead', 'FinOps analyst'],
    stages: [
      'Cloud Operations Engineer',
      'Senior Cloud Operations Engineer',
      'Cloud Operations Lead',
    ],
    people: [['RN', 'OM', 'EK'], ['TM', 'VL'], ['WD', 'CS', 'AN', 'PW'], ['QM'], ['SN'], ['SN']],
    rungs: [
      [
        'Foundations',
        'How the cloud works',
        [
          [
            'Cloud fundamentals',
            'Service models, regions and how cloud billing works.',
            [
              ['Cloud service models', 1],
              ['Regions and availability zones', 2],
              ['Reading a cloud bill', 2],
            ],
          ],
        ],
      ],
      [
        'Daily operations',
        'Keep the lights on',
        [
          [
            'Monitoring and alerting',
            'Build dashboards and alerts people actually look at.',
            [
              ['Dashboards that answer questions', 3],
              ['Log management', 3],
              ['On-call basics', 4],
            ],
          ],
          [
            'Routine operations',
            'The everyday work that prevents incidents.',
            [
              ['Ticket triage', 3],
              ['Backups and restores', 3],
              ['Patching without surprises', 4],
            ],
          ],
        ],
      ],
      [
        'Incidents and data',
        'Handle the hard moments',
        [
          [
            'Incident management',
            'Clear roles, calm communication and learning from failure.',
            [
              ['Incident roles and comms', 5],
              ['Blameless postmortems', 5],
              ['Running a live incident', 6],
            ],
          ],
          [
            'Databases in production',
            'Operate managed databases safely under load.',
            [
              ['Managed database operations', 5],
              ['Replication and failover', 6],
              ['Query performance tuning', 6],
            ],
          ],
        ],
      ],
      [
        'Efficiency',
        'Do more with less effort',
        [
          [
            'Automation',
            'Script the repetitive work out of your week.',
            [
              ['Scripting ops tasks', 6],
              ['Scheduled jobs', 6],
              ['Runbook automation', 7],
            ],
          ],
          [
            'Cost optimisation',
            'Spend less without hurting reliability.',
            [
              ['Rightsizing workloads', 6],
              ['Cost reporting for teams', 6],
              ['Reserved and committed capacity', 7],
            ],
          ],
        ],
      ],
      [
        'Mastery',
        'Run resilient operations',
        [
          [
            'Resilience and disaster recovery',
            'Plan for the worst and prove the plan works.',
            [
              ['Disaster recovery planning', 8],
              ['Running game days', 8],
              ['Multi-region failover', 9],
            ],
          ],
          [
            'Operations at scale',
            'Change many systems safely and measure how ops is doing.',
            [
              ['Change management at scale', 7],
              ['Fleet-wide changes', 8],
              ['Operations metrics', 8],
            ],
          ],
        ],
      ],
      [
        'Capstone',
        'Prove it end to end',
        [
          [
            'Run a full DR exercise',
            'Plan and run a disaster recovery exercise on a realistic production estate.',
            [['Capstone: Run a full DR exercise', 10]],
          ],
        ],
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
    stages: ['Security Engineer', 'Senior Security Engineer', 'Security Lead'],
    people: [['AD', 'YM'], ['IH', 'BK'], ['ZP'], ['KR'], ['AK'], ['AK']],
    rungs: [
      [
        'Foundations',
        'Think like a defender',
        [
          [
            'Security foundations',
            'The core ideas behind every security decision.',
            [
              ['The security mindset', 1],
              ['Passwords, MFA and phishing', 1],
              ['Threat basics and the CIA triad', 2],
            ],
          ],
        ],
      ],
      [
        'Core controls',
        'Get the basics right',
        [
          [
            'Identity and access',
            'Who can do what, and how to keep it that way.',
            [
              ['IAM principles', 3],
              ['Least privilege in practice', 4],
              ['SSO and SAML', 4],
            ],
          ],
          [
            'Secure development',
            'Stop vulnerabilities before they ship.',
            [
              ['OWASP Top 10', 3],
              ['Dependency scanning', 3],
              ['Secrets management', 4],
            ],
          ],
        ],
      ],
      [
        'Cloud security',
        'Secure what runs in the cloud',
        [
          [
            'Cloud and container security',
            'Harden containers, networks and cloud accounts.',
            [
              ['Hardening containers', 5],
              ['Network policies', 6],
              ['Cloud security posture', 6],
            ],
          ],
          [
            'Threat modelling',
            'Find weaknesses in a design before attackers do.',
            [
              ['STRIDE threat modelling', 5],
              ['Attack trees', 6],
              ['Reviewing designs for risk', 6],
            ],
          ],
        ],
      ],
      [
        'Detect and comply',
        'Spot attacks and prove you are safe',
        [
          [
            'Detection and response',
            'Collect the right signals and respond fast.',
            [
              ['SIEM basics', 6],
              ['Writing detections', 7],
              ['Incident response', 7],
            ],
          ],
          [
            'Compliance',
            'Meet the standards customers and regulators expect.',
            [
              ['SOC 2 essentials', 6],
              ['POPIA and GDPR', 6],
              ['Collecting audit evidence', 7],
            ],
          ],
        ],
      ],
      [
        'Mastery',
        'Lead security strategy',
        [
          [
            'Offensive security',
            'Understand attacks by running them safely.',
            [
              ['Penetration testing methods', 8],
              ['Bug bounty triage', 8],
              ['Red team exercises', 9],
            ],
          ],
          [
            'Security architecture',
            'Design systems that are secure by default.',
            [
              ['Zero trust architecture', 8],
              ['Encryption design', 8],
              ['Software supply chain security', 9],
            ],
          ],
        ],
      ],
      [
        'Capstone',
        'Prove it end to end',
        [
          [
            'Security review of a production platform',
            'Assess a realistic platform, report findings and plan the fixes.',
            [['Capstone: Security review of a production platform', 10]],
          ],
        ],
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
    stages: ['Solutions Architect', 'Senior Solutions Architect', 'Principal Solutions Architect'],
    people: [['QM', 'MB'], ['SB', 'UD'], ['KM'], ['MB'], ['TV'], ['TV']],
    rungs: [
      [
        'Foundations',
        'What architects do',
        [
          [
            'Architecture foundations',
            'The role, the diagrams and the cloud building blocks.',
            [
              ['What solutions architects do', 1],
              ['Reading architecture diagrams', 2],
              ['Core cloud building blocks', 2],
            ],
          ],
        ],
      ],
      [
        'Design basics',
        'From problem to design',
        [
          [
            'Requirements and design decisions',
            'Capture what matters and record why you chose it.',
            [
              ['Functional and non-functional requirements', 3],
              ['Writing decision records', 3],
              ['Trade-off analysis', 4],
            ],
          ],
          [
            'Application patterns',
            'The common shapes good systems take.',
            [
              ['Monoliths and services', 4],
              ['APIs and integration', 4],
              ['Event-driven basics', 4],
            ],
          ],
        ],
      ],
      [
        'Data and solutioning',
        'Design with the customer',
        [
          [
            'Data architecture',
            'Choose and connect the right data stores.',
            [
              ['Choosing data stores', 5],
              ['Caching strategies', 5],
              ['Designing data flows', 6],
            ],
          ],
          [
            'Pre-sales and solutioning',
            'Turn a customer conversation into a winning proposal.',
            [
              ['Technical discovery', 5],
              ['Demos that land', 5],
              ['Writing solution proposals', 6],
            ],
          ],
        ],
      ],
      [
        'Scale and cost',
        'Make it grow and make it pay',
        [
          [
            'Scalability and performance',
            'Design for growth and prove it with numbers.',
            [
              ['Scaling patterns', 6],
              ['Performance budgets', 6],
              ['Load testing', 7],
            ],
          ],
          [
            'Cost and commercials',
            'Model the cost and explain the value.',
            [
              ['Cost modelling', 6],
              ['Total cost of ownership comparisons', 7],
              ['Pricing a solution', 7],
            ],
          ],
        ],
      ],
      [
        'Mastery',
        'Architect for the enterprise',
        [
          [
            'Enterprise architecture',
            'Hybrid estates, migrations and governance.',
            [
              ['Hybrid and multi-cloud design', 8],
              ['Migration strategies', 8],
              ['Architecture governance', 8],
            ],
          ],
          [
            'Well-architected reviews',
            'Review existing systems and lead others to better designs.',
            [
              ['Reliability reviews', 8],
              ['Security reviews', 8],
              ['Leading an architecture board', 9],
            ],
          ],
        ],
      ],
      [
        'Capstone',
        'Prove it end to end',
        [
          [
            'Architect an end-to-end solution',
            'Design, cost and present a complete solution for a realistic customer brief.',
            [['Capstone: Architect an end-to-end solution', 10]],
          ],
        ],
      ],
    ],
  },
];

const categories = new Map<string, CourseCategory>();
const courses: CatalogueCourse[] = [];

/**
 * The raw data groups each rung's courses. Each group becomes a catalogue category (its title)
 * and lends its description to its courses. Course ids keep the original
 * `<path>.<rung>.<group>.<course>` shape, so old links and progress still work.
 */
export const SEED_LADDERS: StoredLadder[] = RAW_PATHS.map(({ stages, rungs: raw, ...path }) => {
  const categoryIds = new Set<string>();
  const rungs = raw.map(([name, tagline, groups], ri) => ({
    name,
    tagline,
    courseIds: groups.flatMap(([group, description, list], mi) => {
      const categoryId = slug(group);
      categories.set(categoryId, { id: categoryId, name: group });
      categoryIds.add(categoryId);
      return list.map(([title, weight], ci) => {
        const id = `${path.id}.${ri}.${mi}.${ci}`;
        courses.push(seedCourse(id, title, weight, categoryId, description));
        return id;
      });
    }),
  }));
  return { ...path, categoryIds: [...categoryIds], milestones: milestones(path.id, stages), rungs };
});

export const SEED_CATEGORIES: CourseCategory[] = [...categories.values()].sort((a, b) =>
  a.name.localeCompare(b.name)
);

export const SEED_COURSES: CatalogueCourse[] = courses;

export const DEFAULT_PATH_ID = 'platform-engineering';
