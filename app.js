(function () {
  'use strict';
  var M = window.MUTA;
  var KEY = 'mutajaddid.subs.v1';
  var $ = function (s) { return document.querySelector(s); };
  function load() { try { return M.normalize(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return M.normalize({}); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  var state = load();

  function arDate(k) {
    try { return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(M.keyToDate(k)); } catch (e) { return k; }
  }
  function dueText(days) {
    if (days < 0) return 'فاتت بـ' + M.count(Math.abs(days), M.U.day);
    if (days === 0) return 'النهاردة';
    return 'باقي ' + M.count(days, M.U.day);
  }

  function renderStats() {
    var st = M.stats(state.subs, Date.now());
    var box = $('#stats');
    if (!st.count && !st.paused) { box.innerHTML = '<p class="empty">لسه مفيش اشتراكات. أول اشتراك بيتضاف من الفورم فوق.</p>'; return; }
    var html = '';
    html += '<div class="stat"><span class="k">التكلفة الشهرية</span><span class="v">' + M.money(st.monthly) + ' جنيه</span><span class="d">الاشتراك السنوي مقسوم على ١٢.</span></div>';
    html += '<div class="stat"><span class="k">التكلفة السنوية</span><span class="v">' + M.money(st.yearly) + ' جنيه</span><span class="d">الشهري مضروب في ١٢.</span></div>';
    html += '<div class="stat"><span class="k">اشتراكات فعّالة</span><span class="v">' + M.count(st.count, M.U.sub) + '</span>' +
      '<span class="d">' + (st.paused ? 'وفيه ' + M.count(st.paused, M.U.sub) + ' موقوف.' : 'مفيش موقوف.') + '</span></div>';
    if (st.next) {
      html += '<div class="stat"><span class="k">أقرب تجديد</span><span class="v">' + escapeHtml(st.next.s.name) + '</span>' +
        '<span class="d">' + arDate(st.next.s.nextDate) + ' · ' + dueText(st.next.days) + '</span></div>';
    }
    if (st.due7) {
      html += '<p class="due">فيه ' + M.count(st.due7, M.U.sub) + ' هيتجدد خلال ٧ أيام.</p>';
    }
    box.innerHTML = html;
  }

  function renderList() {
    var list = $('#list');
    if (!state.subs.length) { list.innerHTML = '<li class="empty">مفيش اشتراكات مسجّلة.</li>'; return; }
    var st = M.stats(state.subs, Date.now());
    var order = st.upcoming.map(function (u) { return u.s.id; });
    var sorted = state.subs.slice().sort(function (a, b) {
      if (a.paused !== b.paused) return a.paused ? 1 : -1;
      return order.indexOf(a.id) - order.indexOf(b.id);
    });
    list.innerHTML = sorted.map(function (s) {
      var days = M.daysUntil(s.nextDate, Date.now());
      var cls = s.paused ? ' paused' : (days < 0 ? ' late' : (days <= 7 ? ' soon' : ''));
      return '<li class="sub' + cls + '">' +
        '<div class="row-main"><b>' + escapeHtml(s.name) + '</b>' +
        '<span class="amt">' + M.money(s.amount) + ' جنيه / ' + (s.cycle === 'yearly' ? 'سنة' : 'شهر') + '</span></div>' +
        '<div class="meta">' + (s.paused ? 'موقوف' : arDate(s.nextDate) + ' · ' + dueText(days)) +
        (s.note ? ' · ' + escapeHtml(s.note) : '') + '</div>' +
        '<div class="row-actions">' +
        '<button type="button" data-renew="' + s.id + '">جدّد</button>' +
        '<button type="button" data-pause="' + s.id + '">' + (s.paused ? 'شغّل' : 'وقّف') + '</button>' +
        '<button type="button" class="del" data-del="' + s.id + '">امسح</button>' +
        '</div></li>';
    }).join('');
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function render() { renderStats(); renderList(); }
  function showErr(m) { $('#err').textContent = m || ''; }

  $('#form').addEventListener('submit', function (ev) {
    ev.preventDefault(); showErr('');
    var amount = M.toEn($('#amount').value);
    var f = { name: $('#name').value.trim(), note: $('#note').value.trim(), amount: amount === '' ? 0 : parseFloat(amount), nextDate: $('#nextDate').value };
    var errs = M.validate(f);
    if (errs.length) { showErr(errs[0]); return; }
    state.subs.push({ id: M.makeId(), name: f.name.slice(0, 40), amount: f.amount, cycle: $('#cycle').value, nextDate: f.nextDate, note: $('#note').value.trim().slice(0, 60), paused: false });
    save();
    $('#name').value = ''; $('#amount').value = ''; $('#note').value = '';
    render(); $('#name').focus();
  });

  document.addEventListener('click', function (ev) {
    var r = ev.target.closest('[data-renew]');
    if (r) {
      var s1 = state.subs.find(function (x) { return x.id === r.getAttribute('data-renew'); });
      if (s1) { M.renew(s1); save(); render(); }
      return;
    }
    var p = ev.target.closest('[data-pause]');
    if (p) {
      var s2 = state.subs.find(function (x) { return x.id === p.getAttribute('data-pause'); });
      if (s2) { s2.paused = !s2.paused; save(); render(); }
      return;
    }
    var d = ev.target.closest('[data-del]');
    if (d) {
      var id = d.getAttribute('data-del');
      state.subs = state.subs.filter(function (x) { return x.id !== id; });
      save(); render();
    }
  });

  $('#export').addEventListener('click', function () {
    if (!state.subs.length) { showErr('مفيش اشتراكات تتصدّر.'); return; }
    var blob = new Blob([M.csv(state.subs)], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'mutajaddid.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });

  $('#nextDate').value = M.todayKey();
  render();
  if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }
})();
