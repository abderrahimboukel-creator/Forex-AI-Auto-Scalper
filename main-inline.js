
const PAIRS_CATALOG = [
  // 7 major pairs — أعلى سيولة وانتشاراً في تداول الفوركس بالتجزئة
  { symbol: 'EUR/USD', category: 'MAJOR', digits: 5, pipSize: 0.0001, baseSpreadPips: 0.6, active: true },
  { symbol: 'GBP/USD', category: 'MAJOR', digits: 5, pipSize: 0.0001, baseSpreadPips: 0.8, active: true },
  { symbol: 'USD/JPY', category: 'MAJOR', digits: 3, pipSize: 0.01,   baseSpreadPips: 0.7, active: true },
  { symbol: 'USD/CHF', category: 'MAJOR', digits: 5, pipSize: 0.0001, baseSpreadPips: 0.9, active: true },
  { symbol: 'USD/CAD', category: 'MAJOR', digits: 5, pipSize: 0.0001, baseSpreadPips: 0.9, active: true },
  { symbol: 'AUD/USD', category: 'MAJOR', digits: 5, pipSize: 0.0001, baseSpreadPips: 0.8, active: true },
  { symbol: 'NZD/USD', category: 'MAJOR', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.0, active: true },

  // 13 من أكثر الأزواج التقاطعية تداولاً وسيولةً في سوق التجزئة
  { symbol: 'EUR/GBP', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.0, active: true },
  { symbol: 'EUR/JPY', category: 'CROSS', digits: 3, pipSize: 0.01,   baseSpreadPips: 1.1, active: true },
  { symbol: 'GBP/JPY', category: 'CROSS', digits: 3, pipSize: 0.01,   baseSpreadPips: 1.4, active: true },
  { symbol: 'EUR/AUD', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.4, active: true },
  { symbol: 'EUR/CHF', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.2, active: true },
  { symbol: 'AUD/JPY', category: 'CROSS', digits: 3, pipSize: 0.01,   baseSpreadPips: 1.2, active: true },
  { symbol: 'CAD/JPY', category: 'CROSS', digits: 3, pipSize: 0.01,   baseSpreadPips: 1.2, active: true },
  { symbol: 'CHF/JPY', category: 'CROSS', digits: 3, pipSize: 0.01,   baseSpreadPips: 1.3, active: true },
  { symbol: 'GBP/CHF', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.6, active: true },
  { symbol: 'AUD/NZD', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.3, active: true },
  { symbol: 'GBP/AUD', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.7, active: true },
  { symbol: 'EUR/CAD', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.4, active: true },
  { symbol: 'GBP/CAD', category: 'CROSS', digits: 5, pipSize: 0.0001, baseSpreadPips: 1.6, active: true }
];

/* Settings-only local storage (no historical trades, open positions, or logs persisted) */
const SettingsStorage = {
  saveSettings(settings) {
    try {
      localStorage.setItem('fxai_live_settings_v2', JSON.stringify(settings));
    } catch (e) {}
  },
  loadSettings() {
    try {
      const raw = localStorage.getItem('fxai_live_settings_v2');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
};

const IndicatorEngine = {
  calcEMA(values, period) {
    if (!values || values.length === 0) return [];
    const k = 2 / (period + 1);
    const ema = [values[0]];
    for (let i = 1; i < values.length; i++) {
      ema.push(values[i] * k + ema[i - 1] * (1 - k));
    }
    return ema;
  },

  calcRSI(closes, period = 14) {
    if (closes.length < period + 1) return 50;
    let gains = 0, losses = 0;
    for (let i = closes.length - period; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    if (losses === 0) return 100;
    const rs = (gains / period) / (losses / period);
    return 100 - (100 / (1 + rs));
  },

  calcMACD(closes) {
    if (closes.length < 30) return { macd: 0, signal: 0, hist: 0, prevHist: 0 };
    const ema12 = this.calcEMA(closes, 12);
    const ema26 = this.calcEMA(closes, 26);
    const macdLine = ema12.map((v, i) => v - ema26[i]);
    const signalLine = this.calcEMA(macdLine, 9);
    const idx = closes.length - 1;
    const macd = macdLine[idx];
    const signal = signalLine[idx];
    return { macd, signal, hist: macd - signal, prevHist: macdLine[idx - 1] - signalLine[idx - 1] };
  },

  calcATR(candles, period = 14) {
    if (candles.length < period + 1) return 0;
    let trSum = 0;
    for (let i = candles.length - period; i < candles.length; i++) {
      const c = candles[i];
      const prevClose = candles[i - 1].close;
      const tr = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
      trSum += tr;
    }
    return trSum / period;
  },

  calcADX(candles, period = 14) {
    if (candles.length < period * 2) return 20;
    let plusDM = 0, minusDM = 0, trSum = 0;
    for (let i = candles.length - period; i < candles.length; i++) {
      const curr = candles[i];
      const prev = candles[i - 1];
      const upMove = curr.high - prev.high;
      const downMove = prev.low - curr.low;
      plusDM += (upMove > downMove && upMove > 0) ? upMove : 0;
      minusDM += (downMove > upMove && downMove > 0) ? downMove : 0;
      trSum += Math.max(curr.high - curr.low, Math.abs(curr.high - prev.close), Math.abs(curr.low - prev.close));
    }
    if (trSum === 0) return 15;
    const plusDI = (plusDM / trSum) * 100;
    const minusDI = (minusDM / trSum) * 100;
    const dx = Math.abs(plusDI - minusDI) / Math.max(plusDI + minusDI, 1) * 100;
    return Math.min(99, Math.max(5, dx));
  },

  calcVWAP(candles, lookback = 30) {
    const slice = candles.slice(-lookback);
    let cumPV = 0, cumVol = 0;
    for (const c of slice) {
      const typical = (c.high + c.low + c.close) / 3;
      const vol = c.volume || 1;
      cumPV += typical * vol;
      cumVol += vol;
    }
    return cumVol > 0 ? cumPV / cumVol : (slice[slice.length - 1]?.close || 0);
  },

  analyzePriceActionAndStructure(candles) {
    if (candles.length < 15) return { pattern: 'NONE', structure: 'RANGING', nearResistance: false, nearSupport: false };
    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2];
    const body = Math.abs(last.close - last.open);
    const range = Math.max(last.high - last.low, 1e-9);
    const upperWick = last.high - Math.max(last.open, last.close);
    const lowerWick = Math.min(last.open, last.close) - last.low;

    let pattern = 'NEUTRAL';
    if (prev.close < prev.open && last.close > last.open && last.close > prev.open && last.open <= prev.close) {
      pattern = 'BULL_ENGULFING';
    } else if (prev.close > prev.open && last.close < last.open && last.close < prev.open && last.open >= prev.close) {
      pattern = 'BEAR_ENGULFING';
    } else if (lowerWick > body * 2.1 && upperWick < body * 0.8) {
      pattern = 'BULL_PINBAR';
    } else if (upperWick > body * 2.1 && lowerWick < body * 0.8) {
      pattern = 'BEAR_PINBAR';
    } else if (body / range > 0.72) {
      pattern = last.close > last.open ? 'BULL_MARUBOZU' : 'BEAR_MARUBOZU';
    }

    const recent = candles.slice(-15);
    const firstHalf = recent.slice(0, 7);
    const secondHalf = recent.slice(8);
    const hi1 = Math.max(...firstHalf.map(c => c.high));
    const lo1 = Math.min(...firstHalf.map(c => c.low));
    const hi2 = Math.max(...secondHalf.map(c => c.high));
    const lo2 = Math.min(...secondHalf.map(c => c.low));

    let structure = 'RANGING';
    if (hi2 > hi1 && lo2 > lo1) structure = 'UPTREND_HH_HL';
    else if (hi2 < hi1 && lo2 < lo1) structure = 'DOWNTREND_LH_LL';

    const swingHigh = Math.max(...candles.slice(-30).map(c => c.high));
    const swingLow = Math.min(...candles.slice(-30).map(c => c.low));
    const totalSpan = Math.max(swingHigh - swingLow, 1e-9);
    const nearResistance = (swingHigh - last.close) / totalSpan < 0.08;
    const nearSupport = (last.close - swingLow) / totalSpan < 0.08;

    return { pattern, structure, nearResistance, nearSupport };
  },

  computeFullSnapshot(candles) {
    const closes = candles.map(c => c.close);
    const ema9Arr = this.calcEMA(closes, 9);
    const ema21Arr = this.calcEMA(closes, 21);
    const ema50Arr = this.calcEMA(closes, 50);
    const idx = closes.length - 1;

    const ema9 = ema9Arr[idx];
    const ema21 = ema21Arr[idx];
    const ema50 = ema50Arr[idx];
    const rsi14 = this.calcRSI(closes, 14);
    const rsi7 = this.calcRSI(closes, 7);
    const macd = this.calcMACD(closes);
    const atr = this.calcATR(candles, 14);
    const adx = this.calcADX(candles, 14);
    const vwap = this.calcVWAP(candles, 30);
    const pa = this.analyzePriceActionAndStructure(candles);
    const momentum = closes.length >= 6 ? ((closes[idx] - closes[idx - 5]) / closes[idx - 5]) * 100 : 0;

    let trend = 'SIDEWAYS';
    if (ema9 > ema21 && ema21 > ema50) trend = 'BULLISH';
    else if (ema9 < ema21 && ema21 < ema50) trend = 'BEARISH';
    else if (ema9 > ema21) trend = 'WEAK_BULL';
    else if (ema9 < ema21) trend = 'WEAK_BEAR';

    return {
      price: closes[idx],
      ema9, ema21, ema50,
      ema9Arr, ema21Arr, ema50Arr,
      rsi14, rsi7,
      macd, atr, adx, vwap,
      momentum, trend, ...pa
    };
  }
};

/* Live Forex Market Data Engine (Zero simulation, zero synthetic ticks) */
const MarketDataEngine = {
  feedStatus: 'OFFLINE (IDLE)',
  lastTickTimestamp: null,
  marketState: {},
  liveSocket: null,
  liveSymbols: [],
  liveLastPriceAt: {},
  liveLastMoveAt: {},
  pairCheckErrors: {},
  isConnecting: false,
  allPairsScanComplete: false,

  initEmptyState() {
    this.marketState = {};
    this.pairCheckErrors = {};
    this.allPairsScanComplete = false;
    for (const pair of PAIRS_CATALOG) {
      this.marketState[pair.symbol] = {
        ...pair,
        bid: null,
        ask: null,
        spreadPips: pair.baseSpreadPips,
        hasLiveTick: false,
        hasPriceMoved: false,
        candles: { M1: [], M5: [], M15: [], H1: [] }
      };
    }
  },

  aggregateCandles(m1List, factor) {
    const res = [];
    for (let i = 0; i < m1List.length; i += factor) {
      const chunk = m1List.slice(i, i + factor);
      if (chunk.length === 0) continue;
      res.push({
        time: chunk[0].time,
        open: chunk[0].open,
        high: Math.max(...chunk.map(c => c.high)),
        low: Math.min(...chunk.map(c => c.low)),
        close: chunk[chunk.length - 1].close,
        volume: chunk.reduce((s, c) => s + (c.volume || 0), 0)
      });
    }
    return res;
  },

  async connectAndScanPairs(apiKey, pairs) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('أدخل Twelve Data API Key في تبويب الإعدادات أولاً');
    }
    if (!pairs || pairs.length === 0) {
      throw new Error('فعّل زوج عملات واحداً على الأقل في الإعدادات');
    }

    this.disconnectLive();
    this.pairCheckErrors = {};
    this.allPairsScanComplete = false;
    this.isConnecting = true;
    this.feedStatus = 'CONNECTING';
    UI.updateHeaderStatus();

    const cleanKey = apiKey.trim();
    const loadedSymbols = [];
    const failedPairs = [];

    // Step A: Fetch historical candles for ALL active pairs first without early exit
    for (const pair of pairs) {
      try {
        const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(pair.symbol)}&interval=1min&outputsize=120&apikey=${encodeURIComponent(cleanKey)}`;
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = await response.json();
        if (data.status === 'error' || !Array.isArray(data.values) || data.values.length < 55) {
          throw new Error(data.message || 'بيانات غير كافية');
        }
        const candles = data.values
          .slice()
          .reverse()
          .map(v => ({
            time: new Date(v.datetime).getTime(),
            open: +v.open,
            high: +v.high,
            low: +v.low,
            close: +v.close,
            volume: +(v.volume || 0)
          }))
          .filter(c => Number.isFinite(c.time) && [c.open, c.high, c.low, c.close].every(Number.isFinite));

        if (candles.length < 55) {
          throw new Error('شموع غير صالحة');
        }

        const state = this.marketState[pair.symbol];
        state.candles.M1 = candles.slice(-240);
        state.candles.M5 = this.aggregateCandles(state.candles.M1, 5);
        state.candles.M15 = this.aggregateCandles(state.candles.M1, 15);
        state.candles.H1 = this.aggregateCandles(state.candles.M1, 60);
        state.bid = candles[candles.length - 1].close;
        state.ask = state.bid + pair.baseSpreadPips * pair.pipSize;
        state.spreadPips = pair.baseSpreadPips;
        state.hasLiveTick = false;
        state.hasPriceMoved = false;
        loadedSymbols.push(pair.symbol);
      } catch (err) {
        this.pairCheckErrors[pair.symbol] = err.message || 'فشل الفحص';
        failedPairs.push({ symbol: pair.symbol, error: err.message || 'فشل الفحص' });
      }
    }

    if (loadedSymbols.length === 0) {
      this.isConnecting = false;
      this.allPairsScanComplete = true;
      throw new Error(`تم فحص جميع الأزواج (${pairs.length}) ولم تنجح أي قراءة: ${failedPairs.map(f => `${f.symbol} (${f.error})`).join('، ')}`);
    }

    // Step B: Subscribe to WebSocket for ALL loaded pairs and wait until full check completes
    this.liveSymbols = loadedSymbols;
    const ws = new WebSocket(`wss://ws.twelvedata.com/v1/quotes/price?apikey=${encodeURIComponent(cleanKey)}`);
    this.liveSocket = ws;

    return await new Promise((resolve) => {
      let settled = false;

      const finishFullScan = () => {
        if (settled) return;
        settled = true;
        this.isConnecting = false;
        this.allPairsScanComplete = true;
        clearTimeout(scanWindowTimer);
        const liveCount = this.getLiveTickedSymbolsCount(15000);
        const movingCount = this.getMovingSymbolsCount(15000);
        resolve({
          totalChecked: pairs.length,
          loadedSymbols,
          failedPairs,
          liveCount,
          movingCount,
          pairCheckErrors: { ...this.pairCheckErrors }
        });
      };

      // Wait a full window across all pairs so every pair gets checked before concluding
      const scanWindowTimer = setTimeout(() => {
        finishFullScan();
      }, 6500);

      ws.onopen = () => {
        ws.send(JSON.stringify({ action: 'subscribe', params: { symbols: this.liveSymbols.join(',') } }));
      };

      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.event === 'price' && m.symbol && Number.isFinite(+m.price)) {
          this.applyLivePrice(m.symbol, +m.price, m.timestamp);
          // Only finish early if EVERY loaded pair has received a live tick
          if (!settled && this.getLiveTickedSymbolsCount(15000) >= this.liveSymbols.length) {
            finishFullScan();
          }
        } else if (m.event === 'subscribe-status') {
          (m.fails || []).forEach(item => {
            const symbol = item.symbol || 'UNKNOWN';
            this.pairCheckErrors[symbol] = item.message || item.code || 'فشل الاشتراك في البث';
          });
        } else if (m.status === 'error' || m.event === 'error') {
          const symbol = m.symbol || 'WEBSOCKET';
          this.pairCheckErrors[symbol] = m.message || 'خطأ في اتصال البث';
        }
      };

      ws.onerror = () => {
        this.pairCheckErrors.WEBSOCKET = 'تعذر إنشاء اتصال WebSocket أو حدث خطأ في الشبكة';
        finishFullScan();
      };

      ws.onclose = () => {
        finishFullScan();
        if (App.isRunning) {
          this.feedStatus = 'FEED DISCONNECTED';
          App.handleMarketClosedAfterScan('انقطع اتصال مزود الأسعار الحية. هذا لا يثبت أن سوق الفوركس مغلق؛ تحقق من الاتصال ومفتاح API واشتراك Twelve Data.');
        }
      };
    });
  },

  applyLivePrice(symbol, price, timestamp) {
    const state = this.marketState[symbol];
    const pair = PAIRS_CATALOG.find(p => p.symbol === symbol);
    if (!state || !pair || !Number.isFinite(price) || price <= 0) return;

    const now = Date.now();
    const prevBid = state.bid;
    const priceChanged = prevBid !== null && Math.abs(price - prevBid) > 0;

    state.bid = price;
    state.ask = price + pair.baseSpreadPips * pair.pipSize;
    state.spreadPips = pair.baseSpreadPips;
    state.hasLiveTick = true;
    if (priceChanged) {
      state.hasPriceMoved = true;
      this.liveLastMoveAt[symbol] = now;
    }
    delete this.pairCheckErrors[symbol];
    this.lastTickTimestamp = now;
    this.liveLastPriceAt[symbol] = now;
    this.feedStatus = 'LIVE DATA';

    const t = Number(timestamp) > 1e12 ? Number(timestamp) : now;
    const minute = Math.floor(t / 60000) * 60000;
    const bars = state.candles.M1;
    let b = bars[bars.length - 1];
    if (!b || b.time < minute) {
      b = { time: minute, open: price, high: price, low: price, close: price, volume: 0 };
      bars.push(b);
      if (bars.length > 240) bars.shift();
    } else {
      b.close = price;
      b.high = Math.max(b.high, price);
      b.low = Math.min(b.low, price);
    }
    state.candles.M5 = this.aggregateCandles(bars, 5);
    state.candles.M15 = this.aggregateCandles(bars, 15);
    state.candles.H1 = this.aggregateCandles(bars, 60);
  },

  getLiveTickedSymbolsCount(maxAgeMs = 15000) {
    if (!this.liveSymbols.length) return 0;
    const now = Date.now();
    return this.liveSymbols.filter(sym => now - (this.liveLastPriceAt[sym] || 0) <= maxAgeMs).length;
  },

  getMovingSymbolsCount(maxAgeMs = 20000) {
    if (!this.liveSymbols.length) return 0;
    const now = Date.now();
    return this.liveSymbols.filter(sym => now - (this.liveLastMoveAt[sym] || 0) <= maxAgeMs).length;
  },

  areActivePairsReceivingLiveTicks(maxAgeMs = 15000) {
    // A fresh provider tick confirms feed activity. Price movement is NOT a
    // reliable market-open test: a valid tick may repeat the previous price.
    if (!this.allPairsScanComplete) return false;
    return this.getLiveTickedSymbolsCount(maxAgeMs) > 0;
  },

  disconnectLive() {
    this.isConnecting = false;
    this.allPairsScanComplete = false;
    if (this.liveSocket) {
      const oldSocket = this.liveSocket;
      // Detach handlers before intentional close so an old socket cannot
      // incorrectly stop a newly-started scan/engine.
      oldSocket.onclose = null;
      oldSocket.onerror = null;
      oldSocket.onmessage = null;
      oldSocket.onopen = null;
      try { oldSocket.close(); } catch {}
      this.liveSocket = null;
    }
    this.liveSymbols = [];
    this.liveLastPriceAt = {};
    this.liveLastMoveAt = {};
  }
};

