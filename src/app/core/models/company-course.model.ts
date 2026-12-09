import type { OnboardingCourse } from '@shared/catalogue';

/** A company onboarding course a learner does before choosing a career path, with its XP. */
export interface CompanyCourse extends Omit<OnboardingCourse, 'archived'> {
  /** Awarded once, when the course is completed. */
  xp: number;
}
