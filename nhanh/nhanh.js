'use strict';

function parseList(text, equal = false) {
  const rows = [];
  const errors = [];
  text.split(/\r\n?|\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    // Match the entire decimal before treating a comma as a column separator.
    const match = /^(.+?)(?:\s*[,;]\s*|\s+)(\d+(?:[.,]\d+)?)$/.exec(line);
    if (match && !/[,;\t]/.test(match[1]) && Number.isFinite(Number(match[2].replace(',', '.')))) {
      rows.push({ name: match[1].trim(), hours: match[2] });
    } else if (equal && !/[,;\t]/.test(line)) {
      rows.push({ name: line, hours: '' });
    } else {
      errors.push(i + 1);
    }
  });
  return { rows, errors };
}

const currencyFormat = new Intl.NumberFormat('vi-VN');
const money = value => currencyFormat.format(value) + 'đ';
const hoursText = value => String(value).replace('.', ',') + 'h';
const sign = value => (value > 0 ? '+' : '') + money(value);
const today = () => new Intl.DateTimeFormat('vi-VN', {
  year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());

function difference(diff) {
  if (!diff) return '';
  return diff > 0 ? 'Sau làm tròn, cần thêm ' + money(diff) + ' để trả đủ như bảng.'
    : 'Sau làm tròn, còn dư ' + money(-diff) + ' chưa chia.';
}

function asText({ shop, date, fund, rows, equal, totalPaid, roundingDiff }) {
  return [
    shop,
    'Chia tip ' + date + ' — Tổng ' + money(fund),
    ...rows.map(r => '• ' + r.name + (equal ? '' : ' (' + hoursText(r.hours) + ')') + ': ' + money(r.total)),
    roundingDiff ? 'Đã chia ' + money(totalPaid) + '. ' + difference(roundingDiff) : ''
  ].filter(Boolean).join('\n');
}

function asImage({ shop, date, fund, rows, equal, totalPaid, roundingDiff }) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const width = 480;
  const font = (size, bold) => (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
  // Wrap names before sizing the canvas so the full list fits in the image.
  function wrap(text, max, size) {
    ctx.font = font(size, true);
    const lines = [];
    let line = '';
    for (const c of text) {
      if (line && ctx.measureText(line + c).width > max) {
        lines.push(line.trim());
        line = '';
      }
      line += c;
    }
    if (line.trim()) lines.push(line.trim());
    return lines;
  }
  const title = wrap(shop, 432, 24);
  const names = rows.map(r => wrap(r.name, equal ? 240 : 177, 19));
  const height = 266 + title.length * 30 + names.reduce((h, lines) => h + 24 + lines.length * 25, 0);
  // Keep long lists within common mobile canvas size limits.
  const scale = Math.min(Math.max(2, window.devicePixelRatio || 1), 3, 16000 / height,
    Math.sqrt(15000000 / (width * height)));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width + 1, height + 1);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'middle';
  let y = 31;
  function draw(text, x, size, bold = false, align = 'left', max = 432) {
    ctx.font = font(size, bold);
    ctx.textAlign = align;
    ctx.fillText(text, x, y, max);
  }
  function rule(weight = 1) {
    ctx.fillStyle = weight === 1 ? '#ccc' : '#000';
    ctx.fillRect(24, y, 432, weight);
    ctx.fillStyle = '#000';
  }
  for (const line of title) {
    draw(line, 24, 24, true);
    y += 30;
  }
  draw('Chia tip ' + date, 24, 18);
  draw(equal ? 'Chia đều' : 'Theo giờ làm', 456, 16, false, 'right');
  y += 37;
  draw('Tổng ' + money(fund), 24, 26, true);
  y += 27;
  rule(2);
  y += 23;
  draw('Tên', 24, 17, true);
  if (!equal) draw('Giờ', 277, 17, true, 'right');
  draw('Nhận', 456, 17, true, 'right');
  y += 21;
  rule();
  rows.forEach((row, i) => {
    y += 25;
    if (!equal) draw(hoursText(row.hours), 277, 17, false, 'right', 65);
    draw(money(row.total), 456, 20, true, 'right', equal ? 181 : 166);
    for (const line of names[i]) {
      draw(line, 24, 19, true);
      y += 25;
    }
    y -= 1;
    rule(i === rows.length - 1 ? 2 : 1);
  });
  y += 28;
  draw('Đã chia', 24, 21, true);
  draw(money(totalPaid), 456, 22, true, 'right', 300);
  y += 29;
  draw('Chênh làm tròn ' + sign(roundingDiff), 24, 16);
  y += 41;
  draw('Chia tip nhanh', width / 2, 15, true, 'center');
  return new Promise((resolve, reject) => canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error('PNG')), 'image/png'));
}

