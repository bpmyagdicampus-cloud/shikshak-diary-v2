-- v44: Student Registration Number & Symbol Number for bulk assignment
-- Safe, idempotent migration.

alter table public.students
  add column if not exists reg_no text,
  add column if not exists symbol_no text;

comment on column public.students.reg_no is 'TU/Board Registration Number';
comment on column public.students.symbol_no is 'Exam Symbol Number';

notify pgrst, 'reload schema';