const StrategyEngine = {
  evaluatePair(symbol, settings) {
    const state = MarketDataEngine.marketState[symbol];
    if (!state || state.bid === null || !state.candles.M1.length) return null;

    const m1 = IndicatorEngine.computeFullSnapshot(state.candles.M1);
    const m5 = IndicatorEngine.computeFullSnapshot(state.candles.M5);
    const m15 = IndicatorEngine.computeFullSnapshot(state.candles.M15);
    const h1 = IndicatorEngine.computeFullSnapshot(state.candles.H1);

    if (state.spreadPips > settings.maxSpread) {
      return {
        symbol, category: state.category, bid: state.bid, ask: state.ask, spreadPips: state.spreadPips,
        digits: state.digits, pipSize: state.pipSize, m1, m5, m15, h1,
        signal: 'NONE', direction: 'NONE', score: 0,
        rejectedReason: `Spread مرتفع (${state.spreadPips} > ${settings.maxSpread})`
      };
    }

    const atrPips = m1.atr / state.pipSize;
    if (atrPips < 0.8) {
      return {
        symbol, category: state.category, bid: state.bid, ask: state.ask, spreadPips: state.spreadPips,
        digits: state.digits, pipSize: state.pipSize, m1, m5, m15, h1,
        signal: 'NONE', direction: 'NONE', score: 0,
        rejectedReason: 'تقلب منخفض جداً (Low ATR)'
      };
    }

    if (settings.volatilityFilter && atrPips > 35) {
      return {
        symbol, category: state.category, bid: state.bid, ask: state.ask, spreadPips: state.spreadPips,
        digits: state.digits, pipSize: state.pipSize, m1, m5, m15, h1,
        signal: 'NONE', direction: 'NONE', score: 0,
        rejectedReason: 'تقلبات شاذة خطرة (Volatility Spike)'
      };
    }

    const buyEval = this.scoreDirection('BUY', state, m1, m5, m15, h1, settings);
    const sellEval = this.scoreDirection('SELL', state, m1, m5, m15, h1, settings);
    const best = buyEval.total >= sellEval.total ? buyEval : sellEval;

    return {
      symbol, category: state.category, bid: state.bid, ask: state.ask, spreadPips: state.spreadPips,
      digits: state.digits, pipSize: state.pipSize, m1, m5, m15, h1,
      signal: best.total >= 60 ? best.direction : 'NEUTRAL',
      direction: best.direction,
      score: Math.round(best.total),
      breakdown: best.breakdown,
      reasons: best.reasons,
      rejectedReason: best.total < settings.minScore ? `Score (${Math.round(best.total)}) أقل من الحد (${settings.minScore})` : null
    };
  },

  scoreDirection(dir, state, m1, m5, m15, h1, settings) {
    const isBuy = dir === 'BUY';
    const breakdown = { ema: 0, rsi: 0, macd: 0, priceAction: 0, structure: 0, adx: 0, atr: 0, mtf: 0, spread: 0 };
    const reasons = [];

    if (isBuy) {
      if (m1.ema9 > m1.ema21 && m1.ema21 > m1.ema50 && m1.price > m1.ema9) { breakdown.ema = 15; reasons.push('EMA 9>21>50 صاعد'); }
      else if (m1.ema9 > m1.ema21 && m1.price > m1.ema21) { breakdown.ema = 10; reasons.push('EMA 9>21 إيجابي'); }
      else if (m1.price > m1.ema9) { breakdown.ema = 5; }
    } else {
      if (m1.ema9 < m1.ema21 && m1.ema21 < m1.ema50 && m1.price < m1.ema9) { breakdown.ema = 15; reasons.push('EMA 9<21<50 هابط'); }
      else if (m1.ema9 < m1.ema21 && m1.price < m1.ema21) { breakdown.ema = 10; reasons.push('EMA 9<21 سلبي'); }
      else if (m1.price < m1.ema9) { breakdown.ema = 5; }
    }

    if (isBuy) {
      if (m1.rsi14 >= 48 && m1.rsi14 <= 68 && m1.rsi7 > m1.rsi14) { breakdown.rsi = 10; reasons.push(`RSI (${m1.rsi14.toFixed(1)})`); }
      else if (m1.rsi14 >= 40 && m1.rsi14 < 72) { breakdown.rsi = 6; }
    } else {
      if (m1.rsi14 <= 52 && m1.rsi14 >= 32 && m1.rsi7 < m1.rsi14) { breakdown.rsi = 10; reasons.push(`RSI (${m1.rsi14.toFixed(1)})`); }
      else if (m1.rsi14 <= 60 && m1.rsi14 > 28) { breakdown.rsi = 6; }
    }

    if (isBuy) {
      if (m1.macd.hist > 0 && m1.macd.hist > m1.macd.prevHist) { breakdown.macd = 10; reasons.push('MACD صاعد'); }
      else if (m1.macd.macd > m1.macd.signal) { breakdown.macd = 6; }
    } else {
      if (m1.macd.hist < 0 && m1.macd.hist < m1.macd.prevHist) { breakdown.macd = 10; reasons.push('MACD هابط'); }
      else if (m1.macd.macd < m1.macd.signal) { breakdown.macd = 6; }
    }

    if (isBuy) {
      if (['BULL_ENGULFING', 'BULL_PINBAR', 'BULL_MARUBOZU'].includes(m1.pattern)) { breakdown.priceAction += 10; reasons.push(m1.pattern); }
      else if (m1.momentum > 0) { breakdown.priceAction += 5; }
      if (m1.price > m1.vwap) breakdown.priceAction += 5;
    } else {
      if (['BEAR_ENGULFING', 'BEAR_PINBAR', 'BEAR_MARUBOZU'].includes(m1.pattern)) { breakdown.priceAction += 10; reasons.push(m1.pattern); }
      else if (m1.momentum < 0) { breakdown.priceAction += 5; }
      if (m1.price < m1.vwap) breakdown.priceAction += 5;
    }

    if (isBuy) {
      if (m1.structure === 'UPTREND_HH_HL') { breakdown.structure += 9; reasons.push('HH/HL صاعد'); }
      else if (m1.structure === 'RANGING') { breakdown.structure += 4; }
      if (!m1.nearResistance) breakdown.structure += 6;
    } else {
      if (m1.structure === 'DOWNTREND_LH_LL') { breakdown.structure += 9; reasons.push('LH/LL هابط'); }
      else if (m1.structure === 'RANGING') { breakdown.structure += 4; }
      if (!m1.nearSupport) breakdown.structure += 6;
    }

    if (m1.adx >= 25) { breakdown.adx = 10; reasons.push(`ADX ${m1.adx.toFixed(1)}`); }
    else if (m1.adx >= 18) { breakdown.adx = 6; }
    else { breakdown.adx = 2; }

    const atrPips = m1.atr / state.pipSize;
    if (atrPips >= 1.5 && atrPips <= 18) breakdown.atr = 10;
    else if (atrPips >= 0.8) breakdown.atr = 6;

    const bullM5 = m5.ema9 > m5.ema21;
    const bullM15 = m15.ema9 > m15.ema21;
    const bullH1 = h1.ema9 > h1.ema21;
    if (isBuy) {
      if (bullM5 && bullM15) { breakdown.mtf = 8; reasons.push('توافق M5/M15'); }
      else if (bullM5 || bullM15) { breakdown.mtf = 4; }
      if (bullH1) breakdown.mtf += 2;
    } else {
      if (!bullM5 && !bullM15) { breakdown.mtf = 8; reasons.push('توافق M5/M15'); }
      else if (!bullM5 || !bullM15) { breakdown.mtf = 4; }
      if (!bullH1) breakdown.mtf += 2;
    }

    const spreadRatio = state.spreadPips / Math.max(settings.maxSpread, 0.5);
    if (spreadRatio <= 0.45) breakdown.spread = 5;
    else if (spreadRatio <= 0.75) breakdown.spread = 3;
    else breakdown.spread = 1;

    const total = Object.values(breakdown).reduce((a, b) => a + b, 0);
    return { direction: dir, total, breakdown, reasons };
  }
};

