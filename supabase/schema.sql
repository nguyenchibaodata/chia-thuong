-- CHIA THƯỞNG • Dán cả tệp vào SQL Editor của một dự án Supabase.
-- Giao dịch giúp tránh trạng thái chỉ mới tạo một phần bảng hay chính sách.
begin;

-- 1. Quán thuộc tài khoản đang đăng nhập. Xóa tài khoản sẽ xóa quán.
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz default now()
);

-- 2. Chức danh, hệ số tính điểm và dấu hiệu quản lý theo từng quán.
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  coef numeric not null default 1 check (coef >= 0),
  is_manager boolean not null default false,
  sort int default 0
);

-- 3. Xóa chức danh chỉ gỡ liên kết, vẫn giữ người và lịch sử kỳ.
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  role_id uuid references public.roles(id) on delete set null,
  note text,
  active boolean not null default true,
  created_at timestamptz default now()
);

-- 4. Tiền tính theo đồng, phần dành cho quản lý tính theo phần trăm.
create table if not exists public.periods (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  start_date date,
  end_date date,
  fund bigint not null default 0 check (fund >= 0),
  manager_share_pct numeric not null default 0 check (manager_share_pct between 0 and 100),
  rounding int not null default 1000 check (rounding in (0, 500, 1000)),
  status text not null default 'nhap' check (status in ('nhap', 'chot')),
  created_at timestamptz default now()
);

-- 5. Mỗi người có tối đa một dòng giờ và thưởng riêng trong một kỳ.
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.periods(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  hours numeric not null default 0 check (hours >= 0),
  bonus bigint not null default 0 check (bonus >= 0),
  unique (period_id, employee_id)
);

-- 6. Chỉ mục cho các khóa ngoại. UNIQUE ở trên đã lập chỉ mục bắt đầu bằng period_id.
create index if not exists stores_owner_id_idx on public.stores(owner_id);
create index if not exists roles_store_id_idx on public.roles(store_id);
create index if not exists employees_store_id_idx on public.employees(store_id);
create index if not exists employees_role_id_idx on public.employees(role_id);
create index if not exists periods_store_id_idx on public.periods(store_id);
create index if not exists entries_employee_id_idx on public.entries(employee_id);

-- 7. Chỉ cấp bốn thao tác dữ liệu cho tài khoản đăng nhập. RLS lọc từng dòng.
alter table public.stores enable row level security;
alter table public.roles enable row level security;
alter table public.employees enable row level security;
alter table public.periods enable row level security;
alter table public.entries enable row level security;

revoke all on public.stores, public.roles, public.employees, public.periods, public.entries
  from public, anon, authenticated;
grant select, insert, update, delete on public.stores, public.roles, public.employees,
  public.periods, public.entries to authenticated;

-- 8. USING xét dòng hiện tại. WITH CHECK xét dữ liệu sau khi thêm hoặc sửa.
drop policy if exists stores_owner on public.stores;
create policy stores_owner on public.stores for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- 9. Chủ quán quản lý chức danh và kỳ của quán mình.
drop policy if exists roles_owner on public.roles;
create policy roles_owner on public.roles for all to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = roles.store_id and s.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = roles.store_id and s.owner_id = (select auth.uid())
  ));

drop policy if exists periods_owner on public.periods;
create policy periods_owner on public.periods for all to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = periods.store_id and s.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = periods.store_id and s.owner_id = (select auth.uid())
  ));

-- 10. Chức danh nếu có phải thuộc đúng quán của người được gán.
drop policy if exists employees_owner on public.employees;
create policy employees_owner on public.employees for all to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = employees.store_id and s.owner_id = (select auth.uid())
  ))
  with check (
    exists (
      select 1 from public.stores s
      where s.id = employees.store_id and s.owner_id = (select auth.uid())
    )
    and (employees.role_id is null or exists (
      select 1 from public.roles r
      where r.id = employees.role_id and r.store_id = employees.store_id
    ))
  );

