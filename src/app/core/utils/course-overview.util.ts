import { Course } from '../models';

// Placeholder overview content, derived from the course's rung and weight until real
// course data (description, provider, price) comes from the course catalogue.

const PROVIDERS = ['Udemy', 'KodeKloud', 'Pluralsight', 'A Cloud Guru', 'LinkedIn Learning', 'Coursera'];

export interface CourseOverview {
  about: string;
  outcomes: string[];
  provider: string;
  format: string;
  /** Rand; 0 means free. */
  price: number;
  certificate: boolean;
}

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function courseOverview(course: Course, rungTagline: string): CourseOverview {
  const internal = course.weight <= 2;
  return {
    about: `${rungTagline}. ${course.title} sits on rung ${course.rungIndex + 1} (${course.rungName}) of ${course.pathName}, and takes about ${course.hours} across ${course.lessons} lessons.`,
    outcomes: [
      `The core concepts of ${course.title}`,
      'Hands-on labs you can repeat on client work',
      `How it fits into ${course.rungName} on the ${course.pathName} path`,
    ],
    provider: internal ? 'Appstrax (internal)' : PROVIDERS[hash(course.title) % PROVIDERS.length],
    format: internal ? 'Self-paced, in Skill Ladder' : 'Self-paced online, with labs',
    price: internal ? 0 : Math.round((course.weight * 350) / 50) * 50,
    certificate: course.weight >= 6,
  };
}