const RiskManagementEngine = {
  getPipValuePerStandardLot(symbol, currentPrice) {
    if (symbol === 'XAU/USD') return 10.0;
    if (symbol.endsWith('/USD')) return 10.0;
    if (symbol.startsWith('USD/')) return 10.0 / Math.max(currentPrice, 0.1);
    if (symbol.endsWith('/JPY')) return 1000.0 / Math.max(currentPrice, 10);
    return 9.2;
  },

  validateAndSizeTrade(candidate, account, openPositions, settings, engineState) {
    if (!MarketDataEngine.allPairsScanComplete) {
      return { allowed: false, reason: 'بانتظار اكتمال فحص جميع الأزواج أولاً.' };
    }
    const symState = MarketDataEngine.marketState[candidate.symbol];
    if (!symState || !symState.hasLiveTick || !symState.hasPriceMoved) {
      return { allowed: false, reason: 'السعر متجمد أو لا توجد حركة حية نشطة.' };
    }
    if (engineState.safetyLock) {
      return { allowed: false, reason: 'قفل الأمان (SAFETY LOCK) مفعل.' };
    }
    if (settings.newsBlackout) {
      return { allowed: false, reason: 'وضع حظر الأخبار مفعل.' };
    }
    const now = Date.now();
    if (now - engineState.lastTradeOpenedAt < settings.cooldown * 1000) {
      const rem = Math.ceil((settings.cooldown * 1000 - (now - engineState.lastTradeOpenedAt)) / 1000);
      return { allowed: false, reason: `فترة التهدئة (${rem}s)` };
    }
    if (openPositions.length >= settings.maxOpenTrades) {
      return { allowed: false, reason: `الحد الأقصى للصفقات المفتوحة (${settings.maxOpenTrades})` };
    }
    if (openPositions.some(p => p.symbol === candidate.symbol)) {
      return { allowed: false, reason: `توجد صفقة مفتوحة على ${candidate.symbol}` };
    }
    const [baseCcy, quoteCcy] = candidate.symbol.split('/');
    if (openPositions.filter(p => p.symbol.includes(baseCcy)).length >= 2 || openPositions.filter(p => p.symbol.includes(quoteCcy)).length >= 2) {
      return { allowed: false, reason: `تجاوز حد التعرض للعملة (${baseCcy}/${quoteCcy})` };
    }
    if (engineState.todayTradesCount >= settings.maxTradesPerDay) {
      return { allowed: false, reason: `الحد اليومي للصفقات (${settings.maxTradesPerDay})` };
    }
    if (engineState.consecutiveLosses >= settings.maxConsecutiveLosses) {
      return { allowed: false, reason: `توقف وقائي بعد ${engineState.consecutiveLosses} خسائر متتالية` };
    }

    const atr = candidate.m1.atr;
    const slDist = Math.max(atr * settings.slAtrMult, candidate.pipSize * 4);
    const tpDist = Math.max(atr * settings.tpAtrMult, candidate.pipSize * 6);
    const slPips = slDist / candidate.pipSize;
    const tpPips = tpDist / candidate.pipSize;

    const pipValPerLot = this.getPipValuePerStandardLot(candidate.symbol, candidate.bid);
    const totalCostPerLot = candidate.spreadPips * pipValPerLot + settings.commissionPerLot;
    const grossTargetPerLot = tpPips * pipValPerLot;

    if (totalCostPerLot > grossTargetPerLot * 0.32) {
      return { allowed: false, reason: 'تكلفة السبريد والعمولة مرتفعة مقارنة بالهدف' };
    }

    const riskAmountUSD = account.equity * (settings.riskPerTrade / 100);
    const rawLot = riskAmountUSD / (slPips * pipValPerLot);
    const lot = Math.max(0.01, Math.min(10.0, Math.floor(rawLot * 100) / 100));
    const requiredMargin = (lot * 100000) / 100;

    if (requiredMargin > account.freeMargin * 0.85) {
      return { allowed: false, reason: 'الهامش المتاح غير كافٍ' };
    }

    return {
      allowed: true,
      lot, slDist, tpDist, slPips, tpPips, pipValPerLot, requiredMargin,
      commission: +(lot * settings.commissionPerLot).toFixed(2)
    };
  }
};

const PositionManager = {
  openPosition(candidate, sizing) {
    const isBuy = candidate.direction === 'BUY';
    const entryPrice = isBuy ? candidate.ask : candidate.bid;
    const sl = isBuy ? entryPrice - sizing.slDist : entryPrice + sizing.slDist;
    const tp = isBuy ? entryPrice + sizing.tpDist : entryPrice - sizing.tpDist;

    return {
      id: 'LIVE-' + Date.now().toString().slice(-6) + '-' + Math.floor(Math.random() * 90 + 10),
      symbol: candidate.symbol,
      direction: candidate.direction,
      lot: sizing.lot,
      entryPrice: +entryPrice.toFixed(candidate.digits),
      currentPrice: +entryPrice.toFixed(candidate.digits),
      sl: +sl.toFixed(candidate.digits),
      tp: +tp.toFixed(candidate.digits),
      digits: candidate.digits,
      pipSize: candidate.pipSize,
      pipValPerLot: sizing.pipValPerLot,
      commission: sizing.commission,
      margin: sizing.requiredMargin,
      score: candidate.score,
      reasons: candidate.reasons.join(' | ') || 'توافق فني حي',
      openedAt: Date.now(),
      breakEvenApplied: false,
      trailingActive: false,
      floatingPnL: -sizing.commission
    };
  },

  updateOpenPositions(openPositions, settings, onCloseCallback, logCallback) {
    const now = Date.now();
    const toClose = [];

    for (const pos of openPositions) {
      const mState = MarketDataEngine.marketState[pos.symbol];
      if (!mState || mState.bid === null) continue;

      const isBuy = pos.direction === 'BUY';
      const exitQuote = isBuy ? mState.bid : mState.ask;
      pos.currentPrice = +exitQuote.toFixed(pos.digits);

      const priceDiff = isBuy ? (exitQuote - pos.entryPrice) : (pos.entryPrice - exitQuote);
      const pipsGained = priceDiff / pos.pipSize;
      const grossPnL = pipsGained * pos.pipValPerLot * pos.lot;
      pos.floatingPnL = +(grossPnL - pos.commission).toFixed(2);

      const totalTpDist = Math.abs(pos.tp - pos.entryPrice);
      const currentProgress = isBuy ? (exitQuote - pos.entryPrice) : (pos.entryPrice - exitQuote);

      if (settings.breakEvenEnabled && !pos.breakEvenApplied && currentProgress >= totalTpDist * 0.5) {
        const buffer = pos.pipSize * 1.0;
        const newSL = isBuy ? pos.entryPrice + buffer : pos.entryPrice - buffer;
        if ((isBuy && newSL > pos.sl) || (!isBuy && newSL < pos.sl)) {
          pos.sl = +newSL.toFixed(pos.digits);
          pos.breakEvenApplied = true;
          logCallback('MANAGE', pos.symbol, `تفعيل Break-Even عند ${pos.sl}`);
        }
      }

      if (settings.trailingEnabled && currentProgress >= totalTpDist * 0.65) {
        const trailDist = totalTpDist * 0.45;
        const proposedSL = isBuy ? (exitQuote - trailDist) : (exitQuote + trailDist);
        if ((isBuy && proposedSL > pos.sl) || (!isBuy && proposedSL < pos.sl)) {
          pos.sl = +proposedSL.toFixed(pos.digits);
          pos.trailingActive = true;
          logCallback('MANAGE', pos.symbol, `تحديث Trailing Stop إلى ${pos.sl}`);
        }
      }

      if ((isBuy && exitQuote >= pos.tp) || (!isBuy && exitQuote <= pos.tp)) {
        toClose.push({ pos, exitPrice: pos.tp, reason: 'Take Profit Hit 🎯' });
        continue;
      }
      if ((isBuy && exitQuote <= pos.sl) || (!isBuy && exitQuote >= pos.sl)) {
        const slReason = pos.trailingActive ? 'Trailing Stop Hit 🛡️' : (pos.breakEvenApplied ? 'Break-Even Stop Hit 🔒' : 'Stop Loss Hit 🛑');
        toClose.push({ pos, exitPrice: pos.sl, reason: slReason });
        continue;
      }
      const durationSec = (now - pos.openedAt) / 1000;
      if (durationSec >= settings.maxDuration) {
        toClose.push({ pos, exitPrice: exitQuote, reason: `تجاوز أقصى مدة (${settings.maxDuration}s)` });
        continue;
      }
      if (durationSec > 20 && mState.candles.M1.length >= 50) {
        const snap = IndicatorEngine.computeFullSnapshot(mState.candles.M1);
        const strongReversal = isBuy
          ? (snap.ema9 < snap.ema21 && snap.macd.hist < 0 && snap.rsi14 < 42)
          : (snap.ema9 > snap.ema21 && snap.macd.hist > 0 && snap.rsi14 > 58);
        if (strongReversal) {
          toClose.push({ pos, exitPrice: exitQuote, reason: 'انعكاس فني قوي للإشارة' });
        }
      }
    }

    for (const item of toClose) {
      onCloseCallback(item.pos, item.exitPrice, item.reason);
    }
  }
};

