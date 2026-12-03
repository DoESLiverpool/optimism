/* eslint-env mocha */
/* global Cypress, cy */

const username = Cypress.env('ADMIN_USERNAME');
const password = Cypress.env('ADMIN_PASSWORD');
const calendarPath = '/admin/bookings';
const firstDay = '2030-01-07';
const nextDay = '2030-01-08';
const dayHeadings = '#calendar .fc-col-header-cell[data-date]';
const activeBooking = {
  title: 'Cutting table: Sample booking',
  start: `${firstDay}T10:00:00`,
  end: `${firstDay}T11:00:00`
};
const cancelledBooking = {
  title: 'Cancelled: Cutting table',
  start: `${firstDay}T11:00:00`,
  end: `${firstDay}T12:00:00`
};

const waitForParam = (name) => cy.wait('@events').then(({ request }) => new URL(request.url).searchParams.get(name));

const signIn = () => {
  cy.visit(calendarPath);
  cy.get('input[name=user]').type(username, { log: false });
  cy.get('input[name=password]').type(password, { log: false });
  cy.contains('button', 'Sign in').click();
  cy.location('pathname').should('eq', calendarPath);
};

describe('Admin booking calendar', () => {
  it('asks signed-out visitors to sign in', () => {
    cy.visit(calendarPath);
    cy.location('pathname').should('eq', '/admin/login');
    cy.location('search').then((search) => new URLSearchParams(search).get('redirect')).should('eq', calendarPath);
  });

  const testWithAdmin = username && password ? it : it.skip;
  testWithAdmin('loads the visible dates and updates when filters or viewport change', () => {
    cy.viewport(375, 667);
    cy.clock(new Date(`${firstDay}T08:00:00`).getTime(), ['Date']);
    cy.intercept('GET', '/admin/bookings/events?*', (request) => {
      const events = request.query.start.startsWith(firstDay) ? [activeBooking] : [];
      if (events.length && request.query.includeCancelled === 'true') events.push(cancelledBooking);
      request.reply(events);
    }).as('events');

    signIn();

    waitForParam('start').should('include', firstDay);
    cy.get(dayHeadings).should('have.length', 1).and('have.attr', 'data-date', firstDay);
    cy.contains('#calendar .fc-event-title', activeBooking.title).should('be.visible');
    cy.contains('#calendar .fc-event-title', cancelledBooking.title).should('not.exist');

    cy.get('#booking-resource option').eq(1).invoke('val').then((value) => {
      cy.get('#booking-resource').select(value);
      waitForParam('resource').should('eq', value);
    });
    cy.get('#show-cancelled').check();
    waitForParam('includeCancelled').should('eq', 'true');
    cy.contains('#calendar .fc-event-title', cancelledBooking.title).should('be.visible');

    cy.get('#calendar .fc-next-button').click();
    waitForParam('start').should('include', nextDay);
    cy.get('#booking-calendar-status').should('contain', 'No bookings');

    cy.viewport(1280, 800);
    cy.get(dayHeadings).should('have.length', 7);
    cy.get(`${dayHeadings}[data-date="${nextDay}"]`).should('be.visible');
  });

  testWithAdmin('can sign out from the admin menu on a phone', () => {
    cy.viewport(375, 667);
    signIn();

    cy.contains('nav a', 'Sign out').should('not.be.visible');
    cy.get('nav button[aria-controls="admin-navbar"]').should('be.visible').click();
    cy.contains('nav a', 'Sign out').should('be.visible').click();
    cy.location('pathname').should('eq', '/admin/login');

    cy.visit(calendarPath);
    cy.location('pathname').should('eq', '/admin/login');
  });

  testWithAdmin('clears old events after a failed filter change and recovers on retry', () => {
    cy.viewport(375, 667);
    cy.clock(new Date(`${firstDay}T08:00:00`).getTime(), ['Date']);
    cy.intercept('GET', '/admin/bookings/events?*', (request) => {
      if (request.query.resource) {
        request.reply({ statusCode: 502 });
        return;
      }
      request.reply([activeBooking]);
    }).as('events');

    signIn();
    cy.wait('@events');
    cy.contains('#calendar .fc-event-title', activeBooking.title).should('be.visible');

    cy.get('#booking-resource option').eq(1).invoke('val').then((value) => {
      cy.get('#booking-resource').select(value);
    });
    cy.get('#booking-calendar-status').should('contain', 'Could not load bookings');
    cy.get('#calendar .fc-event-title').should('not.exist');

    cy.get('#booking-resource').select('All resources');
    cy.contains('#calendar .fc-event-title', activeBooking.title).should('be.visible');
    cy.get('#booking-calendar-status').should('be.empty');
  });
});
