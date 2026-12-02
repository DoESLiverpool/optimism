const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const nunjucks = require('nunjucks');
const path = require('path');
const settings = require('./settings');

const app = express();
const port = settings.port;

const templatesFolder = path.join(__dirname, 'templates');
const staticFilesRootDirectory = path.join(__dirname, 'static');

nunjucks.configure(templatesFolder, {
  autoescape: true,
  express: app,
  watch: require.main === module
});

const requireAdmin = (req, res, next) => {
  if (req.session?.isAdmin) return next();

  const query = new URLSearchParams({ redirect: req.originalUrl });
  res.redirect(`/admin/login?${query}`);
};

app.use(express.static(staticFilesRootDirectory));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: 'b8268fa1-3b29-4885-80fc-e916b9949386',
  resave: true,
  saveUninitialized: true
}));
app.use(require('./routes/home'));
app.use(require('./routes/select-a-resource'));
app.use(require('./routes/select-a-time'));
app.use(require('./routes/your-details'));
app.use(require('./routes/confirmation'));
app.use(require('./routes/cancel-booking'));
app.use('/admin', require('./routes/admin/login'));
app.use('/admin', require('./routes/admin/logout'));
app.use('/admin', requireAdmin);
app.use('/admin', require('./routes/admin/home'));
app.use('/admin', require('./routes/admin/bookings'));
app.use('/admin', require('./routes/admin/resources'));
app.use('/admin', require('./routes/admin/resourceTypes'));
app.use('/admin', require('./routes/admin/slots'));

module.exports = app;

if (require.main === module) {
  app.listen(port, () => console.log(`Optimism website listening on port ${port}`));
}