/* Central App: Starts IDLE with NO historical trades or simulation; active ONLY after START AUTO TRADING */
const App = {
  loopTimer: null,
  uptimeTimer: null,
  startedAt: null,
  isRunning: false,
  marketClosedNotified: false,

  settings: {
    initialBalance: 10000,
    riskPerTrade: 0.5,
    maxOpenTrades: 3,
    maxTradesPerDay: 30,
    maxDailyLossPct: 3.0,
    maxDailyProfitPct: 6.0,
    maxDrawdownPct: 10.0,
    maxConsecutiveLosses: 4,
    minScore: 72,
    maxSpread: 2.2,
    slAtrMult: 1.6,
    tpAtrMult: 2.4,
    maxDuration: 600,
    cooldown: 10,
    commissionPerLot: 7.0,
    tickSpeed: 1000,
    liveApiKey: '',
    trailingEnabled: true,
    breakEvenEnabled: true,
    volatilityFilter: true,
    newsBlackout: false,
    activePairs: PAIRS_CATALOG.reduce((acc, p) => { acc[p.symbol] = p.active; return acc; }, {})
  },

  account: {
    balance: 10000,
    equity: 10000,
    peakEquity: 10000,
    freeMargin: 10000,
    usedMargin: 0,
    floatingPnL: 0,
    closedPnL: 0,
    dailyPnL: 0,
    maxDrawdownPct: 0,
    equityHistory: []
  },

  engineState: {
    safetyLock: false,
    safetyReason: '',
    marketClosedMessage: '',
    todayTradesCount: 0,
    consecutiveLosses: 0,
    lastTradeOpenedAt: 0
  },

  openPositions: [],
  tradeHistory: [],
  scannerResults: [],
  logs: [],

  init() {
    const savedSettings = SettingsStorage.loadSettings();
    if (savedSettings) {
      this.settings = { ...this.settings, ...savedSettings };
      const savedPairs = savedSettings.activePairs || {};
      this.settings.activePairs = Object.fromEntries(
        PAIRS_CATALOG.map(pair => [pair.symbol,
          Object.prototype.hasOwnProperty.call(savedPairs, pair.symbol)
            ? !!savedPairs[pair.symbol]
            : true
        ])
      );
      // Remove obsolete symbols (metals/exotics/extra crosses) from persisted settings.
      SettingsStorage.saveSettings(this.settings);
    }
    this.resetSessionState(false);
    MarketDataEngine.initEmptyState();
    UI.initControls();
    UI.refreshAll();
    this.log('SYSTEM', 'SYSTEM', 'الوضع الخامل (IDLE): لا يوجد تداول تاريخي أو محاكاة. اضغط START AUTO TRADING لبدء الفحص الحي.');
    UI.renderDashboardMiniLog();
    UI.renderLogs();
  },

  resetSessionState(keepLogEntry = true) {
    const bal = this.settings.initialBalance;
    this.openPositions = [];
    this.tradeHistory = [];
    this.scannerResults = [];
    this.logs = [];
    this.marketClosedNotified = false;
    this.account = {
      balance: bal,
      equity: bal,
      peakEquity: bal,
      freeMargin: bal,
      usedMargin: 0,
      floatingPnL: 0,
      closedPnL: 0,
      dailyPnL: 0,
      maxDrawdownPct: 0,
      equityHistory: [{ time: Date.now(), equity: bal }]
    };
    this.engineState = {
      safetyLock: false,
      safetyReason: '',
      marketClosedMessage: '',
      todayTradesCount: 0,
      consecutiveLosses: 0,
      lastTradeOpenedAt: 0
    };
    if (keepLogEntry) {
      this.log('SYSTEM', 'SESSION', `تمت تهيئة جلسة جديدة برصيد $${bal.toFixed(2)}.`);
    }
  },

  startMonitorLoop() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.loopTimer = setInterval(() => {
      if (this.isRunning && MarketDataEngine.allPairsScanComplete) {
        this.activeEngineStep();
      }
    }, this.settings.tickSpeed);

    if (this.uptimeTimer) clearInterval(this.uptimeTimer);
    this.uptimeTimer = setInterval(() => {
      UI.updateUptime();
    }, 1000);
  },

  stopMonitorLoop() {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.uptimeTimer) {
      clearInterval(this.uptimeTimer);
      this.uptimeTimer = null;
    }
    UI.updateUptime();
  },

  toggleAutoTrading() {
    if (this.isRunning) {
      this.stopAutoTrading('تم إيقاف التداول الآلي بواسطة المستخدم.');
    } else {
      this.startAutoTrading();
    }
  },

  async startAutoTrading() {
    if (this.engineState.safetyLock) {
      UI.toast('قفل الأمان (Safety Lock) مفعل. أعد ضبطه أولاً.', 'error');
      return;
    }
    const activePairs = PAIRS_CATALOG.filter(p => this.settings.activePairs[p.symbol]);
    if (!activePairs.length) {
      UI.toast('فعّل زوج عملات واحداً على الأقل في الإعدادات.', 'warn');
      return;
    }
    if (!this.settings.liveApiKey || !this.settings.liveApiKey.trim()) {
      UI.switchTab('settings');
      UI.toast('أدخل Twelve Data API Key في الإعدادات لجلب أسعار الفوركس الحية.', 'warn');
      return;
    }

    this.stopMonitorLoop();
    this.isRunning = true;
    this.startedAt = Date.now();
    this.engineState.marketClosedMessage = '';
    this.marketClosedNotified = false;
    UI.setPipelineStage('SCANNING ALL PAIRS', 'step-scan');
    UI.updateHeaderStatus();
    this.log('SYSTEM', 'AUTO-ENGINE', `🟢 تم تفعيل التداول الآلي — جاري فحص جميع الأزواج المفعلة (${activePairs.length}) قبل اتخاذ أي قرار...`);

    try {
      const scanSummary = await MarketDataEngine.connectAndScanPairs(this.settings.liveApiKey, activePairs);
      this.runScannerAnalysis();
      UI.refreshAll();

      // Keep the trading engine fail-safe, but do not infer market closure
      // merely because prices did not change during the short scan window.
      if (scanSummary.liveCount === 0 || !MarketDataEngine.areActivePairsReceivingLiveTicks(15000)) {
        const detail = Object.entries(scanSummary.pairCheckErrors || {}).map(([k,v]) => `${k}: ${v}`).join(' | ');
        this.handleMarketClosedAfterScan(
          `لم تصل أي تحديثات أسعار حية من Twelve Data خلال الفحص. هذا لا يعني بالضرورة أن السوق مغلق. ${detail}`
        );
        return;
      }

      this.engineState.marketClosedMessage = '';
      this.log(
        'SYSTEM', 'ALL-PAIRS-CHECK',
        `✅ اتصال الأسعار الحية يعمل: تم استقبال تحديثات من ${scanSummary.liveCount} زوجاً من أصل ${activePairs.length}.`
      );
      this.startMonitorLoop();
      this.activeEngineStep();
    } catch (err) {
      this.runScannerAnalysis();
      UI.refreshAll();
      this.handleMarketClosedAfterScan(`تعذر تأكيد بث الأسعار الحية: ${err.message}. قد يكون السبب في الاتصال أو مفتاح API أو صلاحيات الاشتراك، وليس بالضرورة إغلاق السوق.`);
    }
  },

  handleMarketClosedAfterScan(msg) {
    this.isRunning = false;
    this.stopMonitorLoop();
    MarketDataEngine.disconnectLive();
    MarketDataEngine.feedStatus = 'FEED UNAVAILABLE';
    this.engineState.marketClosedMessage = msg;
    UI.setPipelineStage('FEED UNAVAILABLE', 'step-scan');
    UI.updateHeaderStatus();
    UI.refreshAll();

    if (!this.marketClosedNotified) {
      this.marketClosedNotified = true;
      this.log('RISK', 'MARKET-STATUS', `🔕 ${msg}`);
      UI.toast(msg, 'warn');
      UI.openModal(
        'تعذر تأكيد وصول الأسعار الحية',
        `<div class="space-y-2">
          <p class="text-amber-300 font-bold">${msg}</p>
          <p class="text-slate-300 text-xs leading-relaxed">تم إيقاف التداول الآلي احتياطياً لعدم توفر تحديثات أسعار مؤكدة. غياب حركة السعر أو انقطاع البث لا يثبت وحده أن سوق الفوركس مغلق. تحقق من اتصال الإنترنت ومفتاح Twelve Data وحدود خطة الاشتراك والأزواج المسموح ببثها.</p>
        </div>`
      );
    }
  },

  async checkMarketStatusNow() {
    if (!this.settings.liveApiKey || !this.settings.liveApiKey.trim()) {
      UI.toast('أدخل Twelve Data API Key في الإعدادات أولاً.', 'warn');
      return;
    }
    const activePairs = PAIRS_CATALOG.filter(p => this.settings.activePairs[p.symbol]);
    try {
      const scanSummary = await MarketDataEngine.connectAndScanPairs(this.settings.liveApiKey, activePairs);
      this.runScannerAnalysis();
      if (scanSummary.liveCount > 0 && MarketDataEngine.areActivePairsReceivingLiveTicks(15000)) {
        this.engineState.marketClosedMessage = '';
        const notifyMsg = `اتصال الأسعار الحية يعمل: استُقبلت تحديثات من ${scanSummary.liveCount} زوجاً. عدم تغير السعر لا يعني أن السوق مغلق.`;
        UI.toast(notifyMsg, 'success');
        this.log('SYSTEM', 'MARKET-STATUS', `✅ ${notifyMsg}`);
      } else {
        const detail = Object.entries(scanSummary.pairCheckErrors || {}).map(([k,v]) => `${k}: ${v}`).join(' | ');
        this.handleMarketClosedAfterScan(`لم تصل تحديثات أسعار حية من Twelve Data خلال الفحص. لا يمكن الجزم بأن السوق مغلق. ${detail}`);
      }
    } catch (err) {
      this.handleMarketClosedAfterScan(`تعذر فحص بث الأسعار الحية: ${err.message}. تحقق من مفتاح API والاتصال وحدود الاشتراك؛ لا يمكن اعتبار ذلك دليلاً قاطعاً على إغلاق السوق.`);
    }
    UI.refreshAll();
  },

  stopAutoTrading(reason = 'تم إيقاف التداول الآلي.') {
    this.isRunning = false;
    this.startedAt = null;
    this.stopMonitorLoop();
    MarketDataEngine.disconnectLive();
    MarketDataEngine.feedStatus = 'STOPPED';
    UI.setPipelineStage('STOPPED', null);
    this.log('SYSTEM', 'AUTO-ENGINE', `🔴 ${reason}`);
    UI.toast(reason, 'warn');
    UI.updateHeaderStatus();
    UI.refreshAll();
  },

  panicCloseAll() {
    const count = this.openPositions.length;
    if (count > 0) {
      const copy = [...this.openPositions];
      for (const pos of copy) {
        const mState = MarketDataEngine.marketState[pos.symbol];
        const exitPrice = pos.direction === 'BUY'
          ? (mState?.bid ?? pos.currentPrice)
          : (mState?.ask ?? pos.currentPrice);
        this.closePosition(pos, exitPrice, 'PANIC CLOSE ALL 🚨');
      }
      UI.toast(`تم إغلاق ${count} صفقة فوراً وإيقاف المحرك`, 'error');
    } else {
      UI.toast('لا توجد صفقات مفتوحة. تم إيقاف المحرك.', 'warn');
    }
    this.stopAutoTrading('تم تنفيذ PANIC CLOSE ALL وإيقاف التداول الآلي.');
  },

  activeEngineStep() {
    if (!this.isRunning || !MarketDataEngine.allPairsScanComplete) return;

    const liveFresh = MarketDataEngine.areActivePairsReceivingLiveTicks(15000);
    if (!liveFresh) {
      this.handleMarketClosedAfterScan('توقفت تحديثات الأسعار الحية أو أصبحت قديمة. أوقف المحرك التداول احتياطياً، لكن ذلك لا يثبت أن السوق مغلق.');
      return;
    }

    if (this.openPositions.length > 0) {
      UI.setPipelineStage('MANAGING POSITIONS', 'step-manage');
      PositionManager.updateOpenPositions(
        this.openPositions,
        this.settings,
        (pos, exitPrice, reason) => this.closePosition(pos, exitPrice, reason),
        (type, sym, msg) => this.log(type, sym, msg)
      );
    }

    this.recalculateAccountMetrics();
    if (!this.isRunning) return;

    UI.setPipelineStage('ANALYZING ALL PAIRS', 'step-ind');
    this.runScannerAnalysis();

    const topCandidate = this.scannerResults[0] || null;
    UI.updateTopCandidateCard(topCandidate);

    // Evaluate every ranked candidate, not only the single highest-scoring pair.
    // A top-ranked pair may be blocked by spread, ATR, exposure, or an existing
    // position while another pair is still eligible.
    let selectedCandidate = null;
    let selectedRisk = null;
    let lastBlockReason = '';
    const eligibleCandidates = this.scannerResults.filter(candidate =>
      candidate &&
      candidate.score >= this.settings.minScore &&
      !candidate.rejectedReason
    );

    for (const candidate of eligibleCandidates) {
      const riskCheck = RiskManagementEngine.validateAndSizeTrade(
        candidate, this.account, this.openPositions, this.settings, this.engineState
      );
      if (riskCheck.allowed) {
        selectedCandidate = candidate;
        selectedRisk = riskCheck;
        break;
      }
      lastBlockReason = `${candidate.symbol}: ${riskCheck.reason || 'رفض فحص المخاطر'}`;
    }

    if (!selectedCandidate) {
      UI.setPipelineStage(
        eligibleCandidates.length ? 'RISK / EXPOSURE FILTER' : 'WAITING FOR VALID SIGNAL',
        'step-score'
      );
      const diagnostic = eligibleCandidates.length
        ? `لا توجد صفقة مؤهلة حالياً: ${lastBlockReason || 'جميع المرشحين رُفضوا بفحص المخاطر.'}`
        : (topCandidate
            ? `لا توجد إشارة تحقق الحد الأدنى ${this.settings.minScore}/100. أفضل نتيجة: ${topCandidate.symbol} ${topCandidate.score}/100 — ${topCandidate.rejectedReason || 'الدرجة غير كافية'}.`
            : 'لا توجد نتائج تحليل صالحة؛ تحقق من وصول بيانات الأسعار والشموع.');
      const now = Date.now();
      if (!this.lastNoTradeDiagnosticAt || now - this.lastNoTradeDiagnosticAt >= 30000) {
        this.lastNoTradeDiagnosticAt = now;
        this.log('SYSTEM', 'SIGNAL-FILTER', diagnostic);
      }
      UI.refreshLiveViews();
      return;
    }

    UI.setPipelineStage('EXECUTING ORDER', 'step-exec');
    const newPos = PositionManager.openPosition(selectedCandidate, selectedRisk);
    this.openPositions.push(newPos);
    this.engineState.lastTradeOpenedAt = Date.now();
    this.engineState.todayTradesCount++;

    this.log(
      'TRADE', newPos.symbol,
      `فتح صفقة حية ${newPos.direction} | Lot: ${newPos.lot} | Entry: ${newPos.entryPrice} | SL: ${newPos.sl} | TP: ${newPos.tp} | Score: ${newPos.score}/100`
    );
    UI.toast(`🤖 فتح صفقة حية: ${newPos.direction} ${newPos.symbol} (Score ${newPos.score})`, 'success');
    this.recalculateAccountMetrics();
    UI.refreshAll();
  },

  runScannerAnalysis() {
    const results = [];
    for (const pair of PAIRS_CATALOG) {
      if (!this.settings.activePairs[pair.symbol]) continue;
      const evalRes = StrategyEngine.evaluatePair(pair.symbol, this.settings);
      if (evalRes) results.push(evalRes);
    }
    results.sort((a, b) => b.score - a.score);
    this.scannerResults = results;
    UI.updateTopCandidateCard(results[0] || null);
  },

  closePosition(pos, exitPrice, exitReason) {
    const idx = this.openPositions.findIndex(p => p.id === pos.id);
    if (idx === -1) return;

    const isBuy = pos.direction === 'BUY';
    const priceDiff = isBuy ? (exitPrice - pos.entryPrice) : (pos.entryPrice - exitPrice);
    const pips = priceDiff / pos.pipSize;
    const netPnL = +(pips * pos.pipValPerLot * pos.lot - pos.commission).toFixed(2);
    const returnPct = +((netPnL / Math.max(this.account.balance, 0.01)) * 100).toFixed(3);

    const closedRecord = {
      ...pos,
      exitPrice: +exitPrice.toFixed(pos.digits),
      closedAt: Date.now(),
      durationSec: Math.max(1, Math.round((Date.now() - pos.openedAt) / 1000)),
      netPnL, returnPct, exitReason
    };

    this.openPositions.splice(idx, 1);
    this.tradeHistory.unshift(closedRecord);

    this.account.balance = +(this.account.balance + netPnL).toFixed(2);
    this.account.closedPnL = +(this.account.closedPnL + netPnL).toFixed(2);
    this.account.dailyPnL = +(this.account.dailyPnL + netPnL).toFixed(2);

    if (netPnL >= 0) this.engineState.consecutiveLosses = 0;
    else this.engineState.consecutiveLosses++;

    this.recalculateAccountMetrics();
    this.account.equityHistory.push({ time: Date.now(), equity: this.account.equity });
    if (this.account.equityHistory.length > 200) this.account.equityHistory.shift();

    this.log(
      'TRADE', pos.symbol,
      `إغلاق صفقة ${pos.direction} عند ${closedRecord.exitPrice} | الصافي: ${netPnL >= 0 ? '+' : ''}$${netPnL.toFixed(2)} | السبب: ${exitReason}`
    );
    UI.refreshAll();
  },

  manualClosePosition(id) {
    const pos = this.openPositions.find(p => p.id === id);
    if (!pos) return;
    const mState = MarketDataEngine.marketState[pos.symbol];
    const exitPrice = pos.direction === 'BUY' ? (mState?.bid ?? pos.currentPrice) : (mState?.ask ?? pos.currentPrice);
    this.closePosition(pos, exitPrice, 'إغلاق يدوي');
  },

  recalculateAccountMetrics() {
    const floating = this.openPositions.reduce((sum, p) => sum + p.floatingPnL, 0);
    const usedMargin = this.openPositions.reduce((sum, p) => sum + p.margin, 0);

    this.account.floatingPnL = +floating.toFixed(2);
    this.account.equity = +(this.account.balance + floating).toFixed(2);
    this.account.usedMargin = +usedMargin.toFixed(2);
    this.account.freeMargin = +(this.account.equity - usedMargin).toFixed(2);

    if (this.account.equity > this.account.peakEquity) {
      this.account.peakEquity = this.account.equity;
    }
    const dd = this.account.peakEquity > 0
      ? ((this.account.peakEquity - this.account.equity) / this.account.peakEquity) * 100
      : 0;
    if (dd > this.account.maxDrawdownPct) {
      this.account.maxDrawdownPct = +dd.toFixed(2);
    }

    const maxDailyLossUSD = this.settings.initialBalance * (this.settings.maxDailyLossPct / 100);
    const maxDailyProfitUSD = this.settings.initialBalance * (this.settings.maxDailyProfitPct / 100);

    if (!this.engineState.safetyLock) {
      if (this.account.dailyPnL <= -maxDailyLossUSD) {
        this.triggerSafetyLock(`تم تجاوز الحد الأقصى للخسارة اليومية (-$${maxDailyLossUSD.toFixed(2)}).`);
      } else if (this.account.dailyPnL >= maxDailyProfitUSD) {
        this.triggerSafetyLock(`تم تحقيق هدف الربح اليومي (+$${maxDailyProfitUSD.toFixed(2)}).`);
      } else if (this.account.maxDrawdownPct >= this.settings.maxDrawdownPct) {
        this.triggerSafetyLock(`تم بلوغ الحد الأقصى لتراجع الحساب (${this.settings.maxDrawdownPct}%).`);
      }
    }
  },

  triggerSafetyLock(reason) {
    this.engineState.safetyLock = true;
    this.engineState.safetyReason = reason;
    this.stopAutoTrading(`تفعيل قفل الأمان: ${reason}`);
  },

  resetSafetyLock() {
    this.engineState.safetyLock = false;
    this.engineState.safetyReason = '';
    this.engineState.consecutiveLosses = 0;
    this.log('SYSTEM', 'SAFETY-LOCK', 'تمت إعادة ضبط قفل الأمان.');
    UI.updateHeaderStatus();
  },

  factorySettingsConfirm() {
    UI.openModal(
      'إعادة إعدادات المصنع',
      `<p class="text-slate-300">سيتم إعادة إعدادات التداول والاستراتيجية إلى القيم الافتراضية وتصفير الجلسة الحالية.</p>`,
      `<button onclick="UI.closeModal()" class="px-3 py-1.5 rounded bg-terminal-card text-slate-300 text-xs font-bold cursor-pointer">إلغاء</button>
       <button onclick="App.executeFactorySettingsReset()" class="px-4 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer">تأكيد</button>`
    );
  },

  executeFactorySettingsReset() {
    this.stopAutoTrading('إعادة ضبط المصنع.');
    this.settings = {
      initialBalance: 10000, riskPerTrade: 0.5, maxOpenTrades: 3, maxTradesPerDay: 30,
      maxDailyLossPct: 3.0, maxDailyProfitPct: 6.0, maxDrawdownPct: 10.0,
      maxConsecutiveLosses: 4, minScore: 72, maxSpread: 2.2, slAtrMult: 1.6,
      tpAtrMult: 2.4, maxDuration: 600, cooldown: 10, commissionPerLot: 7.0,
      tickSpeed: 1000, liveApiKey: '', trailingEnabled: true, breakEvenEnabled: true,
      volatilityFilter: true, newsBlackout: false,
      activePairs: PAIRS_CATALOG.reduce((acc, pair) => { acc[pair.symbol] = pair.active; return acc; }, {})
    };
    SettingsStorage.saveSettings(this.settings);
    this.resetSessionState(true);
    MarketDataEngine.initEmptyState();
    UI.populateSettingsForm();
    UI.closeModal();
    UI.refreshAll();
    UI.toast('تمت إعادة إعدادات المصنع وتصفير الجلسة', 'success');
  },

  resetSessionConfirm() {
    UI.openModal(
      'تصفير الجلسة الحالية',
      `<p class="text-slate-300">سيتم إيقاف المحرك ومسح صفقات وسجل الجلسة الحالية وإعادة الرصيد إلى <strong class="text-white ltr-num">$${this.settings.initialBalance}</strong>.</p>`,
      `<button onclick="UI.closeModal()" class="px-3 py-1.5 rounded bg-terminal-card text-slate-300 text-xs font-bold cursor-pointer">إلغاء</button>
       <button onclick="App.executeSessionReset()" class="px-4 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">تصفير الجلسة</button>`
    );
  },

  executeSessionReset() {
    this.stopAutoTrading('تصفير الجلسة.');
    this.resetSessionState(true);
    MarketDataEngine.initEmptyState();
    UI.closeModal();
    UI.refreshAll();
    UI.toast('تم تصفير الجلسة الحالية', 'info');
  },

  applySafeOptimization() {
    if (this.settings.minScore < 76) {
      this.settings.minScore += 2;
      SettingsStorage.saveSettings(this.settings);
      UI.populateSettingsForm();
      UI.toast(`تم رفع الحد الأدنى لجودة الدخول إلى ${this.settings.minScore}`, 'success');
    } else {
      UI.toast('الحد الأدنى لجودة الدخول مضبوط بالفعل عند مستوى محافظ.', 'info');
    }
  },

  exportHistoryCSV() {
    if (this.tradeHistory.length === 0) {
      UI.toast('لا توجد صفقات في الجلسة الحالية لتصديرها', 'warn');
      return;
    }
    const headers = ['ID', 'Symbol', 'Direction', 'Lot', 'Entry', 'Exit', 'DurationSec', 'NetPnL', 'ReturnPct', 'Score', 'EntryReason', 'ExitReason'];
    const rows = this.tradeHistory.map(t => [
      t.id, t.symbol, t.direction, t.lot, t.entryPrice, t.exitPrice, t.durationSec, t.netPnL, t.returnPct, t.score,
      `"${t.reasons}"`, `"${t.exitReason}"`
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forex_live_session_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  log(category, symbol, message) {
    this.logs.unshift({
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString('en-GB'),
      category, symbol, message
    });
    if (this.logs.length > 250) this.logs.pop();
  },

  clearLogs() {
    this.logs = [];
    UI.renderLogs();
  }
};

const UI = {
  currentTab: 'dashboard',
  selectedChartPair: 'EUR/USD',
  selectedChartTF: 'M1',

  initControls() {
    const sel = document.getElementById('chart-pair-select');
    sel.innerHTML = PAIRS_CATALOG.map(p => `<option value="${p.symbol}">${p.symbol} (${p.category})</option>`).join('');
    sel.value = this.selectedChartPair;
    this.populateSettingsForm();
  },

  switchTab(tabName) {
    this.currentTab = tabName;
    document.querySelectorAll('.tab-section').forEach(el => el.classList.add('hidden'));
    document.getElementById('tab-' + tabName).classList.remove('hidden');
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    this.refreshAll();
  },

  onChartPairChange(symbol) {
    this.selectedChartPair = symbol;
    this.renderPriceChart();
  },

  setChartTF(tf) {
    this.selectedChartTF = tf;
    document.querySelectorAll('.tf-btn').forEach(b => {
      b.classList.remove('bg-blue-600', 'text-white', 'font-bold');
      b.classList.add('bg-terminal-card', 'text-slate-300');
    });
    const activeBtn = document.getElementById('tf-btn-' + tf);
    if (activeBtn) {
      activeBtn.classList.remove('bg-terminal-card', 'text-slate-300');
      activeBtn.classList.add('bg-blue-600', 'text-white', 'font-bold');
    }
    this.renderPriceChart();
  },

  setPipelineStage(label, activeStepId) {
    const stageEl = document.getElementById('pipeline-stage');
    if (stageEl) stageEl.textContent = label;
    document.querySelectorAll('.pipeline-step').forEach(el => {
      el.classList.remove('border-blue-500', 'bg-blue-500/15', 'text-white');
      el.classList.add('border-terminal-border', 'text-slate-400');
    });
    if (activeStepId) {
      const target = document.getElementById(activeStepId);
      if (target) {
        target.classList.remove('border-terminal-border', 'text-slate-400');
        target.classList.add('border-blue-500', 'bg-blue-500/15', 'text-white');
      }
    }
  },

  updateHeaderStatus() {
    const badge = document.getElementById('engine-status-badge');
    const dot = document.getElementById('engine-status-dot');
    const text = document.getElementById('engine-status-text');
    const pulse = document.getElementById('pipeline-pulse');
    const toggleBtn = document.getElementById('btn-toggle-auto');
    const toggleIcon = document.getElementById('btn-toggle-icon');
    const toggleLabel = document.getElementById('btn-toggle-label');
    const safetyBanner = document.getElementById('safety-banner');
    const resetLockBtn = document.getElementById('btn-reset-lock');

    if (App.engineState.safetyLock) {
      badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40';
      dot.className = 'w-2 h-2 rounded-full bg-rose-500';
      text.textContent = 'SAFETY LOCK';
      safetyBanner.classList.remove('hidden');
      resetLockBtn.classList.remove('hidden');
      document.getElementById('safety-banner-text').textContent = `قفل الأمان: ${App.engineState.safetyReason}`;
    } else if (App.engineState.marketClosedMessage) {
      safetyBanner.classList.remove('hidden');
      resetLockBtn.classList.add('hidden');
      document.getElementById('safety-banner-text').textContent = `إشعار السوق: ${App.engineState.marketClosedMessage}`;
    } else {
      safetyBanner.classList.add('hidden');
    }

    if (App.isRunning) {
      badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 glow-bull';
      dot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
      text.textContent = 'AUTO RUNNING';
      pulse.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-ping';
      toggleBtn.className = 'px-4 py-2 rounded-lg font-bold text-xs sm:text-sm flex items-center gap-2 transition-all bg-rose-600 hover:bg-rose-500 text-white shadow-md cursor-pointer';
      toggleIcon.textContent = '🔴';
      toggleLabel.textContent = 'STOP AUTO TRADING';
    } else {
      badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-300 border border-slate-700';
      dot.className = 'w-2 h-2 rounded-full bg-slate-400';
      text.textContent = 'IDLE / OFF';
      pulse.className = 'w-2 h-2 rounded-full bg-slate-500';
      toggleBtn.className = 'px-4 py-2 rounded-lg font-bold text-xs sm:text-sm flex items-center gap-2 transition-all bg-emerald-600 hover:bg-emerald-500 text-white shadow-md cursor-pointer';
      toggleIcon.textContent = '🟢';
      toggleLabel.textContent = 'START AUTO TRADING';
    }

    const feedBadge = document.getElementById('feed-status-badge');
    feedBadge.textContent = MarketDataEngine.feedStatus;
    if (MarketDataEngine.feedStatus === 'LIVE DATA') {
      feedBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 ltr-num';
    } else if (MarketDataEngine.feedStatus === 'MARKET CLOSED' || MarketDataEngine.feedStatus === 'MARKET CLOSED / DISCONNECTED' || MarketDataEngine.feedStatus === 'FEED UNAVAILABLE' || MarketDataEngine.feedStatus === 'FEED DISCONNECTED') {
      feedBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 ltr-num';
    } else {
      feedBadge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700 ltr-num';
    }
  },

  updateUptime() {
    const el = document.getElementById('uptime-display');
    if (!App.isRunning || !App.startedAt) {
      el.textContent = '00:00:00';
      return;
    }
    const sec = Math.floor((Date.now() - App.startedAt) / 1000);
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    el.textContent = `${h}:${m}:${s}`;
  },

  updateTopCandidateCard(cand) {
    const pairEl = document.getElementById('best-candidate-pair');
    const dirEl = document.getElementById('best-candidate-dir');
    const scoreEl = document.getElementById('best-candidate-score');
    const reasonEl = document.getElementById('best-candidate-reason');

    if (!cand) {
      pairEl.textContent = '--';
      dirEl.textContent = '--';
      dirEl.className = 'font-bold px-2 py-0.5 rounded text-[11px] text-slate-400';
      scoreEl.textContent = 'Score: 0/100';
      reasonEl.textContent = App.engineState.marketClosedMessage || 'اضغط START AUTO TRADING لفحص الأسعار الحية...';
      return;
    }
    pairEl.textContent = cand.symbol;
    dirEl.textContent = cand.direction || 'NEUTRAL';
    dirEl.className = `font-bold px-2 py-0.5 rounded text-[11px] ltr-num ${cand.direction === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`;
    scoreEl.textContent = `Score: ${cand.score}/100`;
    reasonEl.textContent = cand.rejectedReason ? `الحالة: ${cand.rejectedReason}` : `جاهز للتنفيذ: ${(cand.reasons || []).slice(0, 2).join(' + ')}`;
  },

  refreshLiveViews() {
    document.getElementById('last-tick-time').textContent = MarketDataEngine.lastTickTimestamp
      ? new Date(MarketDataEngine.lastTickTimestamp).toLocaleTimeString('en-GB')
      : '--:--:--';
    this.updateAccountStrip();

    if (this.currentTab === 'dashboard') {
      this.renderPriceChart();
      this.renderDashboardOpenPositions();
      this.renderDashboardMiniLog();
    } else if (this.currentTab === 'scanner') {
      this.renderScanner();
    } else if (this.currentTab === 'positions') {
      this.renderPositionsTable();
    } else if (this.currentTab === 'logs') {
      this.renderLogs();
    }
  },

  refreshAll() {
    this.updateHeaderStatus();
    this.updateAccountStrip();
    this.renderPriceChart();
    this.renderEquityChart();
    this.renderDashboardOpenPositions();
    this.renderDashboardMiniLog();
    this.renderScanner();
    this.renderPositionsTable();
    this.renderHistory();
    this.renderAnalytics();
    this.renderLogs();
  },

  updateAccountStrip() {
    const acc = App.account;
    const hist = App.tradeHistory;
    const wins = hist.filter(t => t.netPnL > 0);
    const losses = hist.filter(t => t.netPnL <= 0);
    const winRate = hist.length > 0 ? (wins.length / hist.length) * 100 : 0;

    document.getElementById('last-tick-time').textContent = MarketDataEngine.lastTickTimestamp
      ? new Date(MarketDataEngine.lastTickTimestamp).toLocaleTimeString('en-GB')
      : '--:--:--';

    document.getElementById('top-balance').textContent = `$${acc.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    document.getElementById('top-equity').textContent = `$${acc.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const floatEl = document.getElementById('top-floating');
    floatEl.textContent = `${acc.floatingPnL >= 0 ? '+' : ''}$${acc.floatingPnL.toFixed(2)}`;
    floatEl.className = `font-bold text-sm ltr-num ${acc.floatingPnL > 0 ? 'text-emerald-400' : (acc.floatingPnL < 0 ? 'text-rose-400' : 'text-slate-300')}`;

    const dailyEl = document.getElementById('top-daily-pnl');
    dailyEl.textContent = `${acc.dailyPnL >= 0 ? '+' : ''}$${acc.dailyPnL.toFixed(2)}`;
    dailyEl.className = `font-bold text-sm ltr-num ${acc.dailyPnL > 0 ? 'text-emerald-400' : (acc.dailyPnL < 0 ? 'text-rose-400' : 'text-slate-300')}`;

    document.getElementById('top-winrate').textContent = `${winRate.toFixed(1)}%`;
    document.getElementById('top-open-count').textContent = `${App.openPositions.length} / ${App.settings.maxOpenTrades}`;
    document.getElementById('top-free-margin').textContent = `$${acc.freeMargin.toFixed(2)}`;
    document.getElementById('top-drawdown').textContent = `${acc.maxDrawdownPct.toFixed(2)}%`;

    document.getElementById('nav-scanner-badge').textContent = App.scannerResults.length;
    document.getElementById('nav-open-badge').textContent = App.openPositions.length;
    document.getElementById('nav-hist-badge').textContent = hist.length;

    const totalProfitEl = document.getElementById('kpi-total-profit');
    totalProfitEl.textContent = `${acc.closedPnL >= 0 ? '+' : ''}$${acc.closedPnL.toFixed(2)}`;
    totalProfitEl.className = `text-base font-bold ltr-num mt-0.5 ${acc.closedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;

    const grossProfit = wins.reduce((s, t) => s + t.netPnL, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnL, 0));
    const pf = grossLoss > 0 ? (grossProfit / grossLoss) : (grossProfit > 0 ? 99.9 : 0);
    document.getElementById('kpi-profit-factor').textContent = pf.toFixed(2);

    const avgWin = wins.length > 0 ? grossProfit / wins.length : 0;
    const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0;
    document.getElementById('kpi-avg-win').textContent = `+$${avgWin.toFixed(2)}`;
    document.getElementById('kpi-avg-loss').textContent = `-$${avgLoss.toFixed(2)}`;
    document.getElementById('kpi-total-trades').textContent = hist.length;
    document.getElementById('kpi-daily-trades').textContent = `${App.engineState.todayTradesCount} / ${App.settings.maxTradesPerDay}`;

    const wPct = hist.length > 0 ? Math.round((wins.length / hist.length) * 100) : 50;
    const lPct = hist.length > 0 ? (100 - wPct) : 50;
    document.getElementById('bar-win-pct').style.width = `${wPct}%`;
    document.getElementById('bar-loss-pct').style.width = `${lPct}%`;
    document.getElementById('dist-wins').textContent = wins.length;
    document.getElementById('dist-win-pct').textContent = `${hist.length > 0 ? wPct : 0}%`;
    document.getElementById('dist-losses').textContent = losses.length;
    document.getElementById('dist-loss-pct').textContent = `${hist.length > 0 ? lPct : 0}%`;
    document.getElementById('win-loss-ratio-text').textContent = `${wins.length}W / ${losses.length}L`;

    const eqChangePct = ((acc.equity - App.settings.initialBalance) / Math.max(App.settings.initialBalance, 0.01)) * 100;
    const eqPctEl = document.getElementById('equity-change-pct');
    eqPctEl.textContent = `${eqChangePct >= 0 ? '+' : ''}${eqChangePct.toFixed(2)}%`;
    eqPctEl.className = `text-xs font-bold ltr-num ${eqChangePct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
  },

  renderPriceChart() {
    const canvas = document.getElementById('price-chart-canvas');
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (parent.clientWidth === 0) return;
    canvas.width = parent.clientWidth;
    canvas.height = parent.clientHeight;

    const ctx = canvas.getContext('2d');
    const symbol = this.selectedChartPair;
    const state = MarketDataEngine.marketState[symbol];

    ctx.fillStyle = '#080c14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!state || state.bid === null || !state.candles[this.selectedChartTF].length) {
      document.getElementById('chart-bid').textContent = '--';
      document.getElementById('chart-ask').textContent = '--';
      document.getElementById('chart-spread').textContent = '--';
      ['ind-ema9', 'ind-ema21', 'ind-ema50', 'ind-rsi', 'ind-adx', 'ind-atr', 'ind-score'].forEach(id => {
        document.getElementById(id).textContent = '--';
      });
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Cairo';
      ctx.fillText('لا توجد بيانات حية محمّلة بعد. فعّل START AUTO TRADING لجلب الأسعار الحية.', 20, canvas.height / 2);
      return;
    }

    const candles = state.candles[this.selectedChartTF].slice(-65);
    const snap = IndicatorEngine.computeFullSnapshot(state.candles[this.selectedChartTF]);

    document.getElementById('chart-bid').textContent = state.bid.toFixed(state.digits);
    document.getElementById('chart-ask').textContent = state.ask.toFixed(state.digits);
    document.getElementById('chart-spread').textContent = `${state.spreadPips} pips`;
    document.getElementById('ind-ema9').textContent = snap.ema9.toFixed(state.digits);
    document.getElementById('ind-ema21').textContent = snap.ema21.toFixed(state.digits);
    document.getElementById('ind-ema50').textContent = snap.ema50.toFixed(state.digits);
    document.getElementById('ind-rsi').textContent = snap.rsi14.toFixed(1);
    document.getElementById('ind-adx').textContent = snap.adx.toFixed(1);
    document.getElementById('ind-atr').textContent = (snap.atr / state.pipSize).toFixed(1) + 'p';
    const scanItem = App.scannerResults.find(r => r.symbol === symbol);
    document.getElementById('ind-score').textContent = scanItem ? `${scanItem.score}/100` : '--';

    const padLeft = 12, padRight = 64, padTop = 16, padBottom = 20;
    const plotW = canvas.width - padLeft - padRight;
    const plotH = canvas.height - padTop - padBottom;

    let minP = Math.min(...candles.map(c => c.low));
    let maxP = Math.max(...candles.map(c => c.high));
    const span = Math.max(maxP - minP, state.pipSize * 5);
    minP -= span * 0.08;
    maxP += span * 0.08;
    const priceToY = (p) => padTop + ((maxP - p) / (maxP - minP)) * plotH;

    ctx.strokeStyle = '#162032';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px JetBrains Mono';
    for (let i = 0; i <= 4; i++) {
      const y = padTop + (plotH / 4) * i;
      const pVal = maxP - ((maxP - minP) / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(canvas.width - padRight, y);
      ctx.stroke();
      ctx.fillText(pVal.toFixed(state.digits), canvas.width - padRight + 5, y + 3);
    }

    const stepX = plotW / candles.length;
    const candleW = Math.max(2, stepX * 0.62);
    candles.forEach((c, i) => {
      const x = padLeft + i * stepX + stepX / 2;
      const isBull = c.close >= c.open;
      ctx.strokeStyle = isBull ? '#00e676' : '#ff3d57';
      ctx.fillStyle = isBull ? '#00e676' : '#ff3d57';
      ctx.beginPath();
      ctx.moveTo(x, priceToY(c.high));
      ctx.lineTo(x, priceToY(c.low));
      ctx.stroke();
      const topY = priceToY(Math.max(c.open, c.close));
      const botY = priceToY(Math.min(c.open, c.close));
      ctx.fillRect(x - candleW / 2, topY, candleW, Math.max(1.5, botY - topY));
    });
  },

  renderEquityChart() {
    const canvas = document.getElementById('equity-chart-canvas');
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (parent.clientWidth === 0) return;
    canvas.width = parent.clientWidth;
    canvas.height = parent.clientHeight;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#080c14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pts = App.account.equityHistory;
    if (pts.length < 2) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px Cairo';
      ctx.fillText('يُحدّث منحنى رأس المال عند إغلاق الصفقات الحية في الجلسة', 20, canvas.height / 2);
      return;
    }

    const vals = pts.map(p => p.equity);
    const minV = Math.min(...vals) * 0.999;
    const maxV = Math.max(...vals) * 1.001;
    const span = Math.max(maxV - minV, 1);
    const pad = 16;
    const w = canvas.width - pad * 2;
    const h = canvas.height - pad * 2;

    ctx.beginPath();
    vals.forEach((v, i) => {
      const x = pad + (i / (vals.length - 1)) * w;
      const y = pad + ((maxV - v) / span) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = vals[vals.length - 1] >= vals[0] ? '#00e676' : '#ff3d57';
    ctx.lineWidth = 2;
    ctx.stroke();
  },

  renderDashboardOpenPositions() {
    const tbody = document.getElementById('dash-open-positions-body');
    if (App.openPositions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-500">لا توجد صفقات مفتوحة حالياً.</td></tr>`;
      return;
    }
    tbody.innerHTML = App.openPositions.map(p => `
      <tr class="hover:bg-terminal-hover/60">
        <td class="py-2 px-2 font-bold text-white ltr-num">${p.symbol}</td>
        <td class="py-2 px-2"><span class="px-1.5 py-0.5 rounded text-[10px] font-bold ltr-num ${p.direction === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}">${p.direction}</span></td>
        <td class="py-2 px-2 ltr-num">${p.lot.toFixed(2)}</td>
        <td class="py-2 px-2 ltr-num">${p.entryPrice}</td>
        <td class="py-2 px-2 ltr-num text-white">${p.currentPrice}</td>
        <td class="py-2 px-2 ltr-num text-[11px]"><span class="text-rose-400">${p.sl}</span> / <span class="text-emerald-400">${p.tp}</span></td>
        <td class="py-2 px-2 ltr-num font-bold ${p.floatingPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${p.floatingPnL >= 0 ? '+' : ''}$${p.floatingPnL.toFixed(2)}</td>
        <td class="py-2 px-2 text-center">
          <button onclick="App.manualClosePosition('${p.id}')" class="px-2 py-0.5 rounded bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white text-[11px] font-bold cursor-pointer">إغلاق</button>
        </td>
      </tr>
    `).join('');
  },

  renderDashboardMiniLog() {
    const container = document.getElementById('dash-ai-log-stream');
    container.innerHTML = App.logs.slice(0, 20).map(l => {
      const color = l.category === 'TRADE' ? 'text-emerald-400' : (l.category === 'RISK' ? 'text-amber-400' : (l.category === 'MANAGE' ? 'text-blue-400' : 'text-slate-400'));
      return `<div class="leading-relaxed border-b border-terminal-border/40 pb-1">
        <span class="text-slate-500 ltr-num">[${l.time}]</span>
        <span class="font-bold text-white ltr-num">[${l.symbol}]</span>
        <span class="${color}">${l.message}</span>
      </div>`;
    }).join('');
  },

  renderScanner() {
    const tbody = document.getElementById('scanner-table-body');
    const search = (document.getElementById('scanner-search')?.value || '').toUpperCase().trim();
    const filter = document.getElementById('scanner-filter')?.value || 'ALL';

    const list = App.scannerResults.filter(item => {
      if (search && !item.symbol.includes(search)) return false;
      if (filter === 'MAJOR' && item.category !== 'MAJOR') return false;
      if (filter === 'CROSS' && item.category !== 'CROSS') return false;
      if (filter === 'EXOTIC' && item.category !== 'EXOTIC') return false;
      if (filter === 'ACTIONABLE' && item.score < App.settings.minScore) return false;
      return true;
    });

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-slate-500">لا توجد بيانات تحليل حالياً. فعّل التداول الآلي لفحص الأزواج الحية.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(r => {
      const scoreColor = r.score >= 85 ? 'text-emerald-400 bg-emerald-500/20 border-emerald-500/40' :
                         (r.score >= App.settings.minScore ? 'text-blue-400 bg-blue-500/20 border-blue-500/40' :
                         (r.score >= 60 ? 'text-amber-400 bg-amber-500/15 border-amber-500/30' : 'text-slate-400 bg-slate-800 border-slate-700'));
      const dirBadge = r.direction === 'BUY'
        ? '<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold ltr-num">BUY</span>'
        : '<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold ltr-num">SELL</span>';
      const tfIcon = (t) => t.includes('BULL') ? '🟢' : (t.includes('BEAR') ? '🔴' : '⚪');

      return `<tr onclick="UI.inspectScannerPair('${r.symbol}')" class="hover:bg-terminal-hover cursor-pointer transition">
        <td class="py-2.5 px-3 font-bold text-white ltr-num">${r.symbol}</td>
        <td class="py-2.5 px-2 text-[11px] text-slate-400 ltr-num">${r.category}</td>
        <td class="py-2.5 px-2 ltr-num text-slate-200">${r.bid.toFixed(r.digits || 5)} / ${r.ask.toFixed(r.digits || 5)}</td>
        <td class="py-2.5 px-2 ltr-num ${r.spreadPips > App.settings.maxSpread ? 'text-rose-400 font-bold' : 'text-slate-300'}">${r.spreadPips}p</td>
        <td class="py-2.5 px-2 text-center ltr-num text-[11px]">${tfIcon(r.m1.trend)} / ${tfIcon(r.m5.trend)} / ${tfIcon(r.m15.trend)}</td>
        <td class="py-2.5 px-2 ltr-num">${r.m1.rsi14.toFixed(1)}</td>
        <td class="py-2.5 px-2 ltr-num">${r.m1.adx.toFixed(1)}</td>
        <td class="py-2.5 px-2 ltr-num">${(r.m1.atr / (r.pipSize || 0.0001)).toFixed(1)}p</td>
        <td class="py-2.5 px-2 text-center">${dirBadge}</td>
        <td class="py-2.5 px-2 text-center"><span class="px-2 py-0.5 rounded border font-bold ltr-num ${scoreColor}">${r.score}/100</span></td>
        <td class="py-2.5 px-3 text-[11px] ${r.rejectedReason ? 'text-slate-400' : 'text-emerald-400 font-bold'}">
          ${r.rejectedReason ? r.rejectedReason : '✅ مؤهل للتنفيذ الآلي'}
        </td>
      </tr>`;
    }).join('');
  },

  inspectScannerPair(symbol) {
    const item = App.scannerResults.find(r => r.symbol === symbol);
    if (!item || !item.breakdown) return;
    const b = item.breakdown;
    const row = (label, val, max) => `
      <div class="flex items-center justify-between bg-terminal-card px-3 py-1.5 rounded border border-terminal-border">
        <span>${label}</span>
        <span class="font-bold ltr-num text-blue-400">${val} / ${max}</span>
      </div>`;

    this.openModal(
      `تحليل التقييم الخوارزمي: ${item.symbol} (${item.direction} - ${item.score}/100)`,
      `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        ${row('توافق EMA', b.ema, 15)}
        ${row('مؤشر الزخم RSI', b.rsi, 10)}
        ${row('زخم MACD', b.macd, 10)}
        ${row('Price Action & VWAP', b.priceAction, 15)}
        ${row('بنية السوق', b.structure, 15)}
        ${row('قوة الاتجاه ADX', b.adx, 10)}
        ${row('جودة التقلب ATR', b.atr, 10)}
        ${row('توافق الأطر', b.mtf, 10)}
        ${row('جودة Spread', b.spread, 5)}
      </div>`
    );
  },

  renderPositionsTable() {
    const tbody = document.getElementById('positions-table-body');
    if (App.openPositions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="13" class="py-8 text-center text-slate-500">لا توجد صفقات مفتوحة حالياً.</td></tr>`;
      return;
    }

    tbody.innerHTML = App.openPositions.map(p => {
      const dur = Math.floor((Date.now() - p.openedAt) / 1000);
      return `<tr class="hover:bg-terminal-hover/60">
        <td class="py-2.5 px-2 ltr-num text-[11px] text-slate-400">${p.id}</td>
        <td class="py-2.5 px-2 font-bold text-white ltr-num">${p.symbol}</td>
        <td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded text-[10px] font-bold ltr-num ${p.direction === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}">${p.direction}</span></td>
        <td class="py-2.5 px-2 ltr-num">${p.lot.toFixed(2)}</td>
        <td class="py-2.5 px-2 ltr-num">${p.entryPrice}</td>
        <td class="py-2.5 px-2 ltr-num font-bold text-white">${p.currentPrice}</td>
        <td class="py-2.5 px-2 ltr-num text-rose-400">${p.sl}</td>
        <td class="py-2.5 px-2 ltr-num text-emerald-400">${p.tp}</td>
        <td class="py-2.5 px-2 ltr-num text-slate-400">-$${p.commission.toFixed(2)}</td>
        <td class="py-2.5 px-2 ltr-num font-bold ${p.floatingPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${p.floatingPnL >= 0 ? '+' : ''}$${p.floatingPnL.toFixed(2)}</td>
        <td class="py-2.5 px-2 ltr-num">${dur}s</td>
        <td class="py-2.5 px-2 text-center ltr-num font-bold text-blue-400">${p.score}</td>
        <td class="py-2.5 px-2 text-center">
          <button onclick="App.manualClosePosition('${p.id}')" class="px-2 py-1 rounded bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white text-[11px] font-bold cursor-pointer">إغلاق</button>
        </td>
      </tr>`;
    }).join('');
  },

  renderHistory() {
    const tbody = document.getElementById('history-table-body');
    const dir = document.getElementById('hist-filter-dir')?.value || 'ALL';
    const outcome = document.getElementById('hist-filter-outcome')?.value || 'ALL';

    const filtered = App.tradeHistory.filter(t => {
      if (dir !== 'ALL' && t.direction !== dir) return false;
      if (outcome === 'WIN' && t.netPnL <= 0) return false;
      if (outcome === 'LOSS' && t.netPnL > 0) return false;
      return true;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="12" class="py-8 text-center text-slate-500">لا توجد صفقات منفذة في الجلسة الحالية.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(t => `
      <tr class="hover:bg-terminal-hover/60">
        <td class="py-2 px-2 ltr-num text-[11px] text-slate-400">${new Date(t.closedAt).toLocaleTimeString('en-GB')}</td>
        <td class="py-2 px-2 font-bold text-white ltr-num">${t.symbol}</td>
        <td class="py-2 px-2"><span class="px-1.5 py-0.5 rounded text-[10px] font-bold ltr-num ${t.direction === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}">${t.direction}</span></td>
        <td class="py-2 px-2 ltr-num">${t.lot.toFixed(2)}</td>
        <td class="py-2 px-2 ltr-num">${t.entryPrice}</td>
        <td class="py-2 px-2 ltr-num">${t.exitPrice}</td>
        <td class="py-2 px-2 ltr-num">${t.durationSec}s</td>
        <td class="py-2 px-2 ltr-num font-bold ${t.netPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${t.netPnL >= 0 ? '+' : ''}$${t.netPnL.toFixed(2)}</td>
        <td class="py-2 px-2 ltr-num ${t.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${t.returnPct >= 0 ? '+' : ''}${t.returnPct.toFixed(2)}%</td>
        <td class="py-2 px-2 text-[11px] text-slate-300 max-w-[180px] truncate" title="${t.reasons}">${t.reasons}</td>
        <td class="py-2 px-2 text-[11px] text-slate-300">${t.exitReason}</td>
        <td class="py-2 px-2 text-center ltr-num font-bold text-blue-400">${t.score}</td>
      </tr>
    `).join('');
  },

  renderAnalytics() {
    const hist = App.tradeHistory;
    if (hist.length === 0) {
      document.getElementById('ana-best-pair').textContent = '--';
      document.getElementById('ana-worst-pair').textContent = '--';
      document.getElementById('ana-buy-vs-sell').textContent = 'BUY: $0.00 | SELL: $0.00';
      document.getElementById('ana-durations').textContent = 'Win: 0s | Loss: 0s';
      document.getElementById('ana-score-tiers').innerHTML = `<div class="text-slate-500">لا توجد صفقات في الجلسة الحالية بعد.</div>`;
      document.getElementById('ana-recommendations').innerHTML = `<div class="text-slate-400">سيظهر التحليل بعد تنفيذ صفقات حية في الجلسة.</div>`;
      return;
    }

    const pairStats = {};
    for (const t of hist) {
      if (!pairStats[t.symbol]) pairStats[t.symbol] = { pnl: 0, count: 0, wins: 0 };
      pairStats[t.symbol].pnl += t.netPnL;
      pairStats[t.symbol].count++;
      if (t.netPnL > 0) pairStats[t.symbol].wins++;
    }
    const sortedPairs = Object.entries(pairStats).sort((a, b) => b[1].pnl - a[1].pnl);
    const best = sortedPairs[0];
    const worst = sortedPairs[sortedPairs.length - 1];

    document.getElementById('ana-best-pair').textContent = `${best[0]} (${best[1].pnl >= 0 ? '+' : ''}$${best[1].pnl.toFixed(2)})`;
    document.getElementById('ana-worst-pair').textContent = `${worst[0]} (${worst[1].pnl >= 0 ? '+' : ''}$${worst[1].pnl.toFixed(2)})`;

    const buys = hist.filter(t => t.direction === 'BUY');
    const sells = hist.filter(t => t.direction === 'SELL');
    document.getElementById('ana-buy-vs-sell').textContent = `BUY: $${buys.reduce((s, t) => s + t.netPnL, 0).toFixed(2)} | SELL: $${sells.reduce((s, t) => s + t.netPnL, 0).toFixed(2)}`;
    document.getElementById('ana-buy-vs-sell-sub').textContent = `${buys.length} BUY / ${sells.length} SELL`;

    const wins = hist.filter(t => t.netPnL > 0);
    const losses = hist.filter(t => t.netPnL <= 0);
    document.getElementById('ana-durations').textContent = `Win: ${wins.length ? Math.round(wins.reduce((s, t) => s + t.durationSec, 0) / wins.length) : 0}s | Loss: ${losses.length ? Math.round(losses.reduce((s, t) => s + t.durationSec, 0) / losses.length) : 0}s`;

    document.getElementById('ana-score-tiers').innerHTML = [
      { label: '70 - 79', min: 70, max: 79 },
      { label: '80 - 89', min: 80, max: 89 },
      { label: '90 - 100', min: 90, max: 100 }
    ].map(tr => {
      const sub = hist.filter(t => t.score >= tr.min && t.score <= tr.max);
      const subPnL = sub.reduce((s, t) => s + t.netPnL, 0);
      return `<div class="bg-terminal-card p-2.5 rounded border border-terminal-border flex items-center justify-between">
        <div class="font-bold text-white ltr-num">Score ${tr.label} (${sub.length} trades)</div>
        <div class="font-bold ltr-num ${subPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${subPnL >= 0 ? '+' : ''}$${subPnL.toFixed(2)}</div>
      </div>`;
    }).join('');
  },

  renderLogs() {
    const container = document.getElementById('full-ai-log-container');
    const filter = document.getElementById('log-type-filter')?.value || 'ALL';
    const list = App.logs.filter(l => filter === 'ALL' || l.category === filter);

    container.innerHTML = list.map(l => {
      const badgeColor = l.category === 'TRADE' ? 'bg-emerald-500/20 text-emerald-400' :
                         (l.category === 'RISK' ? 'bg-rose-500/20 text-rose-400' :
                         (l.category === 'MANAGE' ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-800 text-slate-300'));
      return `<div class="flex items-start gap-2 border-b border-terminal-border/40 pb-1.5">
        <span class="text-slate-500 ltr-num shrink-0">[${l.time}]</span>
        <span class="px-1.5 py-0.2 rounded text-[10px] font-bold ltr-num shrink-0 ${badgeColor}">${l.category}</span>
        <span class="font-bold text-white ltr-num shrink-0">${l.symbol}</span>
        <span class="text-slate-300">${l.message}</span>
      </div>`;
    }).join('');
  },

  populateSettingsForm() {
    const s = App.settings;
    document.getElementById('set-initial-balance').value = s.initialBalance;
    document.getElementById('set-risk-per-trade').value = s.riskPerTrade;
    document.getElementById('set-max-open').value = s.maxOpenTrades;
    document.getElementById('set-max-daily-trades').value = s.maxTradesPerDay;
    document.getElementById('set-max-daily-loss').value = s.maxDailyLossPct;
    document.getElementById('set-max-daily-profit').value = s.maxDailyProfitPct;
    document.getElementById('set-max-drawdown').value = s.maxDrawdownPct;
    document.getElementById('set-max-consec-loss').value = s.maxConsecutiveLosses;
    document.getElementById('set-min-score').value = s.minScore;
    document.getElementById('set-max-spread').value = s.maxSpread;
    document.getElementById('set-sl-atr').value = s.slAtrMult;
    document.getElementById('set-tp-atr').value = s.tpAtrMult;
    document.getElementById('set-max-duration').value = s.maxDuration;
    document.getElementById('set-cooldown').value = s.cooldown;
    document.getElementById('set-commission').value = s.commissionPerLot;
    document.getElementById('set-tick-speed').value = s.tickSpeed;
    document.getElementById('set-live-api-key').value = s.liveApiKey || '';
    document.getElementById('set-trailing-enabled').checked = s.trailingEnabled;
    document.getElementById('set-breakeven-enabled').checked = s.breakEvenEnabled;
    document.getElementById('set-volatility-filter').checked = s.volatilityFilter;
    document.getElementById('set-news-blackout').checked = s.newsBlackout;

    const grid = document.getElementById('settings-pairs-grid');
    grid.innerHTML = PAIRS_CATALOG.map(p => `
      <label class="flex items-center gap-1.5 bg-terminal-card px-2 py-1 rounded border border-terminal-border cursor-pointer hover:border-blue-500/50">
        <input type="checkbox" class="pair-toggle-cb" data-symbol="${p.symbol}" ${s.activePairs[p.symbol] ? 'checked' : ''} />
        <span class="text-slate-200">${p.symbol}</span>
      </label>
    `).join('');
  },

  togglePairGroup(category, enabled) {
    PAIRS_CATALOG.filter(p => p.category === category).forEach(p => {
      App.settings.activePairs[p.symbol] = enabled;
    });
    this.populateSettingsForm();
  },

  saveSettingsFromForm() {
    const s = App.settings;
    s.initialBalance = Math.max(0.01, parseFloat(document.getElementById('set-initial-balance').value) || 10000);
    s.riskPerTrade = Math.min(5, Math.max(0.1, parseFloat(document.getElementById('set-risk-per-trade').value) || 0.5));
    s.maxOpenTrades = Math.min(15, Math.max(1, parseInt(document.getElementById('set-max-open').value) || 3));
    s.maxTradesPerDay = Math.max(1, parseInt(document.getElementById('set-max-daily-trades').value) || 30);
    s.maxDailyLossPct = Math.max(0.5, parseFloat(document.getElementById('set-max-daily-loss').value) || 3.0);
    s.maxDailyProfitPct = Math.max(1, parseFloat(document.getElementById('set-max-daily-profit').value) || 6.0);
    s.maxDrawdownPct = Math.max(2, parseFloat(document.getElementById('set-max-drawdown').value) || 10.0);
    s.maxConsecutiveLosses = Math.max(2, parseInt(document.getElementById('set-max-consec-loss').value) || 4);
    s.minScore = Math.min(95, Math.max(55, parseInt(document.getElementById('set-min-score').value) || 72));
    s.maxSpread = Math.max(0.5, parseFloat(document.getElementById('set-max-spread').value) || 2.2);
    s.slAtrMult = Math.max(0.8, parseFloat(document.getElementById('set-sl-atr').value) || 1.6);
    s.tpAtrMult = Math.max(1.0, parseFloat(document.getElementById('set-tp-atr').value) || 2.4);
    s.maxDuration = Math.max(30, parseInt(document.getElementById('set-max-duration').value) || 600);
    s.cooldown = Math.max(0, parseInt(document.getElementById('set-cooldown').value) || 10);
    s.commissionPerLot = Math.max(0, parseFloat(document.getElementById('set-commission').value) || 7.0);
    s.tickSpeed = parseInt(document.getElementById('set-tick-speed').value) || 1000;
    s.liveApiKey = document.getElementById('set-live-api-key').value.trim();
    s.trailingEnabled = document.getElementById('set-trailing-enabled').checked;
    s.breakEvenEnabled = document.getElementById('set-breakeven-enabled').checked;
    s.volatilityFilter = document.getElementById('set-volatility-filter').checked;
    s.newsBlackout = document.getElementById('set-news-blackout').checked;

    document.querySelectorAll('.pair-toggle-cb').forEach(cb => {
      s.activePairs[cb.dataset.symbol] = cb.checked;
    });

    SettingsStorage.saveSettings(s);
    if (!App.isRunning && App.tradeHistory.length === 0 && App.openPositions.length === 0) {
      App.resetSessionState(false);
    }
    if (App.isRunning) {
      App.startMonitorLoop();
    }
    App.log('SYSTEM', 'SETTINGS', 'تم حفظ الإعدادات.');
    this.toast('تم حفظ الإعدادات بنجاح', 'success');
    this.refreshAll();
  },

  openModal(title, bodyHTML, footerHTML) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    document.getElementById('modal-footer').innerHTML = footerHTML || `<button onclick="UI.closeModal()" class="px-4 py-1.5 rounded-lg bg-terminal-card hover:bg-terminal-hover text-slate-200 text-xs font-bold cursor-pointer">إغلاق</button>`;
    document.getElementById('custom-modal').classList.remove('hidden');
  },

  closeModal() {
    document.getElementById('custom-modal').classList.add('hidden');
  },

  toast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const colors = {
      success: 'bg-emerald-950/95 border-emerald-500 text-emerald-200',
      error: 'bg-rose-950/95 border-rose-500 text-rose-200',
      warn: 'bg-amber-950/95 border-amber-500 text-amber-200',
      info: 'bg-slate-900/95 border-blue-500 text-blue-200'
    };
    const el = document.createElement('div');
    el.className = `pointer-events-auto px-3.5 py-2.5 rounded-lg border shadow-xl text-xs font-bold transition-all ${colors[type] || colors.info}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 300);
    }, 4500);
  }
};

window.onload = () => {
  App.init();
};
window.onresize = () => {
  UI.renderPriceChart();
  UI.renderEquityChart();
};
