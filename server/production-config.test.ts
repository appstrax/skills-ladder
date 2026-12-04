import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const base = {
  PATH: process.env['PATH'] ?? '',
  DB_HOST: 'h',
  DB_NAME: 'n',
  DB_USER: 'u',
  DB_PASSWORD: 'p',
  // Keep dotenv from reading the developer's real .env.
  DOTENV_CONFIG_PATH: '/nonexistent',
};

function loadConfig(env: Record<string, string>) {
  return spawnSync(process.execPath, ['--import', 'tsx', '-e', "require('./server/config')"], {
    env: { ...base, ...env },
    encoding: 'utf8',
  });
}

describe('production configuration', () => {
  it('refuses to start in production without PUBLIC_ORIGIN', () => {
    const result = loadConfig({ NODE_ENV: 'production' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /PUBLIC_ORIGIN/);
  });

  it('starts in production once PUBLIC_ORIGIN is set', () => {
    const result = loadConfig({
      NODE_ENV: 'production',
      PUBLIC_ORIGIN: 'https://ladder.example.com',
    });
    assert.equal(result.status, 0, result.stderr);
  });

  it('does not need PUBLIC_ORIGIN in development', () => {
    assert.equal(loadConfig({ NODE_ENV: 'development' }).status, 0);
  });
});

describe('package.json', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
    dependencies: Record<string, string>;
  };

  it('has tsx as a runtime dependency so the API starts after `npm ci --omit=dev`', () => {
    assert.ok(pkg.dependencies['tsx']);
  });

  it('does not carry the unused zod dependency', () => {
    assert.equal(pkg.dependencies['zod'], undefined);
  });
});
