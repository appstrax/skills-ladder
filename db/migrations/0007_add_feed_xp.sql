-- Team-feed XP earned on one day, so the API can cap it: the browser says what the learner did,
-- never how much XP it was worth.
ALTER TABLE learner_profiles
  ADD COLUMN feed_xp_on DATE NULL AFTER daily_done_on,
  ADD COLUMN feed_xp INT UNSIGNED NOT NULL DEFAULT 0 AFTER feed_xp_on;
