const { createServer } = require('http');
const express = require('express');
const cors = require('cors');
const app = express();
const fs = require('fs');

require('dotenv').config();
const port = process.env.OPTIMISM_API_PORT || 3001;

// Read in the email config from the secrets
process.env.OPTIMISM_EMAIL_USER || (process.env.OPTIMISM_EMAIL_USER = "NEED TO SET EMAIL USER");
process.env.OPTIMISM_EMAIL_PASS || (process.env.OPTIMISM_EMAIL_PASS = "NEED TO SET EMAIL PASS");
const email_user_path = "/run/secrets/email_user";
const email_pass_path = "/run/secrets/email_pass";
if (fs.existsSync(email_user_path))
{
    process.env.OPTIMISM_EMAIL_USER = fs.readFileSync(email_user_path, { encoding: 'utf8' }).trim();
}
if (fs.existsSync(email_pass_path))
{
    process.env.OPTIMISM_EMAIL_PASS = fs.readFileSync(email_pass_path, { encoding: 'utf8' }).trim();
}

const resourceRoutes = require('./routes/resources');
const resourceTypeRoutes = require('./routes/resourceTypes');
const bookingRoutes = require('./routes/bookings');
const calendarRoutes = require('./routes/calendar');
const slotRoutes = require('./routes/slots');

app.use(cors());
app.use(express.json());
app.use('/api/resources', resourceRoutes);
app.use('/api/resource-types', resourceTypeRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/slots', slotRoutes);

if (require.main === module) {
  const publicServer = app.listen(port, () => {
    console.log(`Optimism api listening on port ${publicServer.address().port}.`);
  });

  // Keep the private listener's startup errors separate from public booking.
  const calendarHost = process.env.OPTIMISM_BOOKING_CALENDAR_HOST || '127.0.0.1';
  const calendarPort = Number(process.env.OPTIMISM_BOOKING_CALENDAR_PORT || 3002);
  const calendarServer = createServer(require('./booking-calendar-app'));
  const reportCalendarError = (error) => {
    console.error(`Could not start booking calendar API on ${calendarHost}:${calendarPort}: ${error.message}`);
  };
  calendarServer.on('error', reportCalendarError);

  try {
    calendarServer.listen(calendarPort, calendarHost, () => {
      console.log(`Optimism booking calendar API listening on ${calendarHost}:${calendarServer.address().port}.`);
    });
  } catch (error) {
    reportCalendarError(error);
  }
}

module.exports = app;
