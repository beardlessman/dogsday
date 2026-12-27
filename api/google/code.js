'use strict';
const {handleCode} = require('../../lib/google-oauth.js');

module.exports = (req, res) => handleCode(req, res);
