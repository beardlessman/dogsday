'use strict';
const {handleDisconnect} = require('../../lib/google-oauth.js');

module.exports = (req, res) => handleDisconnect(req, res);
