const { HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_BAD_GATEWAY } = require('http2').constants;
const express = require('express');
const axios = require('axios');
const { apiUrl, bookingCalendarApiUrl } = require('../../settings');

const router = express.Router();
const resourcesUrl = `${apiUrl}/resources`;
const calendarTimeoutMs = 5000;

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
  try {
    const { data: bookings } = await axios.get(bookingCalendarApiUrl, {
      params: { start, end, resource, includeCancelled },
      timeout: calendarTimeoutMs,
      maxRedirects: 0
    });
    const events = bookings.map(({ id, guestName, resourceName, starts, ends, cancelled }) => {
      const resourceLabel = resourceName || 'Deleted resource';
      const title = guestName ? `${resourceLabel}: ${guestName}` : resourceLabel;
      return {
        id: String(id),
        title: cancelled ? `Cancelled: ${title}` : title,
        start: starts,
        end: ends,
        allDay: false
      };
    });

    res.json(events);
  } catch (error) {
    if (error.response?.status === HTTP_STATUS_BAD_REQUEST) {
      return res.status(HTTP_STATUS_BAD_REQUEST).json(error.response.data);
    }
    console.error(`Could not load admin booking events: ${error.message}`);
    res.status(HTTP_STATUS_BAD_GATEWAY).json({ message: 'Could not load bookings.' });
  }
});

module.exports = router;
