'use strict';

module.exports = {
  cap: 16,
  // A cabin layout sent to a visitor is the largest message.
  dataBytes: 1536,
  // Computer neighbours' names, so nobody can pose as one.
  reserved: ['pip', 'moss', 'juniper', 'sorrel', 'tansy', 'fennel', 'hazel', 'clover', 'barnaby', 'nettle']
};
