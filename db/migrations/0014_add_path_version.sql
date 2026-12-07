-- Each ladder save bumps its path's version, and a save made from an older version is refused,
-- so two admins (or one admin's stale tab) can't silently undo each other's changes.
ALTER TABLE career_paths
  ADD COLUMN version INT UNSIGNED NOT NULL DEFAULT 1 AFTER people;
