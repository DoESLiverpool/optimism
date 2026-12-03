const { HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_INTERNAL_SERVER_ERROR } = require('http2').constants;
const express = require('express');
const moment = require('moment');
const { bookings } = require('./model');

const app = express();
const maxResourceId = 2147483647; // The database uses signed 32-bit resource IDs.
const parseDate = (value) => typeof value === 'string'
  ? moment.utc(value, moment.ISO_8601, true)
  : moment.invalid();

// Only mount this app on the private listener. The website checks the admin session.
app.get('/calendar/bookings', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const { start, end, resource, includeCancelled } = req.query;
  const rangeStart = parseDate(start);
  const rangeEnd = parseDate(end);
  if (!rangeStart.isBefore(rangeEnd)) {
    return res.status(HTTP_STATUS_BAD_REQUEST).json({ message: 'A valid start and end date are required.' });
  }

  if (resource !== undefined && (typeof resource !== 'string' || !/^[1-9]\d*$/.test(resource) || Number(resource) > maxResourceId)) {
    return res.status(HTTP_STATUS_BAD_REQUEST).json({ message: 'Invalid resource.' });
  }

  try {
    const rows = await bookings.getCalendarBookings(rangeStart.toISOString(), rangeEnd.toISOString(), {
      resourceId: resource === undefined ? undefined : Number(resource),
      includeCancelled: includeCancelled === 'true'
    });
    res.json(rows.map(row => ({ ...row, cancelled: Boolean(row.cancelled) })));
  } catch (error) {
    console.error(`Could not query the booking calendar: ${error.message}`);
    res.status(HTTP_STATUS_INTERNAL_SERVER_ERROR).json({ message: 'Could not load bookings.' });
  }
});

module.exports = app;
