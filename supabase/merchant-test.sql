-- =====================================================================
-- فحص تجّار رزق (025) — يُلحق بـ reseller-test.sql ويستعمل أدواته. محلياً فقط عبر check-reseller.mjs
-- =====================================================================
do $$
declare z int := (select id from public.delivery_zones where name = 'منطقة فحص زاد');
        zno int := (select id from public.delivery_zones where name = 'استلام فحص');
        cat int := (select id from public.categories where name = 'صنف فحص');
        r jsonb; m1 uuid; m2 uuid; u1 uuid; u2 uuid; p1 uuid; p2 uuid; o uuid; o2 uuid; s1 bigint; s2 bigint; pay uuid; n bigint;
begin
  perform pg_temp.cfg('reseller_orders_enabled', 'on');
  perform pg_temp.cfg('reseller_merchants_enabled', 'on');
  perform pg_temp.mk_user('MS'); perform pg_temp.mk_store('MS', 'store-m'); perform pg_temp.activate('MS');

  -- التسجيل
  perform pg_temp.as_('anon');
  r := public.merchant_phone_register('07801110001', 'secret-pass-1', 'تاجر أول', 'محل الأول', z, 'شارع المحلات');
  perform pg_temp.eq(r->>'status', 'created', '25أ1 تسجيل تاجر');
  perform pg_temp.eq(public.merchant_phone_register('07801110001', 'secret-pass-1', 'تاجر أول', 'محل الأول', z, 'شارع')->>'status', 'exists', '25أ2 الرقم المسجّل يُرَدّ exists');
  perform pg_temp.fails(format('select public.merchant_phone_register(%L, %L, %L, %L, %s, %L)', '07801110009', 'secret-pass-1', 'تاجر', 'محل', zno, 'عنوان'),
    'الرمادي فقط', '25أ3 منطقة بلا زاد مرفوضة');
  r := public.merchant_phone_register('07801110002', 'secret-pass-2', 'تاجر ثان', 'محل الثاني', z, 'السوق الكبير');
  perform pg_temp.out();
  select id, owner_id into m1, u1 from public.merchants where phone = '9647801110001';
  select id, owner_id into m2, u2 from public.merchants where phone = '9647801110002';
  perform pg_temp.eq((select status from public.merchants where id = m1), 'pending', '25أ4 التاجر بانتظار المراجعة');
  perform pg_temp.want((select email from auth.users where id = u1) = 'mc9647801110001@phone.invalid', '25أ5 بريد التاجر ببادئة mc');
  perform pg_temp.want(not exists (select 1 from public.profiles where id = u1 and is_active), '25أ6 التاجر ليس موظفاً');

  insert into storage.objects (bucket_id, name) values ('merchant-products', u1 || '/a.png'), ('merchant-products', u2 || '/b.png');

  -- المنتجات
  perform pg_temp.as_('authenticated', u1);
  perform pg_temp.fails(format('select public.merchant_product_save(%L::jsonb)', jsonb_build_object('name', 'رخيص', 'price', 500, 'qty', 5, 'image_path', u1 || '/a.png', 'category_id', cat)),
    'أقل سعر', '25ب1 السعر تحت الحد مرفوض');
  perform pg_temp.fails(format('select public.merchant_product_save(%L::jsonb)', jsonb_build_object('name', 'بلا صورة', 'price', 5000, 'qty', 5, 'category_id', cat)),
    'صورة', '25ب2 الصورة إلزامية');
  p1 := public.merchant_product_save(jsonb_build_object('name', 'عسل التاجر', 'price', 5000, 'qty', 10, 'image_path', u1 || '/a.png', 'category_id', cat));
  perform pg_temp.out();
  perform pg_temp.want((select not is_active and store = 'razq' and merchant_id = m1 and quantity_single = 10 from public.products where id = p1), '25ب3 المنتج مخفي حتى المراجعة وكميته 10');
  perform pg_temp.eq((select price_retail::text || '/' || price_wholesale from public.product_prices where product_id = p1), '5000/5000', '25ب4 سعر التاجر مفرداً وجملة');

  perform pg_temp.as_('authenticated', pg_temp.f('MS'));
  perform pg_temp.fails(format('select public.merchant_decide(%L, ''activate'')', m1), 'لمدير الرفاعي', '25ب5 المروّج لا يقبل التجار');
  perform pg_temp.as_('authenticated', pg_temp.f('admin'));
  perform public.merchant_decide(m1, 'activate'); perform public.merchant_decide(m2, 'activate');
  perform pg_temp.want((select not is_active from public.products where id = p1), '25ب6 قبول التاجر وحده لا يُظهر منتجاً لم يُراجع');
  perform public.merchant_product_decide(p1, 'approve');
  perform pg_temp.out();
  perform pg_temp.want((select is_active from public.products where id = p1), '25ب7 المنتج المقبول يظهر');

  perform pg_temp.as_('authenticated', u2);
  p2 := public.merchant_product_save(jsonb_build_object('name', 'زيت التاجر', 'price', 3000, 'qty', 4, 'image_path', u2 || '/b.png', 'category_id', cat));
  perform pg_temp.fails(format('select public.merchant_product_save(%L::jsonb)', jsonb_build_object('id', p1, 'name', 'سرقة')), 'غير موجود', '25ب8 تاجر لا يعدّل منتج غيره');
  perform pg_temp.as_('authenticated', pg_temp.f('admin')); perform public.merchant_product_decide(p2, 'approve'); perform pg_temp.out();

  -- لا تسرّب
  perform pg_temp.as_('anon');
  perform pg_temp.want(not exists (select 1 from public.storefront_products where id = p1), '25ج1 لا يظهر في متجر الرفاعي');
  perform pg_temp.want(not exists (select 1 from public.mona_storefront_products where id = p1), '25ج2 لا يظهر في المنى');
  perform pg_temp.eq((select price from public.reseller_store_products('store-m') where id = p1), 8000::bigint, '25ج3 يظهر عند المروّج بسعر التاجر + ربحه');
  perform pg_temp.out();
  perform pg_temp.as_('authenticated', pg_temp.f('MS'));
  perform pg_temp.want(public.merchant_me() is null, '25ج4 المروّج ليس تاجراً');
  perform pg_temp.out();

  -- الطلب: تاجران ومنتج رفاعي
  o := pg_temp.buy('store-m', jsonb_build_array(pg_temp.item('P', (select min_qty from public.reseller_lines(pg_temp.f('MS.store'), pg_temp.f('P'))) ),
                                                 jsonb_build_object('product_id', p1, 'qty', 2), jsonb_build_object('product_id', p2, 'qty', 1)));
  perform pg_temp.eq((select count(*) from public.merchant_sales where order_id = o), 2::bigint, '25د1 بيعة لكل تاجر');
  perform pg_temp.eq((select gross::text || '/' || fee || '/' || net from public.merchant_sales where order_id = o and merchant_id = m1), '10000/1000/9000', '25د2 لقطة المبلغ والعمولة');
  perform pg_temp.want((select count(*) = 1 from public.orders, jsonb_array_elements(items_json) i
                         where id = o and i->>'name' like '%من التاجر «محل الأول»%' and i->>'merchant_id' = m1::text), '25د3 بند التاجر معلَّم للموظفين');
  perform pg_temp.eq((select quantity_single from public.products where id = p1), 8, '25د4 المخزون نقص');

  perform pg_temp.fails(format('select pg_temp.st(%L, ''confirmed'')', o), 'لم تُستلم', '25د5 لا تأكيد قبل استلام بضاعة التاجر');
  select id into s1 from public.merchant_sales where order_id = o and merchant_id = m1;
  select id into s2 from public.merchant_sales where order_id = o and merchant_id = m2;
  perform pg_temp.as_('authenticated', u1);
  perform pg_temp.fails(format('select public.merchant_handover(%s)', s1), 'لموظفي الرفاعي', '25د6 التاجر لا يسجّل الاستلام بنفسه');
  perform pg_temp.as_('authenticated', pg_temp.f('sup'));
  perform public.merchant_handover(s1);
  perform pg_temp.out();
  perform pg_temp.fails(format('select pg_temp.st(%L, ''confirmed'')', o), 'محل الثاني', '25د7 تاجر واحد لم يُستلم يكفي للمنع');
  perform pg_temp.as_('authenticated', pg_temp.f('sup')); perform public.merchant_handover(s2); perform pg_temp.out();
  perform pg_temp.st(o, 'confirmed');
  perform pg_temp.st(o, 'delivered');
  perform pg_temp.eq((select string_agg(kind || ':' || amount, ',' order by amount) from public.merchant_ledger where order_id = o), 'due:2000,due:9000', '25د8 المستحق بعد التسليم');
  perform pg_temp.want(exists (select 1 from public.reseller_ledger where order_id = o and kind = 'profit_due'), '25د9 ربح المروّج قائم كما هو');
  perform pg_temp.eq((select n.total_amount from public.rifai_orders_net() n where n.id = o),
                     (select o2.total_amount - ro.profit - 11000 from public.orders o2 join public.reseller_orders ro on ro.order_id = o2.id where o2.id = o),
                     '25د10 تقارير الرفاعي تستثني حصة التجار');
  perform pg_temp.eq((select n.subtotal from public.rifai_orders_net() n where n.id = o),
                     (select ro.base_subtotal - 11000 from public.reseller_orders ro where ro.order_id = o), '25د11 والمجموع الفرعي كذلك');

  -- الرجوع عن التسليم
  perform pg_temp.st(o, 'cancelled');
  perform pg_temp.eq((select sum(amount) from public.merchant_ledger where order_id = o), 0::numeric, '25هـ1 الإلغاء بعد التسليم يعكس المستحق');
  perform pg_temp.eq((select quantity_single from public.products where id = p1), 10, '25هـ2 الإلغاء يعيد المخزون');

  -- طلب ثانٍ يُسلَّم، ثم الاستلام
  o2 := pg_temp.buy('store-m', jsonb_build_object('product_id', p1, 'qty', 3));
  perform pg_temp.as_('authenticated', pg_temp.f('admin')); perform public.merchant_handover((select id from public.merchant_sales where order_id = o2)); perform pg_temp.out();
  perform pg_temp.st(o2, 'confirmed'); perform pg_temp.st(o2, 'delivered');
  perform pg_temp.as_('authenticated', u1);
  perform pg_temp.eq((public.merchant_balance()->>'held')::bigint, 14000::bigint, '25و1 المستحق في المهلة');
  perform pg_temp.fails('select public.merchant_request_payout()', 'حساب', '25و2 لا استلام بلا حساب');
  perform public.merchant_save_account('zaincash', '07801110001', 'تاجر أول');
  perform pg_temp.fails('select public.merchant_request_payout()', 'لا رصيد', '25و3 لا استلام قبل انتهاء المهلة');
  perform pg_temp.out();
  alter table public.merchant_ledger disable trigger trg_merchant_ledger_immutable;
  update public.merchant_ledger set available_at = now() - interval '1 minute' where merchant_id = m1;
  alter table public.merchant_ledger enable trigger trg_merchant_ledger_immutable;
  perform pg_temp.as_('authenticated', u1);
  pay := public.merchant_request_payout();
  perform pg_temp.out();
  perform pg_temp.eq((select amount from public.merchant_payouts where id = pay), 14000::bigint, '25و4 طلب استلام بالمتاح كله');
  perform pg_temp.as_('authenticated', pg_temp.f('admin'));
  perform public.merchant_payout_paid(pay, 'ZC-1');
  perform pg_temp.fails(format('select public.merchant_payout_paid(%L, ''ZC-1'')', pay), 'عولج سابقاً', '25و5 لا دفع مرتين');
  perform pg_temp.out();
  perform pg_temp.as_('authenticated', u1);
  perform pg_temp.eq((public.merchant_balance()->>'available')::bigint, 0::bigint, '25و6 المتاح صفر بعد التحويل');
  perform pg_temp.eq((public.merchant_balance()->>'paid')::bigint, 14000::bigint, '25و7 المدفوع مسجّل');
  perform pg_temp.eq(jsonb_array_length(public.merchant_sales_list()), 2, '25و8 التاجر يرى مبيعاته');
  perform pg_temp.want(public.merchant_sales_list()::text !~ 'زبون|0770', '25و9 بلا اسم الزبون ولا هاتفه');
  perform pg_temp.out();

  -- التعديل يعيد المراجعة، والقاطع يخفي
  perform pg_temp.as_('authenticated', u1);
  perform public.merchant_product_save(jsonb_build_object('id', p1, 'qty', 20));
  perform pg_temp.out();
  perform pg_temp.want((select is_active and quantity_single = 20 from public.products where id = p1), '25ز1 الكمية وحدها لا تعيد المراجعة');
  perform pg_temp.as_('authenticated', u1);
  perform public.merchant_product_save(jsonb_build_object('id', p1, 'name', 'عسل جبلي'));
  perform pg_temp.out();
  perform pg_temp.want((select not p.is_active and mp.status = 'pending' from public.products p join public.merchant_products mp on mp.product_id = p.id where p.id = p1), '25ز2 تغيير الاسم يعيد المراجعة ويخفي');
  perform pg_temp.cfg('reseller_merchants_enabled', 'off');
  perform pg_temp.as_('anon');
  perform pg_temp.want(not exists (select 1 from public.reseller_store_products('store-m') where id = p2), '25ز3 القاطع يخفي منتجات التجار');
  perform pg_temp.out();
  perform pg_temp.cfg('reseller_merchants_enabled', 'on');
  perform pg_temp.as_('authenticated', pg_temp.f('admin')); perform public.merchant_decide(m2, 'suspend', 'فحص'); perform pg_temp.out();
  perform pg_temp.want((select not is_active from public.products where id = p2), '25ز4 إيقاف التاجر يخفي منتجاته');
