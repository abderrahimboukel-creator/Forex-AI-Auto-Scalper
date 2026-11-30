# FOREX AI AUTO SCALPER — Historical Replay foundation

## ما تم إنجازه في هذه المرحلة
- إضافة محرك Replay مستقل `replay-engine.js`.
- تخزين الشموع المكتملة محلياً في IndexedDB مع fallback للاختبارات.
- منع إدخال شمعة الدقيقة التي لم تغلق بعد.
- معالجة الشموع بترتيب زمني، شمعة واحدة في كل callback.
- عدم إتاحة أي شمعة مستقبلية للمعالج؛ `candlesM1` ينتهي عند الشمعة الحالية فقط.
- بناء M5/M15/H1 من الشموع المكتملة فقط، وعدم إظهار إطار أعلى قبل إغلاق مدته بالكامل.
- حفظ بيانات checkpoint/session في IndexedDB.
- جلب ما يصل إلى 5000 شمعة M1 عند طلب ذلك من Twelve Data؛ هذا يعتمد على حدود الخطة وتوفر البيانات لدى المزود.
- اختبار آلي ناجح لتصفية الشمعة غير المكتملة، الترتيب الزمني، منع تسرب المستقبل، وإغلاق أطر M5/M15/H1.

## الملفات
- `www/index.html`: نسخة التطبيق مع تضمين ملف محرك Replay.
- `www/replay-engine.js`: محرك Replay والتخزين المحلي.
- `tests/replay-engine.test.js`: اختبارات آلية.

## واجهة الاستخدام البرمجية
```js
const replay = new HistoricalReplayEngine();
await replay.fetchAndStore('EUR/USD', twelveDataApiKey, { outputsize: 5000 });
const result = await replay.replay({
  symbols: ['EUR/USD'],
  from: Date.UTC(2026, 0, 1),
  to: Date.now(),
  onBar: async ({ symbol, candle, candlesM1, candlesM5, candlesM15, candlesH1, time }) => {
    // تُمرر فقط البيانات المتاحة حتى إغلاق هذه الشمعة.
    // يجب أن يفتح تنفيذ الإشارة على سعر الشمعة التالية، لا على إغلاق شمعة الإشارة.
  },
  onCheckpoint: async cursor => { /* حفظ حالة الاستراتيجية/المحفظة */ }
});
```

## حدود هذه النسخة بوضوح
هذه مرحلة تأسيسية مختبرة لمحرك البيانات التاريخية، وليست بعد نسخة تداول Replay مكتملة. لم يتم بعد توصيل callback بمنطق `StrategyEngine` و`RiskManagementEngine` و`PositionManager` الحالي، ولم تتم كتابة خدمة Android الأصلية التي تنفذ المحرك خارج WebView. لذلك لا ينبغي تشغيلها على أنها تعيد بناء صفقات التطبيق تلقائياً أو أنها تستمر بعد إغلاق التطبيق في هذه المرحلة.

كما أن Replay يعيد محاكاة قرارات الاستراتيجية على بيانات OHLC المتاحة، وليس استرجاع صفقات حقيقية تمت في السوق. عند غياب بيانات دقيقة أو عند وجود فجوات، يجب إبقاء ذلك ظاهراً وعدم اختلاق أسعار.

## الاختبار
من مجلد المشروع:
```bash
node tests/replay-engine.test.js
```
