// Dùng chung cho node tests/chay_test.js và tests/test.html mở trực tiếp.
(function () {
  'use strict';

  const node = typeof process !== 'undefined' && !!process.versions?.node;
  let cases;
  let loadError;
  if (node) {
    globalThis.window = {};
    cases = require('./cases.json');
    try {
      require('../js/calc.js');
    } catch (err) {
      loadError = err.message;
    }
  } else {
    cases = JSON.parse(document.getElementById('cases').textContent);
  }

  function check({ input, expected }) {
    const errors = [];
    function compare(key, actual, wanted, tolerance = 0) {
      if (actual === wanted) return;
      if (tolerance && Number.isFinite(actual) && Math.abs(actual - wanted) <= tolerance) return;
      errors.push(key + ' cần ' + wanted + ', nhận ' + actual);
    }

    // JSON không có NaN. Khôi phục đúng kiểu số, đồng thời tách input khỏi bộ ca.
    const data = JSON.parse(JSON.stringify(input), (key, value) =>
      (key === 'hours' || key === 'coef') && value === 'NaN' ? NaN : value);
    const out = window.ChiaThuong.tinh(data);
    if (!Array.isArray(out?.rows)) return ['Kết quả thiếu mảng rows'];
    compare('Số dòng', out.rows.length, input.people.length);
    compare('totalPaid', out.totalPaid, expected.totalPaid);
    for (const key of ['poolManager', 'poolRest', 'unallocated', 'roundingDiff']) {
      compare(key, out[key], expected[key], 1e-7);
    }
    if (Array.isArray(out.warnings)) compare('Số cảnh báo', out.warnings.length, expected.soWarning);
    else errors.push('Kết quả thiếu mảng warnings');

    const valid = x => Number.isFinite(x) && x >= 0 ? x : 0;
    const weight = p => valid(p.coef) * valid(p.hours);
    input.people.forEach((p, i) => {
      const row = out.rows[i];
      const field = p.id + '.';
      if (!row) {
        errors.push('Thiếu dòng ' + p.id);
        return;
      }
      for (const key of ['id', 'name', 'isManager', 'bonus']) compare(field + key, row[key], p[key]);
      for (const key of ['coef', 'hours']) compare(field + key, row[key], valid(p[key]));
      compare(field + 'weight', row.weight, weight(p), 1e-9);
      // Kiểm tra cả phần chia chưa làm tròn để không bỏ sót sai số bị làm tròn che đi.
      const separate = expected.poolManager > 0;
      const pool = separate && p.isManager ? expected.poolManager : expected.poolRest;
      const sum = input.people.reduce((n, q) =>
        n + (!separate || p.isManager === q.isManager ? weight(q) : 0), 0);
      const share = sum ? pool * weight(p) / sum : 0;
      compare(field + 'share', row.share, share, 1e-7);
      compare(field + 'totalRaw', row.totalRaw, share + p.bonus, 1e-7);
      // Đối chiếu số đồng chính xác, không dùng ngưỡng sai số cho total.
      compare(field + 'total', row.total, expected.totals[p.id]);
    });
    return errors;
  }

  const results = cases.map(test => {
    let errors;
    try {
      if (typeof window.ChiaThuong?.tinh !== 'function') {
        throw new Error(loadError || 'Không nạp được window.ChiaThuong.tinh từ ../js/calc.js');
      }
      errors = check(test);
    } catch (err) {
      errors = [String(err.message || err)];
    }
    return {
      name: test.ten,
      ok: errors.length === 0,
      detail: errors.join(' | ') || 'Đã trả ' + test.expected.totalPaid.toLocaleString('vi-VN') + ' đ'
    };
  });

  const passed = results.filter(r => r.ok).length;
  const success = passed === results.length && passed > 0;
  const summary = passed + '/' + results.length + ' ĐẠT · ' + (results.length - passed) + ' TRƯỢT';
  for (const r of results) {
    const label = r.ok ? 'ĐẠT' : 'TRƯỢT';
    if (node) {
      console.log(label + '  ' + r.name + (r.ok ? '' : ' — ' + r.detail));
    } else {
      const tr = document.getElementById('results').insertRow();
      const status = tr.insertCell();
      status.className = r.ok ? 'ok' : 'bad';
      status.textContent = label;
      tr.insertCell().textContent = r.name;
      tr.insertCell().textContent = r.detail;
    }
  }
  if (node) {
    console.log(summary);
    process.exitCode = success ? 0 : 1;
  } else {
    const status = document.getElementById('summary');
    status.textContent = summary;
    status.className = success ? 'ok' : 'bad';
  }
})();
