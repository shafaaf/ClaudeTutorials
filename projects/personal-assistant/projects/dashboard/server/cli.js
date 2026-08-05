// Run a refresh from the terminal without the server:
//   npm run refresh            (all three)
//   npm run refresh:calendar
//   npm run refresh:attention
//   npm run refresh:stories
require('dotenv').config();

const { refreshCalendar, refreshAttention, refreshStories, refreshAll } = require('./refresh');

const which = process.argv[2] || 'all';
const fns = { calendar: refreshCalendar, attention: refreshAttention, stories: refreshStories, all: refreshAll };

const fn = fns[which];
if (!fn) {
  console.error(`Unknown target "${which}". Use: calendar | attention | stories | all`);
  process.exit(1);
}

fn()
  .then((result) => {
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  })
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
