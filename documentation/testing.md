# Testing Optimism

## API tests

These live in the ./api/test folder. To run them, use:

`npm run test-api`

The tests are currently integration tests only. They test the API endpoints against a running instance of the API. This is still a WIP and will eventually test endpoints for correct return values including returning appropriate HTTP response codes on failure.

Unit tests are TODO.


## Website tests

Run `npm run test-website` for the admin login and bookings integration tests. They use a local stub of the API.

Run `npm run test-admin-browser` for the signed-in admin calendar spec. It starts its own servers with test credentials and a disposable database. GitHub Actions runs both suites for pull requests targeting `develop` and pushes to `develop`.

With the website and API running against local test data, run `npx cypress run`. To include the signed-in admin calendar test, set `CYPRESS_ADMIN_USERNAME` and `CYPRESS_ADMIN_PASSWORD` to the website's local test credentials.

## Full-stack booking test

Run `npm run test-full-stack` to make a booking in the browser, verify it in the admin calendar, and cancel it. The command starts its own website and API on loopback ports, uses a temporary SQLite database, and sends no email. It cleans up the servers and database after the run. No preview server or admin secrets are needed.