#!/usr/bin/env node
/**
 * Запускает docker с изолированным DOCKER_CONFIG без credsStore.
 * Причина: в ~/.docker/config.json может быть "credsStore": "desktop",
 * который падает без запущенного Docker Desktop (например, при деплое на сервер).
 *
 * Если DOCKER_CONFIG задан извне (например, на сервере с registry-логином),
 * скрипт не переопределяет его.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: node scripts/docker.js <docker args...>');
  process.exit(2);
}

const env = { ...process.env };
let tempConfigDir = '';
if (!env.DOCKER_CONFIG) {
  tempConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-platform-docker-'));
  fs.writeFileSync(path.join(tempConfigDir, 'config.json'), JSON.stringify({ auths: {} }), {
    encoding: 'utf8',
    mode: 0o600,
  });
  env.DOCKER_CONFIG = tempConfigDir;
}

function resolveDocker() {
  if (process.platform !== 'win32') return 'docker';
  const candidates = [
    'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Programs\\Docker\\Docker\\resources\\bin\\docker.exe'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'docker';
}

function resolveDockerCompose() {
  if (process.platform !== 'win32') return 'docker-compose';
  const candidates = [
    'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker-compose.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Programs\\Docker\\Docker\\resources\\bin\\docker-compose.exe'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'docker-compose';
}

let executable = resolveDocker();
let finalArgs = args;
if (args[0] === 'compose') {
  const probe = spawnSync(executable, ['compose', 'version'], { env, stdio: 'ignore' });
  if (probe.status !== 0) {
    executable = resolveDockerCompose();
    finalArgs = args.slice(1);
  }
}

let status = 1;
try {
  const result = spawnSync(executable, finalArgs, { stdio: 'inherit', env, shell: false });
  if (result.error) {
    console.error('Docker не найден или не запущен:', result.error.message);
  } else {
    status = result.status ?? 1;
  }
} finally {
  if (tempConfigDir) fs.rmSync(tempConfigDir, { recursive: true, force: true });
}
process.exit(status);
