-- v42: Optional Subject flag & Student Promotion outcome tracking
-- Safe, idempotent migration.

alter table public.subjects
  add column if not exists is_optional boolean not null default false;

alter table public.class_subjects
  add column if not exists is_optional boolean not null default false;

alter table public.students
  add column if not exists enrollment_status text not null default 'active',
  add column if not exists status_reason text;

comment on column public.class_subjects.is_optional is 'True if this subject is optional/elective and should be assigned to selected students.';
comment on column public.students.enrollment_status is 'active | passed_out | left_out | transferred_out';

notify pgrst, 'reload schema';
