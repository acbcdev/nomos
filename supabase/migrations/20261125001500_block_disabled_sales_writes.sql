create function public.block_deactivating_pedidos_with_open_work()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if 'pedidos'=any(old.enabled_modules) and not ('pedidos'=any(new.enabled_modules)) and (
    exists(select 1 from public.business_cash_registers where business_id=old.id and status='open')
    or exists(select 1 from public.business_accounts where business_id=old.id and status='open')
  ) then
    raise exception 'Termina las ventas y la caja abiertas antes de desactivar Pedidos' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function public.block_deactivating_pedidos_with_open_work() from public,anon,authenticated;
create trigger block_deactivating_pedidos_with_open_work before update of enabled_modules on public.test_businesses
  for each row execute function public.block_deactivating_pedidos_with_open_work();

create function public.require_pedidos_enabled()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.test_businesses b where b.id=new.business_id and 'pedidos'=any(b.enabled_modules)) then
    raise exception 'Pedidos está desactivado; no se admiten escrituras nuevas' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function public.require_pedidos_enabled() from public,anon,authenticated;

create trigger require_pedidos_cash_register before insert or update on public.business_cash_registers
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_account before insert or update on public.business_accounts
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_account_item before insert or update on public.business_account_items
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_payment before insert or update on public.business_account_payments
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_refund before insert or update on public.business_account_refunds
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_payment_correction before insert or update on public.business_payment_corrections
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_item_cancellation before insert or update on public.business_account_item_cancellations
  for each row execute function public.require_pedidos_enabled();
create trigger require_pedidos_cash_movement before insert or update on public.business_cash_movements
  for each row execute function public.require_pedidos_enabled();
