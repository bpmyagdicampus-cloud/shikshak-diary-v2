/*
# v59: Fix class_subjects RLS for Campus Admin + auto-fill org_id trigger

1. Ensures `class_subjects.org_id` is automatically populated from the parent
   `classes.org_id` on INSERT whenever omitted.
2. Updates `class_subjects_write` RLS policy so Campus Admins are permitted
   both via `org_id` and via the parent class's `org_id`, preventing
   `new row violates row-level security policy for table "class_subjects"`.
3. Safe to re-run (idempotent).
*/

create or replace function public.fill_class_subject_org()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.org_id is null then
    select c.org_id into new.org_id
    from public.classes c
    where c.id = new.class_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_class_subjects_org on public.class_subjects;
create trigger trg_class_subjects_org
  before insert on public.class_subjects
  for each row execute function public.fill_class_subject_org();

drop policy if exists "class_subjects_write" on public.class_subjects;
create policy "class_subjects_write" on public.class_subjects for all
to authenticated
using (
  public.is_super_admin()
  or org_id in (select public.user_admin_org_ids())
  or class_id in (
    select c.id from public.classes c
    where c.org_id in (select public.user_admin_org_ids())
       or c.department_id in (select public.user_dept_ids())
  )
)
with check (
  public.is_super_admin()
  or org_id in (select public.user_admin_org_ids())
  or class_id in (
    select c.id from public.classes c
    where c.org_id in (select public.user_admin_org_ids())
       or c.department_id in (select public.user_dept_ids())
  )
);
