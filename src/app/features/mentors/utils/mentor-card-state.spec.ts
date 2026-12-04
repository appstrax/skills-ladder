import { describe, expect, it } from 'vitest';

import type { Mentor, MentorChoice } from '@shared/mentor-api';

import { mentorCardState, type MentorCardContext } from './mentor-card-state';

let nextId = 1;
function mentor(kind: 'path' | 'topic', area: string, userId = 100 + nextId): Mentor {
  const id = nextId++;
  return {
    id: userId,
    profileId: id,
    firstName: 'M',
    lastName: String(id),
    initials: 'M',
    kind,
    area,
    bio: 'Bio',
    mentees: 0,
    answered: 0,
  };
}
const chose = (m: Mentor): MentorChoice => ({
  id: m.profileId,
  kind: m.kind,
  status: 'pending',
  mentor: m,
});

const ctx = (over: Partial<MentorCardContext> = {}): MentorCardContext => ({
  myUserId: 1,
  myPathId: 'platform-engineering',
  choices: [],
  ...over,
});

describe('mentorCardState', () => {
  it('offers path mentors on your own path only', () => {
    expect(mentorCardState(mentor('path', 'platform-engineering'), ctx())).toBe('choose');
    expect(mentorCardState(mentor('path', 'security'), ctx())).toBe('other-path');
  });

  it('locks path mentors until you have a path', () => {
    expect(mentorCardState(mentor('path', 'platform-engineering'), ctx({ myPathId: null }))).toBe(
      'path-locked'
    );
    // Topic mentors don't depend on the path.
    expect(mentorCardState(mentor('topic', 'Kubernetes'), ctx({ myPathId: null }))).toBe('choose');
  });

  it('marks mentors you already chose', () => {
    const m = mentor('path', 'platform-engineering');
    expect(mentorCardState(m, ctx({ choices: [chose(m)] }))).toBe('chosen');
  });

  it('stops offering topic mentors once you have three, but keeps yours as chosen', () => {
    const mine = [
      mentor('topic', 'Kubernetes'),
      mentor('topic', 'Terraform'),
      mentor('topic', 'Docker'),
    ];
    const choices = mine.map(chose);
    expect(mentorCardState(mentor('topic', 'Code Capsules'), ctx({ choices }))).toBe('topic-full');
    expect(mentorCardState(mine[0], ctx({ choices }))).toBe('chosen');
    // A full topic list does not block path mentors.
    expect(mentorCardState(mentor('path', 'platform-engineering'), ctx({ choices }))).toBe(
      'choose'
    );
  });

  it('never offers yourself', () => {
    expect(mentorCardState(mentor('topic', 'Kubernetes', 1), ctx())).toBe('self');
  });
});
