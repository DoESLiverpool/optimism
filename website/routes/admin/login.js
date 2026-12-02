const { HTTP_STATUS_SERVICE_UNAVAILABLE } = require('http2').constants;
const express = require('express');
const router = express.Router();
const settings = require('../../settings');
module.exports = router;

router.get('/login', function (req, res) {
  res.render('admin/login.html', { showError: false });
});

router.post('/login', function (req, res, next) {
  const { adminUsername, adminPassword } = settings;
  const showLoginError = () => res.render('admin/login.html', {
    showError: true,
    message: 'Could not sign in using these details.'
  });

  if (!adminUsername?.trim() || !adminPassword?.trim()) {
    res.status(HTTP_STATUS_SERVICE_UNAVAILABLE);
    return showLoginError();
  }

  const { user, password } = req.body;
  if (user !== adminUsername || password !== adminPassword) {
    return showLoginError();
  }

  const { redirect } = req.query;
  const destination = typeof redirect === 'string' && /^\/admin(?:\/|$)/i.test(redirect) ? redirect : '/admin';

  // Give authenticated users a new session rather than elevating the old one.
  req.session.regenerate((error) => {
    if (error) return next(error);

    req.session.isAdmin = true;
    req.session.save((error) => {
      if (error) return next(error);
      res.redirect(destination);
    });
  });
});
