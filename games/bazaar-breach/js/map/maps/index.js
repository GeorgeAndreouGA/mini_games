// Every map, by id, in menu order.
import bazaar from './bazaar.js';
import citadel from './citadel.js';
import docks from './docks.js';

export const MAPS = { bazaar, docks, citadel };
export const MAP_IDS = Object.keys(MAPS);
