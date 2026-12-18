'use strict';
const { clearCookie, redirect } = require('../lib/session');

module.exports = (req, res) => {
  clearCookie(res, 'hv_a');
  clearCookie(res, 'hv_r');
  clearCookie(res, 'hv_state');
  redirect(res, '/');
};
