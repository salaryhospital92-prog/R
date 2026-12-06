-- =====================================================================
-- 027: حذف الحساب يشمل التجّار (يعتمد على 026). نفس الدالة لكل حساب:
-- توقف متجر المروّج أو حساب التاجر فوراً (تختفي بضاعته)، ويُسجَّل الطلب للإدارة.
-- السجلات المالية تبقى؛ الإدارة تصفّي المستحق ثم تغلق الحساب وتحذف الصور.
-- =====================================================================

-- 025 ترك منح Supabase الافتراضية على الجدول (RLS كان يمنع، لكن لا منحة لا حاجة لها)
revoke all on public.reseller_deletion_requests from anon, authenticated;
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
  update public.merchants
     set status = 'suspended', reason = 'حذف الحساب بطلب صاحبه', decided_by = 'self', decided_at = now()
   where owner_id = v_uid and status <> 'suspended';
  return jsonb_build_object('status', 'requested');
end $$;
revoke all on function public.reseller_request_deletion() from public, anon;
grant execute on function public.reseller_request_deletion() to authenticated;
