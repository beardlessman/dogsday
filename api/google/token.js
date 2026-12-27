'use strict';
const {handleToken} = require('../../lib/google-oauth.js');

module.exports = (req, res) => handleToken(req, res);
