(function (app) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const number = n => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 });
  const money = n => number(Math.round(n)) + ' đ';
  const date = value => value.split('-').reverse().join('/');
  const span = p => date(p.start_date) + ' – ' + date(p.end_date);
  const status = p => p.status === 'chot' ? 'Đã chốt' : 'Bản nháp';
  const sumBonus = result => result.rows.reduce((s,r) => s+r.bonus, 0);
  const rounding = p => p.rounding ? money(p.rounding) : 'Không (đến từng đồng)';

  function excel({ shop, p, people, result: r }) {
    const X = window.XLSX;
    const book = X.utils.book_new();
    const sheet = (title, rows, widths, format) => {
      const s = X.utils.aoa_to_sheet(rows);
      s['!cols'] = widths.map(wch => ({ wch }));
      for (const cell of Object.keys(s)) {
        if (s[cell].t === 'n' && format.test(cell)) s[cell].z = '#,##0.00';
      }
      X.utils.book_append_sheet(book, s, title);
    };
    sheet('Bảng chia', [
      [shop, p.name, status(p)], [span(p)], [],
      ['Tên','Vai trò','Hệ số','Giờ','Phần chia (đ)','Thưởng riêng (đ)','Thực nhận (đ)'],
      ...r.rows.map((v,i) => [v.name, people[i].role, v.coef, v.hours, v.share, v.bonus, v.total]),
      ['Tổng','','',r.rows.reduce((s,v) => s + v.hours,0), p.fund-r.unallocated,sumBonus(r),r.totalPaid]
    ], [30,27,13,14,24,23,23], /^[EFG]/);
    sheet('Cách tính', [
      ['Quán',shop], ['Kỳ',p.name], ['Thời gian',span(p)], ['Trạng thái',status(p)],
      ['Quỹ (đ)',p.fund], ['Tỷ lệ quản lý (%)',p.manager_share_pct],
      ['Làm tròn',rounding(p)], ['Quỹ quản lý (đ)',r.poolManager], ['Quỹ còn lại (đ)',r.poolRest],
      ['Không chia được (đ)',r.unallocated], ['Tổng thưởng riêng (đ)',sumBonus(r)],
      ['Đã chia (đ)',r.totalPaid], ['Chênh làm tròn (đ)',r.roundingDiff], [],
      ['Trọng số','Hệ số vai trò × giờ công.'],
      ['Tách quỹ','Nếu tỷ lệ > 0 và quản lý có trọng số dương, quản lý nhận quỹ × tỷ lệ, nhân viên khác nhận phần còn lại.'],
      ['Chia chung','Các trường hợp khác, tất cả cùng chia một quỹ. Nhóm có tổng trọng số 0 sẽ không được chia.'],
      ['Phần chia','Quỹ nhóm × trọng số cá nhân / tổng trọng số nhóm.'],
      ['Thực nhận','Cộng thưởng riêng ngoài quỹ vào phần chia, sau đó làm tròn từng người đến mốc gần nhất, đúng nửa làm tròn lên.'],
      ['Chênh làm tròn','Đã chia − (quỹ − phần không chia được + tổng thưởng riêng).'],
      ...r.warnings.map(w => ['Lưu ý',w])
    ], [29,125], /^B(5|8|9|10|11|12|13)$/);
    X.writeFile(book, 'Chia-thuong-' + p.start_date + '.xlsx');
  }
  function print({shop,p,result:r}) {
    document.getElementById('print').innerHTML = `
      <strong>${esc(shop)}</strong><h1>PHIẾU KÝ NHẬN THƯỞNG</h1>
      <p>${esc(p.name)} · ${span(p)} · ${status(p)}</p>
      <table><thead><tr><th>Tên</th><th>Thực nhận</th><th>Ký nhận</th></tr></thead>
      <tbody>${r.rows.map(v => `<tr><td>${esc(v.name)}</td><td>${money(v.total)}</td><td></td></tr>`).join('')}
      <tr><th>Tổng</th><th>${money(r.totalPaid)}</th><th></th></tr></tbody></table>
      <section><p>Ngày …… tháng …… năm …………</p>
      <div><b>Người lập</b><b>Chủ quán</b></div></section>`;
    window.print();
  }
  Object.assign(app, { esc, number, money, span, status, sumBonus, rounding, excel, print });
})(window.ChiaThuong);