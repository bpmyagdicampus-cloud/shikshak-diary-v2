-- v16: Editable Department Academic Calendar Item Types + relax item_type check constraint
-- Safe & idempotent: can be run multiple times without error.

-- 1. Remove restrictive item_type check constraint so custom/department types always save cleanly
alter table if exists public.academic_calendar_items
  drop constraint if exists academic_calendar_items_item_type_check;

-- 2. Create editable item types table scoped per campus (org_id)
create table if not exists public.academic_calendar_item_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  code text not null,
  label_ne text not null,
  label_en text not null,
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);

create index if not exists idx_acad_cal_item_types_org on public.academic_calendar_item_types(org_id);

alter table public.academic_calendar_item_types enable row level security;
grant select, insert, update, delete on public.academic_calendar_item_types to authenticated;

drop policy if exists "acad_cal_item_types_select" on public.academic_calendar_item_types;
create policy "acad_cal_item_types_select" on public.academic_calendar_item_types for select
to authenticated
using (public.is_super_admin() or org_id in (select public.user_active_org_ids()));

drop policy if exists "acad_cal_item_types_write" on public.academic_calendar_item_types;
create policy "acad_cal_item_types_write" on public.academic_calendar_item_types for all
to authenticated
using (public.is_super_admin() or org_id in (select public.user_admin_org_ids()))
with check (public.is_super_admin() or org_id in (select public.user_admin_org_ids()));
