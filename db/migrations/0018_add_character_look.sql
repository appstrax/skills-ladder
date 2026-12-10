-- How the learner dressed their character: hair, eyes, skin and the five gear slots, as JSON.
-- NULL means they chose a character before looks existed, so it is drawn as it always was.
ALTER TABLE learner_profiles
  ADD COLUMN character_look JSON NULL AFTER character_id;
