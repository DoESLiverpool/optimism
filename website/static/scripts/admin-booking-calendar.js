/* eslint-env browser */
/* global FullCalendar */

const resources = document.getElementById('booking-resource');
const showCancelled = document.getElementById('show-cancelled');
const statusElement = document.getElementById('booking-calendar-status');
const phone = window.matchMedia('(max-width: 767.98px)');
const viewForScreen = () => phone.matches ? 'timeGridDay' : 'timeGridWeek';
let latestRequest = 0;

const calendar = new FullCalendar.Calendar(document.getElementById('calendar'), {
  initialView: viewForScreen(),
  allDaySlot: false,
  nowIndicator: true,
  height: 'clamp(20rem, 60vh, 40rem)',
  scrollTime: '09:00:00',
  lazyFetching: false,
  events: async (range) => {
    const request = ++latestRequest;
    const query = new URLSearchParams({ start: range.startStr, end: range.endStr });
    if (resources.value) query.set('resource', resources.value);
    if (showCancelled.checked) query.set('includeCancelled', 'true');

    statusElement.textContent = 'Loading bookings…';
    let message = '';
    try {
      const response = await fetch(`/admin/bookings/events?${query}`);
      if (!response.ok || response.redirected) throw new Error('Could not load bookings');

      const events = await response.json();
      if (!events.length) message = 'No bookings in this date range.';
      return events;
    } catch {
      message = 'Could not load bookings. Reload the page to try again.';
      // FullCalendar keeps the last results if this source rejects.
      return [];
    } finally {
      // An older response must not replace the status for the current filters.
      if (request === latestRequest) statusElement.textContent = message;
    }
  }
});

calendar.render();
phone.addEventListener('change', () => calendar.changeView(viewForScreen(), calendar.getDate()));
resources.addEventListener('change', () => calendar.refetchEvents());
showCancelled.addEventListener('change', () => calendar.refetchEvents());