-- 11. Kỳ phải thuộc chủ đang đăng nhập. Kiểm tra cả trường hợp một chủ có nhiều quán.
drop policy if exists entries_owner on public.entries;
create policy entries_owner on public.entries for all to authenticated
  using (exists (
    select 1 from public.periods p join public.stores s on s.id = p.store_id
    where p.id = entries.period_id and s.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.periods p join public.stores s on s.id = p.store_id
    join public.employees e on e.store_id = p.store_id
    where p.id = entries.period_id and e.id = entries.employee_id
      and s.owner_id = (select auth.uid())
  ));

-- 12. Giữ quán cố định để việc đổi quán ở bảng cha không phá liên kết đã kiểm tra.
create or replace function public.ct_keep_store()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.store_id is distinct from old.store_id then
    raise exception 'Không thể chuyển dữ liệu sang quán khác. Hãy tạo mới tại quán đích.';
  end if;
  return new;
end;
$$;

drop trigger if exists ct_keep_store on public.roles;
create trigger ct_keep_store before update of store_id on public.roles
  for each row execute function public.ct_keep_store();
drop trigger if exists ct_keep_store on public.employees;
create trigger ct_keep_store before update of store_id on public.employees
  for each row execute function public.ct_keep_store();
drop trigger if exists ct_keep_store on public.periods;
create trigger ct_keep_store before update of store_id on public.periods
  for each row execute function public.ct_keep_store();

-- 13. Khóa chia sẻ đến hết giao dịch để thao tác chốt không chen giữa kiểm tra và ghi.
-- Khi chuyển dòng cần kiểm tra cả kỳ cũ lẫn kỳ mới. Xóa người cũng đi qua đây.
create or replace function public.ct_check_entry_period()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  old_pid uuid;
  new_pid uuid;
  period_row record;
begin
  if tg_op <> 'INSERT' then old_pid := old.period_id; end if;
  if tg_op <> 'DELETE' then new_pid := new.period_id; end if;

  for period_row in
    select p.status from public.periods p
    where p.id in (old_pid, new_pid) order by p.id for share
  loop
    if period_row.status = 'chot' then
      raise exception 'Kỳ đã chốt. Hãy chuyển kỳ về nháp trước khi thêm, sửa hoặc xóa dòng chia thưởng.';
    end if;
  end loop;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists ct_check_entry_period on public.entries;
create trigger ct_check_entry_period before insert or update or delete on public.entries
  for each row execute function public.ct_check_entry_period();

-- 14. Khi xóa dây chuyền theo kỳ, dòng kỳ đã mất lúc trigger ở entries chạy.
-- Kiểm tra trước khi xóa kỳ hoặc quán, khi chủ quán còn nhìn thấy các dòng qua RLS.
create or replace function public.ct_guard_parent_delete()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_table_name = 'periods' then
    if old.status = 'chot' and exists (
      select 1 from public.entries e where e.period_id = old.id
    ) then
      raise exception 'Kỳ đã chốt có dữ liệu. Hãy chuyển kỳ về nháp trước khi xóa.';
    end if;
  else
    if exists (
      select 1 from public.periods p join public.entries e on e.period_id = p.id
      where p.store_id = old.id and p.status = 'chot'
    ) then
      raise exception 'Quán có dữ liệu kỳ đã chốt. Hãy chuyển các kỳ đó về nháp trước khi xóa quán.';
    end if;
  end if;
  return old;
end;
$$;

drop trigger if exists ct_guard_parent_delete on public.periods;
create trigger ct_guard_parent_delete before delete on public.periods
  for each row execute function public.ct_guard_parent_delete();
drop trigger if exists ct_guard_parent_delete on public.stores;
create trigger ct_guard_parent_delete before delete on public.stores
  for each row execute function public.ct_guard_parent_delete();

-- 15. Các hàm chỉ được gọi từ trigger, không cần cho ứng dụng gọi trực tiếp.
revoke execute on function public.ct_keep_store(), public.ct_check_entry_period(),
  public.ct_guard_parent_delete() from public, anon, authenticated;

commit;
