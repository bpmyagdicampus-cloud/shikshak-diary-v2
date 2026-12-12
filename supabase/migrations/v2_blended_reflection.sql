-- Blended lesson plan: मूल्याङ्कन र प्रतिबिम्ब (पुरानो प्रणालीको खण्ड ८, १०) थप
-- Requires: v2_planning.sql (blended_plans) पहिले चलेको। Safe to re-run.
alter table public.blended_plans add column if not exists assessment text not null default '';
alter table public.blended_plans add column if not exists reflection_good text not null default '';
alter table public.blended_plans add column if not exists reflection_improve text not null default '';
