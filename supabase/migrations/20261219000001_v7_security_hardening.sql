-- =====================================================================
-- v7 Security Hardening:
-- 1. Memberships RLS privilege escalation fix (campus admin cannot grant/modify 'admin' role)
-- 2. Cross-org department_id integrity trigger on memberships
-- 3. HOD student visibility scoped to own departments (fixes cross-dept leak)
-- 4. Unify audit_logs table for edge functions + SQC entities + service_role insert
-- 5. Scalable email lookup RPC (replaces auth.admin.listUsers perPage=1000)
-- Safe to re-run.
-- =====================================================================

-- ---------- 1. Memberships RLS privilege escalation fix ----------
drop policy if exists "memberships_insert" on public.memberships;
create policy "memberships_insert" on public.memberships for insert
to authenticated
with check (
  public.is_super_admin()
  or (
    org_id in (select public.user_admin_org_ids())
    and role <> 'admin'
  )
);

drop policy if exists "memberships_update" on public.memberships;
create policy "memberships_update" on public.memberships for update
to authenticated
using (
  public.is_super_admin()
  or (
    org_id in (select public.user_admin_org_ids())
    and role <> 'admin'
  )
)
with check (
  public.is_super_admin()
  or (
    org_id in (select public.user_admin_org_ids())
    and role <> 'admin'
  )
);

drop policy if exists "memberships_delete" on public.memberships;
create policy "memberships_delete" on public.memberships for delete
to authenticated
using (
  public.is_super_admin()
  or (
    org_id in (select public.user_admin_org_ids())
    and role <> 'admin'
  )
);

-- Ensure memberships.department_id always belongs to the same org_id
create or replace function public.validate_membership_department()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_dept_org uuid;
begin
  if new.department_id is not null then
    select d.org_id into v_dept_org from public.departments d where d.id = new.department_id;
    if v_dept_org is null or v_dept_org <> new.org_id then
      raise exception 'department_id does not belong to the specified org_id';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_validate_membership_department on public.memberships;
create trigger trg_validate_membership_department
  before insert or update of department_id, org_id on public.memberships
  for each row execute function public.validate_membership_department();

-- ---------- 2. Scope HOD student privacy to own departments ----------
create or replace function public.student_in_my_departments(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.section_students ss
    join public.sections s on s.id = ss.section_id
    join public.classes c on c.id = s.class_id
    join public.programs p on p.id = c.program_id
    where ss.student_id = p_student
      and p.department_id in (select public.user_dept_ids())
  );
$$;

revoke execute on function public.student_in_my_departments(uuid) from public, anon;
grant execute on function public.student_in_my_departments(uuid) to authenticated;

drop policy if exists students_select on public.students;
create policy students_select on public.students for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or public.student_in_my_departments(id)
    or user_id = auth.uid()
    or public.student_in_my_classes(id)
  );

-- ---------- 3. Unify audit_logs constraints for edge functions & SQC ----------
alter table public.audit_logs drop constraint if exists audit_logs_action_check;
alter table public.audit_logs
  add constraint audit_logs_action_check
  check (action in (
    'create', 'update', 'delete', 'submit', 'approve',
    'import', 'sqc_set', 'login_request', 'password_reset',
    'resolve', 'status_change'
  ));

alter table public.audit_logs drop constraint if exists audit_logs_entity_type_check;
alter table public.audit_logs
  add constraint audit_logs_entity_type_check
  check (entity_type in (
    'diary', 'course_unit', 'lesson_plan', 'student',
    'member', 'auth_user', 'sqc_log', 'sqc_issue'
  ));

grant select, insert on public.audit_logs to service_role;

-- ---------- 4. Scalable email lookup RPC (service_role only) ----------
create or replace function public.find_user_id_by_email(p_email text)
returns uuid
language sql stable security definer set search_path = auth, public
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke all on function public.find_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_id_by_email(text) to service_role;
