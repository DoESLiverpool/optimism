const { mkdtemp, rm } = require('fs/promises');
const { createServer } = require('http');
const { tmpdir } = require('os');
const { join } = require('path');
const cypress = require('cypress');

const loopback = '127.0.0.1';
const adminUsername = 'admin@example.test';
const adminPassword = 'full-stack-test-only';
const spec = process.argv.includes('--admin-calendar')
  ? 'cypress/e2e/admin_bookings.cy.js'
  : 'cypress/full-stack/booking_lifecycle.cy.js';

const start = (server) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, loopback, () => {
    server.removeListener('error', reject);
    resolve(`http://${loopback}:${server.address().port}`);
  });
});

const stop = (server) => new Promise((resolve) => {
  if (!server.listening) return resolve();

  server.close(resolve);
  server.closeAllConnections?.();
});

const run = async () => {
  const directory = await mkdtemp(join(tmpdir(), 'optimism-booking-test-'));
  const api = createServer();
  const calendarApi = createServer();
  const website = createServer();
  let db;

  try {
    process.env.NODE_ENV = 'testing';
    process.env.TZ = 'UTC';

    // Only this process uses the file. The API suite keeps its in-memory database.
    const { testing } = require('../api/knexfile');
    testing.connection.filename = join(directory, 'bookings.sqlite3');
    db = require('../api/db');
    await db.migrate.latest();
    await db.seed.run();

    api.on('request', require('../api/app'));
    calendarApi.on('request', require('../api/booking-calendar-app'));
    const apiOrigin = await start(api);
    const calendarOrigin = await start(calendarApi);
    const baseUrl = await start(website);
    process.env.OPTIMISM_API_URL = `${apiOrigin}/api`;
    process.env.OPTIMISM_BOOKING_CALENDAR_API_URL = `${calendarOrigin}/calendar/bookings`;
    process.env.OPTIMISM_API_CLIENT_SIDE_URL = process.env.OPTIMISM_API_URL;
    process.env.OPTIMISM_WEBSITE_BASE_URL = baseUrl;

    const settings = require('../website/settings');
    settings.adminUsername = adminUsername;
    settings.adminPassword = adminPassword;
    website.on('request', require('../website/app'));

    const result = await cypress.run({
      spec,
      config: { baseUrl, specPattern: spec, video: false, screenshotsFolder: 'out/cypress/full-stack' },
      env: { BOOKING_TEST_URL: baseUrl, ADMIN_USERNAME: adminUsername, ADMIN_PASSWORD: adminPassword }
    });
    if (result.failures) throw new Error(result.message);
    if (!result.totalPassed || result.totalFailed || result.totalPending || result.totalSkipped) process.exitCode = 1;
  } finally {
    try {
      await Promise.all([stop(api), stop(calendarApi), stop(website)]);
      await db?.destroy();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
};

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
