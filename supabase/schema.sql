create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  username text not null,
  phone text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_username_ci_unique
  on public.profiles (lower(username))
  where username <> '';

create table if not exists public.products (
  id text primary key,
  name text not null,
  price numeric(10, 2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  category text not null,
  image text not null default 'images/placeholder.svg',
  description text not null default '',
  variants jsonb not null default '{"colors":null,"sizes":null}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid not null references auth.users (id) on delete restrict,
  date timestamptz not null default now(),
  status text not null default 'Pending'
    check (status in ('Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled', 'Ready for Pickup', 'Completed')),
  stock_reduced boolean not null default true,
  customer jsonb not null,
  items jsonb not null,
  total numeric(10, 2) not null check (total >= 0),
  created_at timestamptz not null default now()
);

grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update, delete on public.orders to authenticated;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

drop policy if exists "Profiles can be read by their owner" on public.profiles;
create policy "Profiles can be read by their owner"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Profiles can be updated by their owner" on public.profiles;
create policy "Profiles can be updated by their owner"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Products are publicly readable" on public.products;
create policy "Products are publicly readable"
  on public.products for select to anon, authenticated
  using (true);

drop policy if exists "Only the authorized admin manages products" on public.products;
create policy "Only the authorized admin manages products"
  on public.products for all to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  )
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  );

drop policy if exists "Customers and admin can read orders" on public.orders;
create policy "Customers and admin can read orders"
  on public.orders for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
      and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
    )
  );

drop policy if exists "Customers create their own orders" on public.orders;

drop policy if exists "Only the authorized admin updates orders" on public.orders;
create policy "Only the authorized admin updates orders"
  on public.orders for update to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  )
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  );

drop policy if exists "Only the authorized admin deletes orders" on public.orders;
create policy "Only the authorized admin deletes orders"
  on public.orders for delete to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  );

create or replace function public.create_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, username, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'username', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  );
  return new;
end;
$$;

drop trigger if exists create_customer_profile_after_signup on auth.users;
create trigger create_customer_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_customer_profile();

revoke all on function public.create_customer_profile() from public, anon, authenticated;

create or replace function public.sync_order_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_item jsonb;
  quantity integer;
begin
  if tg_op = 'DELETE' then
    if old.stock_reduced then
      for order_item in select value from jsonb_array_elements(old.items)
      loop
        update public.products
        set stock = stock + (order_item ->> 'qty')::integer
        where id = order_item ->> 'id';
      end loop;
    end if;
    return old;
  end if;

  if old.status is distinct from new.status then
    if new.status = 'Cancelled' and old.stock_reduced then
      for order_item in select value from jsonb_array_elements(old.items)
      loop
        update public.products
        set stock = stock + (order_item ->> 'qty')::integer
        where id = order_item ->> 'id';
      end loop;
      new.stock_reduced := false;
    elsif old.status = 'Cancelled' and new.status <> 'Cancelled' and not old.stock_reduced then
      for order_item in select value from jsonb_array_elements(old.items)
      loop
        quantity := (order_item ->> 'qty')::integer;
        update public.products
        set stock = stock - quantity
        where id = order_item ->> 'id' and stock >= quantity;
        if not found then
          raise exception 'Not enough stock to reactivate %', order_item ->> 'name';
        end if;
      end loop;
      new.stock_reduced := true;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_order_stock_before_change on public.orders;
create trigger sync_order_stock_before_change
  before update of status or delete on public.orders
  for each row execute function public.sync_order_stock();

revoke all on function public.sync_order_stock() from public, anon, authenticated;

