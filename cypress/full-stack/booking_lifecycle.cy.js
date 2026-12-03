/* eslint-env mocha */
/* global cy, Cypress, expect */

const day = '2030-01-07'; // Monday, when the test seeds give Dinky bookable slots.
const guest = 'Full-stack test booking';
const eventTitle = `Dinky: ${guest}`;
const adminPath = '/admin/bookings';
const events = '#calendar .fc-event-title';
const availableSlots = `#calendar .fc-timegrid-col[data-date="${day}"] .fc-timegrid-event.available`;

describe('Public booking lifecycle in the admin calendar', () => {
  it('shows a real booking and updates the calendar after cancellation', () => {
    const isolatedUrl = Cypress.env('BOOKING_TEST_URL');
    expect(isolatedUrl, 'start the disposable test with npm run test-full-stack').to.match(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(Cypress.config('baseUrl')).to.equal(isolatedUrl);

    cy.viewport(1280, 800);
    cy.clock(new Date(`${day}T08:00:00`).getTime(), ['Date']);
    cy.visit('/');
    cy.get('.jumbotron a').click();
    cy.contains('a', 'Book (Dinky)').click();
    cy.contains(availableSlots, '9:30').click();
    cy.get('#enter-details-form input[type=submit]').click();

    cy.get('input[name=name]').type(guest);
    cy.get('input[name=email]').type('booking@example.test');
    cy.get('#enter-details-form input[type=submit]').click();
    cy.contains('h3', 'Booking Confirmed!').should('be.visible');
    cy.contains('button', 'Cancel This Booking').click();

    let cancellationUrl;
    cy.contains('#cancelBookingModal a', 'Yes, Cancel Booking').invoke('attr', 'href').then((url) => {
      cancellationUrl = url;
    });

    cy.visit(adminPath);
    cy.get('input[name=user]').type(Cypress.env('ADMIN_USERNAME'), { log: false });
    cy.get('input[name=password]').type(Cypress.env('ADMIN_PASSWORD'), { log: false });
    cy.contains('button', 'Sign in').click();
    cy.location('pathname').should('eq', adminPath);
    cy.contains(events, eventTitle).should('be.visible');

    cy.then(() => cy.visit(cancellationUrl));
    cy.contains('h3', 'Cancel this booking?').should('be.visible');
    cy.contains('button', 'Yes, cancel this booking').click();
    cy.contains('h3', 'Booking Cancelled').should('be.visible');

    cy.visit(adminPath);
    cy.get('#booking-calendar-status').should('contain', 'No bookings');
    cy.contains(events, eventTitle).should('not.exist');
    cy.get('#show-cancelled').check();
    cy.contains(events, `Cancelled: ${eventTitle}`).should('be.visible');
  });
});
