create function public.update_business_sales_rules(p_business_id uuid,p_cash_mode text,p_counter_timing text,p_takeout_timing text,p_refund_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_business public.test_businesses;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then raise exception 'Permiso de configuración requerido' using errcode='42501'; end if;
  if p_cash_mode not in ('exact','received') or p_counter_timing not in ('before_service','after_service')
    or p_takeout_timing not in ('before_service','after_service') or p_refund_mode not in ('disabled','total_only','total_and_items') then
    raise exception 'Reglas de venta inválidas';
  end if;
  select * into current_business from public.test_businesses where id=p_business_id for update;
  if not found then raise exception 'Negocio no encontrado' using errcode='P0002'; end if;
  if current_business.cash_entry_mode=p_cash_mode and current_business.counter_payment_timing=p_counter_timing
    and current_business.takeout_payment_timing=p_takeout_timing and current_business.refund_mode=p_refund_mode then return; end if;
  if exists(select 1 from public.business_devices d where d.business_id=p_business_id
    and ((d.status='authorized' and d.synced_revision<current_business.configuration_revision)
      or (d.status='revoked' and d.acknowledged_at is null))) then
    raise exception 'Cambio pendiente: sincroniza o excluye los celulares preparados' using errcode='55000';
  end if;
  update public.test_businesses set cash_entry_mode=p_cash_mode,counter_payment_timing=p_counter_timing,
    takeout_payment_timing=p_takeout_timing,refund_mode=p_refund_mode,configuration_revision=configuration_revision+1
    where id=p_business_id;
end;
$$;
revoke all on function public.update_business_sales_rules(uuid,text,text,text,text) from public,anon;
grant execute on function public.update_business_sales_rules(uuid,text,text,text,text) to authenticated;
