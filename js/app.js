(function (C) {
  'use strict';
  const { store:S, money, number, esc, span, status, sumBonus } = C;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const pages = {home:'Tổng quan', staff:'Nhân viên', split:'Chia thưởng', history:'Lịch sử', output:'Xuất'};
  const themes = {auto:'Theo máy', light:'Sáng', dark:'Tối'};
  const paths = {
    home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    staff:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M8.5 3a4 4 0 1 0 .01 0 M16 4a4 4 0 0 1 0 7 M18 14q4 1 4 6',
    split:'M4 3h16v18H4z M8 7h8 M8 12h1m3 0h.1m3 0h1M8 16h1m3 0h.1m3 0h1',
    history:'M3 5v5h5 M3 10a9 9 0 1 1 2 8 M12 7v5l3 2',
    output:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    auto:'M3 4h18v13H3z M12 17v3M8 20h8',
    light:'M12 7a5 5 0 1 0 .01 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5M18.5 18.5 20 20M4 20l1.5-1.5M18.5 5.5 20 4',
    dark:'M21 14A9.5 9.5 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z',
    plus:'M5 12h14 M12 5v14', close:'M6 6l12 12M6 18 18 6', down:'M6 9l6 6 6-6',
    shop:'M3 10l2-7h14l2 7q-3 5-6 0-3 5-6 0-3 5-6 0M5 12v9h14v-9M10 21v-6h4v6',
    arrow:'M4 12h16m-6-6 6 6-6 6', edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
    file:'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h5',
    check:'M4 12l5 5L20 6', wallet:'M3 7l14-4v4M3 7h18v14H3zM21 12h-6v4h6',
    play:'M9 8l7 4-7 4ZM12 2a10 10 0 1 0 .01 0',
    print:'M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z',
    copy:'M8 8h13v13H8zM16 5V3H3v13h2', lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3'
  };
  const icon = k => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const btn = (action,label,cls='soft',symbol='',id='') =>
    `<button type="button" class="${cls}" data-act="${action}" data-id="${id}">${symbol ? icon(symbol) : ''}${label}</button>`;
  const go = (k,label) => `<button class="plain" data-go="${k}">${label} ${icon('arrow')}</button>`;
  const options = (rows,value) => rows.map(r => `<option value="${r.id}" ${r.id === value ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
  const tag = p => `<span class="tag ${p.status}">${status(p)}</span>`;
  const dialog = $('#dialog');
  let db, shop, page = 'home', draft, outputId, dirty = false, busy = false, toastTimer, submitModal;
  let theme = 'auto';
  const now = () => new Date().toISOString();
  const roles = () => db.roles.filter(r => r.store_id === shop.id && r.sort >= 0).sort((a,b) => a.sort-b.sort);
  const roleOf = e => db.roles.find(r => r.id === e.role_id);
  const employees = () => db.employees.filter(e => e.store_id === shop.id)
    .sort((a,b) => a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name,'vi'));
  const active = () => employees().filter(e => e.active);
  const periods = () => db.periods.filter(p => p.store_id === shop.id).sort((a,b) => b.created_at.localeCompare(a.created_at));
  const byPeriod = id => periods().find(p => p.id === id);
  function notify(text) {
    clearTimeout(toastTimer);
    $('#toast').textContent = text;
    $('#toast').hidden = false;
    toastTimer = setTimeout(() => $('#toast').hidden = true, 4400);
  }
  function setTheme(t) {
    theme = Object.hasOwn(themes,t) ? t : 'auto';
    document.documentElement.dataset.theme = theme;
    $('#theme').innerHTML = icon(theme) + '<span>' + themes[theme] + '</span>' + icon('down');
    $('#themes').innerHTML = Object.entries(themes).map(([k,v]) => btn('theme',v,'plain '+(theme===k?'current':''),k,k)).join('');
    try { localStorage.setItem('chia-thuong.theme',theme); } catch {}
  }
  function modal(title,body,submit='',action=null) {
    submitModal = action;
    dialog.innerHTML = `<form><div class="line"><h2 id="dialogTitle">${title}</h2>
      <button type="button" data-act="close" class="plain" aria-label="Đóng">${icon('close')}</button></div>
      ${body}<p class="warn" id="modalError" role="alert" hidden></p>
      ${submit ? `<div class="actions end">${btn('close','Hủy','plain')}<button class="primary">${submit}</button></div>` : ''}
      </form>`;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('input,textarea')?.focus();
  }
  function report(e) {
    const message = e.message || 'Không thực hiện được. Vui lòng thử lại.';
    if (dialog.open) {
      $('#modalError').hidden = false;
      $('#modalError').textContent = message;
    } else notify(message);
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    try {
      const result = task();
      if (result?.then) {
        $('#main').inert = true;
        dialog.inert = true;
        await result;
      }
    } catch (e) { report(e); }
    finally { busy = false; $('#main').inert = false; dialog.inert = false; }
  }
  function check(condition,message) { if (!condition) throw new Error(message); }
  function confirmLeave() { return !dirty || confirm('Kỳ này có thay đổi chưa lưu. Bạn muốn bỏ thay đổi?'); }
  function makeShop(name,sample=false) {
    const next = structuredClone(db);
    const s = {id:S.id(), name, created_at:now()};
    next.stores.push(s);
    const list = [['Quản lý',2],['Nhân viên chính',1.5],['Nhân viên',1],['Part-time',1],['Thử việc',0.5]]
      .map(([name,coef],sort) => ({ id:S.id(), store_id:s.id, name, coef, is_manager:sort === 0, sort }));
    next.roles.push(...list);
    if (sample) {
      const p = { ...newPeriod(s.id), name:'Thưởng tháng này', fund:12500000, manager_share_pct:20 };
      next.periods.push(p);
      [['Minh Anh',0,185],['Gia Bảo',1,172],['Thu Hà',1,168],['Quốc Huy',2,160],
        ['Khánh Linh',2,152],['Bảo Ngọc',3,96],['Hoàng Nam',3,85],['Mai Chi',4,72]]
        .forEach(([name,i,hours],j) => {
          const id = S.id();
          next.employees.push({id,store_id:s.id,name,role_id:list[i].id,note:'',active:true,
            created_at:new Date(Date.now()+j).toISOString()});
          next.entries.push({id:S.id(),period_id:p.id,employee_id:id,hours,bonus:j===2?200000:0});
        });
    }
    return commit(next,s.id).then(() => navigate(sample?'split':'staff',sample?periods()[0].id:null,true));
  }
  function newPeriod(store_id) {
    const t = new Date(), y = t.getFullYear(), m = t.getMonth()+1;
    const prefix = y+'-'+String(m).padStart(2,'0')+'-';
    return { id:S.id(), store_id, name:'Thưởng tháng '+m+'/'+y, start_date:prefix+'01',
      end_date:prefix+new Date(y,m,0).getDate(), fund:0, manager_share_pct:0, rounding:1000, status:'nhap', created_at:now() };
  }
  function selectShop(id) {
    shop = db.stores.find(s => s.id === id) || db.stores[0];
    outputId = null;
    try { if (shop) localStorage.setItem('chia-thuong.shop',shop.id); } catch {}
  }
  async function commit(next,id=shop?.id) {
    db = await S.save(next);
    selectShop(id);
    dialog.close();
  }
  function getDraft(p,copy=false) {
    const target = !p || copy ? newPeriod(shop.id) : {...p};
    const source = p ? db.entries.filter(e => e.period_id === p.id) : [];
    if (copy) Object.assign(target,{ name:p.name+' (bản sao)', fund:p.fund, rounding:p.rounding, manager_share_pct:p.manager_share_pct });
    const list = p && !copy ? employees().filter(e => source.some(v => v.employee_id === e.id)) : active();
    const entries = list.map(e => {
      const prev = source.find(r => r.employee_id === e.id);
      if (!copy && prev) return {...prev};
      return {id:S.id(), period_id:target.id, employee_id:e.id, hours:prev?.hours || 0, bonus:0};
    });
    return {p:target, entries};
  }
  function calculate({p,entries}) {
    const people = entries.map(v => {
      const e = db.employees.find(e => e.id === v.employee_id), r = roleOf(e);
      return {id:e.id,name:e.name,role:r.name,coef:r.coef,isManager:r.is_manager,hours:v.hours,bonus:v.bonus};
    });
    return {shop:shop.name,p,people,result:C.tinh({fund:p.fund,managerSharePct:p.manager_share_pct,rounding:p.rounding,people})};
  }
  function guide() {
    return `<ol class="steps">${[
      ['shop','Tạo quán','Đặt tên quán của bạn.'],
      ['staff','Thêm nhân viên','Chọn vai trò và hệ số.'],
      ['wallet','Nhập quỹ','Chọn kỳ và số tiền.'],
      ['split','Chia thưởng','Điền giờ công, xem kết quả.'],
      ['file','Chốt và xuất','Tải Excel hoặc in phiếu.']
    ].map(([k,title,desc],i) => `<li><div>${icon(k)}<small>0${i+1}</small></div><b>${title}</b><span>${desc}</span></li>`).join('')}</ol>`;
  }
  const createButtons = () => `<div class="actions">${btn('addShop','Tạo quán','primary','plus')}

    ${btn('sample','Dùng dữ liệu mẫu','outline','play')}</div>`;
  function heading(title,actions='') {
    return `<div class="line heading"><h1>${title}</h1>${actions}</div>`;
  }
  function welcome() {
    return heading('Tổng quan')+`<section class="hero">
      <div><h2>Chia thưởng cho cả đội</h2>
      <p>Nhập quỹ thưởng và giờ công. Xem ngay số tiền mỗi người nhận, xuất Excel hoặc in phiếu ký nhận.</p>
      ${createButtons()}</div>${art()}</section>
      <section class="guide"><h2>Hướng dẫn nhanh</h2>${guide()}</section>`;
  }
  function home() {
    if (!shop) return welcome();
    const ps = periods(), p = ps[0], n = active().length;
    return heading('Tổng quan',`<div class="actions shops"><label>${icon('shop')}
      <select aria-label="Quán đang chọn" id="shops">${options(db.stores,shop.id)}</select></label>
      ${btn('addShop','Thêm quán','outline','plus')}</div>`)+`
      <section class="hero">
        <div><strong class="kicker">${n} nhân viên đang làm</strong><h2>${esc(shop.name)}</h2>
        ${p ? `<p>Kỳ gần nhất · ${esc(p.name)}<br><strong>${money(calculate(getDraft(p)).result.totalPaid)}</strong> thực nhận</p>` :
          `<p>${n?'Nhập quỹ và giờ công để chia thưởng kỳ đầu tiên.':'Thêm nhân viên để bắt đầu chia thưởng.'}</p>`}
        <div class="actions">${btn('new','Chia thưởng kỳ mới','primary','plus')}
        ${!n ? btn('addStaff','Thêm nhân viên','outline','staff') : p?btn('open','Xem kỳ gần nhất','outline','file',p.id):''}</div></div>
        ${art()}</section>
      <div class="line section"><h2>Các kỳ gần đây</h2>${go('history','Lịch sử')}</div>
      ${ps.length?historyList(ps.slice(0,3)):'<p>Chưa có kỳ đã lưu.</p>'}`;
  }
  function initial(name) {
    return `<span class="avatar" aria-hidden="true">${esc(name.trim().split(/\s+/).pop()[0].toUpperCase())}</span>`;
  }
  function staff() {
    const emp = employees(), current = active();
    const list = rows => rows.map(e => `<button class="person" data-act="editStaff" data-id="${e.id}">${initial(e.name)}
      <span><b>${esc(e.name)}</b><small>${esc(roleOf(e).name)} ${e.note?' · '+esc(e.note):''}</small></span>${icon('edit')}</button>`).join('');
    return heading('Nhân viên',btn('addStaff','Thêm nhân viên','primary','plus'))+`<div class="columns">
      <section class="card"><h2>Đang làm (${current.length})</h2>
      ${list(current)||'<p>Chưa có nhân viên. Hãy thêm người đầu tiên.</p>'}
      ${current.length < emp.length ? `<details><summary>Đã nghỉ và hồ sơ cũ (${emp.length-current.length})</summary>
      ${list(emp.filter(e=>!e.active))}</details>`:''}</section>
      <section class="card"><div class="line"><h2>Vai trò</h2>${btn('addRole','Thêm','soft','plus')}</div>
      ${roles().map(r => `<button class="person" data-act="editRole" data-id="${r.id}"><span>${esc(r.name)}
        ${r.is_manager?'<small>Nhóm quản lý</small>':''}</span><b>× ${number(r.coef)}</b>${icon('edit')}</button>`).join('')}
      <p>Trọng số mỗi người bằng giờ công nhân với hệ số vai trò.</p></section></div>`;
  }

  function textField(label,value='',key='name') {
    return `<label>${label}<input name="${key}" required maxlength="140" value="${esc(value)}"></label>`;
  }
  const lockedIds = () => {
    const ps = new Set(periods().filter(p => p.status === 'chot').map(p => p.id));
    return new Set(db.entries.filter(v => ps.has(v.period_id)).map(v => v.employee_id));
  };
  // Giữ nguyên khóa ngoại của kỳ đã chốt. Chỉ chuyển các kỳ nháp sang hồ sơ mới.
  function updateEmployee(next,e,values,locked) {
    if (locked.has(e.id) && (values.name !== e.name || values.role_id !== e.role_id)) {
      const newId = S.id();
      next.employees.push({...e,...values,id:newId});
      e.active = false;
      const drafts = new Set(next.periods.filter(p => p.status === 'nhap').map(p => p.id));
      for (const v of next.entries) {
        if (v.employee_id === e.id && drafts.has(v.period_id)) v.employee_id = newId;
      }
    } else Object.assign(e,values);
  }
  function employeeForm(id) {
    const e = employees().find(e => e.id === id), locked = lockedIds();
    const oldRole = e && roleOf(e);
    const roleId = oldRole?.sort < 0 ? roles().find(r => r.sort === -oldRole.sort-1)?.id : oldRole?.id;
    modal(e?'Sửa nhân viên':'Thêm nhân viên',textField('Họ và tên',e?.name)+`
      <label>Vai trò<select name="role_id" required>${options(roles(),roleId || roles()[2].id)}</select></label>
      <label>Ghi chú<textarea name="note" rows="2" maxlength="500">${esc(e?.note)}</textarea></label>
      ${e?`<label class="check"><input name="active" type="checkbox" ${e.active?'checked':''}>Đang làm việc</label>
        <small>Bỏ chọn để cho nghỉ việc. Các kỳ cũ vẫn được giữ.</small>`:''}
      ${locked.has(id)?'<small>Khi đổi tên hoặc vai trò, hồ sơ cũ sẽ được giữ cho kỳ đã chốt.</small>':''}`,
      'Lưu nhân viên',async f => {
        const next = structuredClone(db);
        const values = {name:f.name.trim(),role_id:f.role_id,note:f.note.trim(),active:!e || !!f.active};
        check(values.name,'Hãy nhập tên nhân viên.');
        if (e) updateEmployee(next,next.employees.find(r => r.id === id),values,locked);
        else next.employees.push({id:S.id(),store_id:shop.id,created_at:now(),...values});
        await commit(next);
        navigate('staff',null,true);
      });
  }
  function roleForm(id) {
    const role = roles().find(r=>r.id === id);
    modal(role?'Sửa vai trò':'Thêm vai trò',textField('Tên vai trò',role?.name)+`
      <label>Hệ số<input name="coef" inputmode="decimal" required value="${decimalInput(role?.coef ?? 1)}"></label>
      <label class="check"><input type="checkbox" name="manager" ${role?.is_manager?'checked':''}>Thuộc nhóm quản lý</label>
      <small>Áp dụng cho kỳ mới và kỳ nháp. Kỳ đã chốt giữ hệ số cũ.</small>`,'Lưu vai trò',async f => {
        const next = structuredClone(db);
        const values = {name:f.name.trim(),coef:decimal(f.coef),is_manager:!!f.manager};
        check(values.name && Number.isFinite(values.coef),'Nhập tên và hệ số không âm, ví dụ 1,5.');
        const old = next.roles.find(r=>r.id === id);
        const affected = next.employees.filter(e => e.role_id === id);
        const locked = lockedIds();
        if (!old) next.roles.push({...values,id:S.id(),store_id:shop.id,sort:roles().length});
        else if (affected.some(e => locked.has(e.id)) && Object.keys(values).some(k => old[k] !== values[k])) {
          const newRole = {...old,...values,id:S.id()};
          old.sort = -1 - old.sort;
          next.roles.push(newRole);
          for (const e of affected) if (e.active || !locked.has(e.id)) {
            updateEmployee(next,e,{...e,role_id:newRole.id},locked);
          }
        } else Object.assign(old,values);
        await commit(next);
        render();
      });
  }
  function historyList(list) {
    return `<div class="card history">${list.map(p => `<div class="record">
      <div><b>${esc(p.name)}</b><small>${span(p)}</small></div>${tag(p)}
      <strong>${money(calculate(getDraft(p)).result.totalPaid)}</strong>
      <div class="actions">${btn('open','Mở','soft','',p.id)}${btn('duplicate','Nhân bản','outline','copy',p.id)}
      ${btn('output','Xuất','outline','output',p.id)}</div></div>`).join('')}</div>`;
  }
  function history() {
    const ps = periods();
    return heading('Lịch sử',btn('new','Chia thưởng kỳ mới','primary','plus'))+
      (ps.length?historyList(ps):'<p>Các kỳ đã lưu sẽ xuất hiện tại đây.</p>');
  }
  function decimalInput(n) {
    return n.toLocaleString('vi-VN',{ useGrouping:false, maximumFractionDigits:6 });
  }
  function decimal(s) {
    const v = String(s).trim();
    return /^\d+(?:[.,]\d{0,6})?$/.test(v) && +v.replace(',','.') <= Number.MAX_SAFE_INTEGER ? +v.replace(',','.') : NaN;
  }
  function parseMoney(s) {
    const v = s.trim();
    if (!v) return 0;
    if (!/^[\d.]+$/.test(v)) return NaN;
    const n = Number(v.replaceAll('.',''));
    return Number.isSafeInteger(n)?n:NaN;
  }
  function field(label,key,value,type='text',extra='') {
    return `<label>${label}<input data-key="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  }
  function summary(p,r) {
    const box = (title,value,cls='') => `<div class="${cls}"><small>${title}</small><strong>${value}</strong></div>`;
    const diff = r.roundingDiff;
    return `<div class="metrics">${box('Quỹ thưởng',money(p.fund))}${box('Đã chia',money(r.totalPaid),'paid')}
      ${box('Chênh làm tròn',(diff>0?'+':'')+ number(+diff.toFixed(6))+' đ')}
      ${box('Không chia được',number(+r.unallocated.toFixed(6))+' đ',r.unallocated?'alert':'')}</div>
      ${r.warnings.length?`<div class="warn">${r.warnings.map(esc).join('<br>')}</div>`:''}`;
  }
  function table({people,result:r},editing=false) {
    const input = (key,i,person) => `<input aria-label="${key==='hours'?'Giờ công':'Thưởng riêng'} của ${esc(person.name)}"
      data-key="${key}" data-index="${i}" inputmode="${key==='hours'?'decimal':'numeric'}"
      placeholder="0" value="${person[key]?(key==='hours'?decimalInput(person[key]):number(person[key])):''}">`;
    return `<table class="pay"><thead><tr><th>Tên</th><th>Vai trò</th><th>Hệ số</th><th>Giờ</th><th>Phần chia</th><th>Thưởng riêng</th><th>Thực nhận</th></tr></thead>
      <tbody>${people.map((v,i) => `<tr>
      <td class="name">${initial(v.name)}<b>${esc(v.name)}</b></td><td class="role">${esc(v.role)}</td>
      <td class="coef" data-label="Hệ số">${number(v.coef)}</td>
      <td class="hours" data-label="Giờ">${editing?input('hours',i,v):number(v.hours)}</td>
      <td class="share" data-label="Phần chia">${money(r.rows[i].share)}</td>
      <td class="bonus" data-label="Thưởng riêng">${editing?input('bonus',i,v):money(v.bonus)}</td>
      <td class="payable" data-label="Thực nhận"><b>${money(r.rows[i].total)}</b><div class="track"><div style="width:${ratio(r,i)}%"></div></div></td>
      </tr>`).join('')}</tbody></table>`;
  }
  function ratio(r,i) { return r.totalPaid ? 100*r.rows[i].total/r.totalPaid : 0; }
  function split() {
    if (!draft?.entries.length) return heading('Chia thưởng')+`<section class="card"><h2>Thêm nhân viên đầu tiên</h2>
      <p>Cần có nhân viên đang làm để nhập giờ công.</p>${btn('addStaff','Thêm nhân viên','primary','plus')}</section>`;
    const data = calculate(draft), {p,result:r} = data, locked = p.status==='chot';
    return heading('Chia thưởng',`<div class="actions"><span id="state">${dirty?'Chưa lưu':tag(p)}</span>
      ${byPeriod(p.id)?btn('output','Xuất','outline','output',p.id):''}</div>`)+`
      <fieldset class="card fields" ${locked?'disabled':''}>
      ${field('Tên kỳ','name',p.name,'text','maxlength="140" required')}
      ${field('Từ ngày','start_date',p.start_date,'date','required')}
      ${field('Đến ngày','end_date',p.end_date,'date','required')}
      ${field('Quỹ thưởng (đ)','fund',number(p.fund),'text','inputmode="numeric"')}
      ${field('Dành riêng cho quản lý (%)','manager_share_pct',number(p.manager_share_pct),'text','inputmode="decimal"')}
      <label>Làm tròn<select data-key="rounding">${options([0,500,1000].map(id => ({id,name:C.rounding({rounding:id})})),p.rounding)}</select></label>
      </fieldset>
      <div id="summary" aria-live="polite">${summary(p,r)}</div>
      <section class="card gridcard"><div class="line">
        <h2>Giờ công và tiền thưởng (${r.rows.length})</h2>${locked?'':btn('paste','Dán từ Excel','soft','copy')}</div>
        <p>Thưởng riêng cộng thêm ngoài quỹ. Chỉ làm tròn thực nhận sau khi cộng.</p>
        ${table(data,!locked)}
        <div id="sum"></div>
        <div class="line totals"><span><small>Đã chia</small><strong id="liveTotal"></strong></span><div class="actions">
        ${locked?btn('unlock','Mở lại kỳ','outline')+btn('output','Xuất kết quả','primary','output',p.id)
          :btn('save','Lưu nháp','outline','file')+btn('lock','Chốt kỳ','primary','lock')}</div></div>
      </section>`;
  }
  function totals(r) {
    $('#sum').textContent = number(r.rows.reduce((s,v)=>s+v.hours,0))+' giờ · Thưởng riêng '+money(sumBonus(r));
    $('#liveTotal').textContent = $('[aria-invalid="true"]')?'—':money(r.totalPaid);
  }
  function refresh() {
    const {p,result:r} = calculate(draft);
    dirty = true;
    $('#state').textContent = 'Chưa lưu';
    const invalid = $('[aria-invalid="true"]');
    $('#summary').innerHTML = invalid?'<div class="warn">Ô viền đỏ chưa hợp lệ. Hãy nhập số không âm, tiền nguyên đồng và tỷ lệ từ 0 đến 100.</div>':summary(p,r);
    $$('.pay tbody tr').forEach((tr,i) => {
      tr.querySelector('.share').textContent = invalid?'—':money(r.rows[i].share);
      tr.querySelector('.payable b').textContent = invalid?'—':money(r.rows[i].total);
      tr.querySelector('.track div').style.width = (invalid?0:ratio(r,i))+'%';
    });
    totals(r);
  }
  function editInput(el) {
    const {key,index} = el.dataset;
    const amount = ['fund','bonus'].includes(key);
    let value = el.value;
    if (amount) {
      value = parseMoney(value);
      if (Number.isFinite(value) && el.value) {
        const pos = el.selectionStart;
        const tail = el.value.slice(pos).replace(/\D/g,'').length;
        el.value = number(value);
        let i = el.value.length, remaining = tail;
        while (i>0 && remaining) if (/\d/.test(el.value[--i])) remaining--;
        el.setSelectionRange(i,i);
      }
    } else if (['manager_share_pct','hours','rounding'].includes(key)) value = decimal(value||'0');
    const valid = typeof value==='string' || (Number.isFinite(value) && (key!=='manager_share_pct' || value<=100));
    el.setAttribute('aria-invalid', String(!valid));
    (index===undefined?draft.p:draft.entries[index])[key] = valid?value:0;
    refresh();
  }
  async function savePeriod(state) {
    const {p,entries} = draft;
    const invalid = $('[aria-invalid="true"]');
    invalid?.focus();
    check(!invalid,'Kiểm tra các ô viền đỏ.');
    check(p.name.trim() && p.start_date && p.end_date && p.start_date <= p.end_date,'Kiểm tra tên kỳ và thứ tự ngày bắt đầu, kết thúc.');
    const {result:r} = calculate(draft);
    check(Number.isSafeInteger(r.totalPaid),'Tổng thực nhận quá lớn.');
    if (state==='chot' && !confirm([...r.warnings,'Chốt kỳ với tổng thực nhận '+money(r.totalPaid)+'? Bạn có thể mở lại sau.'].join('\n'))) return;
    if (p.status==='chot' && !confirm('Mở khóa kỳ này để chỉnh sửa?')) return;
    const next = structuredClone(db);
    next.periods = next.periods.filter(v => v.id!==p.id).concat({...p,name:p.name.trim(),status:state});
    next.entries = next.entries.filter(v => v.period_id!==p.id).concat(entries);
    await commit(next);
    navigate('split',p.id,true);
    notify(state==='chot'?'Đã chốt kỳ.':'Đã lưu nháp.');
  }
  function paste() {
    modal('Dán từ Excel',`<p>Sao chép hai cột Tên và Giờ từ Excel. Chỉ cập nhật tên khớp duy nhất.</p>
      <textarea name="rows" aria-label="Tên và giờ" placeholder="Minh Anh&#9;160" rows="7" required></textarea>
      <div id="matches" role="status"></div>`,'Cập nhật giờ',f => {
        const matches = parseRows(f.rows);
        check(matches.size,'Chưa có tên nào khớp với giờ hợp lệ.');
        matches.forEach((hours,i) => {
          const el = $('input[data-key="hours"][data-index="'+i+'"]');
          el.value = decimalInput(hours);
          el.setAttribute('aria-invalid','false');
          draft.entries[i].hours = hours;
        });
        dialog.close();
        refresh();
        notify('Đã cập nhật '+matches.size+' người.');
      });
    $('textarea').oninput = e => parseRows(e.target.value);
  }
  function parseRows(text) {
    const norm = s => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
    const names = calculate(draft).people.map(v => norm(v.name));
    const matches = new Map(), seen = new Set(), bad = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [name,h,...extra] = line.split('\t');
      if (['tên','họ và tên'].includes(norm(name)) && norm(h||'').startsWith('giờ')) continue;
      const i = names.indexOf(norm(name)), value = decimal(h);
      if (seen.has(i) || i<0 || names.lastIndexOf(norm(name))!==i || !Number.isFinite(value) || extra.length) {
        bad.push(name || '(thiếu tên)');
        matches.delete(i);
      } else matches.set(i,value);
      seen.add(i);
    }
    $('#matches').textContent = 'Khớp '+matches.size+' người.'+(bad.length?' Bỏ qua vì không khớp tên, trùng hoặc sai giờ: '+bad.join(', '):'');
    return matches;
  }

  function output() {
    const ps = periods(), p = byPeriod(outputId) || ps[0];
    if (!p) return heading('Xuất kết quả')+'<p>Hãy lưu một kỳ để xuất Excel hoặc in phiếu.</p>'+btn('new','Chia thưởng kỳ mới','primary','plus');
    outputId = p.id;
    const data = calculate(getDraft(p));
    return heading('Xuất kết quả',tag(p))+`
      <section class="card"><div class="line">
      <label class="choose">Chọn kỳ<select id="period">${options(ps.map(v=>({...v,name:v.name+' · '+span(v)})),p.id)}</select></label>
      <div class="actions">${btn('excel','Xuất Excel','outline','output')}

      ${btn('print','In phiếu ký nhận','primary','print')}</div></div><small id="xlsxNote" hidden>Chưa tải được thư viện Excel. Bạn vẫn có thể in phiếu.</small></section>
      ${summary(p,data.result)}<section class="card gridcard"><h2>${esc(shop.name)} · ${esc(p.name)}</h2>
      <p>${span(p)} · Thưởng riêng ${money(sumBonus(data.result))}</p>${table(data)}</section>`;
  }
  function updateTools() {
    $('#account').hidden = !S.configured;
    $('#account').disabled = !S.canLogin;
    $('#account').textContent = S.email?'Tài khoản':'Đăng nhập';
    $('#storage').innerHTML = icon(S.email?'check':'auto')+ (S.email?'Lưu trên tài khoản':'Lưu trên máy này')+
      (S.configured && !S.canLogin?' · Chưa tải được đăng nhập':'');
    if ($('#xlsxNote')) {
      $('#xlsxNote').hidden = !!window.XLSX;
      $('[data-act="excel"]').disabled = !window.XLSX;
    }
  }
  function render() {
    $('nav').innerHTML = Object.entries(pages).map(([key,text]) => `<button data-go="${key}"
      ${page===key?'aria-current="page"':''}>${icon(key)}${text}</button>`).join('');
    const pageBody = !shop && page!=='home' ? heading(pages[page])+`<section class="card"><h2>Chọn quán để bắt đầu</h2>
      <p>Tạo quán của bạn hoặc thử trước với 8 nhân viên mẫu.</p>${createButtons()}</section>` :
      ({home,staff,split,history,output})[page]();
    $('#main').innerHTML = (shop && page!=='home'?`<button class="plain breadcrumb" data-go="home">${icon('shop')}${esc(shop.name)}${icon('down')}</button>`:'') + pageBody;
    if (page==='split' && draft?.entries.length) totals(calculate(draft).result);
    updateTools();
  }
  function navigate(target,id,force=false,copy=false) {
    if (!force && !confirmLeave()) return;
    page = target;
    draft = page==='split' && shop ? getDraft(byPeriod(id),copy) : null;
    dirty = !!draft && copy;
    if (page==='output') outputId = id;
    render();
    window.scrollTo(0,0);
  }
  function account() {
    if (S.email) {
      modal('Tài khoản',`<p>${esc(S.email)}</p>${btn('upload','Đưa dữ liệu máy này lên tài khoản','primary')}
        <small>Dữ liệu trên máy vẫn được giữ. Nhập lại sẽ tạo thêm bản sao.</small>${btn('logout','Đăng xuất','outline')}`);
    } else {
      modal('Đăng nhập bằng email',`<p>Chúng tôi sẽ gửi liên kết đăng nhập đến email của bạn.</p>
        <label>Email<input type="email" name="email" autocomplete="email" required></label>`,'Gửi liên kết',async f=>{
          await S.login(f.email.trim());
          modal('Kiểm tra email','<p>Mở liên kết trong email để đăng nhập và lưu dữ liệu trên tài khoản.</p>'+btn('close','Đã hiểu','primary'));
        });
    }
  }
  async function importData(raw) {
    if (!confirmLeave() || !confirm('Thêm dữ liệu dưới dạng bản sao? Nhập nhiều lần sẽ tạo quán trùng.')) return;
    const i = db.stores.length;
    db = await S.importData(raw);
    selectShop(db.stores[i].id);
    dialog.close();
    navigate('home',null,true);
    notify('Đã nhập '+(db.stores.length-i)+' quán.');
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([S.backup()],{type:'application/json'}));
    a.download = 'chia-thuong-'+now().slice(0,10)+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  const actions = {
    close:()=>dialog.close(),
    theme:id=>setTheme(id),
    account, upload:()=>importData(),
    logout:async()=>{ if(confirmLeave()){await S.logout(); dirty=false; location.reload();} },
    backup:()=>modal('Sao lưu dữ liệu',`<p>Sao lưu tất cả quán và các kỳ đã lưu ${S.email?'trên tài khoản':'trên máy này'}. File chứa tên và tiền thưởng, hãy cất ở nơi riêng tư.</p>
      ${btn('download','Xuất file sao lưu (.json)','primary','output')}

      ${btn('import','Nhập file sao lưu (.json)','outline','file')}`),
    download, import:()=>$('#json').click(),
    guide:()=>modal('Hướng dẫn nhanh',guide()+btn('close','Đã hiểu','primary')),
    sample:()=>makeShop('Quán Cà Phê Mẫu',true),
    addShop:()=>modal('Thêm quán',textField('Tên quán'),'Tạo quán',f=>{
      check(f.name.trim(),'Nhập tên quán.');
      return makeShop(f.name.trim());
    }),
    addStaff:()=>employeeForm(), editStaff:employeeForm, addRole:()=>roleForm(), editRole:roleForm,
    new:()=>navigate('split'), open:id=>navigate('split',id),
    duplicate:id=>{
      if (confirm('Tạo kỳ tháng này cho người đang làm, giữ quỹ và giờ trùng hồ sơ. Thưởng riêng sẽ về 0.')) navigate('split',id,false,true);
    },
    output:id=>navigate('output',id),
    save:()=>savePeriod('nhap'), lock:()=>savePeriod('chot'), unlock:()=>savePeriod('nhap'), paste,
    excel:()=>C.excel(calculate(getDraft(byPeriod(outputId)))),
    print:()=>C.print(calculate(getDraft(byPeriod(outputId))))
  };
  function toggleTheme(open) {
    $('#themes').hidden = !open;
    $('#theme').setAttribute('aria-expanded',String(open));
  }
  document.addEventListener('click',e=>{
    const button = e.target.closest('button');
    toggleTheme(button?.id==='theme' && $('#themes').hidden);
    if (!button || !db) return;
    const {go,act,id} = button.dataset;
    if (go && page!==go) run(()=>navigate(go));
    if (act) run(()=>actions[act](id));
  });
  dialog.addEventListener('submit',e=>{
    e.preventDefault();
    run(()=>submitModal(Object.fromEntries(new FormData(e.target))));
  });
  $('#main').addEventListener('input',e=>{
    if (e.target.dataset.key) editInput(e.target);
  });
  $('#main').addEventListener('paste',e=>{
    if (!['fund','bonus'].includes(e.target.dataset.key)) return;
    const text = e.clipboardData.getData('text').trim();
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(text)) {
      e.preventDefault();
      notify('Chỉ dán số tiền nguyên đồng, ví dụ 1.250.000.');
    }
  });
  document.addEventListener('change',e=>{
    if (e.target.id==='shops') {selectShop(e.target.value);render();}
    if (e.target.id==='period') {outputId=e.target.value;render();}
    if (e.target.id==='json') {
      const file = e.target.files[0];
      e.target.value='';
      if (file) run(async()=>importData(await file.text()));
    }
  });
  document.addEventListener('keydown',e=>{
    if (['fund','bonus'].includes(e.target.dataset.key) && ['.',','].includes(e.key)) {
      e.preventDefault();
      return;
    }
    if (e.key==='Escape') toggleTheme(false);
    if (!['Tab','Enter'].includes(e.key) || e.target.dataset.index===undefined) return;
    const {key,index} = e.target.dataset;
    const next = +index + (e.shiftKey?-1:1);
    const dest = $('input[data-key="'+key+'"][data-index="'+next+'"]') ||
      (next<0 && key==='bonus' ? $$('input[data-key="hours"]').at(-1) :
        next>=draft.entries.length ? $(key==='hours'?'input[data-key="bonus"]':'[data-act="save"]'):null);
    if (dest) { e.preventDefault(); dest.focus(); dest.select?.(); }
  });
  window.addEventListener('beforeunload',e=>{ if (dirty) {e.preventDefault();e.returnValue=true;} });
  window.addEventListener('load',updateTools);
  async function init() {
    let id;
    try { theme = localStorage.getItem('chia-thuong.theme'); id = localStorage.getItem('chia-thuong.shop'); } catch {}
    setTheme(theme);
    if (S.configured && !window.supabase && document.readyState!=='complete') {
      await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
    }
    try {
      await S.init();
      db = await S.load();
      selectShop(id);
      render();
    } catch (e) {
      $('#main').innerHTML = '<div class="card"><h2>Không thể mở dữ liệu</h2><p>'+esc(e.message)+'</p><button class="primary" id="retry">Thử lại</button></div>';
      $('#retry').onclick = ()=>location.reload();
    }
  }
  init();

  function art() {
    return `<svg class="art" viewBox="0 0 440 270" aria-hidden="true">
      <defs>
        <linearGradient id="case" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="var(--art-mid)"/><stop offset="1" stop-color="var(--art-deep)"/>
        </linearGradient>
        <linearGradient id="gold"><stop stop-color="var(--gold-edge)"/><stop offset=".35" stop-color="var(--gold-light)"/><stop offset="1" stop-color="var(--gold-edge)"/></linearGradient>
        <g id="coin"><path d="M-38 0v10a38 10 0 0 0 76 0V0" fill="url(#gold)"/>
          <ellipse rx="38" ry="11" fill="var(--gold-light)"/><ellipse rx="29" ry="7" fill="var(--gold)" /></g>
        <g id="keys"><rect width="31" height="22" rx="6"/><rect x="40" width="31" height="22" rx="6"/><rect x="80" width="31" height="22" rx="6"/></g>
        <path id="star" d="M0-13Q2-2 12 0 2 2 0 13-2 2-12 0-2-2 0-13"/>
      </defs>
      <ellipse cx="226" cy="237" rx="173" ry="13" fill="var(--art-shadow)"/>
      <path d="M45 186C-15 118 150 36 249 49S434 99 381 174" fill="none" stroke="var(--art-mid)" stroke-dasharray="4 8" stroke-width="2" opacity=".45"/>
      <g fill="var(--art-leaf)">
        <path d="M144 224Q72 212 48 119q67 10 96 105M318 225q-4-78 83-112-14 69-83 112"/>
        <path fill="var(--art-mid)" d="M338 226q41-70 81-62-15 50-81 62M109 222Q42 223 22 171q56 6 87 51"/>
      </g>
      <g transform="translate(79 62) rotate(-12 87 80)">
        <rect x="2" y="5" width="155" height="172" rx="12" fill="var(--art-shadow)"/>
        <rect width="155" height="172" rx="12" fill="var(--paper)"/>
        <circle cx="37" cy="34" r="17" fill="var(--art-mid)"/>
        <path d="M29 34l6 6 11-13" fill="none" stroke="var(--paper)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M68 29h62M68 40h38M25 74h93M25 96h67M25 118h86" stroke="var(--art-shadow)" stroke-width="8" stroke-linecap="round"/>
        <path d="M23 144h94" stroke="var(--art-leaf)" stroke-width="3" stroke-dasharray="5 4"/>
      </g>
      <g transform="translate(183 35) rotate(10 75 95)">
        <rect y="9" width="154" height="191" rx="22" fill="var(--art-deep)"/>
        <rect width="154" height="191" rx="22" fill="url(#case)"/>
        <rect x="17" y="17" width="120" height="49" rx="10" fill="var(--art-deep)"/>
        <rect x="17" y="21" width="120" height="46" rx="9" fill="var(--screen)"/>
        <text x="124" y="52" text-anchor="end" font-size="21" font-weight="700" fill="var(--art-deep)">1.250.000</text>
        <g fill="var(--paper)"><use href="#keys" x="22" y="82"/><use href="#keys" x="22" y="114"/><use href="#keys" x="22" y="146"/></g>
        <rect x="102" y="114" width="31" height="54" rx="7" fill="var(--gold-light)"/>
        <path d="M110 137h15m-15 8h15" stroke="var(--art-deep)" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g transform="translate(307 226)"><use href="#coin"/><use href="#coin" y="-14"/><use href="#coin" y="-28"/><use href="#coin" y="-42"/></g>
      <g transform="translate(358 212) rotate(17)">
        <circle r="34" fill="var(--gold-edge)"/><circle cx="-4" r="34" fill="var(--gold-light)"/>
        <circle cx="-4" r="27" fill="var(--gold)"/><text text-anchor="middle" x="-4" y="10" fill="var(--paper)" font-size="31" font-weight="bold">đ</text>
      </g>
      <g fill="var(--gold)"><use href="#star" x="93" y="34"/><use href="#star" x="380" y="70"/></g>
      <g fill="var(--art-mid)"><use href="#star" x="32" y="102"/><use href="#star" x="349" y="32"/></g>
    </svg>`;
  }
})(window.ChiaThuong);
