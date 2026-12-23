-- v40: Extended Student Profile (Personal, Address, Father/Mother/Local Guardian, Photo)
-- Strictly keeps ONLY student email (no parent/guardian emails) per campus specification.
-- Idempotent & safe to re-run in Supabase SQL Editor.

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS reg_date_bs text,
  ADD COLUMN IF NOT EXISTS emis_code text,
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS middle_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS name_ne text,
  ADD COLUMN IF NOT EXISTS ethnicity text,
  ADD COLUMN IF NOT EXISTS nationality text DEFAULT 'Nepali',
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS dob_bs text,
  ADD COLUMN IF NOT EXISTS dob_ad date,
  ADD COLUMN IF NOT EXISTS blood_group text,
  ADD COLUMN IF NOT EXISTS house_phone text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS perm_province text,
  ADD COLUMN IF NOT EXISTS perm_district text,
  ADD COLUMN IF NOT EXISTS perm_palika text,
  ADD COLUMN IF NOT EXISTS perm_ward text,
  ADD COLUMN IF NOT EXISTS temp_province text,
  ADD COLUMN IF NOT EXISTS temp_district text,
  ADD COLUMN IF NOT EXISTS temp_palika text,
  ADD COLUMN IF NOT EXISTS temp_ward text,
  ADD COLUMN IF NOT EXISTS temp_address text,
  ADD COLUMN IF NOT EXISTS temp_same_as_perm boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS father_name text,
  ADD COLUMN IF NOT EXISTS father_phone text,
  ADD COLUMN IF NOT EXISTS mother_name text,
  ADD COLUMN IF NOT EXISTS mother_phone text,
  ADD COLUMN IF NOT EXISTS local_guardian_name text,
  ADD COLUMN IF NOT EXISTS local_guardian_phone text,
  ADD COLUMN IF NOT EXISTS local_guardian_relation text,
  ADD COLUMN IF NOT EXISTS local_guardian_address text,
  ADD COLUMN IF NOT EXISTS photo_data_url text;

COMMENT ON COLUMN public.students.email IS 'Student email address only (parents/guardians do not store emails).';
