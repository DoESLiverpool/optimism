/* eslint-env mocha */

const { spawn } = require('child_process');
const { once } = require('events');
const { HTTP_STATUS_BAD_REQUEST } = require('http2').constants;
const { createServer } = require('net');
const { resolve: resolvePath } = require('path');
const request = require('supertest');

const loopback = '127.0.0.1';
const startupTimeoutMs = 8000;
const appPath = resolvePath(__dirname, '../../app.js');

const waitForPublicPort = (child) => new Promise((resolve, reject) => {
  let output = '';
  const fail = (error) => {
    clearTimeout(timeout);
    reject(error);
  };
  const timeout = setTimeout(() => fail(new Error(`API startup timed out:\n${output}`)), startupTimeoutMs);

  const read = (chunk) => {
    output += chunk;
    const publicPort = output.match(/Optimism api listening on port ([1-9]\d*)\./)?.[1];
    if (!publicPort || !output.includes('Could not start booking calendar API') || !output.includes('EADDRINUSE')) return;

    clearTimeout(timeout);
    resolve(publicPort);
  };

  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.once('error', fail);
  child.once('exit', (code) => fail(new Error(`API exited with ${code}:\n${output}`)));
});

describe('API listeners', () => {
  it('keeps public availability reachable when the calendar port is occupied', async () => {
    const blocker = createServer();
    blocker.listen(0, loopback);
    await once(blocker, 'listening');

    const child = spawn(process.execPath, [appPath], {
      env: {
        ...process.env,
        NODE_ENV: 'testing',
        OPTIMISM_API_PORT: '0',
        OPTIMISM_BOOKING_CALENDAR_HOST: loopback,
        OPTIMISM_BOOKING_CALENDAR_PORT: String(blocker.address().port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    try {
      const publicPort = await waitForPublicPort(child);
      // The public route validates requests before accessing the database.
      await request(`http://${loopback}:${publicPort}`)
        .get('/api/calendar/invalid/invalid/1').timeout(2000).expect(HTTP_STATUS_BAD_REQUEST);
    } finally {
      if (child.exitCode === null && child.signalCode === null && child.pid) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      }
      await new Promise((resolve) => blocker.close(resolve));
    }
  }).timeout(startupTimeoutMs + 3000);
});
