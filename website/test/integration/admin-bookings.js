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
const calendarBooking = {
  id: 1,
  guestName: 'Sample reservation',
  resourceName: 'Cutting table',
  starts: '2030-01-06T23:00:00Z',
  ends: '2030-01-07T01:00:00Z',
  cancelled: false
};

let apiServer;
let app;
let settings;
let calendarQuery;

before(async () => {
  const api = express();
  api.get('/calendar/bookings', (req, res) => {
    calendarQuery = req.query;
    if (req.query.start !== range.start || req.query.end !== range.end) {
      return res.status(400).json({ message: 'A valid start and end date are required.' });
    }
    if (req.query.includeCancelled === 'true') {
      return res.json([{ ...calendarBooking, cancelled: true }]);
    }
    res.json([calendarBooking, { ...calendarBooking, id: 2, resourceName: null }]);
  });
  api.get('/api/resources', (req, res) => {
    res.json([{ id: 1, name: 'Cutting table' }, { id: 2, name: 'Meeting room' }]);
  });

  await new Promise((resolve) => { apiServer = api.listen(0, '127.0.0.1', resolve); });
  const apiOrigin = `http://127.0.0.1:${apiServer.address().port}`;
  process.env.OPTIMISM_API_URL = `${apiOrigin}/api`;
  process.env.OPTIMISM_BOOKING_CALENDAR_API_URL = `${apiOrigin}/calendar/bookings`;
  app = require('../../app');
  settings = require('../../settings');
});

after(() => new Promise((resolve) => apiServer.close(resolve)));

beforeEach(() => {
  calendarQuery = undefined;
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
    assert.equal(calendarQuery, undefined);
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

  it('loads the visible range from the calendar service and formats the events', async () => {
    const admin = await signIn();
    const { body } = await admin.get(eventsPath).query(range).expect(200).expect('Cache-Control', 'no-store');
    assert.deepEqual(calendarQuery, range);
    assert.deepEqual(body[0], {
      id: '1',
      title: 'Cutting table: Sample reservation',
      start: calendarBooking.starts,
      end: calendarBooking.ends,
      allDay: false
    });
    assert.equal(body[1].title, 'Deleted resource: Sample reservation');
  });

  it('passes resource and cancellation filters to the calendar service', async () => {
    const admin = await signIn();
    const query = { ...range, resource: '1', includeCancelled: 'true' };
    const { body } = await admin.get(eventsPath).query(query).expect(200);
    assert.deepEqual(calendarQuery, query);
    assert.equal(body[0].title, 'Cancelled: Cutting table: Sample reservation');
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