end $$;

-- أزرار المديرين في بوت رزق: الطريق الوحيد للقبول والاستلام والتحويل
do $$
declare z int := (select id from public.delivery_zones where name = 'منطقة فحص زاد');
        cat int := (select id from public.categories where name = 'صنف فحص');
        r jsonb; m3 uuid; u3 uuid; p3 uuid; o3 uuid; s3 bigint; pay uuid; n int;
begin
  perform pg_temp.out();
  perform set_config('request.headers', '{"x-telegram-bot-api-secret-token": "hook-secret"}', true);
  perform pg_temp.as_('anon');
  perform public.merchant_phone_register('07801110003', 'secret-pass-3', 'تاجر ثالث', 'محل الثالث', z, 'السوق');
  perform pg_temp.out();
  select id, owner_id into m3, u3 from public.merchants where phone = '9647801110003';
  perform pg_temp.as_('anon');
  r := pg_temp.cb(903, 'mcok:' || m3);
  perform pg_temp.want(r->>'text' like '%لمدير الرفاعي فقط%', '25ح1 غير المدير لا يقبل التاجر');
  r := pg_temp.cb(901, 'mcok:' || m3);
  perform pg_temp.out();
  perform pg_temp.eq((select status from public.merchants where id = m3), 'active', '25ح2 المدير يقبل التاجر بزر');

  perform pg_temp.as_('authenticated', u3);
  insert into storage.objects (bucket_id, name) values ('merchant-products', u3 || '/c.png');
  perform pg_temp.want(exists (select 1 from storage.objects where bucket_id = 'merchant-products' and name = u3 || '/c.png'), '25ح2أ التاجر يرفع في مجلده');
  perform pg_temp.fails(format('insert into storage.objects (bucket_id, name) values (''merchant-products'', %L)', m3 || '/x.png'), 'row-level security', '25ح2ب لا رفع في مجلد غيره');
  perform pg_temp.as_('authenticated', pg_temp.f('MS'));
  perform pg_temp.fails(format('insert into storage.objects (bucket_id, name) values (''merchant-products'', %L)', pg_temp.f('MS') || '/x.png'), 'row-level security', '25ح2ج المروّج لا يرفع صور تجار');
  perform pg_temp.as_('authenticated', u3);
  p3 := public.merchant_product_save(jsonb_build_object('name', 'تمر التاجر', 'price', 4000, 'qty', 6, 'image_path', u3 || '/c.png', 'category_id', cat));
  perform pg_temp.out();
  n := (select version from public.merchant_products where product_id = p3);
  perform pg_temp.as_('anon');
  r := pg_temp.cb(901, 'mtok:' || p3 || ':' || n);
  perform pg_temp.out();
  perform pg_temp.want((select is_active from public.products where id = p3), '25ح3 المدير يقبل المنتج بزر');

  -- متجر الرفاعي والمنى لا يبيعان بضاعة التاجر ولو عُرف معرّفها
  perform pg_temp.as_('anon');
  perform pg_temp.fails(format('select public.create_order(''زبون'', ''07701234567'', %L::jsonb, ''retail'', %s, null)', jsonb_build_array(jsonb_build_object('product_id', p3, 'qty', 1)), z),
    '', '25ح4 متجر الرفاعي يرفض بضاعة التاجر');
  perform pg_temp.fails(format('select public.mona_create_order(''زبونة'', ''07701234567'', %L::jsonb, %s)', jsonb_build_array(jsonb_build_object('product_id', p3, 'qty', 1)), z),
    '', '25ح5 المنى ترفض بضاعة التاجر');
  perform pg_temp.out();
  perform pg_temp.eq((select quantity_single from public.products where id = p3), 6, '25ح6 المخزون لم يمسّه أحد');

  o3 := pg_temp.buy('store-m', jsonb_build_object('product_id', p3, 'qty', 1));
  s3 := (select id from public.merchant_sales where order_id = o3);
  perform set_config('request.headers', '{"x-telegram-bot-api-secret-token": "hook-secret"}', true);
  perform pg_temp.as_('anon');
  r := pg_temp.cb(555, 'mhok:' || s3);
  perform pg_temp.out();
  perform pg_temp.want((select handed_at is null from public.merchant_sales where id = s3), '25ح7 غريب لا يسجّل الاستلام');
  perform pg_temp.as_('anon');
  r := pg_temp.cb(903, 'mhok:' || s3);
  perform pg_temp.want(coalesce(current_setting('request.jwt.claims', true), '') = '', '25ح8 صلاحية مفتاح الخدمة لا تبقى بعد زر الاستلام');
  perform pg_temp.out();
  perform pg_temp.want((select handed_at is not null from public.merchant_sales where id = s3), '25ح9 وكيل البوت يسجّل الاستلام');
  perform pg_temp.st(o3, 'confirmed'); perform pg_temp.st(o3, 'delivered');

  alter table public.merchant_ledger disable trigger trg_merchant_ledger_immutable;
  update public.merchant_ledger set available_at = now() - interval '1 minute' where merchant_id = m3;
  alter table public.merchant_ledger enable trigger trg_merchant_ledger_immutable;
  perform pg_temp.as_('authenticated', u3);
  perform public.merchant_save_account('qicard', '12345678', 'تاجر ثالث');
  pay := public.merchant_request_payout();
  perform pg_temp.out();
  perform set_config('request.headers', '{"x-telegram-bot-api-secret-token": "hook-secret"}', true);
  perform pg_temp.as_('anon');
  r := pg_temp.cb(903, 'mpok:' || pay);
  perform pg_temp.out();
  perform pg_temp.eq((select status from public.merchant_payouts where id = pay), 'open', '25ح10 غير المدير لا يسجّل التحويل');
  perform pg_temp.as_('anon');
  r := pg_temp.cb(901, 'mpok:' || pay);
  perform pg_temp.out();
  perform pg_temp.eq((select status from public.merchant_payouts where id = pay), 'paid', '25ح11 المدير يسجّل التحويل بزر');
  perform pg_temp.as_('anon');
  r := pg_temp.cb(901, 'rpok:' || gen_random_uuid());
  perform pg_temp.want(r ? 'text' and r->>'text' not in ('', 'تم'), '25ح12 زر تحويل المروّج له معالج');
  perform pg_temp.out();
  perform set_config('request.headers', '', true);
