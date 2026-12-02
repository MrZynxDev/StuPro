-- Tâche rapide (moins de 30 min) : ne compte pas dans la limite de 2 par jour.
alter table public.items add column if not exists quick boolean not null default false;
