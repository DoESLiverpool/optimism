/* eslint-env mocha */

const assert = require('assert').strict;
const express = require('express');
const request = require('supertest');

const credentials = { user: 'admin@example.test', password: 'local-admin-test' };
const calendarPath = '/admin/bookings';
const eventsPath = `${calendarPath}/events`;
const loginPath = '/admin/login';
const redirectToLogin = (path) => `${loginPath}?${new URLSearchParams({ redirect: path })}`;
const range = { start: '2030-01-07T00:00:00Z', end: '2030-01-14T00:00:00Z' };
const deletedResource = { resourceId: null, name: 'Deleted resource reservation' };

const booking = (id, starts, ends, details = {}) => ({
  id,
  resourceId: 1,
  name: 'Sample reservation',
  email: 'guest@example.test',
  notes: 'Internal note',
  token: 'sample-cancellation-token',
  starts,
  ends,
  cancelled: false,
  ...details
});

const bookings = [
  booking(1, '2030-01-06T23:00:00Z', '2030-01-07T01:00:00Z'),
  booking(2, '2030-01-09T10:00:00Z', '2030-01-09T11:00:00Z', { resourceId: 2 }),
  booking(3, '2030-01-08T10:00:00Z', '2030-01-08T11:00:00Z', { cancelled: true }),
  booking(4, '2030-01-06T23:00:00Z', range.start),
  booking(5, range.end, '2030-01-14T01:00:00Z'),
  booking(6, '2030-01-10T10:00:00Z', '2030-01-10T11:00:00Z', deletedResource)
];

let apiServer;
let app;
let settings;

before(async () => {
  const api = express();
  api.get('/api/bookings', (req, res) => res.json(bookings));
  api.get('/api/resources', (req, res) => {
    res.json([{ id: 1, name: 'Cutting table' }, { id: 2, name: 'Meeting room' }]);
  });

  await new Promise((resolve) => { apiServer = api.listen(0, '127.0.0.1', resolve); });
  process.env.OPTIMISM_API_URL = `http://127.0.0.1:${apiServer.address().port}/api`;
  app = require('../../app');
  settings = require('../../settings');
});

after(() => new Promise((resolve) => apiServer.close(resolve)));

beforeEach(() => {
  settings.adminUsername = credentials.user;
  settings.adminPassword = credentials.password;
});

const signIn = async () => {
  const admin = request.agent(app);
  await admin.post(loginPath).type('form').send(credentials).expect(302).expect('Location', '/admin');
  return admin;
};

describe('Admin login', () => {
  ['adminUsername', 'adminPassword'].forEach((setting) => {
    it(`refuses to sign in when ${setting} is not configured`, async () => {
      settings[setting] = undefined;
      const visitor = request.agent(app);
      await visitor.post(loginPath).type('form').send(credentials).expect(503);
      await visitor.get(calendarPath).expect(302).expect('Location', redirectToLogin(calendarPath));
    });
  });

  it('does not grant a session to someone with the wrong password', async () => {
    const visitor = request.agent(app);
    await visitor.post(loginPath).type('form').send({ ...credentials, password: 'wrong' })
      .expect(200).expect(/Could not sign in/);
    await visitor.get(eventsPath).query(range).expect(302);
  });
});

describe('Admin bookings', () => {
  it('requires an admin session for the page and its event data', async () => {
    await request(app).get(calendarPath).expect(302).expect('Location', redirectToLogin(calendarPath));
    await request(app).get(eventsPath).expect(302).expect('Location', redirectToLogin(eventsPath));
  });

  it('requires a session on case-insensitive admin routes', async () => {
    await request(app).get('/Admin/bookings').expect(302);
    await request(app).get('/Admin/bookings/events').query(range).expect(302);
  });

  it('renders the calendar and resource filter for a signed-in admin', async () => {
    const admin = await signIn();
    await admin.get(calendarPath).expect(200).expect('Cache-Control', 'no-store')
      .expect(/Booking calendar/).expect(/All resources/).expect(/Cutting table/);
  });

  it('returns only overlapping active bookings and only the fields needed by the calendar', async () => {
    const admin = await signIn();
    const { body } = await admin.get(eventsPath).query(range).expect(200).expect('Cache-Control', 'no-store');
    assert.deepEqual(body.map(event => event.id), ['1', '2', '6']);
    assert.deepEqual(body[0], {
      id: '1',
      title: 'Cutting table: Sample reservation',
      start: bookings[0].starts,
      end: bookings[0].ends,
      allDay: false
    });
    assert.equal(body[2].title, 'Deleted resource: Deleted resource reservation');
  });

  it('filters by resource and can show cancelled bookings', async () => {
    const admin = await signIn();
    const { body } = await admin.get(eventsPath).query({ ...range, resource: '1', includeCancelled: 'true' }).expect(200);
    assert.deepEqual(body.map(event => event.id), ['1', '3']);
    assert.match(body[1].title, /^Cancelled: /);
  });

  it('rejects invalid dates and a range whose end is before its start', async () => {
    const admin = await signIn();
    await admin.get(eventsPath).query({ ...range, start: 'not a date' }).expect(400);
    await admin.get(eventsPath).query({ start: range.end, end: range.start }).expect(400);
  });

  it('does not return booking data after signing out', async () => {
    const admin = await signIn();
    await admin.get('/admin/logout').expect(302);
    await admin.get(eventsPath).query(range).expect(302);
  });
});
