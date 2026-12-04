import { CatalogueCourse } from '../models';

// The course page's overview: the catalogue's details, plus outcomes that stay placeholder
// until the catalogue records them.

export interface CourseOverview {
  about: string;
  outcomes: string[];
  provider: string;
  format: string;
  /** Rand; 0 means free. */
  price: number;
  certificate: boolean;
  /** The real course; empty when there isn't one. */
  link: string;
}

export function courseOverview(course: CatalogueCourse, category: string): CourseOverview {
  const internal = course.provider.toLowerCase().includes('internal');
  return {
    about:
      course.description ||
      `${course.title} is a ${category} course that takes about ${course.hours} ` +
        `across ${course.lessons} lessons.`,
    outcomes: [
      `The core concepts of ${course.title}`,
      'Hands-on labs you can repeat on client work',
      `Where it fits in ${category}`,
    ],
    provider: course.provider || 'Not set',
    format: internal ? 'Self-paced, in Skill Ladder' : 'Self-paced online, with labs',
    price: course.price,
    certificate: course.certificate,
    link: course.link,
  };
}
