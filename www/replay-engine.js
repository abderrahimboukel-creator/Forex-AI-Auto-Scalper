/* Historical Replay Core v1.0
 * Deterministic, chronological OHLC replay. No future bars are exposed to callbacks.
 * Browser/Android WebView compatible; IndexedDB persistence with a safe in-memory fallback.
 */
(function (root) {
  'use strict';
  const DB_NAME = 'fxai_historical_replay_v1';
  const DB_VERSION = 1;
  const CANDLE_STORE = 'candles';
  const META_STORE = 'meta';
  const MINUTE = 60000;

  const validCandle = c => c && Number.isFinite(+c.time) &&
    [+c.open, +c.high, +c.low, +c.close].every(Number.isFinite) &&
    +c.open > 0 && +c.high > 0 && +c.low > 0 && +c.close > 0 &&
    +c.high >= Math.max(+c.open, +c.close, +c.low) &&
    +c.low <= Math.min(+c.open, +c.close, +c.high);

  class HistoricalReplayStore {
    constructor() { this.dbPromise = null; this.memoryCandles = new Map(); this.memoryMeta = new Map(); }
    open() {
      if (this.dbPromise) return this.dbPromise;
      if (!root.indexedDB) return Promise.resolve(null);
      this.dbPromise = new Promise((resolve, reject) => {
        const req = root.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(CANDLE_STORE)) {
            const s = db.createObjectStore(CANDLE_STORE, { keyPath: 'key' });
            s.createIndex('symbolTime', ['symbol', 'time'], { unique: true });
          }
          if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'key' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('تعذر فتح قاعدة بيانات Replay'));
      }).catch(() => null);
      return this.dbPromise;
    }
    async putCandles(symbol, candles) {
      const clean = candles.filter(validCandle).map(c => ({
        key: `${symbol}|${Math.floor(+c.time / MINUTE) * MINUTE}`,
        symbol, time: Math.floor(+c.time / MINUTE) * MINUTE,
        open: +c.open, high: +c.high, low: +c.low, close: +c.close, volume: +c.volume || 0
      }));
      const db = await this.open();
      if (!db) {
        for (const c of clean) this.memoryCandles.set(c.key, c);
        return clean.length;
      }
      await new Promise((resolve, reject) => {
        const tx = db.transaction(CANDLE_STORE, 'readwrite');
        const store = tx.objectStore(CANDLE_STORE);
        clean.forEach(c => store.put(c));
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
      });
      return clean.length;
    }
    async getCandles(symbol, from = -Infinity, to = Infinity) {
      const db = await this.open();
      if (!db) return [...this.memoryCandles.values()].filter(c => c.symbol === symbol && c.time >= from && c.time <= to).sort((a,b)=>a.time-b.time);
      return new Promise((resolve, reject) => {
        const tx = db.transaction(CANDLE_STORE, 'readonly');
        const req = tx.objectStore(CANDLE_STORE).getAll();
        req.onsuccess = () => resolve((req.result || []).filter(c => c.symbol === symbol && c.time >= from && c.time <= to).sort((a,b)=>a.time-b.time));
        req.onerror = () => reject(req.error);
      });
    }
    async getAll(symbols, from, to) {
      const result = await Promise.all(symbols.map(async symbol => [symbol, await this.getCandles(symbol, from, to)]));
      return Object.fromEntries(result);
    }
    async saveMeta(key, value) {
      const row = { key, value, updatedAt: Date.now() };
      const db = await this.open();
      if (!db) { this.memoryMeta.set(key, row); return; }
      await new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readwrite'); tx.objectStore(META_STORE).put(row);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
    }
    async getMeta(key) {
      const db = await this.open();
      if (!db) return this.memoryMeta.get(key)?.value ?? null;
      return new Promise((resolve, reject) => {
        const req = db.transaction(META_STORE, 'readonly').objectStore(META_STORE).get(key);
        req.onsuccess = () => resolve(req.result?.value ?? null); req.onerror = () => reject(req.error);
      });
    }
  }

  class HistoricalReplayEngine {
    constructor(store = new HistoricalReplayStore()) {
      this.store = store; this.running = false; this.cancelRequested = false;
      this.lastProcessedTime = 0; this.processedBars = 0; this.gapCount = 0;
    }
    async ingest(symbol, candles, options = {}) {
      const now = options.now ?? Date.now();
      // Exclude the currently forming minute; only closed bars may be replayed.
      const closed = candles.filter(validCandle).filter(c => Math.floor(+c.time / MINUTE) * MINUTE + MINUTE <= now);
      return this.store.putCandles(symbol, closed);
    }
    async fetchAndStore(symbol, apiKey, options = {}) {
      if (!apiKey || !apiKey.trim()) throw new Error('مفتاح Twelve Data مطلوب لجلب البيانات');
      const outputsize = Math.min(5000, Math.max(100, options.outputsize || 5000));
      const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=1min&outputsize=${outputsize}&timezone=UTC&apikey=${encodeURIComponent(apiKey.trim())}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Historical data HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data.values)) throw new Error(data.message || 'لم يرجع مزود البيانات شموعاً تاريخية');
      const candles = data.values.slice().reverse().map(v => ({
        time: new Date(v.datetime.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(v.datetime) ? '' : 'Z')).getTime(),
        open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: +v.volume || 0
      }));
      return this.ingest(symbol, candles, options);
    }
    aggregateClosed(candles, timeframeMinutes, replayTime) {
      const bucketMs = timeframeMinutes * MINUTE;
      const buckets = new Map();
      for (const c of candles) {
        const start = Math.floor(c.time / bucketMs) * bucketMs;
        // Do not expose a higher-timeframe candle until its entire interval closed.
        if (start + bucketMs > replayTime) continue;
        let b = buckets.get(start);
        if (!b) buckets.set(start, b = { time: start, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 });
        else { b.high = Math.max(b.high, c.high); b.low = Math.min(b.low, c.low); b.close = c.close; b.volume += c.volume || 0; }
      }
      return [...buckets.values()].sort((a,b)=>a.time-b.time);
    }
    async replay({ symbols, from = -Infinity, to = Date.now(), onBar, onCheckpoint, checkpointEvery = 100 }) {
      if (this.running) throw new Error('Replay يعمل بالفعل');
      if (!Array.isArray(symbols) || !symbols.length) throw new Error('حدد زوجاً واحداً على الأقل');
      if (typeof onBar !== 'function') throw new Error('يلزم تحديد onBar لمعالجة كل شمعة');
      this.running = true; this.cancelRequested = false; this.processedBars = 0; this.gapCount = 0;
      try {
        const data = await this.store.getAll(symbols, from, to);
        const timeline = [];
        for (const symbol of symbols) for (const candle of (data[symbol] || [])) timeline.push({ symbol, candle });
        timeline.sort((a,b) => a.candle.time - b.candle.time || a.symbol.localeCompare(b.symbol));
        if (!timeline.length) throw new Error('لا توجد شموع محلية مكتملة ضمن الفترة المطلوبة');
        const history = Object.fromEntries(symbols.map(s => [s, []]));
        const lastTimeBySymbol = Object.create(null);
        for (let i = 0; i < timeline.length;) {
          if (this.cancelRequested) break;
          const candleTime = timeline[i].candle.time;
          const batch = [];
          while (i < timeline.length && timeline[i].candle.time === candleTime) batch.push(timeline[i++]);
          // All pairs' bars closing at this minute are committed together. The strategy
          // cannot see a same-minute peer as stale merely because of alphabetical order.
          for (const { symbol, candle } of batch) {
            const prior = lastTimeBySymbol[symbol];
            if (prior !== undefined && candle.time > prior + MINUTE) this.gapCount++;
            lastTimeBySymbol[symbol] = candle.time;
            history[symbol].push(candle);
          }
          const replayTime = candleTime + MINUTE;
          const candlesBySymbol = Object.fromEntries(symbols.map(s => [s, history[s].slice()]));
          for (const { symbol, candle } of batch) {
            if (this.cancelRequested) break;
            const ownHistory = history[symbol];
            const view = {
              symbol, candle, time: replayTime,
              candlesM1: ownHistory.slice(),
              candlesM5: this.aggregateClosed(ownHistory, 5, replayTime),
              candlesM15: this.aggregateClosed(ownHistory, 15, replayTime),
              candlesH1: this.aggregateClosed(ownHistory, 60, replayTime),
              candlesBySymbol,
              // Every pair is visible only through this common, fully closed minute.
              visibleThrough: candleTime
            };
            await onBar(view);
            this.lastProcessedTime = replayTime; this.processedBars++;
            if (onCheckpoint && this.processedBars % checkpointEvery === 0) {
              await onCheckpoint({ lastProcessedTime: this.lastProcessedTime, processedBars: this.processedBars, gapCount: this.gapCount });
            }
          }
        }
        const result = { completed: !this.cancelRequested, cancelled: this.cancelRequested, processedBars: this.processedBars, lastProcessedTime: this.lastProcessedTime, gapCount: this.gapCount };
        await this.store.saveMeta('last-replay-result', result);
        return result;
      } finally { this.running = false; }
    }
    cancel() { this.cancelRequested = true; }
    async saveSession(key, state) { await this.store.saveMeta(`session:${key}`, state); }
    async loadSession(key) { return this.store.getMeta(`session:${key}`); }
  }

  root.HistoricalReplayStore = HistoricalReplayStore;
  root.HistoricalReplayEngine = HistoricalReplayEngine;
  root.FXAI_REPLAY_VERSION = '1.0.0';
})(typeof globalThis !== 'undefined' ? globalThis : window);
