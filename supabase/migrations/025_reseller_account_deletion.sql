-- =====================================================================
-- 025: حذف الحساب من داخل التطبيق (شرط Apple 5.1.1(v) وGoogle Play)
-- الطلب يُوقف المتجر فوراً (لا يظهر للزبائن ولا يُعدَّل)، ويُسجَّل للإدارة.
-- السجلات المالية (الطلبات، الدفتر، التحويلات) لا تُحذف: الدفتر غير قابل للتعديل بقصد،
-- وتُصفّى الأرباح المستحقة أولاً ثم تحذف الإدارة الحساب وبياناته الشخصية.
-- =====================================================================

create table public.reseller_deletion_requests (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  store_id     uuid references public.reseller_stores(id) on delete set null,
  requested_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.reseller_deletion_requests enable row level security;
create policy deletion_read on public.reseller_deletion_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
grant select on public.reseller_deletion_requests to authenticated;

create or replace function public.reseller_request_deletion() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_store uuid;
begin
  if v_uid is null then raise exception 'سجّل الدخول أولاً'; end if;
  select id into v_store from public.reseller_stores where owner_id = v_uid for update;
  insert into public.reseller_deletion_requests (user_id, store_id) values (v_uid, v_store)
    on conflict (user_id) do nothing;
  if v_store is not null then
    update public.reseller_stores
       set status = 'suspended', status_reason = 'حذف الحساب بطلب صاحبه', decided_by = 'self', decided_at = now()
     where id = v_store and status <> 'suspended';
    insert into public.reseller_audit (store_id, actor, action, detail) values (v_store, 'web:' || v_uid, 'deletion_requested', null);
  end if;
  return jsonb_build_object('status', 'requested');
end $$;
revoke all on function public.reseller_request_deletion() from public, anon;
grant execute on function public.reseller_request_deletion() to authenticated;
