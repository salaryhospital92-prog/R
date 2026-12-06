-- =====================================================================
-- 025 — تجّار الرمادي على رزق  (مسودة — لم تُطبَّق)
-- =====================================================================
-- قرارات المالك (2026-12-06): التاجر يضيف بضاعته، وتبقى عنده حتى تُباع. عند الطلب يسلّمها لمحل الرفاعي
-- فيخرج الطلب مع زاد كالعادة (زاد تستلم من مكان واحد). عمولة رزق ثابتة على كل عملية بيع (1000 د.ع لكل
-- تاجر في الطلب) تُخصم من التاجر. الانضمام بطلب ومراجعة، وكل منتج يُراجَع قبل ظهوره.
--
-- البناء: منتجات التاجر صفوف في products نفسها بـ store = 'razq' (لا تظهر في متجر الرفاعي ولا المنى ولا
-- لوحة المنتجات)، فتمرّ في سلّة المروّج والمخزون والإلغاء كما هي. سعر التاجر = أساس المروّج.
-- لقطة المبلغ من reseller_order_items.base_total وقت الطلب، لا يُعاد حسابها.
-- =====================================================================
set local lock_timeout = '5s';

insert into public.app_settings (key, value) values
  ('reseller_merchants_enabled', 'on'),     -- قاطع: off يخفي كل منتجات التجار ويوقف التسجيل
  ('reseller_merchant_fee',      '1000'),   -- عمولة رزق لكل تاجر في كل طلب (د.ع)
  ('reseller_merchant_min_price', '2000')   -- أقل سعر لمنتج تاجر (أكبر من العمولة دائماً)
on conflict (key) do nothing;

alter table public.products drop constraint if exists products_store_check;
alter table public.products add constraint products_store_check check (store in ('rifai', 'mona', 'razq'));

-- ---------------------------------------------------------------------
-- 1) الجداول (لا منحة مباشرة لأحد: كل القراءة والكتابة بالدوال)
-- ---------------------------------------------------------------------
create table public.merchants (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null unique references auth.users(id) on delete restrict,
  name        text not null check (length(trim(name)) between 2 and 80),          -- اسم التاجر
  shop_name   text not null check (length(trim(shop_name)) between 2 and 60),
  phone       text not null unique,                                               -- 9647xxxxxxxxx
  zone_id     int  not null references public.delivery_zones(id),                 -- موقع المحل (مناطق الرمادي)
  address     text not null check (length(trim(address)) between 3 and 200),
  status      text not null default 'pending' check (status in ('pending', 'active', 'suspended', 'rejected')),
  reason      text check (length(reason) <= 300),
  decided_by  text,
  decided_at  timestamptz,
  pay_method  text check (pay_method in ('zaincash', 'qicard')),
  pay_account text,
  pay_holder  text,
  pay_changed_at timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.products add column if not exists merchant_id uuid references public.merchants(id) on delete restrict;
alter table public.products add constraint products_merchant_store check ((merchant_id is null) = (store <> 'razq'));
create index if not exists idx_products_merchant on public.products (merchant_id) where merchant_id is not null;

-- حالة المراجعة. المنتج يظهر (products.is_active) فقط وهو approved ومتاح والتاجر فعّال.
create table public.merchant_products (
  product_id   uuid primary key references public.products(id) on delete restrict,
  merchant_id  uuid not null references public.merchants(id) on delete restrict,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  is_available boolean not null default true,
  image_path   text check (length(image_path) <= 200),
  reason       text check (length(reason) <= 300),
  version      int not null default 1,
  decided_by   text,
  decided_at   timestamptz,
  updated_at   timestamptz not null default now()
);
create index on public.merchant_products (merchant_id);

-- بيعة تاجر في طلب: لقطة وقت الطلب
create table public.merchant_sales (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id) on delete restrict,
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  gross       bigint not null check (gross > 0),                -- مجموع سعر التاجر لقطعه في الطلب
  fee         bigint not null check (fee >= 0),
  net         bigint not null generated always as (gross - fee) stored check (net >= 0),
  cycle       int not null default 0,
  handed_at   timestamptz,                                      -- استلمها محل الرفاعي من التاجر
  handed_by   text,
  unique (order_id, merchant_id),
  check (fee <= gross)
);
create index on public.merchant_sales (merchant_id);

create table public.merchant_payouts (
  id          uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  amount      bigint not null check (amount > 0),
  method      text not null,
  account_no  text not null,
  holder_name text not null,
  status      text not null default 'open' check (status in ('open', 'paid', 'cancelled', 'rejected')),
  reference   text,
  reason      text,
  decided_by  text,
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create unique index merchant_payouts_one_open on public.merchant_payouts (merchant_id) where status = 'open';

create table public.merchant_ledger (
  id           bigint generated always as identity primary key,
  merchant_id  uuid not null references public.merchants(id) on delete restrict,
  kind         text not null check (kind in ('due', 'reversal', 'payout', 'adjustment')),
  amount       bigint not null,
  available_at timestamptz not null default now(),
  order_id     uuid,
  cycle        int,
  payout_id    uuid,
  note         text,
  created_by   text,
  created_at   timestamptz not null default now()
);
create unique index merchant_ledger_once on public.merchant_ledger (order_id, merchant_id, kind, cycle) where order_id is not null;
create index on public.merchant_ledger (merchant_id, available_at);
create trigger trg_merchant_ledger_immutable before update or delete on public.merchant_ledger
  for each row execute function public.reseller_immutable();

alter table public.merchants enable row level security;
alter table public.merchant_products enable row level security;
alter table public.merchant_sales enable row level security;
alter table public.merchant_payouts enable row level security;
alter table public.merchant_ledger enable row level security;
revoke all on public.merchants, public.merchant_products, public.merchant_sales, public.merchant_payouts, public.merchant_ledger
  from public, anon, authenticated, service_role;
-- المدير يقرأ من لوحة الويب
grant select on public.merchants, public.merchant_products, public.merchant_sales, public.merchant_payouts, public.merchant_ledger to authenticated;
create policy merchants_admin_read on public.merchants for select to authenticated using (public.is_admin());
create policy merchant_products_admin_read on public.merchant_products for select to authenticated using (public.is_admin());
create policy merchant_sales_admin_read on public.merchant_sales for select to authenticated using (public.is_admin());
create policy merchant_payouts_admin_read on public.merchant_payouts for select to authenticated using (public.is_admin());
create policy merchant_ledger_admin_read on public.merchant_ledger for select to authenticated using (public.is_admin());

create or replace function public.merchant_mine() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.merchants where owner_id = auth.uid()
$$;
create or replace function public.merchant_lock(p uuid) returns public.merchants
language sql security definer set search_path = public as $$
  select * from public.merchants where id = p for no key update
$$;
create or replace function public.merchant_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.reseller_cfg('reseller_merchants_enabled') = 'on', false)
$$;

