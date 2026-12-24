// The games that may connect. Each entry is its own file, so a game's server
// rules can grow without touching the others. See README.md in this folder.
'use strict';

module.exports = {
  'snowbell-cove': require('./snowbell-cove'),
  porchlight: require('./porchlight'),
  'bazaar-breach': require('./bazaar-breach'),
  'ninth-bell': require('./ninth-bell'),
  'bright-sparks': require('./bright-sparks')
};
