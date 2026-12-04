import { computed, effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';

import type { Build, Mentor, MentorInbox, MyMentors, Person } from '@shared/mentor-api';
import type { MentorKind, MentorProfileInput } from '@shared/mentor-rules';

import { AuthStore } from '../../../core/state/auth.store';
import { SessionStore } from '../../../core/state/session.store';
import { ToastService } from '../../../shared/components/toast/toast.service';
import {
  MentorsApi,
  type ApiResult,
  type QuestionDraft,
  type RecommendationDraft,
} from '../services/mentors-api.service';
import { mentorCardState, type MentorCardState } from '../utils/mentor-card-state';

export type MentorFilter = 'all' | MentorKind;

interface MentorsState {
  mentors: Mentor[];
  mine: MyMentors;
  builds: Build[];
  inbox: MentorInbox;
  filter: MentorFilter;
  loaded: boolean;
  /** Set when the API could not be reached on load. */
  loadError: boolean;
}

const EMPTY_MINE: MyMentors = { choices: [], profiles: [], recommendations: [] };
const EMPTY_INBOX: MentorInbox = { requests: [], questions: [], asked: [] };

const initialState: MentorsState = {
  mentors: [],
  mine: EMPTY_MINE,
  builds: [],
  inbox: EMPTY_INBOX,
  filter: 'all',
  loaded: false,
  loadError: false,
};

const fullName = (p: Person) => `${p.firstName} ${p.lastName}`;

/** Mentors page state, loaded from /api/mentors. Root-provided so the profile card can read it. */
export const MentorsStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store, auth = inject(AuthStore), session = inject(SessionStore)) => {
    const choices = computed(() => store.mine().choices);
    const pathChoice = computed(() => choices().find((c) => c.kind === 'path') ?? null);
    const topicChoices = computed(() => choices().filter((c) => c.kind === 'topic'));
    const counts = computed(() => {
      const all = store.mentors();
      return {
        all: all.length,
        path: all.filter((m) => m.kind === 'path').length,
        topic: all.filter((m) => m.kind === 'topic').length,
      };
    });
    const cards = computed<{ mentor: Mentor; state: MentorCardState }[]>(() => {
      const ctx = {
        myUserId: auth.user()?.id ?? null,
        myPathId: session.careerUnlocked() ? session.myPathId() : null,
        choices: choices(),
      };
      const filter = store.filter();
      return store
        .mentors()
        .filter((m) => filter === 'all' || m.kind === filter)
        .map((mentor) => ({ mentor, state: mentorCardState(mentor, ctx) }));
    });
    const isMentor = computed(() => store.mine().profiles.length > 0);
    const pendingRequests = computed(
      () => store.inbox().requests.filter((r) => r.status === 'pending').length
    );
    const openQuestions = computed(() => store.inbox().questions.filter((q) => !q.answer).length);
    return { pathChoice, topicChoices, counts, cards, isMentor, pendingRequests, openQuestions };
  }),
  withMethods(
    (
      store,
      api = inject(MentorsApi),
      session = inject(SessionStore),
      toast = inject(ToastService),
      auth = inject(AuthStore)
    ) => {
      // Bumped by reset(): a reply that started before a sign-out must not refill the store.
      let generation = 0;
      // Whose data the store holds. Checked synchronously on every load, so a page opened right
      // after another account signs in starts empty instead of showing the last user's inbox.
      let ownerId: number | null = null;
      // Numbers each load, so an older one finishing late cannot overwrite a newer answer.
      let latestLoad = 0;

      function reset(): void {
        generation++;
        ownerId = null;
        patchState(store, initialState);
      }

      async function refresh(): Promise<void> {
        const userId = auth.user()?.id ?? null;
        if (userId !== ownerId) {
          reset();
          ownerId = userId;
        }
        const started = generation;
        const load = ++latestLoad;
        const [mentors, mine, builds, inbox] = await Promise.all([
          api.mentors(),
          api.mine(),
          api.builds(),
          api.inbox(),
        ]);
        if (started !== generation || load !== latestLoad) return;
        const failed = !mentors || !mine || !builds || !inbox;
        // A failed part keeps what this same user already had; reset() clears it between users.
        patchState(store, {
          mentors: mentors ?? store.mentors(),
          mine: mine ?? store.mine(),
          builds: builds ?? store.builds(),
          inbox: inbox ?? store.inbox(),
          loaded: true,
          loadError: failed,
        });
      }

      /**
       * Runs a change, reloads, and toasts `message` on success. Errors come back to the caller;
       * unless the caller shows them inline (`inline`), the first one is also toasted.
       */
      async function act(
        run: Promise<ApiResult>,
        message: string,
        inline = false
      ): Promise<ApiResult> {
        const res = await run;
        if (res.ok) {
          toast.show(message);
          await refresh();
        } else if (!inline) {
          toast.show(Object.values(res.errors)[0] ?? 'Something went wrong. Try again.', 'info');
          await refresh();
        }
        return res;
      }

      return {
        load: refresh,
        setFilter(filter: MentorFilter): void {
          patchState(store, { filter });
        },
        choose(mentor: Mentor): Promise<ApiResult> {
          const pathId = mentor.kind === 'path' ? session.myPathId() : null;
          const message =
            mentor.kind === 'path'
              ? `Request sent to ${mentor.firstName}. They'll get a notification.`
              : `${mentor.firstName} added as your ${mentor.area} mentor.`;
          return act(api.choose(mentor.profileId, pathId), message);
        },
        drop(choiceId: number, name: string): Promise<ApiResult> {
          return act(api.drop(choiceId), `${name} is no longer your mentor.`);
        },
        respond(choiceId: number, accept: boolean, mentee: Person): Promise<ApiResult> {
          return act(
            api.respond(choiceId, accept),
            accept ? `You're now mentoring ${mentee.firstName}.` : 'Request declined.'
          );
        },
        ask(draft: QuestionDraft, to: Person): Promise<ApiResult> {
          return act(
            api.ask(draft),
            `Question sent to ${to.firstName}. They'll get a notification.`,
            true
          );
        },
        answer(questionId: number, text: string, to: Person): Promise<ApiResult> {
          return act(api.answer(questionId, text), `Answer sent to ${fullName(to)}.`);
        },
        saveProfile(input: MentorProfileInput): Promise<ApiResult> {
          return act(
            api.saveProfile(input),
            "You're on the mentor list. Thanks for helping out!",
            true
          );
        },
        removeProfile(id: number): Promise<ApiResult> {
          return act(api.removeProfile(id), 'You are no longer mentoring that area.');
        },
        recommend(draft: RecommendationDraft, to: Person): Promise<ApiResult> {
          return act(api.recommend(draft), `Recommendation sent to ${to.firstName}.`, true);
        },
        searchPeople: (q: string) => api.searchPeople(q),
        /** Clears everything, e.g. on sign out. */
        reset,
      };
    }
  ),
  withHooks((store, auth = inject(AuthStore)) => ({
    onInit(): void {
      // Signing out (or the session expiring) clears what's on screen. Loads handle a new user
      // themselves (see refresh), so this only reacts to nobody being signed in.
      effect(() => {
        if (!auth.user()) untracked(() => store.reset());
      });
    },
  }))
);
