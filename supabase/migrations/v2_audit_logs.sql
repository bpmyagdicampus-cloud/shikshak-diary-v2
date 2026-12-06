-- =====================================================================
-- Audit logs: केवल थप्ने (insert), पढ्ने (select); update/delete असम्भव
-- Requires: v2_task2_rls_hierarchy.sql (user_active_org_ids, user_admin_org_ids, user_dept_ids) पहिले चलेको।
-- Safe to re-run.
-- =====================================================================

-- ---------- १. तालिका ----------
create table if not exists public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete set null,
  action       text not null check (action in ('create','update','delete','submit','approve','import','sqc_set','login_request')),
  entity_type  text not null check (entity_type in ('diary','course_unit','lesson_plan','student','member')),
  entity_id    text,
  summary      text not null check (char_length(summary) <= 300),
  created_at   timestamptz not null default now()
);

create index if not exists audit_logs_org_time_idx on public.audit_logs (org_id, created_at desc);
create index if not exists audit_logs_org_action_idx on public.audit_logs (org_id, action);

-- ---------- २. Helper: HOD को विभाग भित्रका प्रयोगकर्ता ----------
-- actor (log लेखेको व्यक्ति) जसको सक्रिय membership HOD को विभागमा छ
create or replace function public.actor_in_my_departments(p_user uuid, p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = p_user and m.org_id = p_org and m.is_active
      and m.department_id in (select public.user_dept_ids())
  );
$$;

-- ---------- ३. RLS ----------
alter table public.audit_logs enable row level security;

-- INSERT: केवल आफ्नै कार्य, आफ्नै सक्रिय क्याम्पसमा
drop policy if exists audit_insert on public.audit_logs;
create policy audit_insert on public.audit_logs for insert to authenticated
  with check (user_id = auth.uid() and org_id in (select public.user_active_org_ids()));

-- SELECT:
--   SuperAdmin: सबै
--   Campus Admin: आफ्नो क्याम्पसको सबै
--   HOD: आफ्नो विभागका सदस्यका लग मात्र
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or public.actor_in_my_departments(user_id, org_id)
  );

-- UPDATE/DELETE: कुनै policy छैन (RLS ले अस्वीकार गर्छ)।
-- Defense in depth: trigger ले service role सहित update/delete लाई रोक्छ।
create or replace function public.audit_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'audit logs are immutable';
end $$;

drop trigger if exists audit_no_update_delete on public.audit_logs;
create trigger audit_no_update_delete before update or delete on public.audit_logs
  for each row execute function public.audit_immutable();

-- ---------- ४. Grant ----------
revoke all on public.audit_logs from anon;
grant select, insert on public.audit_logs to authenticated;
-- update/delete grant जानाजानी दिइएको छैन