create or replace function public.place_order(
  p_number text,
  p_customer jsonb,
  p_items jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
  product_row public.products%rowtype;
  size_row jsonb;
  quantity integer;
  unit_price numeric(10, 2);
  order_total numeric(10, 2) := 0;
  saved_items jsonb := '[]'::jsonb;
  saved_order public.orders%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to place an order.';
  end if;
  if p_number is null or p_number = '' or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order details are invalid.';
  end if;

  for item in select value from jsonb_array_elements(p_items)
  loop
    quantity := (item ->> 'qty')::integer;
    if quantity <= 0 then
      raise exception 'Order quantities must be positive.';
    end if;

    select * into product_row
    from public.products
    where id = item ->> 'id'
    for update;
    if not found or product_row.stock < quantity then
      raise exception 'Not enough stock for %.', coalesce(item ->> 'name', 'a product');
    end if;

    unit_price := product_row.price;
    if coalesce(item ->> 'size', '') <> '' then
      select value into size_row
      from jsonb_array_elements(coalesce(product_row.variants -> 'sizes', '[]'::jsonb))
      where value ->> 'label' = item ->> 'size'
      limit 1;
      if size_row is null then
        raise exception 'The selected product option is no longer available.';
      end if;
      unit_price := (size_row ->> 'price')::numeric;
    end if;

    update public.products set stock = stock - quantity where id = product_row.id;
    order_total := order_total + unit_price * quantity;
    saved_items := saved_items || jsonb_build_array(jsonb_build_object(
      'id', product_row.id,
      'name', product_row.name,
      'image', product_row.image,
      'color', item -> 'color',
      'size', item -> 'size',
      'unitPrice', unit_price,
      'qty', quantity,
      'price', unit_price,
      'subtotal', unit_price * quantity
    ));
  end loop;

  insert into public.orders (number, user_id, customer, items, total)
  values (p_number, auth.uid(), p_customer, saved_items, order_total)
  returning * into saved_order;
  return saved_order;
end;
$$;

revoke all on function public.place_order(text, jsonb, jsonb) from public, anon;
grant execute on function public.place_order(text, jsonb, jsonb) to authenticated;

insert into public.products (id, name, price, stock, category, image, description, variants)
values
  ('notebook', 'Notebook', 35, 50, 'paper', 'images/products/notebook.jpg', 'A cute lined notebook perfect for taking down class notes and doodles.', '{"colors":["Pink","Blue","Purple","Green","Yellow"],"sizes":[{"label":"Small (80 pages)","price":35},{"label":"Large (120 pages)","price":50}]}'),
  ('ballpen', 'Ballpen', 12, 100, 'writing', 'images/products/ballpen.jpg', 'Smooth-writing ballpen for everyday school use.', '{"colors":null,"sizes":[{"label":"Single","price":12},{"label":"Pack of 5","price":50}]}'),
  ('pencil', 'Pencil', 10, 120, 'writing', 'images/products/pencil.jpg', 'Classic wooden pencil with eraser, ideal for sketching and writing.', '{"colors":null,"sizes":[{"label":"Single","price":10},{"label":"Pack of 12","price":100}]}'),
  ('eraser', 'Eraser', 8, 80, 'writing', 'images/products/eraser.jpg', 'Soft eraser that cleanly removes pencil marks without smudging.', '{"colors":null,"sizes":[{"label":"Single","price":8},{"label":"Pack of 5","price":35}]}'),
  ('ruler', 'Ruler', 15, 60, 'tools', 'images/products/ruler.jpg', 'Clear plastic ruler for drawing straight lines and measuring.', '{"colors":null,"sizes":[{"label":"Single","price":15},{"label":"Pack of 3","price":40}]}'),
  ('crayons', 'Crayons', 45, 40, 'art', 'images/products/crayons.jpg', 'Vibrant wax crayons for coloring and art projects.', '{"colors":null,"sizes":[{"label":"Box of 24","price":45},{"label":"Pack of 2 boxes","price":85}]}'),
  ('colored-pencils', 'Colored Pencils', 60, 40, 'art', 'images/products/colored-pencils.jpg', 'Richly pigmented colored pencils for drawing and shading.', '{"colors":null,"sizes":[{"label":"Box of 12","price":60},{"label":"Pack of 2 boxes","price":110}]}'),
  ('school-bag', 'School Bag', 350, 20, 'bags', 'images/products/school-bag.jpg', 'Spacious and cute school bag to carry all your supplies.', '{"colors":["Pink","Purple","Mint Green","Black"],"sizes":[{"label":"Small","price":350},{"label":"Large","price":450}]}'),
  ('pencil-case', 'Pencil Case', 80, 30, 'bags', 'images/products/pencil-case.jpg', 'Compact pencil case to keep pens and pencils organized.', '{"colors":null,"sizes":[{"label":"Single","price":80},{"label":"Pack of 2","price":150}]}'),
  ('bond-paper', 'Bond Paper Pack', 120, 25, 'paper', 'images/products/bond-paper.jpg', 'Premium bond paper pack for printing and school assignments.', '{"colors":null,"sizes":[{"label":"A4, 500 sheets","price":120},{"label":"Long, 500 sheets","price":150}]}'),
  ('scissors', 'Scissors', 25, 35, 'tools', 'images/products/scissors.jpg', 'Safety scissors with a cute design for arts and crafts.', '{"colors":null,"sizes":[{"label":"Single","price":25},{"label":"Pack of 2","price":45}]}'),
  ('glue', 'Glue', 20, 45, 'art', 'images/products/glue.jpg', 'Washable school glue for paper crafts and projects.', '{"colors":null,"sizes":[{"label":"Single","price":20},{"label":"Pack of 3","price":50}]}')
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Product images are publicly readable" on storage.objects;
create policy "Product images are publicly readable"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Only the authorized admin uploads product images" on storage.objects;
create policy "Only the authorized admin uploads product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  );

drop policy if exists "Only the authorized admin updates product images" on storage.objects;
create policy "Only the authorized admin updates product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  )
  with check (
    bucket_id = 'product-images'
    and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  );

-- Run this again after creating the administrator in Supabase Auth if the user did not exist yet.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where lower(email) = 'studdybuddysupplies@gmail.com';

drop policy if exists "Only the authorized admin deletes product images" on storage.objects;
create policy "Only the authorized admin deletes product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and lower(auth.jwt() ->> 'email') = 'studdybuddysupplies@gmail.com'
  );
