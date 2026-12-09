-- Cores da marca por empresa: { "primary": "#rrggbb", "sidebar": "#rrggbb" }.
alter table public.companies add column if not exists theme jsonb not null default '{}'::jsonb;