-- ---------------------------------------------------------------------
-- 2) لا تسرّب: المنى تعرض كل منتج فعّال؛ نستثني منتجات التجار
-- ---------------------------------------------------------------------
do $$
declare d text;
begin
  d := pg_get_viewdef('public.mona_storefront_products'::regclass, true);
  d := regexp_replace(d, ';\s*$', '');
  if d like '%razq%' then return; end if;
  if d not like '%p.is_active = true%' then raise exception 'شكل mona_storefront_products غير متوقّع'; end if;
  d := replace(d, 'p.is_active = true', 'p.is_active = true AND p.store <> ''razq''');
  execute 'create or replace view public.mona_storefront_products with (security_invoker = off) as ' || d;
end $$;

-- ---------------------------------------------------------------------
-- 3) سلّة المروّج: منتجات الرفاعي + منتجات التجار الفعّالين (018 مع شرط المتجر فقط)
-- ---------------------------------------------------------------------
create or replace function public.reseller_lines(p_store uuid, p_product uuid default null, p_qty int default null)
returns table (product_id uuid, rifai_name text, code text, barcode text, stock int, name text, description text,
               category_id int, category text, image_url text, pack_qty int, step int, min_qty int,
               unit_base bigint, unit_price bigint, has_override boolean, is_visible boolean,
               base_total bigint, sell_total bigint)
language sql stable security definer set search_path = public as $$
  with s as (
    select st.*, coalesce(public.reseller_cfg('reseller_base'), 'retail') as base_mode,
           public.reseller_num('reseller_max_markup_percent', null) as cap,
           coalesce((select a.value = 'on' from public.app_settings a where a.key = 'promo_wholesale_all'), false) as promo,
           public.merchant_on() as m_on
      from public.reseller_stores st where st.id = p_store
  ), x as (
    select p.id, p.name as rifai_name, p.code, p.barcode, p.quantity_single,
           coalesce(nullif(trim(rp.display_name), ''), p.name) as name, coalesce(rp.display_description, case when p.store = 'razq' then p.description end) as display_description,
           p.category_id, c.name as category, p.image_url, u.pack_qty,
           coalesce(u.pack_qty, 1) as step,
           coalesce(u.pack_qty, case when s.base_mode = 'wholesale' then u.min_qty else 1 end) as min_qty,
           coalesce(u.pack_price, u.unit_price) as unit_base,
           public.reseller_price(coalesce(u.pack_price, u.unit_price), rp.price_override,
             s.markup_type, s.markup_value, s.round_to, s.cap) as unit_price,
           rp.price_override is not null as has_override, coalesce(rp.is_visible, true) as is_visible,
           l.total
      from s
      join public.reseller_categories rc on rc.store_id = s.id
      join public.categories c on c.id = rc.category_id
      join public.products p on p.category_id = c.id and p.is_active and not p.reseller_hidden
       and (p.store = 'rifai' or (p.store = 'razq' and s.m_on
            and exists (select 1 from public.merchants m where m.id = p.merchant_id and m.status = 'active')))
      join public.product_prices pr on pr.product_id = p.id
      left join public.reseller_products rp on rp.store_id = s.id and rp.product_id = p.id
      cross join lateral public.rifai_line(p, pr, case s.base_mode when 'wholesale' then 'wholesale' else 'retail' end, 1, s.promo) u
      cross join lateral public.rifai_line(p, pr, case s.base_mode when 'wholesale' then 'wholesale' else 'retail' end, p_qty, s.promo) l
     where p_product is null or p.id = p_product
  )
  select id, rifai_name, code, barcode, quantity_single, name, display_description, category_id, category, image_url,
         pack_qty, step, min_qty, unit_base, unit_price, has_override, is_visible, total,
         case when total > 0 then greatest(total, unit_price * (p_qty / step)) end
    from x where unit_price is not null
$$;

create or replace function public.reseller_pick_products(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare s uuid := public.reseller_my_store();
begin
  if s is null then raise exception 'أنشئ متجرك أولاً'; end if;
  if not public.reseller_can_edit() then raise exception 'متجرك موقوف — راجع الإدارة'; end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'اختر منتجاً واحداً على الأقل'; end if;
  insert into public.reseller_products (store_id, product_id, is_visible)
  select s, p.id, p.id = any (p_ids)
    from public.products p join public.reseller_categories rc on rc.store_id = s and rc.category_id = p.category_id
   where p.is_active and p.store in ('rifai', 'razq')
  on conflict (store_id, product_id) do update set is_visible = excluded.is_visible;
  return (select count(*) from public.reseller_catalog() where is_visible);
end $$;

-- ---------------------------------------------------------------------
-- 4) التسجيل بالهاتف (نفس نمط 024، ببريد mc<الهاتف>@phone.invalid فيستطيع رقم أن يكون مروّجاً وتاجراً)
-- ---------------------------------------------------------------------
create or replace function public.merchant_phone_register(p_phone text, p_password text, p_name text, p_shop text, p_zone_id int, p_address text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_phone text := public.zad_canonical_phone(p_phone); v_user uuid := gen_random_uuid(); v_email text; m public.merchants;
        v_h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
        v_ip text := coalesce(nullif(v_h->>'cf-connecting-ip', ''), nullif(v_h->>'x-real-ip', ''),
                              nullif(trim(reverse(split_part(reverse(coalesce(v_h->>'x-forwarded-for', '')), ',', 1))), ''), 'unknown');
begin
  if not public.merchant_on() then raise exception 'تسجيل التجار متوقف مؤقتاً'; end if;
  if v_phone is null or v_phone !~ '^9647\d{9}$' then raise exception 'أدخل رقم موبايل عراقي صحيح'; end if;
  if length(coalesce(p_password, '')) not between 8 and 72 then raise exception 'كلمة السر من 8 أحرف على الأقل'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'اكتب اسمك'; end if;
  if length(trim(coalesce(p_shop, ''))) not between 2 and 60 then raise exception 'اكتب اسم المحل'; end if;
  if length(trim(coalesce(p_address, ''))) not between 3 and 200 then raise exception 'اكتب عنوان المحل'; end if;
  if not exists (select 1 from public.delivery_zones where id = p_zone_id and is_active and zad_zone_id is not null) then
    raise exception 'نستقبل التجار في الرمادي فقط حالياً — اختر منطقة المحل';
  end if;
  perform pg_advisory_xact_lock(hashtext('reseller_phone_register:' || v_ip));
  if (select count(*) from public.reseller_signup_attempts where ip = v_ip and at > now() - interval '1 hour') >= 10 then
    raise exception 'محاولات كثيرة من هذا الجهاز — حاول بعد ساعة';
  end if;
  insert into public.reseller_signup_attempts (ip) values (v_ip);
  perform pg_advisory_xact_lock(hashtext('merchant_phone_register'));
  v_email := 'mc' || v_phone || '@phone.invalid';
  if exists (select 1 from public.merchants where phone = v_phone) or exists (select 1 from auth.users where email = v_email) then
    return jsonb_build_object('status', 'exists');
  end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated', v_email,
          crypt(p_password, gen_salt('bf', 10)), now(),
          jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'merchant_phone', v_phone), '{}'::jsonb, now(), now(),
          '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (v_user::text, v_user, jsonb_build_object('sub', v_user::text, 'email', v_email, 'email_verified', true), 'email', now(), now());
  insert into public.merchants (owner_id, name, shop_name, phone, zone_id, address)
  values (v_user, left(trim(p_name), 80), left(trim(p_shop), 60), v_phone, p_zone_id, left(trim(p_address), 200)) returning * into m;
  perform public.reseller_notify_admins('🏪 تاجر جديد يطلب الانضمام' || E'\nالمحل: ' || m.shop_name || E'\nالتاجر: ' || m.name
      || E'\nالهاتف: 0' || substr(v_phone, 4) || E'\nالمنطقة: ' || (select name from public.delivery_zones where id = m.zone_id)
      || E'\nالعنوان: ' || m.address,
    jsonb_build_array(jsonb_build_array(
      jsonb_build_object('text', '✅ قبول', 'callback_data', 'mcok:' || m.id),
      jsonb_build_object('text', '✖️ رفض',  'callback_data', 'mcno:' || m.id))));
  return jsonb_build_object('status', 'created', 'email', v_email);
