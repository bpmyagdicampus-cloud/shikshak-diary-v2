-- v52: Dual-mode 2-minute rolling QR attendance (works WITH login and WITHOUT login)
-- Tables: attendance_qr_sessions, attendance_qr_scans
-- Secure RPCs: get_qr_attendance_info, submit_qr_attendance

create table if not exists public.attendance_qr_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  class_subject_id uuid not null references public.class_subjects(id) on delete cascade,
  section_id uuid references public.sections(id) on delete set null,
  entry_date date not null default current_date,
  token text not null,
  prev_token text,
  require_login boolean not null default false,
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_qr_sessions_org_date
  on public.attendance_qr_sessions(org_id, entry_date desc);

create table if not exists public.attendance_qr_scans (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_qr_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  student_name text not null,
  roll_no text,
  student_code text,
  device_id text,
  auth_user_id uuid references auth.users(id) on delete set null,
  via_login boolean not null default false,
  scanned_at timestamptz not null default now(),
  unique (session_id, student_id)
);

create unique index if not exists idx_qr_scans_unique_device
  on public.attendance_qr_scans(session_id, device_id)
  where device_id is not null and length(trim(device_id)) > 0;

alter table public.attendance_qr_sessions enable row level security;
alter table public.attendance_qr_scans enable row level security;

-- Authenticated teachers/heads/admins can manage their org's QR sessions
drop policy if exists "qr_sessions_manage_staff" on public.attendance_qr_sessions;
create policy "qr_sessions_manage_staff"
  on public.attendance_qr_sessions
  for all
  to authenticated
  using (
    created_by = auth.uid()
    or exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.org_id = attendance_qr_sessions.org_id
        and m.role in ('admin', 'department_head', 'teacher')
    )
    or public.is_super_admin()
  )
  with check (
    created_by = auth.uid()
    or exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.org_id = attendance_qr_sessions.org_id
        and m.role in ('admin', 'department_head', 'teacher')
    )
    or public.is_super_admin()
  );

drop policy if exists "qr_scans_select_staff" on public.attendance_qr_scans;
create policy "qr_scans_select_staff"
  on public.attendance_qr_scans
  for select
  to authenticated
  using (
    exists (
      select 1 from public.attendance_qr_sessions s
      where s.id = attendance_qr_scans.session_id
        and (
          s.created_by = auth.uid()
          or exists (
            select 1 from public.memberships m
            where m.user_id = auth.uid()
              and m.org_id = s.org_id
              and m.role in ('admin', 'department_head', 'teacher')
          )
          or public.is_super_admin()
        )
    )
  );

-- Public/authenticated info lookup for a scanned QR link (exposes no PII)
create or replace function public.get_qr_attendance_info(
  p_session_id uuid,
  p_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess record;
  v_org_name text;
  v_class_name text;
  v_subject_name text;
  v_section_name text;
  v_scan_count int := 0;
  v_rem int := 0;
begin
  select * into v_sess
  from public.attendance_qr_sessions
  where id = p_session_id;

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'not_found');
  end if;

  if not v_sess.is_active then
    return jsonb_build_object('valid', false, 'reason', 'closed');
  end if;

  if now() > v_sess.expires_at then
    return jsonb_build_object('valid', false, 'reason', 'expired');
  end if;

  if v_sess.token <> coalesce(p_token, '') and coalesce(v_sess.prev_token, '') <> coalesce(p_token, '') then
    return jsonb_build_object('valid', false, 'reason', 'invalid_token');
  end if;

  select name into v_org_name from public.organizations where id = v_sess.org_id;
  select c.name, sub.name
    into v_class_name, v_subject_name
  from public.class_subjects cs
  left join public.classes c on c.id = cs.class_id
  left join public.subjects sub on sub.id = cs.subject_id
  where cs.id = v_sess.class_subject_id;

  if v_sess.section_id is not null then
    select name into v_section_name from public.sections where id = v_sess.section_id;
  end if;

  select count(*)::int into v_scan_count
  from public.attendance_qr_scans
  where session_id = v_sess.id;

  v_rem := greatest(0, floor(extract(epoch from (v_sess.expires_at - now())))::int);

  return jsonb_build_object(
    'valid', true,
    'session_id', v_sess.id,
    'require_login', v_sess.require_login,
    'expires_at', v_sess.expires_at,
    'remaining_sec', v_rem,
    'entry_date', v_sess.entry_date,
    'org_name', coalesce(v_org_name, ''),
    'class_name', coalesce(v_class_name, ''),
    'section_name', coalesce(v_section_name, ''),
    'subject_name', coalesce(v_subject_name, ''),
    'scan_count', v_scan_count
  );
