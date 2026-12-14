import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { readFile } from 'node:fs/promises';
import path from 'node:path';

import mysql from 'mysql2/promise';

import { SEED_COURSES, SEED_ONBOARDING } from '@shared/seed-catalogue';

import { seedCatalogue, seedOnboarding } from './catalogue';
import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';

/** Runs one migration file again, outside `migrate()`, to check what it does to existing data. */
async function runMigration(file: string): Promise<void> {
  const sql = await readFile(path.resolve(__dirname, '../db/migrations', file), 'utf8');
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    database: config.db.name,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });
  try {
    await connection.query(sql);
  } finally {
    await connection.end();
  }
}

describe('database and migrations', () => {
  before(async () => {
    // Never touch a real database from tests.
    assert.match(config.db.name, /_test$/);
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    const tables = [
      'stage_signoff_requests',
      'blog_comment_likes',
      'blog_comments',
      'blog_likes',
      'blogs',
      'learner_folded_rungs',
      'learner_celebrations',
      'onboarding_proof_files',
      'onboarding_proofs',
      'onboarding_submissions',
      'onboarding_courses',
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
      '0015_fresh_catalogue.sql',
      '0016_create_onboarding_courses.sql',
      '0017_create_learner_scenes_and_folds.sql',
      '0018_add_character_look.sql',
      '0019_create_blogs.sql',
      '0020_create_blog_engagement.sql',
      '0021_create_stage_signoff_requests.sql',
      'default catalogue',
      'default onboarding courses',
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

  // SLHD-60: existing databases move onto the new seed, and course progress on the old one goes.
  it('wipes old course progress and its XP, keeping other XP, then reseeds', async () => {
    const [user] = (await pool.query(
      `INSERT INTO users (first_name, last_name, email, password_hash) VALUES ('Old', 'Climber', 'old@appstrax.tech', 'x')`
    )) as unknown as [{ insertId: number }];
    const id = user.insertId;
    // 600 XP earned outside courses, plus 500 from a verified course. A course finished by the
    // old placeholder seed (no verified completion) never added XP, so nothing comes off for it.
    await query(
      'INSERT INTO learner_profiles (user_id, path_id, path_chosen, bonus_xp) VALUES (?, ?, 1, 1100)',
      [id, 'security']
    );
    await query(
      `INSERT INTO course_records (user_id, course_id, title, xp, progress) VALUES
         (?, 'security.0.0.0', 'Verified', 500, 100),
         (?, 'security.0.0.1', 'Placeholder', 300, 100),
         (?, 'security.2.0.0', 'Started', 400, 10)`,
      [id, id, id]
    );
    await query(
      `INSERT INTO course_completions (user_id, course_id, proof_kind, proof_url, status)
       VALUES (?, 'security.0.0.0', 'link', 'https://x.test', 'verified')`,
      [id]
    );
    await query(
      `INSERT INTO enrolment_requests (user_id, course_id, course_title, course_xp, reason, preferred_start)
       VALUES (?, 'security.2.0.0', 'Started', 400, 'Because', 'Next week')`,
      [id]
    );
    await query(
      "INSERT INTO learner_signoffs (user_id, milestone_id) VALUES (?, 'security.stage-0')",
      [id]
    );
    await query("INSERT INTO learner_company_courses (user_id, course_id) VALUES (?, 'welcome')", [
      id,
    ]);
    await pool.query(
      'CREATE TABLE learner_seeded_paths (user_id BIGINT UNSIGNED NOT NULL, path_id VARCHAR(64) NOT NULL)'
    );

    await runMigration('0015_fresh_catalogue.sql');

    const [profile] = await query<{ bonus_xp: number; path_id: string }>(
      'SELECT bonus_xp, path_id FROM learner_profiles WHERE user_id = ?',
      [id]
    );
    assert.equal(Number(profile.bonus_xp), 600);
    assert.equal(profile.path_id, 'security');
    for (const table of [
      'course_records',
      'course_completions',
      'enrolment_requests',
      'learner_signoffs',
      'courses',
      'career_paths',
    ]) {
      assert.equal((await query(`SELECT 1 FROM ${table}`)).length, 0, table);
    }
    assert.equal((await query('SELECT 1 FROM learner_company_courses')).length, 1);

    assert.equal(await seedCatalogue(), true);
    const courses = await query<{ id: string }>('SELECT id FROM courses ORDER BY id');
    assert.deepEqual(
      courses.map((c) => c.id),
      SEED_COURSES.map((c) => c.id).sort()
    );
    await query('DELETE FROM users WHERE id = ?', [id]);
  });
  // SLHD-64: learners who finished the four onboarding courses stay finished when courses are added.
  it('marks learners who finished every onboarding course as onboarded', async () => {
    for (const table of [
      'onboarding_proof_files',
      'onboarding_proofs',
      'onboarding_submissions',
      'onboarding_courses',
    ]) {
      await pool.query(`DROP TABLE ${table}`);
    }
    await pool.query('ALTER TABLE learner_profiles DROP COLUMN company_onboarded');
    const ids: number[] = [];
    for (const name of ['done', 'partway']) {
      const [user] = (await pool.query(
        `INSERT INTO users (first_name, last_name, email, password_hash) VALUES ('On', 'Boarder', ?, 'x')`,
        [`${name}@appstrax.tech`]
      )) as unknown as [{ insertId: number }];
      ids.push(user.insertId);
      await query('INSERT INTO learner_profiles (user_id) VALUES (?)', [user.insertId]);
    }
    const [done, partway] = ids;
    for (const course of SEED_ONBOARDING) {
      await query('INSERT INTO learner_company_courses (user_id, course_id) VALUES (?, ?)', [
        done,
        course.id,
      ]);
    }
    await query("INSERT INTO learner_company_courses (user_id, course_id) VALUES (?, 'cadence')", [
      partway,
    ]);

    await runMigration('0016_create_onboarding_courses.sql');

    const rows = await query<{ user_id: number; company_onboarded: number }>(
      'SELECT user_id, company_onboarded FROM learner_profiles WHERE user_id IN (?, ?) ORDER BY user_id',
      ids
    );
    assert.deepEqual(
      rows.map((r) => [Number(r.user_id), Number(r.company_onboarded)]),
      [
        [done, 1],
        [partway, 0],
      ]
    );
    assert.equal(await seedOnboarding(), true);
    await query('DELETE FROM users WHERE id IN (?, ?)', ids);
  });
});
