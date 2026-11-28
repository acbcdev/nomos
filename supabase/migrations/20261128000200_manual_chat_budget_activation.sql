create or replace function public.set_business_manual_chat_enabled(p_business_id uuid,p_enabled boolean,p_evaluation_version text,p_configuration_hash text)
returns void language plpgsql security definer set search_path = '' as $$
declare settings public.business_manual_chat_settings; business public.test_businesses; used_today numeric;
begin
  if not public.member_has_permission(p_business_id,'business.configure') then
    raise exception 'Permiso de configuración requerido' using errcode = '42501';
  end if;
  select * into settings from public.business_manual_chat_settings where business_id=p_business_id for update;
  if settings.business_id is null then raise exception 'Evalúa el chat antes de activarlo'; end if;
  if p_enabled then
    select * into business from public.test_businesses where id=p_business_id;
    if settings.evaluation_version<>p_evaluation_version or settings.configuration_hash<>p_configuration_hash
      or settings.exact_proposal_rate<0.90 or settings.clarification_rate<0.95 or settings.invariant_violations<>0
      or not ('pedidos'=any(business.enabled_modules)) then
      raise exception 'Se requiere una evaluación vigente y aprobada';
    end if;
    select coalesce(sum(estimated_cost_usd),0) into used_today from public.business_manual_chat_usage
      where business_id=p_business_id and (created_at at time zone business.time_zone)::date=(now() at time zone business.time_zone)::date;
    if used_today>=settings.daily_limit_usd then raise exception 'Se alcanzó el tope diario del chat'; end if;
  end if;
  update public.business_manual_chat_settings set enabled=p_enabled,updated_at=now() where business_id=p_business_id;
end;
$$;
revoke all on function public.set_business_manual_chat_enabled(uuid,boolean,text,text) from public,anon;
grant execute on function public.set_business_manual_chat_enabled(uuid,boolean,text,text) to authenticated;
