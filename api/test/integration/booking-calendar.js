/* eslint-env mocha */

const assert = require('assert').strict;
const request = require('supertest');
const publicApi = require('../../app');
const calendarApi = require('../../booking-calendar-app');
const db = require('../../db');
const { bookings } = require('../../model');

const calendarPath = '/calendar/bookings';
const range = { start: '2030-01-07T00:00:00Z', end: '2030-01-14T00:00:00Z' };
const fields = ['cancelled', 'ends', 'guestName', 'id', 'resourceName', 'starts'];
const booking = (name, starts, ends, { resourceId = 1, cancelled = false } = {}) => ({
  name,
  starts,
  ends,
  cancelled,
  resource_id: resourceId,
  email: 'guest@example.test',
  notes: 'Not for the calendar',
  token: `token-${name}`
});

describe('Private booking calendar API', () => {
  beforeEach(async () => {
    await db.migrate.latest();
    await db.migrate.rollback();
    await db.migrate.latest();
    await db.seed.run();
    await db('bookings').insert([
      booking('Starts before range', '2030-01-06T23:00:00Z', '2030-01-07T01:00:00Z'),
      booking('Second resource', '2030-01-09T10:00:00Z', '2030-01-09T11:00:00Z', { resourceId: 2 }),
      booking('Ends after range', '2030-01-13T23:00:00Z', '2030-01-14T01:00:00Z'),
      booking('Cancelled', '2030-01-08T10:00:00Z', '2030-01-08T11:00:00Z', { cancelled: true }),
      booking('Ends at range start', '2030-01-06', '2030-01-07'),
      booking('Starts at range end', '2030-01-14', '2030-01-15'),
      booking('Ends at range start with offset', '2030-01-07T00:30:00+02:00', '2030-01-07T02:00:00+02:00'),
      booking('Overlaps with offset', '2030-01-07T00:30:00+02:00', '2030-01-07T02:30:00+02:00'),
      booking('Deleted resource', '2030-01-10T10:00:00Z', '2030-01-10T11:00:00Z', { resourceId: null })
    ]);
  });

  it('returns only overlapping active bookings and only the calendar columns', async () => {
    const { body } = await request(calendarApi).get(calendarPath).query(range)
      .expect(200).expect('Cache-Control', 'no-store');
    assert.deepEqual(body.map(row => [row.guestName, row.resourceName]), [
      ['Starts before range', 'Dinky'],
      ['Second resource', 'Sophia'],
      ['Ends after range', 'Dinky'],
      ['Overlaps with offset', 'Dinky'],
      ['Deleted resource', null]
    ]);
    for (const row of body) assert.deepEqual(Object.keys(row).sort(), fields);
  });

  it('applies the resource filter and includes cancelled bookings only when requested', async () => {
    const active = await request(calendarApi).get(calendarPath).query({ ...range, resource: '1' }).expect(200);
    assert.deepEqual(active.body.map(row => row.guestName), [
      'Starts before range', 'Ends after range', 'Overlaps with offset'
    ]);

    const all = await request(calendarApi).get(calendarPath)
      .query({ ...range, resource: '1', includeCancelled: 'true' }).expect(200);
    assert.deepEqual(all.body.map(row => [row.guestName, row.cancelled]), [
      ['Starts before range', false], ['Ends after range', false], ['Cancelled', true], ['Overlaps with offset', false]
    ]);
  });

  it('returns no rows for an empty range', async () => {
    await request(calendarApi).get(calendarPath).query({ start: '2030-02-01', end: '2030-02-02' })
      .expect(200, []);
  });

  it('uses the end-time index for a recent week with no bookings', async () => {
    const history = Array.from({ length: 5000 }, () => ({
      ...booking('Historical booking', '2029-01-01', '2029-01-02'),
      token: null
    }));
    await db.batchInsert('bookings', history, 100);
    await db.raw('ANALYZE');

    const query = bookings.getCalendarBookings('2031-01-01T00:00:00Z', '2031-01-08T00:00:00Z', {});
    const { sql, bindings } = query.toSQL();
    const explain = db.client.config.client === 'pg' ? 'EXPLAIN' : 'EXPLAIN QUERY PLAN';
    const plan = await db.raw(`${explain} ${sql}`, bindings);

    assert.match(JSON.stringify(plan), /bookings_calendar_ends_idx/);
    assert.deepEqual(await query, []);
  });

  it('rejects missing, invalid or reversed dates and invalid resource IDs', async () => {
    await request(calendarApi).get(calendarPath).expect(400);
    await request(calendarApi).get(calendarPath).query({ ...range, start: 'not a date' }).expect(400);
    await request(calendarApi).get(calendarPath).query({ start: range.end, end: range.start }).expect(400);
    await request(calendarApi).get(calendarPath).query({ ...range, resource: 'not an id' }).expect(400);
    await request(calendarApi).get(calendarPath).query({ ...range, resource: '2147483648' }).expect(400);
  });

  it('is not mounted on the public API listener', async () => {
    await request(publicApi).get(calendarPath).query(range).expect(404);
  });
});
