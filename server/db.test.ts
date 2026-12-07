import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';

describe('database and migrations', () => {
  before(async () => {
    // Never touch a real database from tests.
    assert.match(config.db.name, /_test$/);
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    const tables = [
      'path_milestones',
      'path_rung_courses',
      'path_rungs',
      'path_categories',
      'career_paths',
      'courses',
      'course_categories',
      'certificate_files',
      'course_completions',
      'enrolment_requests',
      'course_records',
      'learner_seeded_paths',
      'learner_signoffs',
      'learner_company_courses',
      'learner_profiles',
      'notifications',
      'mentor_recommendations',
      'mentor_questions',
      'builds',
      'mentor_choices',
      'mentor_profiles',
      'sessions',
      'users',
      'schema_migrations',
    ];
    for (const table of tables) {
      await pool.query(`DROP TABLE IF EXISTS \`${table}\``);
    }
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  });

  after(async () => {
    await pool.end();
  });

  it('applies every migration once, in order', async () => {
    const first = await migrate();
    assert.deepEqual(first, [
      '0001_create_users.sql',
      '0002_create_sessions.sql',
      '0003_add_username.sql',
      '0004_create_mentor_profiles.sql',
      '0005_create_mentor_choices.sql',
      '0006_create_builds.sql',
      '0007_create_mentor_questions.sql',
      '0008_create_mentor_recommendations.sql',
      '0009_create_notifications.sql',
      '0010_add_user_role.sql',
      '0011_create_learner_progress.sql',
      '0012_create_catalogue.sql',
      '0013_add_feed_xp.sql',
      '0014_add_path_version.sql',
      'default catalogue',
    ]);
    assert.deepEqual(await migrate(), []);
  });

  it('creates the users and sessions tables', async () => {
    const rows = await query<{ name: string }>(
      'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ? AND table_name IN (?, ?) ORDER BY table_name',
      [config.db.name, 'sessions', 'users']
    );
    assert.deepEqual(
      rows.map((r) => r.name),
      ['sessions', 'users']
    );
  });

  it('enforces unique emails', async () => {
    const insert = `INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)`;
    await query(insert, ['A', 'B', 'dup@appstrax.tech', 'x']);
    await assert.rejects(query(insert, ['C', 'D', 'dup@appstrax.tech', 'y']), { errno: 1062 });
    await query('DELETE FROM users WHERE email = ?', ['dup@appstrax.tech']);
  });

  it('enforces unique usernames but allows many accounts without one', async () => {
    const insert = `INSERT INTO users (first_name, last_name, username, email, password_hash) VALUES (?, ?, ?, ?, ?)`;
    await query(insert, ['A', 'B', 'dup_name', 'u1@appstrax.tech', 'x']);
    await assert.rejects(query(insert, ['C', 'D', 'dup_name', 'u2@appstrax.tech', 'y']), {
      errno: 1062,
    });
    await query(insert, ['E', 'F', null, 'u3@appstrax.tech', 'z']);
    await query(insert, ['G', 'H', null, 'u4@appstrax.tech', 'z']);
    await query('DELETE FROM users WHERE email LIKE ?', ['u_@appstrax.tech']);
  });
});