end $$;

-- ---------------------------------------------------------------------
-- 5) التاجر: من أنا، حساب الاستلام، المنتجات
-- ---------------------------------------------------------------------
create or replace function public.merchant_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'name', m.name, 'shop_name', m.shop_name, 'phone', '0' || substr(m.phone, 4),
    'zone', z.name, 'address', m.address, 'status', m.status, 'reason', m.reason,
    'pay_method', m.pay_method, 'pay_account', case when m.pay_account is not null then public.reseller_mask(m.pay_account) end, 'pay_holder', m.pay_holder,
    'fee', public.reseller_num('reseller_merchant_fee', 1000), 'min_price', public.reseller_num('reseller_merchant_min_price', 2000),
    'hold_days', public.reseller_num('reseller_hold_days', 3), 'enabled', public.merchant_on())
    from public.merchants m join public.delivery_zones z on z.id = m.zone_id where m.owner_id = auth.uid()
$$;

-- مناطق الرمادي للتسجيل (anon)
create or replace function public.merchant_zones() returns table (id int, name text)
language sql stable security definer set search_path = public as $$
  select id, name from public.delivery_zones where is_active and zad_zone_id is not null and name !~ 'زاد' order by sort_order, id
$$;

-- أصناف الرفاعي التي يختار منها التاجر
create or replace function public.merchant_categories() returns table (id int, name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name from public.categories c
   where public.merchant_mine() is not null and c.store = 'rifai'
     and exists (select 1 from public.products p where p.category_id = c.id and p.is_active and p.store = 'rifai')
   order by c.name
$$;

create or replace function public.merchant_save_account(p_method text, p_account_no text, p_holder text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.merchants; v_no text;
begin
  m := public.merchant_lock(public.merchant_mine());
  if m.id is null then raise exception 'سجّل كتاجر أولاً'; end if;
  if m.status = 'suspended' then raise exception 'حسابك موقوف — راجع الإدارة'; end if;
  v_no := regexp_replace(translate(coalesce(p_account_no, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s-]', '', 'g');
  if p_method = 'zaincash' then
    v_no := regexp_replace(v_no, '^(\+|00)?964', '0');
    if v_no !~ '^07\d{9}$' then raise exception 'رقم زين كاش غير صحيح'; end if;
  elsif p_method = 'qicard' then
    if v_no ~ '^\d{16,}$' then raise exception 'هذا رقم بطاقة — أدخل رقم الحساب فقط، ولا ترسل رقم البطاقة لأحد'; end if;
    if v_no !~ '^\d{6,15}$' then raise exception 'رقم حساب كي كارد غير صحيح'; end if;
  else
    raise exception 'طريقة الاستلام غير معروفة';
  end if;
  if coalesce(p_holder, '') ~ '\d{4}' or length(trim(coalesce(p_holder, ''))) not between 2 and 80 then
    raise exception 'اسم صاحب الحساب غير صحيح';
  end if;
  if (m.pay_method, m.pay_account, m.pay_holder) is not distinct from (p_method, v_no, trim(p_holder)) then return; end if;
  update public.merchants set pay_method = p_method, pay_account = v_no, pay_holder = trim(p_holder), pay_changed_at = now() where id = m.id;
  perform public.reseller_notify_admins('🔐 التاجر «' || m.shop_name || '» غيّر حساب الاستلام: '
    || case p_method when 'zaincash' then 'زين كاش' else 'كي كارد' end || ' ' || public.reseller_mask(v_no));
end $$;

-- صور منتجات التجار: حاوية مستقلة، كل تاجر في مجلده. لا استبدال (لا سياسة update)، ولا حذف لصورة مستعملة.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('merchant-products', 'merchant-products', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create or replace function public.merchant_image_count() returns int
language sql stable security definer set search_path = public, storage as $$
  select count(*)::int from storage.objects where bucket_id = 'merchant-products' and (storage.foldername(name))[1] = auth.uid()::text
$$;
create or replace function public.merchant_image_in_use(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.merchant_products where image_path = p_name)
$$;
create policy merchant_products_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'merchant-products' and (storage.foldername(name))[1] = auth.uid()::text
              and (select public.merchant_mine()) is not null and (select public.merchant_image_count()) < 300);
create policy merchant_products_read on storage.objects for select to authenticated
  using (bucket_id = 'merchant-products' and (storage.foldername(name))[1] = auth.uid()::text);
create policy merchant_products_delete on storage.objects for delete to authenticated
  using (bucket_id = 'merchant-products' and (storage.foldername(name))[1] = auth.uid()::text and not public.merchant_image_in_use(name));

-- يظهر المنتج فقط وهو مقبول ومتاح والتاجر فعّال
create or replace function public.merchant_sync_active(p_product uuid) returns void
language sql security definer set search_path = public as $$
  update public.products p set is_active = (mp.status = 'approved' and mp.is_available and m.status = 'active'), updated_at = now()
    from public.merchant_products mp join public.merchants m on m.id = mp.merchant_id
   where p.id = p_product and mp.product_id = p.id
     and p.is_active is distinct from (mp.status = 'approved' and mp.is_available and m.status = 'active')
$$;

-- حفظ منتج: جديد أو تعديل. الاسم/الوصف/السعر/الصورة/الصنف يعيده للمراجعة؛ الكمية والإتاحة لا.
create or replace function public.merchant_product_save(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare m public.merchants; mp public.merchant_products; pr public.products; v_id uuid := nullif(p->>'id', '')::uuid;
        v_name text; v_desc text; v_price bigint; v_img text; v_cat int; v_avail boolean; v_qty int; v_old_price bigint;
        v_changed boolean; v_min bigint := public.reseller_num('reseller_merchant_min_price', 2000)::bigint;
begin
  m := public.merchant_lock(public.merchant_mine());
  if m.id is null then raise exception 'سجّل كتاجر أولاً'; end if;
  if m.status in ('suspended', 'rejected') then raise exception 'حسابك غير فعّال — راجع الإدارة'; end if;
  if v_id is not null then
    select * into mp from public.merchant_products where product_id = v_id and merchant_id = m.id for update;
    if not found then raise exception 'المنتج غير موجود'; end if;
    select * into pr from public.products where id = v_id;
    select price_retail into v_old_price from public.product_prices where product_id = v_id;
  elsif (select count(*) from public.merchant_products where merchant_id = m.id) >= 300 then
    raise exception 'وصلت إلى 300 منتج';
  end if;

  v_name  := case when p ? 'name' then trim(p->>'name') else pr.name end;
  v_desc  := case when p ? 'description' then nullif(trim(p->>'description'), '') else pr.description end;
  v_price := case when p ? 'price' then (p->>'price')::bigint else v_old_price end;
  v_img   := case when p ? 'image_path' then nullif(p->>'image_path', '') else mp.image_path end;
  v_cat   := case when p ? 'category_id' then (p->>'category_id')::int else pr.category_id end;
  v_avail := coalesce((p->>'is_available')::boolean, mp.is_available, true);
  v_qty   := case when p ? 'qty' then (p->>'qty')::int else pr.quantity_single end;

  if v_name is null or length(v_name) not between 2 and 120 then raise exception 'اسم المنتج من حرفين إلى 120'; end if;
  if length(v_desc) > 1000 then raise exception 'الوصف طويل'; end if;
  if v_price is null or v_price not between v_min and 100000000 then raise exception 'أقل سعر % د.ع', v_min; end if;
  if v_qty is null or v_qty not between 0 and 100000 then raise exception 'الكمية غير صالحة'; end if;
  if v_img is null then raise exception 'أضف صورة للمنتج'; end if;
  if v_img !~ ('^' || m.owner_id || '/[A-Za-z0-9._-]{1,80}\.(png|jpe?g|webp)$') then raise exception 'مسار الصورة غير صالح'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'merchant-products' and name = v_img) then raise exception 'ارفع الصورة أولاً'; end if;
  if not exists (select 1 from public.categories c where c.id = v_cat and c.store = 'rifai') then raise exception 'اختر صنف المنتج'; end if;

  v_changed := v_id is null or (v_name, v_desc, v_price, v_img, v_cat) is distinct from (pr.name, pr.description, v_old_price, mp.image_path, pr.category_id);

  if v_id is null then
    insert into public.products (name, description, category_id, sold_by, pack_only, wholesale_min, store, merchant_id, is_active, image_url)
    values (v_name, v_desc, v_cat, 'piece', false, 1, 'razq', m.id, false,
            coalesce(nullif(public.reseller_cfg('reseller_media_base'), '') || '/merchant-products/', '') || v_img)
    returning id into v_id;
    insert into public.merchant_products (product_id, merchant_id, image_path, is_available) values (v_id, m.id, v_img, v_avail) returning * into mp;
  else
    update public.products set name = v_name, description = v_desc, category_id = v_cat, updated_at = now(),
           image_url = coalesce(nullif(public.reseller_cfg('reseller_media_base'), '') || '/merchant-products/', '') || v_img
     where id = v_id;
    update public.merchant_products set image_path = v_img, is_available = v_avail, updated_at = now(),
           version = version + case when v_changed then 1 else 0 end,
           status = case when v_changed then 'pending' else status end, reason = case when v_changed then null else reason end
     where product_id = v_id returning * into mp;
  end if;
  -- سعر التاجر = المفرد = الجملة: لا يتأثر بوضع الجملة ولا بالعرض
  update public.product_prices set price_retail = v_price, price_wholesale = v_price where product_id = v_id;
  v_qty := v_qty - (select quantity_single from public.products where id = v_id);
  if v_qty <> 0 then
    insert into public.stock_movements (product_id, type, singles_qty, source, note, created_by)
    values (v_id, 'adjustment', v_qty, 'merchant', 'كمية التاجر ' || m.shop_name, null);
  end if;
  perform public.merchant_sync_active(v_id);

  if v_changed then
    perform public.reseller_notify_admins('🆕 منتج تاجر بانتظار المراجعة' || E'\nالمحل: ' || m.shop_name || E'\nالمنتج: ' || v_name
        || E'\nسعر التاجر: ' || to_char(v_price, 'FM999,999,999') || ' د.ع'
        || coalesce(E'\nالوصف: ' || left(v_desc, 500), '')
        || E'\nالصورة: ' || coalesce(nullif(public.reseller_cfg('reseller_media_base'), '') || '/merchant-products/', '') || v_img,
      jsonb_build_array(jsonb_build_array(
        jsonb_build_object('text', '✅ قبول', 'callback_data', 'mtok:' || v_id || ':' || mp.version),
        jsonb_build_object('text', '✖️ رفض',  'callback_data', 'mtno:' || v_id || ':' || mp.version))));
  end if;
  return v_id;
end $$;

create or replace function public.merchant_products_list() returns table (
  id uuid, name text, description text, category_id int, category text, price bigint, qty int, image_url text, image_path text,
  status text, reason text, is_available boolean, is_live boolean, sold int)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.description, p.category_id, c.name, pr.price_retail, p.quantity_single, p.image_url, mp.image_path,
         mp.status, mp.reason, mp.is_available, p.is_active,
         coalesce((select sum(i.qty) from public.reseller_order_items i join public.orders o on o.id = i.order_id
                    where i.product_id = p.id and o.status = 'delivered'), 0)::int
    from public.merchant_products mp
    join public.products p on p.id = mp.product_id
    join public.product_prices pr on pr.product_id = p.id
    left join public.categories c on c.id = p.category_id
   where mp.merchant_id = public.merchant_mine()
   order by mp.updated_at desc
$$;

-- ---------------------------------------------------------------------
-- 6) الطلب: تعليم بنود التاجر للموظفين، ولقطة البيعة، والتسليم قبل التأكيد، والمستحق بعد التسليم
-- ---------------------------------------------------------------------
-- اسم البند في الطلب يحمل اسم المحل وهاتفه: الموظف يعرف أن عليه انتظار التاجر
create or replace function public.merchant_mark_items() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from jsonb_array_elements(new.items_json) i join public.products p on p.id = (i->>'product_id')::uuid where p.merchant_id is not null) then
    return new;
  end if;
  new.items_json := (select jsonb_agg(case when m.id is null then i
                       else i || jsonb_build_object('name', (i->>'name') || ' — من التاجر «' || m.shop_name || '» 0' || substr(m.phone, 4), 'merchant_id', m.id) end
                       order by n)
                       from jsonb_array_elements(new.items_json) with ordinality t(i, n)
                       left join public.products p on p.id = (i->>'product_id')::uuid
                       left join public.merchants m on m.id = p.merchant_id);
  return new;
end $$;
create trigger trg_merchant_mark_items before insert on public.orders
  for each row when (new.source = 'reseller') execute function public.merchant_mark_items();

-- بعد بنود الطلب (عبارة واحدة): بيعة لكل تاجر + تنبيه المديرين بزر «استلمنا»
create or replace function public.merchant_on_items() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_fee bigint := public.reseller_num('reseller_merchant_fee', 1000)::bigint; v_no bigint;
begin
  for r in
    select n.order_id, p.merchant_id, sum(n.base_total)::bigint gross,
           string_agg(p.name || ' × ' || n.qty, E'\n' order by n.line_no) lines
      from new_items n join public.products p on p.id = n.product_id
     where p.merchant_id is not null
     group by n.order_id, p.merchant_id
  loop
    insert into public.merchant_sales (order_id, merchant_id, gross, fee)
    values (r.order_id, r.merchant_id, r.gross, least(v_fee, r.gross))
    returning id into v_no;
    perform public.reseller_notify_admins('📦 طلب فيه بضاعة تاجر #' || (select order_number from public.orders where id = r.order_id)
        || E'\nالمحل: ' || m.shop_name || ' — 0' || substr(m.phone, 4) || E'\nالعنوان: ' || m.address
        || E'\n' || r.lines || E'\nلا يُؤكَّد الطلب حتى تستلموها من التاجر.',
      jsonb_build_array(jsonb_build_array(jsonb_build_object('text', '📥 استلمناها من التاجر', 'callback_data', 'mhok:' || v_no))))
      from public.merchants m where m.id = r.merchant_id;
  end loop;
  return null;
end $$;
create trigger trg_merchant_on_items after insert on public.reseller_order_items
  referencing new table as new_items for each statement execute function public.merchant_on_items();

-- لا تأكيد ولا تسليم قبل استلام بضاعة كل تاجر في الطلب
create or replace function public.merchant_gate() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_shop text;
begin
  select m.shop_name into v_shop from public.merchant_sales s join public.merchants m on m.id = s.merchant_id
   where s.order_id = new.id and s.handed_at is null limit 1;
  if v_shop is not null then
    raise exception 'بضاعة التاجر «%» لم تُستلم بعد — سجّل الاستلام أولاً', v_shop;
  end if;
  return new;
end $$;
create trigger trg_merchant_gate before update of status on public.orders
  for each row when (new.source = 'reseller' and old.status is distinct from new.status and new.status in ('confirmed', 'delivered'))
  execute function public.merchant_gate();

-- المستحق يتبع حالة الطلب كربح المروّج (019)
create or replace function public.merchant_on_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.merchant_sales;
begin
  perform 1 from public.merchants where id in (select merchant_id from public.merchant_sales where order_id = new.id) order by id for no key update;
  if old.status = 'delivered' then
    insert into public.merchant_ledger (merchant_id, kind, amount, available_at, order_id, cycle, note)
    select l.merchant_id, 'reversal', -l.amount, l.available_at, l.order_id, l.cycle, 'الحالة صارت ' || new.status
      from public.merchant_ledger l join public.merchant_sales ms on ms.order_id = l.order_id and ms.merchant_id = l.merchant_id and ms.cycle = l.cycle
     where l.order_id = new.id and l.kind = 'due'
    on conflict do nothing;
  end if;
  if new.status = 'delivered' then
    for s in update public.merchant_sales set cycle = cycle + 1 where order_id = new.id returning * loop
      if s.net > 0 then
        insert into public.merchant_ledger (merchant_id, kind, amount, available_at, order_id, cycle)
        values (s.merchant_id, 'due', s.net,
                now() + make_interval(secs => (public.reseller_num('reseller_hold_days', 3) * 86400)::double precision), s.order_id, s.cycle);
      end if;
    end loop;
  end if;
  return null;
end $$;
create trigger trg_merchant_on_status after update of status on public.orders
  for each row when (new.source = 'reseller' and old.status is distinct from new.status)
  execute function public.merchant_on_status();

-- مبيعات التاجر: لا اسم زبون ولا هاتف
create or replace function public.merchant_sales_list(p_limit int default 50) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', s.id, 'order_number', o.order_number, 'status', o.status, 'created_at', o.created_at,
             'handed', s.handed_at is not null, 'gross', s.gross, 'fee', s.fee, 'net', s.net,
             'items', (select jsonb_agg(jsonb_build_object('name', p.name, 'qty', i.qty, 'total', i.base_total) order by i.line_no)
                         from public.reseller_order_items i join public.products p on p.id = i.product_id
                        where i.order_id = o.id and p.merchant_id = s.merchant_id)) x
      from public.merchant_sales s join public.orders o on o.id = s.order_id
     where s.merchant_id = public.merchant_mine()
     order by o.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) t
