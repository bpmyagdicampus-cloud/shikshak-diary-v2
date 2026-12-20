-- v23: Subject Full Marks (Theory/Practical), Class/Program linkage for Subjects, and Program Full Name
-- Safe and idempotent: can be run multiple times without error.

alter table public.programs
  add column if not exists full_name text;

alter table public.subjects
  add column if not exists program_id uuid references public.programs(id) on delete set null,
  add column if not exists class_id uuid references public.classes(id) on delete set null,
  add column if not exists theory_full_marks numeric,
  add column if not exists practical_full_marks numeric;

alter table public.class_subjects
  add column if not exists theory_full_marks numeric,
  add column if not exists practical_full_marks numeric;

create index if not exists idx_subjects_class_id on public.subjects (class_id);
create index if not exists idx_subjects_program_id on public.subjects (program_id);

notify pgrst, 'reload schema';
