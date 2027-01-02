-- v63: Multi-department teacher access across Diary, Assessments, SQC, and Routine
-- Allows a teacher/department_head linked to one or more departments (via memberships or assigned class_subjects)
-- to log & view diaries, student assessments, and SQC logs/issues across all classes/subjects in their joined departments.

create or replace function public.user_teaching_dept_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select distinct dept_id from (
    select m.department_id as dept_id
    from public.memberships m
    where m.user_id = auth.uid()
      and m.is_active
      and m.role in ('teacher', 'department_head')
      and m.department_id is not null
    union
    select c.department_id as dept_id
    from public.class_subjects cs
    join public.classes c on c.id = cs.class_id
    where cs.teacher_user_id = auth.uid()
      and cs.archived_at is null
      and c.department_id is not null
  ) d;
$$;

revoke all on function public.user_teaching_dept_ids() from public, anon;
grant execute on function public.user_teaching_dept_ids() to authenticated;

-- Update teaches_class_subject so teachers/HODs/admins can write diaries & assessments
-- for their own assigned subjects AND any subject inside their joined department(s).
create or replace function public.teaches_class_subject(p_class_subject_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.class_subjects cs
    left join public.classes c on c.id = cs.class_id
    where cs.id = p_class_subject_id
      and (
        cs.teacher_user_id = auth.uid()
        or c.department_id in (select public.user_teaching_dept_ids())
        or cs.org_id in (select public.user_admin_org_ids())
        or public.is_super_admin()
      )
  );
$$;

revoke execute on function public.teaches_class_subject(uuid) from public, anon;
grant execute on function public.teaches_class_subject(uuid) to authenticated;

-- Diary SELECT: allow teachers/HODs to view diary entries across their joined department(s)
drop policy if exists "diary_select" on public.diary_entries;
create policy "diary_select" on public.diary_entries for select
to authenticated
using (
  public.is_super_admin()
  or teacher_user_id = auth.uid()
  or org_id in (select public.user_admin_org_ids())
  or class_subject_id in (
    select cs.id from public.class_subjects cs
    join public.classes c on c.id = cs.class_id
    where c.department_id in (select public.user_teaching_dept_ids())
  )
);

-- SQC logs SELECT: allow teachers/HODs to view SQC logs for all classes/sections in their joined department(s)
do $$
begin
  if to_regclass('public.sqc_logs') is not null then
    drop policy if exists sqc_logs_select on public.sqc_logs;
    create policy sqc_logs_select on public.sqc_logs for select to authenticated
      using (
        public.is_super_admin()
        or org_id in (select public.user_admin_org_ids())
        or public.section_in_my_departments(section_id)
        or public.teaches_class_subject(class_subject_id)
        or section_id in (
          select s.id from public.sections s
          join public.classes c on c.id = s.class_id
          where c.department_id in (select public.user_teaching_dept_ids())
        )
        or public.is_student_in_section(section_id)
      );
  end if;

  if to_regclass('public.sqc_issues') is not null then
    drop policy if exists sqc_issues_select on public.sqc_issues;
    create policy sqc_issues_select on public.sqc_issues for select to authenticated
      using (
        public.is_super_admin()
        or reporter_user_id = auth.uid()
        or org_id in (select public.user_admin_org_ids())
        or public.section_in_my_departments(section_id)
        or (class_subject_id is not null and public.teaches_class_subject(class_subject_id))
        or section_id in (
          select s.id from public.sections s
          join public.classes c on c.id = s.class_id
          where c.department_id in (select public.user_teaching_dept_ids())
        )
        or public.is_student_in_section(section_id)
      );
  end if;
end $$;

-- Assessments SELECT: allow teachers/HODs to view assessments in their joined department(s)
do $$
begin
  if to_regclass('public.assessments') is not null then
    drop policy if exists "assessments_dept_select" on public.assessments;
    create policy "assessments_dept_select" on public.assessments for select to authenticated
      using (
        public.is_super_admin()
        or teacher_user_id = auth.uid()
        or public.teaches_class_subject(class_subject_id)
      );
  end if;
end $$;