end $$;


-- =====================================================================
-- حذف الحساب (025 + 027): المروّج والتاجر بنفس الدالة
-- =====================================================================
do $$
declare u1 uuid; m1 uuid; s uuid;
begin
  perform pg_temp.mk_user('DEL'); s := pg_temp.mk_store('DEL', 'store-del'); perform pg_temp.activate('DEL');
  select owner_id into u1 from public.reseller_stores where slug = 'store-del';
  perform pg_temp.as_('anon');
  perform pg_temp.fails('select public.reseller_request_deletion()', 'permission denied', '27أ1 الزائر لا يطلب حذفاً');
  perform pg_temp.out();
  perform pg_temp.as_('authenticated', u1);
  perform pg_temp.eq(public.reseller_request_deletion()->>'status', 'requested', '27أ2 المروّج يطلب الحذف');
  perform public.reseller_request_deletion();
  perform pg_temp.out();
  perform pg_temp.eq((select status from public.reseller_stores where slug = 'store-del'), 'suspended', '27أ3 متجره يتوقف فوراً');
  perform pg_temp.eq((select count(*)::text from public.reseller_deletion_requests where user_id = u1), '1', '27أ4 طلب واحد مهما تكرّر');

  select id, owner_id into m1, u1 from public.merchants where phone = '9647801110002';
  perform pg_temp.as_('authenticated', u1);
  perform public.reseller_request_deletion();
  perform pg_temp.eq((select count(*)::text from public.reseller_deletion_requests), '1', '27أ7 كل حساب يرى طلبه فقط');
  perform pg_temp.out();
  perform pg_temp.eq((select status from public.merchants where id = m1), 'suspended', '27أ5 التاجر يتوقف فوراً');
  perform pg_temp.want(exists (select 1 from public.reseller_deletion_requests where user_id = u1 and store_id is null), '27أ6 طلب التاجر مسجّل بلا متجر');
end $$;