-- 0008: product families and variants (flavour / fat level / size)
-- A family groups the products a shopper sees as "one thing with options", e.g. Indomie (chicken, vegetable, beef…)
-- or Juhayna milk (full / half / skimmed, 200 ml / 1 L / 1.5 L). A product with no variants is a family of one.
-- Prices, stock, carts, orders, the pantry and the prediction engine stay per product_id; nothing about them changes.

create table public.product_families (
  key         text primary key,
  brand_en    text not null,
  brand_ar    text not null,
  name_en     text not null,
  name_ar     text not null,
  category    text not null check (category in ('dairy','staples','oils','canned','drinks','snacks')),
  image_path  text,
  sort        int not null default 0
);

alter table public.products
  add column family_key  text references public.product_families(key) on update cascade,
  add column variant_en  text,   -- the type: "Half cream", "Vegetable", "Salt & vinegar"; null when the family has one type
  add column variant_ar  text,
  add column size_en     text,   -- the nominal size: "1 L", "440 ml", "Jumbo"; null when all sizes are the same
  add column size_ar     text;
create index on public.products (family_key);

alter table public.product_families enable row level security;
create policy families_read on public.product_families for select to anon, authenticated using (true);
revoke insert, update, delete on public.product_families from authenticated, anon;
