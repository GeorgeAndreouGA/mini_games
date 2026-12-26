// Runs before every build: a bot plays all 18 story missions with the real
// starting cash, then finishes every kind of everyday job at several levels.
import { playStory, playRandom } from './solver.mjs';

const story = playStory(3, 600);
if (story.failed.length || story.done !== 18) {
  console.error('story check failed:\n' + story.failed.join('\n'));
  process.exit(1);
}
const random = playRandom(18);
if (random.failed.length) {
  console.error('job check failed:\n' + random.failed.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(`byte-bench: ${story.done} story missions and ${random.margins.length} everyday jobs all finishable at a profit`);
