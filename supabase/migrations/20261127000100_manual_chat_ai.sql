create table public.business_manual_chat_settings (
  business_id uuid primary key references public.test_businesses(id) on delete cascade,
  enabled boolean not null default false,
  model text not null,
  evaluation_version text not null,
  configuration_hash text not null,
  exact_proposal_rate numeric(5,4) not null check (exact_proposal_rate between 0 and 1),
  clarification_rate numeric(5,4) not null check (clarification_rate between 0 and 1),
  invariant_violations integer not null check (invariant_violations >= 0),
  daily_limit_usd numeric(12,6) not null check (daily_limit_usd > 0),
  input_usd_per_million numeric(12,6) not null check (input_usd_per_million >= 0),
  output_usd_per_million numeric(12,6) not null check (output_usd_per_million >= 0),
  evaluated_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table public.business_manual_chat_usage (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  model text not null,
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  estimated_cost_usd numeric(12,8) not null check (estimated_cost_usd >= 0),
  created_at timestamptz not null default now()
);
create index business_manual_chat_usage_daily on public.business_manual_chat_usage (business_id, created_at);

create table public.business_manual_chat_incidents (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.test_businesses(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

create function public.disable_manual_chat_after_business_configuration_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.business_manual_chat_settings set enabled=false,updated_at=now()
    where business_id=new.id and (
      old.name is distinct from new.name or old.currency is distinct from new.currency or old.locale is distinct from new.locale
      or old.enabled_modules is distinct from new.enabled_modules or old.cash_entry_mode is distinct from new.cash_entry_mode
      or old.counter_payment_timing is distinct from new.counter_payment_timing or old.takeout_payment_timing is distinct from new.takeout_payment_timing
      or old.refund_mode is distinct from new.refund_mode or old.counter_service_tracking is distinct from new.counter_service_tracking
      or old.takeout_service_tracking is distinct from new.takeout_service_tracking
    );
  return new;
end;
$$;
create trigger disable_manual_chat_after_business_configuration_change
  after update of name,currency,locale,enabled_modules,cash_entry_mode,counter_payment_timing,takeout_payment_timing,refund_mode,counter_service_tracking,takeout_service_tracking
  on public.test_businesses for each row execute function public.disable_manual_chat_after_business_configuration_change();

create function public.disable_manual_chat_after_catalog_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare affected_business_id uuid;
begin
  affected_business_id:=coalesce(new.business_id,old.business_id);
  update public.business_manual_chat_settings set enabled=false,updated_at=now() where business_id=affected_business_id;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
create trigger disable_manual_chat_after_catalog_change
  after insert or update of name,price_minor_units,sale_mode,active or delete on public.business_products
  for each row execute function public.disable_manual_chat_after_catalog_change();

alter table public.business_manual_chat_settings enable row level security;
alter table public.business_manual_chat_usage enable row level security;
alter table public.business_manual_chat_incidents enable row level security;
revoke all on public.business_manual_chat_settings, public.business_manual_chat_usage, public.business_manual_chat_incidents from anon, authenticated;

create function public.get_business_manual_chat_settings(p_business_id uuid)
returns table(enabled boolean, model text, evaluation_version text, configuration_hash text,
  exact_proposal_rate numeric, clarification_rate numeric, invariant_violations integer,
  daily_limit_usd numeric, input_usd_per_million numeric, output_usd_per_million numeric,
  evaluated_at timestamptz, daily_cost_usd numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.member_has_permission(p_business_id,'orders.write') or public.member_has_permission(p_business_id,'business.configure')) then
    raise exception 'Permiso de Pedidos requerido' using errcode = '42501';
  end if;
  return query select s.enabled,s.model,s.evaluation_version,s.configuration_hash,
    s.exact_proposal_rate,s.clarification_rate,s.invariant_violations,s.daily_limit_usd,
    s.input_usd_per_million,s.output_usd_per_million,s.evaluated_at,
    coalesce((select sum(u.estimated_cost_usd) from public.business_manual_chat_usage u
      where u.business_id=p_business_id and (u.created_at at time zone b.time_zone)::date=(now() at time zone b.time_zone)::date),0)::numeric
    from public.test_businesses b left join public.business_manual_chat_settings s on s.business_id=b.id
    where b.id=p_business_id and s.business_id is not null;
end;
$$;
revoke all on function public.get_business_manual_chat_settings(uuid) from public, anon;
grant execute on function public.get_business_manual_chat_settings(uuid) to authenticated;

create function public.save_business_manual_chat_evaluation(
  p_business_id uuid,p_model text,p_evaluation_version text,p_configuration_hash text,
  p_exact_proposal_rate numeric,p_clarification_rate numeric,p_invariant_violations integer,
  p_daily_limit_usd numeric,p_input_usd_per_million numeric,p_output_usd_per_million numeric
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'business.configure') then
    raise exception 'Permiso de configuración requerido' using errcode = '42501';
  end if;
  if char_length(trim(p_model)) not between 1 and 120 or char_length(trim(p_evaluation_version)) not between 1 and 80
    or p_configuration_hash !~ '^[a-f0-9]{64}$' or p_exact_proposal_rate < 0.90
    or p_clarification_rate < 0.95 or p_invariant_violations <> 0 or p_daily_limit_usd <= 0
    or p_input_usd_per_million < 0 or p_output_usd_per_million < 0 or p_input_usd_per_million+p_output_usd_per_million<=0 then
    raise exception 'La evaluación o el límite de uso no cumplen los criterios acordados';
  end if;
  if not exists(select 1 from public.test_businesses where id=p_business_id and 'pedidos'=any(enabled_modules)) then
    raise exception 'El módulo Pedidos debe estar activo';
  end if;
  insert into public.business_manual_chat_settings(business_id,enabled,model,evaluation_version,configuration_hash,
    exact_proposal_rate,clarification_rate,invariant_violations,daily_limit_usd,input_usd_per_million,output_usd_per_million,evaluated_at)
  values(p_business_id,false,trim(p_model),trim(p_evaluation_version),p_configuration_hash,
    p_exact_proposal_rate,p_clarification_rate,p_invariant_violations,p_daily_limit_usd,
    p_input_usd_per_million,p_output_usd_per_million,now())
  on conflict(business_id) do update set enabled=false,model=excluded.model,evaluation_version=excluded.evaluation_version,
    configuration_hash=excluded.configuration_hash,exact_proposal_rate=excluded.exact_proposal_rate,
    clarification_rate=excluded.clarification_rate,invariant_violations=excluded.invariant_violations,
    daily_limit_usd=excluded.daily_limit_usd,input_usd_per_million=excluded.input_usd_per_million,
    output_usd_per_million=excluded.output_usd_per_million,evaluated_at=excluded.evaluated_at,updated_at=now();
end;
$$;
revoke all on function public.save_business_manual_chat_evaluation(uuid,text,text,text,numeric,numeric,integer,numeric,numeric,numeric) from public, anon;
grant execute on function public.save_business_manual_chat_evaluation(uuid,text,text,text,numeric,numeric,integer,numeric,numeric,numeric) to authenticated;

create function public.set_business_manual_chat_enabled(p_business_id uuid,p_enabled boolean,p_evaluation_version text,p_configuration_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'business.configure') then
    raise exception 'Permiso de configuración requerido' using errcode = '42501';
  end if;
  if p_enabled and not exists(select 1 from public.business_manual_chat_settings s join public.test_businesses b on b.id=s.business_id
    where s.business_id=p_business_id and s.evaluation_version=p_evaluation_version and s.configuration_hash=p_configuration_hash
      and s.exact_proposal_rate>=0.90 and s.clarification_rate>=0.95 and s.invariant_violations=0
      and 'pedidos'=any(b.enabled_modules)) then
    raise exception 'Se requiere una evaluación vigente y aprobada';
  end if;
  update public.business_manual_chat_settings set enabled=p_enabled,updated_at=now() where business_id=p_business_id;
  if not found then raise exception 'Evalúa el chat antes de activarlo'; end if;
end;
$$;
revoke all on function public.set_business_manual_chat_enabled(uuid,boolean,text,text) from public, anon;
grant execute on function public.set_business_manual_chat_enabled(uuid,boolean,text,text) to authenticated;

create function public.record_business_manual_chat_usage(
  p_business_id uuid,p_model text,p_evaluation_version text,p_configuration_hash text,p_input_tokens integer,p_output_tokens integer
) returns numeric language plpgsql security definer set search_path = '' as $$
declare settings public.business_manual_chat_settings; business public.test_businesses; cost numeric; used_today numeric;
begin
  if not public.member_has_permission(p_business_id,'orders.write') then raise exception 'Permiso de Pedidos requerido' using errcode='42501'; end if;
  select * into settings from public.business_manual_chat_settings where business_id=p_business_id for update;
  select * into business from public.test_businesses where id=p_business_id;
  if settings.business_id is null or not settings.enabled then raise exception 'Chat desactivado'; end if;
  if settings.model<>p_model or settings.evaluation_version<>p_evaluation_version or settings.configuration_hash<>p_configuration_hash then
    update public.business_manual_chat_settings set enabled=false,updated_at=now() where business_id=p_business_id;
    raise exception 'La configuración cambió; vuelve a evaluar el chat';
  end if;
  if p_input_tokens<0 or p_output_tokens<0 then raise exception 'Uso inválido'; end if;
  cost:=((p_input_tokens::numeric*settings.input_usd_per_million)+(p_output_tokens::numeric*settings.output_usd_per_million))/1000000;
  select coalesce(sum(estimated_cost_usd),0) into used_today from public.business_manual_chat_usage
    where business_id=p_business_id and (created_at at time zone business.time_zone)::date=(now() at time zone business.time_zone)::date;
  insert into public.business_manual_chat_usage(business_id,model,input_tokens,output_tokens,estimated_cost_usd)
    values(p_business_id,p_model,p_input_tokens,p_output_tokens,cost);
  if used_today+cost>=settings.daily_limit_usd then
    update public.business_manual_chat_settings set enabled=false,updated_at=now() where business_id=p_business_id;
  end if;
  return cost;
end;
$$;
revoke all on function public.record_business_manual_chat_usage(uuid,text,text,text,integer,integer) from public, anon;
grant execute on function public.record_business_manual_chat_usage(uuid,text,text,text,integer,integer) to authenticated;

create function public.report_business_manual_chat_incident(p_business_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.member_has_permission(p_business_id,'orders.write') then raise exception 'Permiso de Pedidos requerido' using errcode='42501'; end if;
  if char_length(trim(p_reason)) not between 1 and 500 then raise exception 'Motivo inválido'; end if;
  update public.business_manual_chat_settings set enabled=false,updated_at=now() where business_id=p_business_id;
  insert into public.business_manual_chat_incidents(business_id,reason) values(p_business_id,trim(p_reason));
end;
$$;
revoke all on function public.report_business_manual_chat_incident(uuid,text) from public, anon;
grant execute on function public.report_business_manual_chat_incident(uuid,text) to authenticated;
