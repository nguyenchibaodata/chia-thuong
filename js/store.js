(function (app) {
  'use strict';
  const key = 'chia-thuong.data.v1';
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon } = window.ChiaThuongConfig;
  const configured = !!(url && anon);
  const fields = {
    stores: 'id name created_at',
    roles: 'id store_id name coef is_manager sort',
    employees: 'id store_id name role_id note active created_at',
    periods: 'id store_id name start_date end_date fund manager_share_pct rounding status created_at',
    entries: 'id period_id employee_id hours bonus'
  };
  const tables = Object.keys(fields);
  const empty = () => Object.fromEntries(tables.map(t => [t, []]));
  const id = () => crypto.randomUUID();
  let client, user, saved = empty();
  const fail = message => { throw new Error(message); };

  // Chỉ nhận các cột đã biết. Kiểm tra cả liên kết giữa quán, kỳ và nhân viên.
  function validate(data) {
    const out = empty();
    const ids = new Map();
    const pairs = new Set();
    const validId = v => typeof v === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
    const number = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
    const amount = n => number(n) && Number.isSafeInteger(n);
    const date = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
    for (const t of tables) {
      const invalid = () => fail('Dữ liệu không hợp lệ ở bảng ' + t + '. Hãy kiểm tra lại.');
      if (!Array.isArray(data?.[t])) invalid();
      for (const item of data[t]) {
        if (!item) invalid();
        const r = Object.fromEntries(fields[t].split(' ').map(k => [k, item[k]]));
        if (!validId(r.id) || ids.has(r.id)) invalid();
        if ('name' in r && (typeof r.name !== 'string' || !r.name.trim())) invalid();
        if ('created_at' in r && (typeof r.created_at !== 'string' || !Number.isFinite(Date.parse(r.created_at)))) invalid();
        if ('store_id' in r && ids.get(r.store_id)?.table !== 'stores') invalid();
        if (t === 'roles' && (!number(r.coef) || typeof r.is_manager !== 'boolean' || !Number.isInteger(r.sort))) invalid();
        if (t === 'employees') {
          const role = ids.get(r.role_id);
          if (role?.table !== 'roles' || role.store_id !== r.store_id || typeof r.active !== 'boolean') invalid();
          if (r.note == null) r.note = '';
          if (typeof r.note !== 'string') invalid();
        }
        if (t === 'periods' && (!date(r.start_date) || !date(r.end_date) || r.start_date > r.end_date ||
          !amount(r.fund) || !number(r.manager_share_pct) || r.manager_share_pct > 100 ||
          ![0,500,1000].includes(r.rounding) || !['nhap','chot'].includes(r.status))) invalid();
        if (t === 'entries') {
          const p = ids.get(r.period_id), e = ids.get(r.employee_id);
          const pair = r.period_id + '/' + r.employee_id;
          if (p?.table !== 'periods' || e?.table !== 'employees' || p.store_id !== e.store_id ||
            !number(r.hours) || !amount(r.bonus) || pairs.has(pair)) invalid();
          pairs.add(pair);
        }
        ids.set(r.id, { table: t, store_id: r.store_id });
        out[t].push(r);
      }
    }
    return out;
  }

  function local() {
    const raw = localStorage.getItem(key);
    return raw === null ? empty() : validate(JSON.parse(raw));
  }
  function connect() {
    if (!configured || !window.supabase || client) return;
    client = window.supabase.createClient(url, anon);
  }
  async function init() {
    connect();
    if (client) {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      user = data.session?.user;
    }
  }
  async function login(email) {
    connect();
    const { error } = await client.auth.signInWithOtp({
      email, options: { emailRedirectTo: location.origin + location.pathname }
    });
    if (error) throw error;
  }
  async function logout() {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    user = null;
  }
  async function assertSession() {
    const { data, error } = await client.auth.getSession();
    if (error || data.session?.user.id !== user.id) fail('Tài khoản đã thay đổi. Hãy tải lại trang.');
  }
  async function load() {
    if (!user) saved = local();
    else {
      await assertSession();
      const result = empty();
      await Promise.all(tables.map(async t => {
        let start = 0;
        while (true) {
          const { data, error, count } = await client.from(t)
            .select(fields[t].replaceAll(' ', ','), { count:'exact' }).order('id').range(start, start + 499);
          if (error) throw error;
          result[t].push(...data);
          start += data.length;
          if (!data.length || start >= count) break;
        }
      }));
      saved = validate(result);
    }
    return structuredClone(saved);
  }
  async function save(input) {
    const data = validate(input);
    if (!user) {
      if (JSON.stringify(local()) !== JSON.stringify(saved)) fail('Dữ liệu máy đã thay đổi ở tab khác. Hãy tải lại trang.');
      localStorage.setItem(key, JSON.stringify(data));
    } else {
      await assertSession();
      const write = async (t, rows) => {
        if (!rows.length) return;
        const { error } = await client.from(t).upsert(rows, { onConflict:'id' });
        if (error) throw error;
      };
      const closing = [];
      for (const t of tables) {
        const previous = new Map(saved[t].map(r => [r.id, JSON.stringify(r)]));
        const changes = data[t].filter(r => previous.get(r.id) !== JSON.stringify(r));
        // Ghi đủ từng dòng công trước khi đánh dấu kỳ đã chốt.
        if (t === 'periods') {
          for (const p of changes) if (p.status === 'chot') closing.push(p);
          await write(t, changes.map(p => ({ ...p, status:'nhap' })));
        } else await write(t, changes);
      }
      await write('periods', closing);
    }
    saved = data;
    return structuredClone(saved);
  }

  // Nhập thêm bản sao với ID mới, không ghi đè quán đang có.
  async function importData(json) {
    const source = json === undefined ? local() : validate(JSON.parse(json));
    if (!source.stores.length) fail('Không có quán nào để nhập.');
    const data = structuredClone(saved);
    const ids = new Map();
    for (const t of tables) {
      for (const row of source[t]) {
        ids.set(row.id, id());
        for (const k of Object.keys(row)) if (k === 'id' || k.endsWith('_id')) row[k] = ids.get(row[k]);
        data[t].push(row);
      }
    }
    return save(data);
  }

  app.store = { init, login, logout, load, save, importData, id, configured,
    backup: () => JSON.stringify(saved, null, 2),
    get email() { return user?.email; },
    get canLogin() { return configured && !!window.supabase; }
  };
})(window.ChiaThuong);