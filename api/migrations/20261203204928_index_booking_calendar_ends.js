const indexName = 'bookings_calendar_ends_idx';

exports.up = function (knex) {
  if (['better-sqlite3', 'sqlite3'].includes(knex.client.config.client)) {
    // Match the calendar's date comparison for SQLite's text timestamps.
    return knex.raw('CREATE INDEX ?? ON ?? (julianday(??))', [indexName, 'bookings', 'ends']);
  }

  return knex.schema.table('bookings', (table) => table.index('ends', indexName));
};

exports.down = function (knex) {
  return knex.raw('DROP INDEX ??', [indexName]);
};
