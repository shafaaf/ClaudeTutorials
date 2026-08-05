// Invariant 4: parallel refreshes must not lose each other's writes.
//
// Run with:  npm test
//
// This guards a bug that already happened: refreshCalendar and refreshStories
// each did load() -> slow await -> save(), so whichever finished second wrote
// state it had read before the first one finished. Both reported success and
// one result vanished. cache.update() fixes it by doing slow work outside the
// lock and re-reading fresh state inside it.
//
// The test drives the REAL cache module against the REAL state file, so it also
// proves save()/load() round-trip correctly. It snapshots state.json first and
// restores it in a finally block — running this never costs you your cache.

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const cache = require('../cache');

const STATE_PATH = path.join(__dirname, '..', 'cache', 'state.json');
const BACKUP_PATH = `${STATE_PATH}.testbackup`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`  ok  ${name}`);
  passed++;
}

async function run() {
  // ---- 1. The original lost-update bug, reproduced ----------------------
  // Not testing our code — testing that the naive pattern really is broken,
  // so this file documents *why* update() exists rather than just asserting
  // that it works.
  await test('the naive load -> await -> save pattern loses a write', async () => {
    cache.save({ ...cache.load(), calendar: null, markets: null });

    const slow = (async () => {
      const state = cache.load();       // reads before markets is written
      await sleep(40);                  // ...slow LLM/network work...
      state.calendar = 'CALENDAR';
      cache.save(state);                // clobbers whatever landed meanwhile
    })();
    const fast = (async () => {
      await sleep(10);
      const state = cache.load();
      state.markets = 'MARKETS';
      cache.save(state);
    })();
    await Promise.all([slow, fast]);

    const after = cache.load();
    assert.strictEqual(after.calendar, 'CALENDAR', 'slow write should survive');
    assert.strictEqual(after.markets, null, 'the naive pattern is expected to lose this');
  });

  // ---- 2. update() fixes it ---------------------------------------------
  await test('cache.update() keeps both concurrent writes', async () => {
    cache.save({ ...cache.load(), calendar: null, markets: null });

    await Promise.all([
      (async () => {
        await sleep(40);                                   // slow work OUTSIDE the lock
        await cache.update((s) => { s.calendar = 'CALENDAR'; });
      })(),
      (async () => {
        await sleep(10);
        await cache.update((s) => { s.markets = 'MARKETS'; });
      })(),
    ]);

    const after = cache.load();
    assert.strictEqual(after.calendar, 'CALENDAR');
    assert.strictEqual(after.markets, 'MARKETS');
  });

  // ---- 3. All three refreshes at once, the real-world case ---------------
  await test('calendar + stories + attention in parallel all survive', async () => {
    await cache.update((s) => {
      s.calendar = null;
      s.markets = null;
      s.attention = { ...s.attention, lastSyncAt: null };
    });

    await Promise.all([
      cache.update(async (s) => { await sleep(30); s.calendar = 'C'; }),
      cache.update(async (s) => { await sleep(20); s.markets = 'M'; }),
      cache.update(async (s) => { await sleep(10); s.attention.lastSyncAt = 'A'; }),
    ]);

    const after = cache.load();
    assert.strictEqual(after.calendar, 'C');
    assert.strictEqual(after.markets, 'M');
    assert.strictEqual(after.attention.lastSyncAt, 'A');
  });

  // ---- 4. Many writers, none dropped ------------------------------------
  // A lost-update race is intermittent by nature, so one pass proves little.
  await test('20 concurrent patches all land', async () => {
    await cache.update((s) => { s.manualTasks = []; });

    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        cache.update(async (s) => {
          await sleep(Math.random() * 20);
          s.manualTasks.push({ id: `t${i}`, text: `task ${i}` });
        })
      )
    );

    const ids = cache.load().manualTasks.map((t) => t.id).sort();
    assert.strictEqual(ids.length, 20, `expected 20 tasks, got ${ids.length}`);
  });

  // ---- 5. A thrown patch must not deadlock the queue ---------------------
  // The queue is a promise chain; without the .catch() in update() one
  // rejection would wedge every later write for the life of the process.
  await test('a throwing patch does not wedge later writes', async () => {
    await assert.rejects(
      cache.update(() => { throw new Error('boom'); }),
      /boom/
    );
    await cache.update((s) => { s.calendar = 'AFTER-THROW'; });
    assert.strictEqual(cache.load().calendar, 'AFTER-THROW');
  });

  // ---- 6. Patches only touch what they own -------------------------------
  // Invariant 6: a refresh must never clobber user content.
  await test('a refresh patch leaves manualTasks untouched', async () => {
    await cache.update((s) => { s.manualTasks = [{ id: 'keep', text: 'mine' }]; });
    await cache.update((s) => { s.calendar = 'NEW'; });

    const after = cache.load();
    assert.deepStrictEqual(after.manualTasks, [{ id: 'keep', text: 'mine' }]);
    assert.strictEqual(after.calendar, 'NEW');
  });
}

// Never destroy real cached state, even if a test throws.
const hadState = fs.existsSync(STATE_PATH);
if (hadState) fs.copyFileSync(STATE_PATH, BACKUP_PATH);

run()
  .then(() => {
    console.log(`\n${passed}/${passed} passed`);
  })
  .catch((err) => {
    console.error(`\nFAILED: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => {
    if (hadState) {
      fs.copyFileSync(BACKUP_PATH, STATE_PATH);
      fs.unlinkSync(BACKUP_PATH);
    } else if (fs.existsSync(STATE_PATH)) {
      fs.unlinkSync(STATE_PATH);
    }
    console.log('state.json restored');
  });
