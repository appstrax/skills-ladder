import { IconName } from '../../shared/components/icon/icon.registry';

/** Company-specific course every new joiner finishes before choosing a career path. */
export interface CompanyCourse {
  id: string;
  title: string;
  icon: IconName;
  summary: string;
  minutes: number;
  lessons: string[];
}
