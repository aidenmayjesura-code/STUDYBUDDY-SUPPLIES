alter table public.products
  add column if not exists image text not null default 'images/placeholder.svg',
  add column if not exists variants jsonb not null default '{"colors":null,"sizes":null}'::jsonb;
