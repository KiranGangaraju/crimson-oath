/* Used by the Playwright web server: resets the *_test database and storage, then exits. */
require('./global-setup.js')().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
