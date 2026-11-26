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

async function backupDatabase() {
  if (!/^[a-zA-Z0-9_.-]+$/.test(env.DB_NAME)) {
    throw new Error('DB_NAME contains unsupported filename characters.');
  }

  await fs.mkdir(backupDirectory, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputFile = path.join(
    backupDirectory,
    `${env.DB_NAME}_${timestamp}.dump`
  );
  const args = [
    '--format=custom',
    '--no-owner',
    '--no-privileges',
    `--file=${outputFile}`,
    `--host=${env.DB_HOST}`,
    `--port=${env.DB_PORT}`,
    `--username=${env.DB_USER}`,
    `--dbname=${env.DB_NAME}`
  ];

  try {
    await run('pg_dump', args);
    const result = await fs.stat(outputFile);
    if (result.size === 0) throw new Error('pg_dump produced an empty backup.');
    console.log(`Database backup created: ${outputFile}`);
  } catch (error) {
    await fs.rm(outputFile, { force: true });
    throw error;
  }
}

backupDatabase().catch((error) => {
  console.error('Database backup failed:', error.message);
  process.exitCode = 1;
});
