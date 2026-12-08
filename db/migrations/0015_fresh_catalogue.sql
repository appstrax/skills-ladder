-- SLHD-60: start the catalogue again from the new seed (25 courses on 4 rungs per path), and wipe
-- learner progress on the old courses. `npm run db:migrate` seeds the emptied catalogue straight
-- after this file runs.

-- Course XP first, while the records it was earned on still exist. It was added to bonus_xp only
-- when an admin verified a completion, so it is the XP of each record with a verified completion.
-- Onboarding, daily challenge and team feed XP stay.
UPDATE learner_profiles p
  JOIN (
    SELECT r.user_id, SUM(r.xp) AS xp
      FROM course_records r
     WHERE r.progress = 100
       AND EXISTS (
         SELECT 1 FROM course_completions c
          WHERE c.user_id = r.user_id AND c.course_id = r.course_id AND c.status = 'verified'
       )
     GROUP BY r.user_id
  ) earned ON earned.user_id = p.user_id
   SET p.bonus_xp = IF(p.bonus_xp > earned.xp, p.bonus_xp - earned.xp, 0);

DELETE FROM course_completions;
DELETE FROM enrolment_requests;
DELETE FROM course_records;
-- The old career stages go too; a stage an admin adds later must not inherit an old sign-off.
DELETE FROM learner_signoffs;

-- Choosing a path no longer adds placeholder progress.
DROP TABLE learner_seeded_paths;

DELETE FROM path_milestones;
DELETE FROM path_rung_courses;
DELETE FROM path_rungs;
DELETE FROM path_categories;
DELETE FROM career_paths;
DELETE FROM courses;
DELETE FROM course_categories;

-- Rollback: none. The old catalogue and progress are gone; restore from a backup if needed.
