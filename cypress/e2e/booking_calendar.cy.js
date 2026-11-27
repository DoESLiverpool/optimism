/* eslint-env mocha */
/* global cy, expect */

const phone = { width: 320, height: 640 };
const tablet = { width: 768, height: 1024 };
const desktop = { width: 1280, height: 800 };
const calendar = '#calendar';
const dayHeadings = `${calendar} .fc-col-header-cell[data-date]`;
const firstDay = '2030-01-07';
const nextDay = '2030-01-08';
const continueButton = '#enter-details-form input[type=submit]';

const setViewport = ({ width, height }) => cy.viewport(width, height);

const slot = (date, start, end, status = 'available') => ({
  starts: `${date}T${start}:00`,
  ends: `${date}T${end}:00`,
  status
});

const openCalendar = (viewport) => {
  setViewport(viewport);
  cy.clock(new Date(`${firstDay}T08:00:00`).getTime(), ['Date']);
  cy.intercept('GET', '**/api/calendar/**', {
    headers: { 'access-control-allow-origin': '*' },
    body: {
      dates: [{
        resources: [{
          resourceName: 'Test resource',
          slots: [
            slot(firstDay, '07:00', '07:30'),
            slot(firstDay, '08:30', '09:00'),
            slot(firstDay, '10:00', '11:00'),
            slot(firstDay, '11:00', '12:00', 'unavailable'),
            slot(nextDay, '10:00', '11:00')
          ]
        }]
      }]
    }
  });

  cy.visit('/select-a-resource');
  cy.get('main a[href^="/select-a-time?"]').first().click();
  cy.get(`${calendar} .fc-timegrid-event`).should('exist');
};

const assertNoHorizontalOverflow = () => {
  cy.get('html').should(($html) => {
    expect($html[0].scrollWidth).to.be.at.most($html[0].clientWidth);
  });
};

const assertVisibleDay = (date) => {
  cy.get(dayHeadings).should('have.length', 1).and('have.attr', 'data-date', date);
};

describe('Booking calendar', () => {
  it('shows one day and fits the controls on a narrow phone', () => {
    openCalendar(phone);
    assertVisibleDay(firstDay);
    assertNoHorizontalOverflow();

    cy.get(`${calendar} .fc-next-button`).click();
    assertVisibleDay(nextDay);
    cy.get(`${calendar} .fc-prev-button`).click();
    assertVisibleDay(firstDay);
    cy.get(`${calendar} .fc-next-button`).click();
    cy.get(`${calendar} .fc-today-button`).click();
    assertVisibleDay(firstDay);
  });

  [tablet, desktop].forEach((viewport) => {
    it(`shows a week at ${viewport.width}px without horizontal overflow`, () => {
      openCalendar(viewport);
      cy.get(dayHeadings).should('have.length', 7);
      assertNoHorizontalOverflow();
    });
  });

  it('starts near 9 a.m. but keeps earlier slots reachable', () => {
    openCalendar(phone);
    cy.get(`${calendar} .fc-timegrid-slot-lane[data-time="09:00:00"]`).should(($lane) => {
      const scroller = $lane.closest('.fc-scroller')[0];
      const laneTop = $lane[0].getBoundingClientRect().top;
      expect(laneTop - scroller.getBoundingClientRect().top).to.be.closeTo(0, 5);
    });

    cy.contains(`${calendar} .available:not(.fc-event-past)`, '8:30').click();
    cy.get('#enter-details-form input[name=start]').invoke('val').should('include', `${firstDay}T08:30:00`);
    cy.get(continueButton).should('be.enabled');
  });

  it('keeps the date in view when the screen crosses the breakpoint', () => {
    openCalendar(phone);
    cy.get(`${calendar} .fc-next-button`).click();
    assertVisibleDay(nextDay);

    setViewport(tablet);
    cy.get(dayHeadings).should('have.length', 7);
    setViewport(phone);
    assertVisibleDay(nextDay);

    cy.contains(`${calendar} .available`, '10:00').click();
    setViewport(tablet);
    cy.get(dayHeadings).should('have.length', 7);
    cy.get(`${dayHeadings}[data-date="${nextDay}"]`).should('be.visible');

    setViewport(phone);
    assertVisibleDay(nextDay);
    cy.get(`${calendar} .chosen-booking`).should('be.visible');
    cy.get(continueButton).should('be.enabled');

    cy.get(`${calendar} .fc-prev-button`).click();
    assertVisibleDay(firstDay);
    cy.get(`${calendar} .chosen-booking`).should('not.exist');
    cy.get(continueButton).should('be.disabled');
  });

  it('blocks past and booked slots and sends the selected times to the details page', () => {
    openCalendar(phone);
    cy.get(`${calendar} .fc-event-past`).click();
    cy.get(continueButton).should('be.disabled');
    cy.get(`${calendar} .unavailable`).click();
    cy.get(continueButton).should('be.disabled');

    cy.contains(`${calendar} .available:not(.fc-event-past)`, '10:00').click();
    cy.get(`${calendar} .chosen-booking`).should('have.length', 1);
    cy.get(continueButton).click();
    cy.location('pathname').should('eq', '/your-details');
    cy.get('input[name=starts]').invoke('val').should('include', `${firstDay}T10:00:00`);
    cy.get('input[name=ends]').invoke('val').should('include', `${firstDay}T11:00:00`);
    assertNoHorizontalOverflow();
  });
});