$$;

-- ---------------------------------------------------------------------
-- 7) المال: الرصيد وطلب الاستلام
-- ---------------------------------------------------------------------
create or replace function public.merchant_matured(p uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0)::bigint from public.merchant_ledger where merchant_id = p and available_at <= now()
$$;
create or replace function public.merchant_available(p uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select public.merchant_matured(p) - (select coalesce(sum(amount), 0)::bigint from public.merchant_payouts where merchant_id = p and status = 'open')
$$;

create or replace function public.merchant_balance() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'pending',   (select coalesce(sum(s.net), 0) from public.merchant_sales s join public.orders o on o.id = s.order_id
                   where s.merchant_id = m.id and o.status in ('new', 'confirmed')),
    'held',      (select coalesce(sum(amount), 0) from public.merchant_ledger where merchant_id = m.id and available_at > now()),
    'available', public.merchant_available(m.id),
    'reserved',  (select coalesce(sum(amount), 0) from public.merchant_payouts where merchant_id = m.id and status = 'open'),
    'paid',      (select coalesce(-sum(amount), 0) from public.merchant_ledger where merchant_id = m.id and kind = 'payout'),
    'fees',      (select coalesce(sum(s.fee), 0) from public.merchant_sales s join public.orders o on o.id = s.order_id
                   where s.merchant_id = m.id and o.status = 'delivered'),
    'open_payout', (select jsonb_build_object('id', id, 'amount', amount) from public.merchant_payouts where merchant_id = m.id and status = 'open'),
    'payouts',   (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'amount', amount, 'status', status, 'reference', reference, 'created_at', created_at)
                                   order by created_at desc), '[]'::jsonb)
                    from (select * from public.merchant_payouts where merchant_id = m.id order by created_at desc limit 10) x),
    'hold_days', public.reseller_num('reseller_hold_days', 3))
    from public.merchants m where m.owner_id = auth.uid()
