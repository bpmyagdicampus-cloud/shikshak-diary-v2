/*
# v58: Subject uniqueness by (department, name, code) + Dept Head section write

1. Drops the legacy `subjects_department_id_name_key` constraint so subjects with
   the same name but different codes (or after archiving) can coexist within a
   department, while strictly blocking duplicate (department_id, name, code)
   combinations among active subjects.
2. Extends `sections_write` RLS so Department Heads can also manage sections of
   classes belonging to their own department(s), matching `subjects_write` and
   `class_subjects_write`.
3. Safe to re-run (idempotent).
*/

-- 1. Replace legacy (department_id, name) uniqueness with active (department_id, name, code)
alter table public.subjects
  drop constraint if exists subjects_department_id_name_key;

drop index if exists public.subjects_department_id_name_key;

create unique index if not exists subjects_dept_name_code_active_uidx
  on public.subjects (
    department_id,
    lower(btrim(name)),
    coalesce(lower(btrim(code)), '')
  )
  where archived_at is null;

-- 2. Allow Department Heads to manage sections for classes in their own department(s)
drop policy if exists "sections_write" on public.sections;
create policy "sections_write" on public.sections for all
to authenticated
using (
  public.is_super_admin()
  or org_id in (select public.user_admin_org_ids())
  or class_id in (
    select c.id from public.classes c
    where c.department_id in (select public.user_dept_ids())
  )
)
with check (
  public.is_super_admin()
  or org_id in (select public.user_admin_org_ids())
  or class_id in (
    select c.id from public.classes c
    where c.department_id in (select public.user_dept_ids())
  )
);
