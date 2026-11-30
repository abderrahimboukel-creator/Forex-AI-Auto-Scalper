const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require('node:path').join(__dirname, '..', 'replay-engine.js'), 'utf8');
const sandbox = { console, Date, Map, Promise, Object, Array, Math, Number, String, Error, encodeURIComponent, fetch: undefined };
vm.createContext(sandbox); vm.runInContext(src, sandbox);
const { HistoricalReplayEngine, HistoricalReplayStore } = sandbox;
(async () => {
  const store = new HistoricalReplayStore();
  const engine = new HistoricalReplayEngine(store);
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  const bars = Array.from({length: 125}, (_, i) => ({time: base + i*60000, open:1+i*.0001, high:1.0005+i*.0001, low:.9998+i*.0001, close:1.0002+i*.0001, volume:10}));
  // Current incomplete bar is excluded.
  assert.equal(await engine.ingest('EUR/USD', bars, {now: base + 125*60000 - 1}), 124);
  let count = 0;
  const result = await engine.replay({symbols:['EUR/USD'], from:base, to:base+200*60000, onBar: async view => {
    count++;
    assert.equal(view.candlesM1.at(-1).time, view.visibleThrough);
    assert.equal(view.candlesM1.some(c => c.time > view.visibleThrough), false);
    assert.equal(view.time, view.candle.time + 60000);
    assert.equal(view.candlesM5.every(c => c.time + 5*60000 <= view.time), true);
    assert.equal(view.candlesM15.every(c => c.time + 15*60000 <= view.time), true);
    assert.equal(view.candlesH1.every(c => c.time + 60*60000 <= view.time), true);
  }});
  assert.equal(count, 124);
  assert.equal(result.processedBars, 124);
  assert.equal(result.completed, true);
  assert.equal((await store.getCandles('EUR/USD')).length, 124);
  console.log('PASS: closed-bar filtering, chronological replay, no future-bar leakage, completed M5/M15/H1 aggregation, persistence fallback');
})().catch(e => { console.error(e); process.exitCode = 1; });
