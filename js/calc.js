(function (root) {
  'use strict';
  function tinh({ fund, managerSharePct = 0, rounding = 1000, people }) {
    const warnings = [];
    const rows = people.map(({ id, name, coef, isManager, hours, bonus = 0 }) => {
      function clean(value, label) {
        if (Number.isFinite(value) && value >= 0) return value;
        warnings.push(name + ' có ' + label + ' không hợp lệ, đã tính bằng 0.');
        return 0;
      }
      coef = clean(coef, 'hệ số');
      hours = clean(hours, 'giờ công');
      bonus = clean(bonus, 'thưởng riêng');
      const weight = clean(coef * hours, 'trọng số');
      return { id, name, coef, isManager, hours, weight, share: 0, bonus, totalRaw: 0, total: 0 };
    });

    const managers = rows.filter(r => r.isManager);
    const sum = (group, key) => group.reduce((acc, row) => acc + row[key], 0);
    const separate = managerSharePct > 0 && sum(managers, 'weight') > 0;
    if (managerSharePct > 0 && !separate) {
      warnings.push('Không có quản lý có giờ công và hệ số dương. Toàn quỹ được chia chung.');
    }
    const poolManager = separate ? fund * managerSharePct / 100 : 0;
    const poolRest = fund - poolManager;
    let unallocated = 0;
    function divide(group, pool, label) {
      if (pool <= 0) return;
      const weight = sum(group, 'weight');
      if (!weight) {
        unallocated += pool;
        warnings.push('Không chia được quỹ ' + label + ' vì tổng giờ công nhân hệ số bằng 0.');
        return;
      }
      for (const row of group) row.share = pool * row.weight / weight;
    }
    divide(managers, poolManager, 'quản lý');
    divide(separate ? rows.filter(r => !r.isManager) : rows, poolRest,
      separate ? 'nhân viên không thuộc nhóm quản lý' : 'chung của tất cả nhân viên');
    for (const row of rows) {
      row.totalRaw = row.share + row.bonus;
      row.total = rounding ? Math.floor(row.totalRaw / rounding + 0.5) * rounding : Math.round(row.totalRaw);
    }
    const totalPaid = sum(rows, 'total');
    const roundingDiff = totalPaid - (fund - unallocated + sum(rows, 'bonus'));
    return { rows, poolManager, poolRest, unallocated, totalPaid, roundingDiff, warnings };
  }
  root.ChiaThuong = root.ChiaThuong || {};
  root.ChiaThuong.tinh = tinh;
})(typeof window !== 'undefined' ? window : globalThis);
