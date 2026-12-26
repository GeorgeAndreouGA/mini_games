import { createApp } from './ui/app.js';

try {
  // Also the hook the browser tests drive the game through.
  window.byteBench = createApp();
} catch (err) {
  console.error(err);
  document.getElementById('nogl').hidden = false;
}
