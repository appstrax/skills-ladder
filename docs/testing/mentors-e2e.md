# Mentors: end-to-end test

How to check the Mentors feature by hand, from a fresh database to notifications on both sides.

## 1. Set up

```bash
npm install
npm run db:migrate        # adds tables 0004–0009 (mentors, builds, questions, recommendations, notifications)
npm run db:mockdata       # 10 made-up mentors and 4 builds; see db/mockdata/README.md
npm run api               # API on :3000
npm start -- --port 4400  # app on :4400
```

The mock users have `@mockdata.test` emails and cannot sign in. They exist so the page has
something on it. Remove them with `npm run db:mockdata:clear`.

You need two accounts:

| Role   | Account                                     |
| ------ | ------------------------------------------- |
| Mentee | your own (for example rowan@appstrax.tech)  |
| Mentor | a new one, e.g. `mentor.test@appstrax.tech` |

Use a private window (or another browser) for the mentor, because the session is a cookie.

> On Node 26 the unit tests need `NODE_OPTIONS="--no-experimental-webstorage" npm test`: Node's
> own `localStorage` shadows jsdom's. This is the same on `dev`.

## 2. Mentee: list, filter, locked path

1. Sign in as the mentee and finish onboarding (personality test, character).
2. Click **Mentors** in the top bar.
   - [ ] Each mentor card shows name, a Path or Topic tag with its area, and a bio.
   - [ ] **All**, **Path mentors** and **Topic mentors** change the list, and the counts match.
   - [ ] Before company onboarding is done, the path slot says _Unlocks with your path_ and
         path mentors show _Unlocks with your path_ instead of a button.
3. Finish the four company courses and choose **Platform Engineering** (Courses → My path).

## 3. Mentee: choose mentors

1. Back on Mentors, choose **Johan Pretorius** as path mentor.
   - [ ] The path slot shows Johan with _Request sent · Johan was notified_, and a toast appears.
   - [ ] Mentors on other paths show _Mentors on another path_.
2. Add **Zanele**, **Lerato** and **Pieter** as topic mentors.
   - [ ] The panel says _Topic mentors · 3 of 3_.
   - [ ] Kabelo's card shows _You have 3 topic mentors_ (cap of 3).
3. Reload the page.
   - [ ] All four choices are still there (they come from the API, not the browser).
4. Open **Profile**.
   - [ ] The _My mentors_ card shows Johan and the three topic mentors, with _Manage ›_ linking to /mentors.

## 4. Mentee: ask about a build

1. In **Ask how they built it**, click **Ask Johan** on _Self-healing deploy pipeline_.
2. Type a question of at least 5 characters and send it.
   - [ ] The dialog closes, a toast says Johan was notified, and the question shows under
         _Your questions_ as _Waiting for an answer_.

## 5. Mentor: opt in

1. In the private window, sign up `mentor.test@appstrax.tech` and finish onboarding.
2. Mentors → **Become a mentor** → _A career path_ → _Platform Engineering_, write a bio
   (10–280 characters) → **Join as mentor**.
   - [ ] The form now shows your mentor profile, and a _Requests and questions_ inbox appears.

## 6. Mentee: switch path mentor and ask

1. As the mentee, reload Mentors and choose **Mentor Tester** as path mentor.
   - [ ] Johan is replaced (only one path mentor at a time).
2. Click **Ask** on Mentor Tester's card and send a general question.

## 7. Mentor: notifications, accept, answer

1. As the mentor, look at the bell.
   - [ ] It shows 2 unread: _… picked you as their path mentor_ and _… sent you a question_.
2. Click one.
   - [ ] It takes you to `/mentors?tab=inbox` and scrolls to the inbox; that notification is now read.
3. **Accept** the request and **answer** the question.

## 8. Mentee: see the replies

1. As the mentee, open the bell (it also refreshes every 60 s).
   - [ ] _Mentor Tester accepted your mentor request_ and _Mentor Tester answered your question_.
   - [ ] The path slot shows _Mentoring you_.
2. Click the answered notification.
   - [ ] It goes to `/mentors?tab=asked` and shows the answer.
3. **Mark all read** clears the badge.

## 9. Recommend

1. As the mentee, **Recommend a mentor** → search "Ment" → pick Mentor Tester → _A topic_ →
   _Kubernetes_ → add a note → send.
2. As the mentor, open the bell.
   - [ ] _… thinks you'd be a great Kubernetes mentor_. Clicking it opens Become a mentor with
         _A topic_ and _Kubernetes_ already filled in.
3. Join as a Kubernetes mentor.
   - [ ] The mentee gets _Mentor Tester is now a Kubernetes mentor_.

## 10. Themes and guards

- [ ] Switch between retro, dark and light: the page and dialogs stay readable in each.
- [ ] Signed out, going to `/mentors` sends you to `/signin?returnUrl=%2Fmentors`.

## 11. Clean up

```bash
npm run db:mockdata:clear   # removes only @mockdata.test users and everything they own
```

The mentor test account is a normal account; delete it from `users` if you no longer want it
(its mentor rows go with it).

## Automated checks

```bash
npm run test:api                                           # API + MySQL (uses skills_ladder_test)
NODE_OPTIONS="--no-experimental-webstorage" npm test       # Vitest
npm run build
```