function start() {
  const byId = id => document.getElementById(id);
  const people = byId('people');
  const fund = byId('fund');
  const rounding = byId('rounding');
  const shop = byId('shop');
  const theme = byId('theme');
  const lines = byId('lines');
  const status = byId('status');
  let equal = false;
  let result;
  let busy = false;
  const key = 'chiaNhanh';
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({
        fund: fund.value, equal, rounding: rounding.value, theme: theme.value, shop: shop.value,
        people: Array.from(people.children, el => ({
          name: el.querySelector('.name').value, hours: el.querySelector('.hours').value
        }))
      }));
      byId('storage').textContent = '';
    } catch {
      byId('storage').textContent = 'Trình duyệt không lưu được lần nhập này.';
    }
  }

  function addRow({ name = '', hours = '' } = {}) {
    const row = byId('person').content.firstElementChild.cloneNode(true);
    const input = row.querySelector('.name');
    input.value = name;
    row.querySelector('.hours').value = hours;
    row.querySelector('button').onclick = () => {
      row.remove();
      if (!people.childElementCount) addRow();
      update();
    };
    people.append(row);
    return input;
  }

  function showMode(value) {
    equal = value;
    people.classList.toggle('equal', equal);
    byId('equal').setAttribute('aria-pressed', equal);
    byId('hourly').setAttribute('aria-pressed', !equal);
    lines.placeholder = equal ? 'Minh Anh\nLan' : 'Minh Anh 8\nLan 7,5';
    byId('pasteError').textContent = '';
  }

  function formatFund() {
    const caret = fund.selectionStart;
    const right = fund.value.slice(caret).replace(/\D/g, '').length;
    const digits = fund.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    fund.value = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    fund.classList.toggle('long', digits.length > 8);
    fund.classList.toggle('extra', digits.length > 11);
    let pos = fund.value.length;
    for (let n = right; n > 0 && pos; pos--) {
      if (fund.value[pos - 1] !== '.') n--;
    }
    fund.setSelectionRange(pos, pos);
  }

  function update() {
    save();
    status.textContent = '';
    byId('manual').hidden = true;
    result = null;
    const total = Number(fund.value.replace(/\./g, ''));
    const members = [];
    let missing = 0;
    let invalid = false;
    Array.from(people.children).forEach((el, id) => {
      const input = el.querySelector('.name');
      const time = el.querySelector('.hours');
      const name = input.value.trim();
      const value = time.value.trim();
      const hours = equal ? 1 : Number(value.replace(',', '.'));
      input.setAttribute('aria-label', 'Tên người ' + (id + 1));
      time.setAttribute('aria-label', 'Giờ làm của ' + (name || 'người ' + (id + 1)));
      el.querySelector('button').setAttribute('aria-label', 'Xóa ' + (name || 'dòng ' + (id + 1)));
      const bad = Boolean(name && !equal && value &&
        (!/^\d+(?:[.,]\d*)?$/.test(value) || !Number.isFinite(hours * Math.max(1, total))));
      time.setAttribute('aria-invalid', bad);
      if (!name) return;
      if (bad) invalid = true;
      if (!equal && !value) missing++;
      members.push({ id, name, hours, coef: 1, isManager: false, bonus: 0 });
    });
    byId('count').textContent = members.length + ' người';
    const cards = byId('cards');
    const summary = byId('summary');
    const note = byId('note');
    cards.replaceChildren();
    note.textContent = '';
    let message = '';
    if (!Number.isSafeInteger(total)) message = 'Số tiền quá lớn, vui lòng kiểm tra lại.';
    else if (invalid) message = 'Kiểm tra ô giờ được đánh dấu. Ví dụ 7,5 hoặc 8.';
    else if (members.length && !equal && !members.some(m => m.hours)) message = 'Nhập giờ để chia';
    else if (!total) message = 'Nhập tổng tiền để xem kết quả.';
    else if (!members.length) message = 'Nhập tên người nhận để chia tip.';
    summary.textContent = message;
    if (!message) {
      const split = window.ChiaThuong.tinh({
        fund: total, managerSharePct: 0, rounding: Number(rounding.value), people: members
      });
      result = { ...split, fund: total, equal, shop: shop.value.trim() };
      for (const r of split.rows) {
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = '<div class="row"><b></b><strong></strong></div><div class="track"><div></div></div>';
        const label = card.querySelector('b');
        label.textContent = r.name;
        if (!equal) {
          const detail = document.createElement('small');
          detail.textContent = ' · ' + hoursText(r.hours);
          label.append(detail);
        }
        card.querySelector('strong').textContent = money(r.total);
        card.querySelector('.track div').style.width = (r.totalRaw / total * 100) + '%';
        cards.append(card);
      }
      const paid = document.createElement('b');
      paid.textContent = 'Đã chia ' + money(split.totalPaid) + ' / Tổng ' + money(total) + ',';
      summary.append(paid, 'chênh làm tròn ' + sign(split.roundingDiff));
      note.textContent = [difference(split.roundingDiff),
        missing ? missing + ' người chưa nhập giờ, đang tính 0 giờ.' : ''].filter(Boolean).join(' ');
    }
    byId('copy').disabled = !result;
    byId('image').disabled = !result || busy;
  }

  function batch(open) {
    byId('batch').hidden = !open;
    byId('paste').setAttribute('aria-expanded', open);
    byId('pasteError').textContent = '';
    if (open) lines.focus();
    else lines.value = '';
  }

  function load(data) {
    theme.value = ['light','dark'].includes(data.theme) ? data.theme : 'auto';
    document.documentElement.dataset.theme = theme.value;
    fund.value = data.fund || '';
    formatFund();
    rounding.value = ['0','500'].includes(data.rounding) ? data.rounding : '1000';
    shop.value = data.shop || '';
    showMode(data.equal === true);
    batch(false);
    people.replaceChildren();
    const rows = Array.isArray(data.people) ? data.people.filter(p => p && typeof p.name === 'string') : [];
    (rows.length ? rows : [{}, {}]).forEach(addRow);
    update();
  }

  byId('equal').onclick = () => { showMode(true); update(); };
  byId('hourly').onclick = () => { showMode(false); update(); };
  fund.oninput = () => { formatFund(); update(); };
  people.oninput = rounding.onchange = shop.oninput = update;
  theme.onchange = () => {
    document.documentElement.dataset.theme = theme.value;
    save();
  };
  byId('add').onclick = () => { addRow().focus(); update(); };
  byId('paste').onclick = () => batch(byId('batch').hidden);
  byId('cancel').onclick = () => batch(false);
  byId('insert').onclick = () => {
    const { rows, errors } = parseList(lines.value, equal);
    if (errors.length || !rows.length) {
      byId('pasteError').textContent = errors.length
        ? 'Kiểm tra dòng ' + errors.join(', ') + (equal ? '. Mỗi dòng một tên.' : '. Ví dụ Minh Anh 7,5.')
        : 'Dán danh sách trước khi thêm.';
      return;
    }
    for (const el of Array.from(people.children)) {
      if (!el.querySelector('.name').value.trim() && !el.querySelector('.hours').value.trim()) el.remove();
    }
    rows.forEach(addRow);
    batch(false);
    update();
  };
  byId('reset').onclick = () => {
    if (confirm('Xóa số tiền và danh sách để chia lại từ đầu?')) {
      load({ theme: theme.value });
      fund.focus();
    }
  };
  byId('copy').onclick = async () => {
    const text = asText({ ...result, date: today() });
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Đã sao chép. Bạn có thể dán vào Zalo.';
    } catch {
      const manual = byId('manual');
      manual.value = text;
      manual.hidden = false;
      manual.focus();
      manual.select();
      status.textContent = 'Hãy chọn Sao chép cho phần chữ bên dưới.';
    }
  };

  byId('image').onclick = async () => {
    const date = today();
    busy = true;
    byId('image').disabled = true;
    status.textContent = 'Đang tạo ảnh…';
    try {
      const blob = await asImage({ ...result, date });
      const name = 'chia-tip-' + date.replace(/\//g, '-') + '.png';
      if (navigator.share && navigator.canShare && window.File) {
        try {
          const files = [new File([blob], name, { type: 'image/png' })];
          if (navigator.canShare({ files })) {
            await navigator.share({ files });
            status.textContent = '';
            return;
          }
        } catch (error) {
          if (error.name === 'AbortError') {
            status.textContent = '';
            return;
          }
        }
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      status.textContent = 'Đã tạo ảnh PNG để gửi Zalo.';
    } catch {
      status.textContent = 'Không tạo được ảnh. Hãy thử Sao chép chữ.';
    } finally {
      busy = false;
      byId('image').disabled = !result;
    }
  };

  let data;
  try { data = JSON.parse(localStorage.getItem(key)); } catch { /* Storage may be unavailable. */ }
  load(data || {});
}

if (typeof module !== 'undefined' && module.exports) module.exports = { parseList, asText };
if (typeof window !== 'undefined') start();