end;
$$;

grant execute on function public.get_qr_attendance_info(uuid, text) to anon, authenticated;

-- Dual-mode attendance submission: works WITH login or WITHOUT login (Roll No. / Student Code / Reg No.)
create or replace function public.submit_qr_attendance(
  p_session_id uuid,
  p_token text,
  p_identifier text default null,
  p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess record;
  v_class_id uuid;
  v_student record;
  v_uid uuid := auth.uid();
  v_via_login boolean := false;
  v_clean_id text := trim(coalesce(p_identifier, ''));
  v_clean_dev text := nullif(trim(coalesce(p_device_id, '')), '');
  v_existing_student uuid;
  v_existing_device_student uuid;
begin
  select * into v_sess
  from public.attendance_qr_sessions
  where id = p_session_id;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if not v_sess.is_active then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;

  if now() > v_sess.expires_at then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  if v_sess.token <> coalesce(p_token, '') and coalesce(v_sess.prev_token, '') <> coalesce(p_token, '') then
    return jsonb_build_object('ok', false, 'error', 'invalid_token');
  end if;

  if v_sess.require_login and v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'login_required');
  end if;

  select class_id into v_class_id
  from public.class_subjects
  where id = v_sess.class_subject_id;

  -- 1. If logged in, try matching by authenticated user_id first
  if v_uid is not null then
    select st.id, st.full_name, st.roll_no, st.student_code
      into v_student
    from public.students st
    where st.org_id = v_sess.org_id
      and st.user_id = v_uid
      and st.is_active = true
    limit 1;

    if found then
      v_via_login := true;
    end if;
  end if;

  -- 2. If not matched via login, allow guest lookup when require_login = false
  if v_student.id is null then
    if v_sess.require_login then
      return jsonb_build_object('ok', false, 'error', 'student_not_linked');
    end if;

    if v_clean_id = '' then
      return jsonb_build_object('ok', false, 'error', 'identifier_required');
    end if;

    select st.id, st.full_name, st.roll_no, st.student_code
      into v_student
    from public.students st
    where st.org_id = v_sess.org_id
      and st.is_active = true
      and (
        lower(coalesce(st.roll_no, '')) = lower(v_clean_id)
        or lower(coalesce(st.student_code, '')) = lower(v_clean_id)
        or lower(coalesce(st.reg_no, '')) = lower(v_clean_id)
      )
      and (
        (v_sess.section_id is not null and exists (
          select 1 from public.section_students ss
          where ss.student_id = st.id and ss.section_id = v_sess.section_id
        ))
        or (v_sess.section_id is null and v_class_id is not null and exists (
          select 1 from public.section_students ss
          join public.sections sec on sec.id = ss.section_id
          where ss.student_id = st.id and sec.class_id = v_class_id
        ))
        or (v_sess.section_id is null and v_class_id is null)
      )
    order by
      case when lower(coalesce(st.student_code, '')) = lower(v_clean_id) then 0 else 1 end
    limit 1;

    if not found then
      return jsonb_build_object('ok', false, 'error', 'student_not_found');
    end if;
  end if;

  -- Check if this student already marked attendance in this session
  select student_id into v_existing_student
  from public.attendance_qr_scans
  where session_id = v_sess.id and student_id = v_student.id;

  if found then
    return jsonb_build_object(
      'ok', true,
      'already_marked', true,
      'student_name', v_student.full_name,
      'roll_no', coalesce(v_student.roll_no, ''),
      'student_code', coalesce(v_student.student_code, ''),
      'via_login', v_via_login
    );
  end if;

  -- Light anti-proxy check: one browser device cannot mark two different students in the same session
  if v_clean_dev is not null then
    select student_id into v_existing_device_student
    from public.attendance_qr_scans
    where session_id = v_sess.id and device_id = v_clean_dev;

    if found and v_existing_device_student <> v_student.id then
      return jsonb_build_object('ok', false, 'error', 'device_already_used');
    end if;
  end if;

  insert into public.attendance_qr_scans (
    session_id, student_id, student_name, roll_no, student_code, device_id, auth_user_id, via_login
  ) values (
    v_sess.id, v_student.id, v_student.full_name, v_student.roll_no, v_student.student_code, v_clean_dev, v_uid, v_via_login
  );

  return jsonb_build_object(
    'ok', true,
    'already_marked', false,
    'student_name', v_student.full_name,
    'roll_no', coalesce(v_student.roll_no, ''),
    'student_code', coalesce(v_student.student_code, ''),
    'via_login', v_via_login
  );
end;
$$;

grant execute on function public.submit_qr_attendance(uuid, text, text, text) to anon, authenticated;
