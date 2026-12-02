# Testing Optimism

## API tests

These live in the ./api/test folder. To run them, use:

`npm run test-api`

The tests are currently integration tests only. They test the API endpoints against a running instance of the API. This is still a WIP and will eventually test endpoints for correct return values including returning appropriate HTTP response codes on failure.

Unit tests are TODO.


## Website tests

Run `npm run test-website` for the admin login and bookings integration tests. They use a local stub of the API.

With the website and API running against local test data, run `npx cypress run`. To include the signed-in admin calendar test, set `CYPRESS_ADMIN_USERNAME` and `CYPRESS_ADMIN_PASSWORD` to the website's local test credentials.