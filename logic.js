/* مُتجدِّد — منطق متتبّع الاشتراكات. بلا أي مكتبة خارجية. */
(function (root) {
  'use strict';
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function toAr(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function toEn(s) {
    return String(s).replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/\u066B/g, '.').replace(/[\u066C\s]/g, '').replace(/[^\d.]/g, '');
  }
  function arPlural(n, f) {
    var m = n % 100;
    if (n === 1) return f.one;
    if (n === 2) return f.two;
    if (m >= 3 && m <= 10) return f.few;
    return f.many;
  }
  var U = {
    sub: { one: 'اشتراك', oneFull: 'اشتراك واحد', two: 'اشتراكين', few: 'اشتراكات', many: 'اشتراك' },
    day: { one: 'يوم', oneFull: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يوم' },
    pound: { one: 'جنيه', oneFull: 'جنيه واحد', two: 'جنيهين', few: 'جنيه', many: 'جنيه' }
  };
  function count(n, unit) { if (n === 1) return unit.oneFull; if (n === 2) return unit.two; return toAr(n) + ' ' + arPlural(n, unit); }
  function money(n) {
    var v = Math.round(Number(n) * 100) / 100;
    var s = (Math.abs(v - Math.round(v)) < 0.005) ? String(Math.round(v)) : v.toFixed(2);
    return toAr(s);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function keyToDate(k) { var p = String(k).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function todayKey() { return dayKey(new Date()); }
  function daysUntil(k, now) {
    var a = keyToDate(k).getTime(), b = keyToDate(dayKey(new Date(now || Date.now()))).getTime();
    return Math.round((a - b) / 86400000);
  }
  var LIMITS = { amount: [1, 100000] };
  // ممنوع أي بيانات دفع: أرقام كروت، CVV، IBAN، أرقام حسابات
  function looksLikePayment(text) {
    var raw = String(text || '');
    var digits = toEn(raw).replace(/[^0-9]/g, '');
    if (digits.length >= 13) return true;
    if (/(cvv|cvc|كود\s*التحقق|رمز\s*التحقق)/i.test(raw)) return true;
    if (/(iban|آيبان|ايبان|رقم\s*الحساب|حساب\s*بنكي|cvv|cvc)/i.test(raw)) return true;
    if (/(كارت|بطاقة|فيزا|ماستر|ميزة)/i.test(raw) && digits.length >= 8) return true;
    return false;
  }
  function validate(f) {
    var errs = [];
    if (looksLikePayment(f.name) || looksLikePayment(f.note)) {
      errs.push('مُتجدِّد بياخد اسم الاشتراك والمبلغ وتاريخ التجديد بس — ممنوع رقم كارت أو CVV أو رقم حساب. التطبيق مش مؤمّن لحفظ بيانات دفع.');
      return errs;
    }
    if (!f.name || !String(f.name).trim()) errs.push('اكتب اسم الاشتراك.');
    if (!f.amount || f.amount < LIMITS.amount[0] || f.amount > LIMITS.amount[1]) errs.push('المبلغ لازم يكون بين ١ و١٠٠٠٠٠ جنيه.');
    if (!f.nextDate) errs.push('حدّد تاريخ التجديد الجاي.');
    return errs;
  }
  function monthlyOf(s) { return s.cycle === 'yearly' ? s.amount / 12 : s.amount; }
  function yearlyOf(s) { return s.cycle === 'yearly' ? s.amount : s.amount * 12; }
  function stats(subs, now) {
    var act = subs.filter(function (s) { return !s.paused; });
    var monthly = act.reduce(function (a, s) { return a + monthlyOf(s); }, 0);
    var yearly = act.reduce(function (a, s) { return a + yearlyOf(s); }, 0);
    var upcoming = act.map(function (s) { return { s: s, days: daysUntil(s.nextDate, now) }; })
      .sort(function (a, b) { return a.days - b.days; });
    return {
      count: act.length, paused: subs.length - act.length,
      monthly: monthly, yearly: yearly,
      next: upcoming.length ? upcoming[0] : null,
      due7: upcoming.filter(function (u) { return u.days <= 7; }).length,
      upcoming: upcoming
    };
  }
  function csv(subs) {
    var head = 'name,amount,cycle,next_renewal,monthly_cost,yearly_cost,status,note';
    var lines = subs.slice().sort(function (a, b) { return String(a.nextDate).localeCompare(String(b.nextDate)); }).map(function (s) {
      var note = String(s.note || '').replace(/"/g, '""');
      return [s.name, s.amount, s.cycle, s.nextDate, monthlyOf(s).toFixed(2), yearlyOf(s).toFixed(2), s.paused ? 'paused' : 'active', '"' + note + '"'].join(',');
    });
    return '\ufeff' + head + '\n' + lines.join('\n') + '\n';
  }
  function normalize(raw) {
    var s = { subs: [] };
    if (raw && Array.isArray(raw.subs)) {
      s.subs = raw.subs.filter(function (x) { return x && x.name && typeof x.amount === 'number'; }).map(function (x) {
        return {
          id: x.id || makeId(), name: String(x.name).slice(0, 40), amount: x.amount,
          cycle: x.cycle === 'yearly' ? 'yearly' : 'monthly',
          nextDate: x.nextDate || todayKey(), note: x.note || '', paused: !!x.paused
        };
      });
    }
    return s;
  }
  function makeId() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) { var a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); }
    return String(Date.now()) + Math.floor(Math.random() * 1000);
  }
  function addMonths(k, n) { var d = keyToDate(k); var day = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() < day) d.setDate(0); return dayKey(d); }
  function renew(s) {
    if (s.cycle === 'yearly') s.nextDate = addMonths(s.nextDate, 12);
    else s.nextDate = addMonths(s.nextDate, 1);
    return s;
  }
  root.MUTA = { looksLikePayment: looksLikePayment, toAr: toAr, toEn: toEn, arPlural: arPlural, count: count, money: money, U: U, LIMITS: LIMITS,
    dayKey: dayKey, keyToDate: keyToDate, todayKey: todayKey, daysUntil: daysUntil, validate: validate,
    monthlyOf: monthlyOf, yearlyOf: yearlyOf, stats: stats, csv: csv, normalize: normalize, makeId: makeId, renew: renew };
})(window);
