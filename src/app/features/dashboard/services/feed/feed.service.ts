import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

import { FeedPost, ReviewableCourse } from '../../models/feed.model';

export interface FeedPayload {
  courses: ReviewableCourse[];
  posts: FeedPost[];
}

// Placeholder data from the dashboard design.
const COURSES: ReviewableCourse[] = [
  { id: 'c1', title: 'Terraform Associate prep', provider: 'HashiCorp · 18 h', price: 1900, weight: 6, pathName: 'Platform Engineering', quality: 4.4, value: 4.1, reviews: 9 },
  { id: 'c2', title: 'CKA prep', provider: 'KodeKloud · 30 h', price: 2800, weight: 8, pathName: 'Platform Engineering', quality: 4.8, value: 4.3, reviews: 14 },
  { id: 'c3', title: 'Docker in depth', provider: 'Udemy · 9 h', price: 650, weight: 4, pathName: 'Platform Engineering', quality: 4.3, value: 4.8, reviews: 21 },
  { id: 'c4', title: 'Getting started with Code Capsules', provider: 'Internal onboarding · 4 h', price: 0, weight: 1, pathName: 'FDE Foundation', quality: 4.7, value: 4.9, reviews: 31 },
  { id: 'c5', title: 'AWS Cloud Practitioner', provider: 'AWS Skill Builder · 14 h', price: 1850, weight: 3, pathName: 'Cloud Operations', quality: 4.2, value: 3.6, reviews: 12 },
  { id: 'c6', title: 'FinOps Practitioner', provider: 'FinOps Foundation · 12 h', price: 3400, weight: 6, pathName: 'Cloud Operations', quality: 4.0, value: 3.2, reviews: 6 },
  { id: 'c7', title: 'OWASP Top 10 hands-on', provider: 'PortSwigger · 8 h', price: 600, weight: 3, pathName: 'Security', quality: 4.6, value: 4.7, reviews: 10 },
  { id: 'c8', title: 'CompTIA Security+', provider: 'CompTIA · 30 h', price: 4200, weight: 7, pathName: 'Security', quality: 4.1, value: 3.4, reviews: 5 },
  { id: 'c9', title: 'Stakeholder management', provider: 'LinkedIn Learning · 5 h', price: 850, weight: 4, pathName: 'Customer Rollout', quality: 3.6, value: 3.9, reviews: 7 },
  { id: 'c10', title: 'AWS Solutions Architect Associate', provider: 'AWS Skill Builder · 30 h', price: 2900, weight: 7, pathName: 'Solutions Architecture', quality: 4.7, value: 4.2, reviews: 11 },
  { id: 'c11', title: 'Observability with Grafana', provider: 'Grafana Labs · 8 h', price: 0, weight: 6, pathName: 'Platform Engineering', quality: 4.2, value: 4.6, reviews: 8 },
];

const POSTS: FeedPost[] = [
  { id: 'd1', kind: 'discussion', by: 'Thabo Sithole', pathName: 'Platform Engineering', ago: 25, title: 'Terraform state: one shared bucket or one per customer?', text: 'Setting up state for the next rollout. Per-customer feels safer but the module wiring gets messy. What has worked for you?', likes: 4, comments: [{ by: 'Johan Pretorius', text: 'Per customer, with a thin wrapper module. Worth the extra wiring.' }] },
  { id: 'r1', kind: 'review', by: 'Sipho Ndlovu', courseId: 'c6', ago: 120, quality: 4, value: 3, text: 'R3,400 is steep. The content is solid but most of it is in the free FinOps guides. Do it if you need the certificate for a customer.', likes: 6, comments: [] },
  { id: 'd2', kind: 'discussion', by: 'Amahle Khumalo', pathName: 'Security', ago: 160, title: 'Stuck on the security review capstone: how did you scope your findings?', text: 'I have 40 findings and no idea how to rank them for the report.', likes: 9, comments: [] },
  { id: 'r2', kind: 'review', by: 'Johan Pretorius', courseId: 'c2', ago: 210, quality: 5, value: 4, text: 'Expensive, but the labs are the real deal. I passed first time and used half of it at a customer the next week.', likes: 11, comments: [{ by: 'Kabelo Radebe', text: 'Did you do the mock exams too?' }] },
  { id: 'r3', kind: 'review', by: 'Kabelo Radebe', courseId: 'c3', ago: 330, quality: 4, value: 5, text: 'Best R650 I have spent. Covers multi-stage builds and image size properly. Do this before CKA.', likes: 8, comments: [] },
  { id: 'm1', kind: 'milestone', by: 'Sipho Ndlovu', pathName: 'Cloud Operations', ago: 420, title: 'Path Master: Cloud Operations', sub: '28 of 28 courses · held by 2% of the team', likes: 48, comments: [] },
  { id: 'r4', kind: 'review', by: 'Naledi Mokoena', courseId: 'c9', ago: 600, quality: 3, value: 4, text: 'Short and practical. A bit generic, but the section on difficult conversations was worth it on its own.', likes: 2, comments: [] },
  { id: 'r5', kind: 'review', by: 'Megan Botha', courseId: 'c10', ago: 900, quality: 5, value: 4, text: 'The most useful cert for customer calls. Plan for 30 hours, not the 20 they say.', likes: 7, comments: [] },
  { id: 'm2', kind: 'milestone', by: 'Jane Doe', pathName: 'Platform Engineering', ago: 1440, title: 'Module complete: Kubernetes core', sub: '+1,600 XP · see it on your profile', likes: 5, comments: [] },
  { id: 'r6', kind: 'review', by: 'Tanya van Wyk', courseId: 'c11', ago: 1500, quality: 4, value: 5, text: 'Free and better than most paid observability courses. The alerting labs are excellent.', likes: 5, comments: [] },
  { id: 'r7', kind: 'review', by: 'Lerato Khoza', courseId: 'c4', ago: 2600, quality: 5, value: 5, text: 'Do this in your first week. It answers most of the questions you would otherwise ask in Slack.', likes: 12, comments: [] },
];

/** Team feed + reviewable courses. Placeholder: returns static data. */
@Injectable({ providedIn: 'root' })
export class FeedService {
  getFeed(): Observable<FeedPayload> {
    return of({ courses: COURSES, posts: POSTS });
  }
}
