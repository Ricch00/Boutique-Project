const { spawn } = require('node:child_process');

const child = spawn(
  process.execPath,
  ['--test', 'test/integration.test.js'],
  {
    env: { ...process.env, RUN_DB_INTEGRATION_TESTS: 'true' },
    stdio: 'inherit',
    windowsHide: true
  }
);

child.once('error', (error) => {
  console.error('Could not start integration tests:', error.message);
  process.exitCode = 1;
});
child.once('exit', (code) => {
  process.exitCode = code ?? 1;
});
