create function public.record_business_manual_chat_evaluation_usage(
  p_business_id uuid,p_model text,p_configuration_hash text,p_daily_limit_usd numeric,
  p_input_usd_per_million numeric,p_output_usd_per_million numeric,p_input_tokens integer,p_output_tokens integer
) returns boolean language plpgsql security definer set search_path = '' as $$
declare business public.test_businesses; settings public.business_manual_chat_settings; cost numeric; used_today numeric;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then
    raise exception 'Permiso de configuración requerido' using errcode='42501';
  end if;
  if char_length(trim(p_model)) not between 1 and 120 or p_configuration_hash !~ '^[a-f0-9]{64}$'
    or p_daily_limit_usd<=0 or p_input_usd_per_million<0 or p_output_usd_per_million<0
    or p_input_usd_per_million+p_output_usd_per_million<=0 or p_input_tokens<0 or p_output_tokens<0 then
    raise exception 'Uso o límite de evaluación inválido';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_business_id::text,0));
  select * into business from public.test_businesses where id=p_business_id;
  if not found then raise exception 'Negocio no encontrado'; end if;
  select * into settings from public.business_manual_chat_settings where business_id=p_business_id for update;
  update public.business_manual_chat_settings set enabled=false,updated_at=now() where business_id=p_business_id;
  cost:=((p_input_tokens::numeric*p_input_usd_per_million)+(p_output_tokens::numeric*p_output_usd_per_million))/1000000;
  select coalesce(sum(estimated_cost_usd),0) into used_today from public.business_manual_chat_usage
    where business_id=p_business_id and (created_at at time zone business.time_zone)::date=(now() at time zone business.time_zone)::date;
  insert into public.business_manual_chat_usage(business_id,model,input_tokens,output_tokens,estimated_cost_usd)
    values(p_business_id,trim(p_model),p_input_tokens,p_output_tokens,cost);
  return used_today+cost>=p_daily_limit_usd;
end;
$$;
revoke all on function public.record_business_manual_chat_evaluation_usage(uuid,text,text,numeric,numeric,numeric,integer,integer) from public,anon;
grant execute on function public.record_business_manual_chat_evaluation_usage(uuid,text,text,numeric,numeric,numeric,integer,integer) to authenticated;
