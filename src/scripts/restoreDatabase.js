const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const env = require('../config/env');

const backupDirectory = path.resolve(
  process.env.BACKUP_DIR || path.join(__dirname, '../../backups')
);

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: {
        ...process.env,
        PGPASSWORD: env.DB_PASSWORD,
        ...(env.DB_SSL ? { PGSSLMODE: 'require' } : {})
      },
      stdio: 'inherit',
      windowsHide: true
    });

    child.once('error', reject);
    child.once('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code}.`));
    });
  });
}

async function restoreDatabase() {
  const backupPath = process.argv[2];
  const confirmation = process.argv.find((arg) => arg.startsWith('--confirm-db='));

  if (!backupPath || !confirmation || confirmation.slice('--confirm-db='.length) !== env.DB_NAME) {
    throw new Error(
      `Restore requires a backup file and --confirm-db=${env.DB_NAME}. This operation replaces database objects.`
    );
  }

  const resolvedBackup = path.resolve(backupPath);
  const relativeBackup = path.relative(backupDirectory, resolvedBackup);
  if (
    !relativeBackup ||
    relativeBackup.startsWith(`..${path.sep}`) ||
    relativeBackup === '..' ||
    path.isAbsolute(relativeBackup)
  ) {
    throw new Error(`Choose a backup file inside ${backupDirectory}.`);
  }

  const backup = await fs.stat(resolvedBackup);
  if (!backup.isFile() || backup.size === 0) {
    throw new Error('The selected backup file is empty or invalid.');
  }

  const args = [
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-privileges',
    '--exit-on-error',
    '--single-transaction',
    `--host=${env.DB_HOST}`,
    `--port=${env.DB_PORT}`,
    `--username=${env.DB_USER}`,
    `--dbname=${env.DB_NAME}`,
    resolvedBackup
  ];

  console.log(`Restoring ${resolvedBackup} to ${env.DB_NAME}.`);
  await run('pg_restore', args);
  console.log('Database restore completed.');
}

restoreDatabase().catch((error) => {
  console.error('Database restore failed:', error.message);
  process.exitCode = 1;
});
