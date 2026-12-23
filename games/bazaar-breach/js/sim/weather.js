// The weathers, and the part of each that changes play: how far anyone can
// make somebody out. How they look is in engine/weather.js.

export const WEATHER = {
  clear: { name: 'Clear', sight: Infinity },
  sunset: { name: 'Sunset', sight: Infinity },
  night: { name: 'Night', sight: 42 },
  rain: { name: 'Rain', sight: 55 },
  fog: { name: 'Fog', sight: 26 },
  sandstorm: { name: 'Sandstorm', sight: 30 },
  snow: { name: 'Snow', sight: 48 }
};
export const WEATHER_IDS = Object.keys(WEATHER);
