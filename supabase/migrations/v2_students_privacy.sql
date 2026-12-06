-- =====================================================================
-- विद्यार्थी गोपनीयता: शिक्षकले आफ्नो कक्षाका विद्यार्थी मात्र देख्ने;
-- Admin/HOD (आफ्नो क्याम्पसमा) ले सबै देख्ने।
-- Requires: v2_setup_students_teachers.sql, v2_task2_rls_hierarchy.sql पहिले चलेको।
-- Safe to re-run.
-- =====================================================================

-- HOD भएका क्याम्पस (department_head membership)
create or replace function public.user_hod_org_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.org_id from public.memberships m
  where m.user_id = auth.uid() and m.is_active and m.role = 'department_head';
$$;

-- शिक्षकले पढाउने कक्षाका section को विद्यार्थी
create or replace function public.student_in_my_classes(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.section_students ss
    join public.sections s on s.id = ss.section_id
    join public.class_subjects cs on cs.class_id = s.class_id
    where ss.student_id = p_student
      and cs.teacher_user_id = auth.uid()
      and cs.archived_at is null
  );
$$;

drop policy if exists students_select on public.students;
create policy students_select on public.students for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or org_id in (select public.user_hod_org_ids())
    or user_id = auth.uid()
    or public.student_in_my_classes(id)
  );