$$;

create or replace function public.merchant_request_payout() returns uuid
language plpgsql security definer set search_path = public as $$
declare m public.merchants; v_amount bigint; v_id uuid;
begin
  m := public.merchant_lock(public.merchant_mine());
  if m.id is null then raise exception 'سجّل كتاجر أولاً'; end if;
  if m.status <> 'active' then raise exception 'حسابك غير فعّال'; end if;
  if m.pay_account is null then raise exception 'أضف حساب زين كاش أو كي كارد أولاً'; end if;
  if exists (select 1 from public.merchant_payouts where merchant_id = m.id and status = 'open') then raise exception 'لديك طلب استلام مفتوح'; end if;
  v_amount := public.merchant_available(m.id);
  if v_amount <= 0 then raise exception 'لا رصيد متاح للاستلام'; end if;
  insert into public.merchant_payouts (merchant_id, amount, method, account_no, holder_name)
  values (m.id, v_amount, m.pay_method, m.pay_account, m.pay_holder) returning id into v_id;
  perform public.reseller_notify_admins('💸 تاجر يطلب استلام مستحقاته' || E'\nالمحل: ' || m.shop_name
      || E'\nالمبلغ: ' || to_char(v_amount, 'FM999,999,999') || ' د.ع'
      || E'\nالطريقة: ' || case m.pay_method when 'zaincash' then 'زين كاش' else 'كي كارد' end || ' ' || m.pay_account || ' — ' || m.pay_holder
      || case when m.pay_changed_at > now() - interval '72 hours' then E'\n⚠️ حساب الاستلام جديد أو تغيّر خلال 72 ساعة' else '' end,
    jsonb_build_array(jsonb_build_array(
      jsonb_build_object('text', '✅ تم التحويل', 'callback_data', 'mpok:' || v_id),
      jsonb_build_object('text', '✖️ رفض',       'callback_data', 'mpno:' || v_id))));
  return v_id;
