#!/usr/bin/env node
/* =========================================================================
   backup.js — make a timestamped, restorable snapshot of the data directory.
   Accounts, sessions and every user's .md files live in here, so this is the
   one file you want on a schedule.

   Usage:
     node backup.js                      → ./backups/dotmd-<stamp>.tar.gz
     node backup.js <dataDir> <outDir>
     node backup.js --restore <archive>  → extract into the data directory

   Cron (daily at 03:17):
     17 3 * * *  cd /opt/dotmdpritter && /usr/bin/node backup.js >> /var/log/dotmd-backup.log 2>&1
   ========================================================================= */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2);

if (args[0] === '--restore') {
  const archive = args[1];
  if (!archive || !fs.existsSync(archive)) {
    console.error('Usage: node backup.js --restore <archive.tar.gz> --yes');
    process.exit(1);
  }

  const target = path.resolve(process.env.DOTMD_DATA || path.join(__dirname, 'data'));
  const now = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = now.getFullYear() + p(now.getMonth() + 1) + p(now.getDate()) +
    '-' + p(now.getHours()) + p(now.getMinutes()) + p(now.getSeconds());
  const rollback = target + '.replaced-' + stamp;

  if (!fs.existsSync(target)) {
    console.error('Nothing to restore over — no data directory at ' + target);
    process.exit(1);
  }

  /* A restore moves the live directory aside, so it is never implicit: the
     operator has to say --yes (or --force). An accidental invocation used to
     overwrite real data with whatever archive was named. */
  const confirmed = args.includes('--yes') || args.includes('--force');
  if (!confirmed) {
    console.error('This would move ' + target + ' aside and replace it with ' + archive + '.');
    console.error('Stop the server first, then re-run with --yes to confirm.');
    process.exit(1);
  }

  /* Verify the archive before touching anything: it must be a readable tar
     whose members stay inside the data directory and that actually contains
     users.json. That rejects both a stray tarball and a traversal payload. */
  let listing = '';
  try {
    listing = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' });
  } catch (err) {
    console.error('Archive is not readable:', err.message);
    process.exit(1);
  }
  const members = listing.split(/\r?\n/).map((m) => m.trim()).filter(Boolean);
  const escapes = members.filter((m) => m.startsWith('/') || m.split('/').indexOf('..') !== -1);
  if (escapes.length) {
    console.error('Archive contains paths outside the data directory:');
    console.error('  ' + escapes.slice(0, 5).join('\n  '));
    process.exit(1);
  }
  if (!members.some((m) => /^\.?\/?users\.json$/.test(m))) {
    console.error('That archive does not look like a dotMDpritter snapshot');
    console.error('(no users.json at its root). Refusing to replace ' + target + '.');
    process.exit(1);
  }

  /* Refuse while the server looks alive: it keeps its own copy in memory and
     would rewrite the just-restored files on the next save, silently undoing
     the rollback. */
  if (!args.includes('--force')) {
    const stamps = ['users.json', 'sessions.json', 'resets.json']
      .map((f) => path.join(target, f))
      .filter((f) => fs.existsSync(f))
      .map((f) => fs.statSync(f).mtimeMs);
    const newest = stamps.length ? Math.max.apply(null, stamps) : 0;
    if (newest && Date.now() - newest < 10 * 60 * 1000) {
      console.error('The data directory was written to in the last 10 minutes,');
      console.error('so a server is probably still running.');
      console.error('Stop the service first, then re-run with --force to override.');
      process.exit(1);
    }
  }

  console.log('Restoring into ' + target);
  console.log('The current data directory will be moved aside, not merged.');

  /* tar overwrites but never deletes, so extracting in place would leave
     files created after the snapshot behind and silently not roll back.
     Move the current directory aside first, then extract into a clean slate.
     If extraction fails, put the original back. */
  fs.renameSync(target, rollback);
  try {
    fs.mkdirSync(target, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', target], { stdio: 'inherit' });
  } catch (err) {
    console.error('Restore failed, rolling back:', err.message);
    fs.rmSync(target, { recursive: true, force: true });
    fs.renameSync(rollback, target);
    process.exit(1);
  }

  console.log('\nDone.');
  console.log('The replaced directory is kept at:\n  ' + rollback);
  console.log('Delete it once you have confirmed the restore.');
  console.log('Restart the app so it reloads the store.');
  process.exit(0);
}

const dataDir = path.resolve(args[0] || process.env.DOTMD_DATA || path.join(__dirname, 'data'));
const outDir = path.resolve(args[1] || path.join(__dirname, 'backups'));

if (!fs.existsSync(dataDir)) {
  console.error('No data directory at ' + dataDir);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const now = new Date();
const p = (n) => String(n).padStart(2, '0');
const stamp = now.getFullYear() + p(now.getMonth() + 1) + p(now.getDate()) +
  '-' + p(now.getHours()) + p(now.getMinutes()) + p(now.getSeconds());
const archive = path.join(outDir, `dotmd-${stamp}.tar.gz`);

try {
  /* Archive the *contents* of dataDir, not the directory itself, so that
     extracting with -C <dataDir> does not produce data/data/. */
  execFileSync('tar', ['-czf', archive, '-C', dataDir, '.'], { stdio: 'inherit' });
} catch (err) {
  console.error('Backup failed:', err.message);
  process.exit(1);
}

const bytes = fs.statSync(archive).size;
const mb = (bytes / 1048576).toFixed(2);
console.log(`Backup written: ${archive} (${mb} MB)`);

/* Keep the 14 most recent snapshots. */
const all = fs.readdirSync(outDir)
  .filter((f) => /^dotmd-\d{8}-\d{6}\.tar\.gz$/.test(f))
  .sort();

for (const old of all.slice(0, Math.max(0, all.length - 14))) {
  fs.unlinkSync(path.join(outDir, old));
  console.log('Pruned old snapshot: ' + old);
}
