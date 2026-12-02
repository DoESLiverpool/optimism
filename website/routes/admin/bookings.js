const { HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_BAD_GATEWAY } = require('http2').constants;
const express = require('express');
const axios = require('axios');
const moment = require('moment');
const { apiUrl } = require('../../settings');

const router = express.Router();
const resourcesUrl = `${apiUrl}/resources`;
const parseDate = (value) => typeof value === 'string'
  ? moment(value, moment.ISO_8601, true).valueOf()
  : NaN;

router.get('/bookings', async function (req, res) {
  res.set('Cache-Control', 'no-store');

  try {
    const { data: resources } = await axios.get(resourcesUrl);
    res.render('admin/bookings.html', { resources });
  } catch (error) {
    console.error(`Could not load admin booking resources: ${error.message}`);
    res.status(HTTP_STATUS_BAD_GATEWAY).render('error.html', { safeErrorMessage: 'Could not load the booking calendar.' });
  }
});

router.get('/bookings/events', async function (req, res) {
  res.set('Cache-Control', 'no-store');

  const { start, end, resource, includeCancelled } = req.query;
  const rangeStart = parseDate(start);
  const rangeEnd = parseDate(end);
  if (!(rangeStart < rangeEnd)) {
    return res.status(HTTP_STATUS_BAD_REQUEST).json({ message: 'A valid start and end date are required.' });
  }
  if (resource !== undefined && (typeof resource !== 'string' || !/^[1-9]\d*$/.test(resource))) {
    return res.status(HTTP_STATUS_BAD_REQUEST).json({ message: 'Invalid resource.' });
  }

  try {
    // Keep the existing bookings API server-side. Only send fields used by the calendar.
    const [{ data: bookings }, { data: resources }] = await Promise.all([
      axios.get(`${apiUrl}/bookings`),
      axios.get(resourcesUrl)
    ]);
    const names = new Map(resources.map(({ id, name }) => [String(id), name]));
    const events = [];

    for (const booking of bookings) {
      if (booking.cancelled && includeCancelled !== 'true') continue;

      const resourceId = String(booking.resourceId);
      if (resource && resourceId !== resource) continue;

      // A booking can start before the view and still occupy time in it.
      if (!(parseDate(booking.starts) < rangeEnd && parseDate(booking.ends) > rangeStart)) continue;

      const resourceName = names.get(resourceId) || 'Deleted resource';
      const title = booking.name ? `${resourceName}: ${booking.name}` : resourceName;
      events.push({
        id: String(booking.id),
        title: booking.cancelled ? `Cancelled: ${title}` : title,
        start: booking.starts,
        end: booking.ends,
        allDay: false
      });
    }

    res.json(events);
  } catch (error) {
    console.error(`Could not load admin booking events: ${error.message}`);
    res.status(HTTP_STATUS_BAD_GATEWAY).json({ message: 'Could not load bookings.' });
  }
});

module.exports = router;