end $$;

create or replace function public.merchant_cancel_payout(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid := public.merchant_mine();
begin
  perform public.merchant_lock(v);
  update public.merchant_payouts set status = 'cancelled', decided_by = 'owner:' || auth.uid(), decided_at = now()
   where id = p_id and merchant_id = v and status = 'open';
  if not found then raise exception 'الطلب غير موجود أو عولج سابقاً'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 8) الإدارة (ويب أو بوت)
-- ---------------------------------------------------------------------
create or replace function public.merchant_decide(p_id uuid, p_action text, p_reason text default null, p_telegram_id bigint default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_actor text := public.reseller_actor(p_telegram_id); m public.merchants; v_from text[]; v_to text; v_p uuid;
begin
  m := public.merchant_lock(p_id);
  if m.id is null then raise exception 'التاجر غير موجود'; end if;
  select f, t into v_from, v_to from (values
    ('activate', array['pending', 'rejected'], 'active'),
    ('reject',   array['pending'],             'rejected'),
    ('suspend',  array['active'],              'suspended'),
    ('resume',   array['suspended'],           'active')) x(a, f, t) where a = p_action;
  if v_to is null then raise exception 'إجراء غير معروف'; end if;
  if m.status <> all (v_from) then raise exception 'عولج سابقاً — الحالة الآن: %', m.status; end if;
  if p_action in ('reject', 'suspend') and length(trim(coalesce(p_reason, ''))) < 2 then raise exception 'اكتب السبب'; end if;
  update public.merchants set status = v_to, reason = left(trim(p_reason), 300), decided_by = v_actor, decided_at = now() where id = m.id;
  for v_p in select product_id from public.merchant_products where merchant_id = m.id loop
    perform public.merchant_sync_active(v_p);
  end loop;
  return v_to;
end $$;

create or replace function public.merchant_product_decide(p_id uuid, p_action text, p_reason text default null, p_telegram_id bigint default null, p_version int default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_actor text := public.reseller_actor(p_telegram_id); mp public.merchant_products; v_to text;
begin
  v_to := case p_action when 'approve' then 'approved' when 'reject' then 'rejected' end;
  if v_to is null then raise exception 'إجراء غير معروف'; end if;
  if v_to = 'rejected' and length(trim(coalesce(p_reason, ''))) < 2 then raise exception 'اكتب السبب'; end if;
  update public.merchant_products set status = v_to, reason = left(trim(p_reason), 300), decided_by = v_actor, decided_at = now()
   where product_id = p_id and status = 'pending' and (p_version is null or version = p_version) returning * into mp;
  if mp.product_id is null then
    if exists (select 1 from public.merchant_products where product_id = p_id and status = 'pending') then
      raise exception 'عُدّل المنتج بعد هذه الرسالة — راجع الرسالة الأحدث';
    end if;
    raise exception 'عولج سابقاً';
  end if;
  perform public.merchant_sync_active(p_id);
  return v_to;
end $$;

-- استلام بضاعة التاجر في محل الرفاعي: المدير أو أي موظف (ويب)، أو وكيل فعّال في البوت
create or replace function public.merchant_handover(p_sale bigint, p_telegram_id bigint default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_actor text; s public.merchant_sales; v_status public.order_status;
begin
  if public.is_admin() or public.is_staff() or public.is_supervisor() then v_actor := 'web:' || auth.uid();
  elsif coalesce(auth.role(), '') = 'service_role' and exists (select 1 from public.telegram_agents where telegram_id = p_telegram_id and is_active) then
    v_actor := 'tg:' || p_telegram_id;
  else raise exception 'هذه العملية لموظفي الرفاعي فقط';
  end if;
  select ms.*, o.status into s.id, s.order_id, s.merchant_id, s.gross, s.fee, s.net, s.cycle, s.handed_at, s.handed_by, v_status
    from public.merchant_sales ms join public.orders o on o.id = ms.order_id where ms.id = p_sale for update of ms;
  if s.id is null then raise exception 'البيعة غير موجودة'; end if;
  if s.handed_at is not null then raise exception 'سُجّل الاستلام سابقاً'; end if;
  if v_status = 'cancelled' then raise exception 'الطلب ملغى'; end if;
  update public.merchant_sales set handed_at = now(), handed_by = v_actor where id = p_sale;
  return 'handed';
end $$;

create or replace function public.merchant_payout_paid(p_id uuid, p_reference text, p_telegram_id bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_actor text := public.reseller_actor(p_telegram_id); p public.merchant_payouts;
begin
  if length(trim(coalesce(p_reference, ''))) < 2 then raise exception 'اكتب مرجع التحويل'; end if;
  select * into p from public.merchant_payouts where id = p_id;
  if p.id is null then raise exception 'طلب الاستلام غير موجود'; end if;
  perform public.merchant_lock(p.merchant_id);
  select * into p from public.merchant_payouts where id = p_id;
  if p.status <> 'open' then raise exception 'عولج سابقاً — الحالة الآن: %', p.status; end if;
  if public.merchant_matured(p.merchant_id) < p.amount then
    raise exception 'تغيّر المستحق بعد إلغاء طلب — ارفض طلب الاستلام ليُحسب من جديد';
  end if;
  update public.merchant_payouts set status = 'paid', reference = left(trim(p_reference), 100), decided_by = v_actor, decided_at = now() where id = p_id;
  insert into public.merchant_ledger (merchant_id, kind, amount, payout_id, created_by) values (p.merchant_id, 'payout', -p.amount, p_id, v_actor);
end $$;

create or replace function public.merchant_payout_reject(p_id uuid, p_reason text, p_telegram_id bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_actor text := public.reseller_actor(p_telegram_id); v uuid;
begin
  if length(trim(coalesce(p_reason, ''))) < 2 then raise exception 'اكتب السبب'; end if;
  select merchant_id into v from public.merchant_payouts where id = p_id;
  if v is null then raise exception 'طلب الاستلام غير موجود'; end if;
  perform public.merchant_lock(v);
  update public.merchant_payouts set status = 'rejected', reason = left(trim(p_reason), 300), decided_by = v_actor, decided_at = now()
   where id = p_id and status = 'open';
  if not found then raise exception 'عولج سابقاً'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 9) التقارير: حصة التاجر ليست مبيعات رفاعي (العمولة تبقى في المبلغ)
-- ---------------------------------------------------------------------
create or replace function public.rifai_orders_net() returns setof public.orders
language sql stable set search_path = public as $$
  select * from public.orders where source <> 'reseller'
  union all
  select n.* from public.orders o
  left join public.reseller_orders ro on ro.order_id = o.id
  cross join lateral (select coalesce(sum(ms.net), 0)::bigint as v from public.merchant_sales ms where ms.order_id = o.id) mn
  cross join lateral jsonb_populate_record(o, jsonb_build_object(
    'subtotal',     coalesce(ro.base_subtotal, o.subtotal) - mn.v,
    'total_amount', o.total_amount - coalesce(ro.profit, 0) - mn.v,
    'items_json',   coalesce((select jsonb_agg(it.v || jsonb_build_object('line_total', i.base_total) order by it.n)
                       from jsonb_array_elements(o.items_json) with ordinality it(v, n)
                       join public.reseller_order_items i on i.order_id = o.id and i.line_no = it.n
                      where it.v->>'merchant_id' is null), case when mn.v > 0 then '[]'::jsonb end, o.items_json))) n
   where o.source = 'reseller'
$$;
revoke all on function public.rifai_orders_net() from public, anon;
grant execute on function public.rifai_orders_net() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 10) الويبهوك: ما في 024 + أزرار التجار + أزرار طلبات استلام المروّجين (rpok/rpno لم يكن لها معالج)
-- ---------------------------------------------------------------------
create or replace function public.reseller_bot_webhook(jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u jsonb := $1; v_secret text := public.reseller_secret('webhook_secret'); v_given text;
  msg jsonb := $1->'message'; cbq jsonb := $1->'callback_query';
  v_from jsonb; v_chat jsonb; v_tg bigint; v_name text; v_text text; v_res text; v_opts int[]; v_nonce text; v_admin boolean;
  v_kind text; v_id uuid; v_data text;
begin
  v_given := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-telegram-bot-api-secret-token';
  if v_secret is null or v_given is distinct from v_secret then return '{}'::jsonb; end if;

  v_from := coalesce(msg->'from', cbq->'from');
  v_chat := coalesce(msg->'chat', cbq->'message'->'chat');
  if v_from is null or v_chat->>'type' is distinct from 'private' then return '{}'::jsonb; end if;
  v_tg := (v_from->>'id')::bigint;
  v_name := concat_ws(' ', v_from->>'first_name', v_from->>'last_name');
  v_admin := exists (select 1 from public.telegram_agents where telegram_id = v_tg and is_active and role = 'admin');
  v_data := coalesce(cbq->>'data', '');

  if cbq is not null then
    begin
      perform net.http_post(url := 'https://api.telegram.org/bot' || public.reseller_secret('bot_token') || '/answerCallbackQuery',
        body := jsonb_build_object('callback_query_id', cbq->>'id'));
    exception when others then null;
    end;

    -- استلام بضاعة التاجر: أي وكيل فعّال (merchant_handover يتحقق بنفسه)
    if v_data ~ '^mhok:\d{1,18}$' then
      perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
      perform set_config('request.jwt.claim.role', 'service_role', true);
      begin
        v_text := case public.merchant_handover(split_part(v_data, ':', 2)::bigint, v_tg) when 'handed' then '✅ سُجّل استلام بضاعة التاجر — يمكن تأكيد الطلب الآن' end;
      exception when others then v_text := sqlerrm;
      end;
      perform set_config('request.jwt.claims', '', true);
      perform set_config('request.jwt.claim.role', '', true);
      return jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', coalesce(v_text, 'تم'));
    end if;

    -- أزرار المديرين. المنتج يحمل النسخة: opok/mtok:<id>:<version>
    if v_data ~ '^((rsok|rsno|mcok|mcno|mpok|mpno|rpok|rpno):[0-9a-f-]{36}|(opok|opno|mtok|mtno):[0-9a-f-]{36}:\d{1,9})$' then
      if not v_admin then
        return jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', 'هذه العملية لمدير الرفاعي فقط');
      end if;
      v_kind := split_part(v_data, ':', 1); v_id := split_part(v_data, ':', 2)::uuid;
      perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
      perform set_config('request.jwt.claim.role', 'service_role', true);
      begin
        v_text := case v_kind
          when 'rsok' then case public.reseller_decide_store(v_id, 'activate', null, v_tg) when 'active' then '✅ فُعّل المتجر' end
          when 'rsno' then case public.reseller_decide_store(v_id, 'reject', 'رفضته الإدارة', v_tg) when 'rejected' then '✖️ رُفض المتجر' end
          when 'opok' then case public.reseller_own_decide(v_id, 'approve', null, v_tg, split_part(v_data, ':', 3)::int) when 'approved' then '✅ قُبل المنتج' end
          when 'opno' then case public.reseller_own_decide(v_id, 'reject', 'رفضته الإدارة', v_tg, split_part(v_data, ':', 3)::int) when 'rejected' then '✖️ رُفض المنتج' end
          when 'mcok' then case public.merchant_decide(v_id, 'activate', null, v_tg) when 'active' then '✅ قُبل التاجر' end
          when 'mcno' then case public.merchant_decide(v_id, 'reject', 'رفضته الإدارة', v_tg) when 'rejected' then '✖️ رُفض التاجر' end
          when 'mtok' then case public.merchant_product_decide(v_id, 'approve', null, v_tg, split_part(v_data, ':', 3)::int) when 'approved' then '✅ قُبل منتج التاجر' end
          when 'mtno' then case public.merchant_product_decide(v_id, 'reject', 'رفضته الإدارة', v_tg, split_part(v_data, ':', 3)::int) when 'rejected' then '✖️ رُفض منتج التاجر' end
        end;
        if v_kind = 'mpok' then perform public.merchant_payout_paid(v_id, 'تيليغرام', v_tg); v_text := '✅ سُجّل التحويل للتاجر'; end if;
        if v_kind = 'mpno' then perform public.merchant_payout_reject(v_id, 'رفضته الإدارة', v_tg); v_text := '✖️ رُفض طلب الاستلام'; end if;
        if v_kind = 'rpok' then perform public.reseller_payout_paid(v_id, 'تيليغرام', v_tg); v_text := '✅ سُجّل التحويل للمروّج'; end if;
        if v_kind = 'rpno' then perform public.reseller_payout_reject(v_id, 'رفضته الإدارة', v_tg); v_text := '✖️ رُفض طلب الاستلام'; end if;
      exception when others then v_text := sqlerrm;
      end;
      perform set_config('request.jwt.claims', '', true);
      perform set_config('request.jwt.claim.role', '', true);
      return jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', coalesce(v_text, 'تم'));
    end if;

    if v_data !~ '^lp:[0-9a-f]{16}:\d{2}$' then return '{}'::jsonb; end if;
    v_res := public.reseller_login_pick(split_part(v_data, ':', 2), v_tg, split_part(v_data, ':', 3)::int);
    v_text := case v_res when 'confirmed' then 'تم ✅ ارجع الآن إلى المتصفح.'
                         when 'need_phone' then 'خطوة أخيرة: شارك رقم هاتفك بالزر أدناه ليتأكد المتجر منك (مرة واحدة فقط).'
                         when 'wrong' then 'الرقم غير صحيح، أُلغيت المحاولة. أعد الدخول من الموقع.'
                         else 'انتهت صلاحية المحاولة. أعد الدخول من الموقع.' end;
    return jsonb_strip_nulls(jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', v_text,
      'reply_markup', case when v_res = 'need_phone' then jsonb_build_object(
        'keyboard', jsonb_build_array(jsonb_build_array(jsonb_build_object('text', '📱 مشاركة رقمي', 'request_contact', true))),
        'resize_keyboard', true, 'one_time_keyboard', true) end));
  end if;

  if msg->'contact' is not null then
    v_res := public.reseller_login_phone(v_tg, (msg->'contact'->>'user_id')::bigint, msg->'contact'->>'phone_number');
    v_text := case v_res when 'ok' then 'تم ✅ ارجع الآن إلى المتصفح.'
                         when 'not_yours' then 'شارك رقمك أنت بالزر أسفل الشاشة، لا جهة اتصال أخرى.'
                         when 'bad_phone' then 'المنصة لأرقام العراق فقط.'
                         else 'انتهت صلاحية المحاولة. أعد الدخول من الموقع.' end;
    return jsonb_strip_nulls(jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', v_text,
      'reply_markup', case when v_res = 'ok' then jsonb_build_object('remove_keyboard', true) end));
  end if;

  v_nonce := substring(trim(coalesce(msg->>'text', '')) from '^/start login_([0-9a-f]{16})$');
  if v_nonce is null then
    return jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', case when v_admin
      then E'أهلاً 👋\nأنت مدير: ستصلك هنا طلبات تفعيل المتاجر والتجار ومراجعة المنتجات وطلبات الاستلام، بأزرار القبول والرفض.'
      else E'أهلاً 👋\nللدخول إلى رزق: افتح الموقع واضغط «الدخول عبر تيليغرام».' end);
  end if;
  v_opts := public.reseller_login_claim(v_nonce, v_tg, v_name);
  if v_opts is null then
    return jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg, 'text', 'انتهت صلاحية المحاولة. أعد الدخول من الموقع.');
  end if;
  return jsonb_build_object('method', 'sendMessage', 'chat_id', v_tg,
    'text', E'تسجيل الدخول إلى رزق 🔐\nاضغط الرقم الظاهر على شاشة المتصفح.\nإن لم تكن أنت من طلب الدخول فتجاهل هذه الرسالة.',
    'reply_markup', jsonb_build_object('inline_keyboard', jsonb_build_array(
      (select jsonb_agg(jsonb_build_object('text', x::text, 'callback_data', 'lp:' || v_nonce || ':' || x) order by i)
         from unnest(v_opts) with ordinality t(x, i)))));
exception when others then
  raise warning 'reseller_bot_webhook: %', sqlerrm;
  return '{}'::jsonb;
end $$;

-- ---------------------------------------------------------------------
-- الصلاحيات
-- ---------------------------------------------------------------------
revoke all on function public.merchant_mine(), public.merchant_lock(uuid), public.merchant_on(),
  public.merchant_phone_register(text, text, text, text, int, text), public.merchant_me(), public.merchant_zones(), public.merchant_categories(),
  public.merchant_save_account(text, text, text), public.merchant_image_count(), public.merchant_image_in_use(text), public.merchant_sync_active(uuid),
  public.merchant_product_save(jsonb), public.merchant_products_list(), public.merchant_mark_items(), public.merchant_on_items(),
  public.merchant_gate(), public.merchant_on_status(), public.merchant_sales_list(int), public.merchant_matured(uuid), public.merchant_available(uuid),
  public.merchant_balance(), public.merchant_request_payout(), public.merchant_cancel_payout(uuid),
  public.merchant_decide(uuid, text, text, bigint), public.merchant_product_decide(uuid, text, text, bigint, int),
  public.merchant_handover(bigint, bigint), public.merchant_payout_paid(uuid, text, bigint), public.merchant_payout_reject(uuid, text, bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.reseller_bot_webhook(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.reseller_bot_webhook(jsonb) to anon, authenticated;
grant execute on function public.merchant_phone_register(text, text, text, text, int, text), public.merchant_zones() to anon, authenticated;
grant execute on function public.merchant_mine(), public.merchant_image_count(), public.merchant_image_in_use(text),
  public.merchant_me(), public.merchant_categories(), public.merchant_save_account(text, text, text),
  public.merchant_product_save(jsonb), public.merchant_products_list(), public.merchant_sales_list(int), public.merchant_balance(),
  public.merchant_request_payout(), public.merchant_cancel_payout(uuid),
  public.merchant_decide(uuid, text, text, bigint), public.merchant_product_decide(uuid, text, text, bigint, int),
  public.merchant_handover(bigint, bigint), public.merchant_payout_paid(uuid, text, bigint), public.merchant_payout_reject(uuid, text, bigint)
  to authenticated;
