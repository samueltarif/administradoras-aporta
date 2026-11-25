-- Visitas preventivas automáticas a partir dos contratos ativos + indicadores do painel.
-- Aplicada no projeto rluzszruexjxkgrylvjd em 25/11/2026 (nome da migration: 12_visitas_preventivas_e_indicadores).

-- Gera as visitas dos próximos p_horizon_days dias. Idempotente: não repete visita do mesmo contrato no mesmo dia.
create or replace function private.generate_preventive_visits(p_horizon_days int default 90)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_step interval;
  v_anchor date;
  v_d date;
  v_k int;
  v_n int := 0;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_limit date := v_today + greatest(1, least(coalesce(p_horizon_days, 90), 365));
begin
  for c in
    select sc.id, sc.customer_id, sc.title, sc.starts_on, sc.ends_on, sc.maintenance_frequency
      from public.service_contracts sc
      join public.customers cu on cu.id = sc.customer_id
     where sc.status = 'active' and sc.maintenance_frequency is not null and cu.active
  loop
    v_step := case c.maintenance_frequency
      when 'weekly' then interval '7 days'
      when 'biweekly' then interval '14 days'
      when 'monthly' then interval '1 month'
      when 'bimonthly' then interval '2 months'
      when 'quarterly' then interval '3 months'
      when 'semiannual' then interval '6 months'
      when 'annual' then interval '1 year'
    end;
    v_anchor := coalesce(c.starts_on, v_today);
    v_k := 0;
    loop
      v_d := (v_anchor + v_k * v_step)::date;
      -- fim de semana vai para a segunda-feira
      v_d := v_d + case extract(isodow from v_d)::int when 6 then 2 when 7 then 1 else 0 end;
      exit when v_d > v_limit or v_k > 5000;
      v_k := v_k + 1;
      continue when v_d < v_today;
      exit when c.ends_on is not null and v_d > c.ends_on;
      if not exists (
        select 1 from public.technical_visits tv
         where tv.contract_id = c.id and tv.status <> 'cancelled' and tv.ticket_id is null
           and (tv.scheduled_for at time zone 'America/Sao_Paulo')::date = v_d
      ) then
        insert into public.technical_visits (customer_id, contract_id, title, scheduled_for, status)
        values (c.customer_id, c.id, 'Manutenção preventiva — ' || left(c.title, 120),
                ((v_d + time '09:00')::timestamp at time zone 'America/Sao_Paulo'), 'scheduled');
        v_n := v_n + 1;
      end if;
    end loop;
  end loop;
  return v_n;
end $$;

revoke all on function private.generate_preventive_visits(int) from public, anon, authenticated;

-- Chamada pela equipe (botão "Gerar visitas preventivas" na agenda).
create or replace function public.admin_generate_preventive_visits(p_horizon_days int default 90)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Somente a equipe A Porta Móvel gera visitas' using errcode = '42501';
  end if;
  return private.generate_preventive_visits(p_horizon_days);
end $$;

revoke all on function public.admin_generate_preventive_visits(int) from public, anon;
grant execute on function public.admin_generate_preventive_visits(int) to authenticated;

-- Indicadores operacionais do painel.
create or replace function public.admin_indicators()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare r jsonb;
begin
  if not private.is_staff() then
    raise exception 'Somente a equipe A Porta Móvel vê os indicadores' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'staleTickets', (select count(*) from public.tickets
                      where status not in ('resolved','closed','cancelled') and updated_at < now() - interval '3 days'),
    'waitingCustomer', (select count(*) from public.tickets where status = 'waiting_customer'),
    'ticketsToday', (select count(*) from public.tickets
                      where (created_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date),
    'contractsExpiring30d', (select count(*) from public.service_contracts
                              where status = 'active' and ends_on between current_date and current_date + 30),
    'visitsToday', (select count(*) from public.technical_visits
                     where status in ('scheduled','in_progress')
                       and (scheduled_for at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date),
    'overdueVisits', (select count(*) from public.technical_visits
                       where status = 'scheduled' and scheduled_for < now() - interval '1 day'),
    'contractsWithoutVisit', (select count(*) from public.service_contracts sc
                               where sc.status = 'active' and not exists (
                                 select 1 from public.technical_visits tv
                                  where tv.contract_id = sc.id and tv.status <> 'cancelled'
                                    and tv.scheduled_for between now() - interval '90 days' and now() + interval '90 days')),
    'avgResolutionHours', (select round((avg(extract(epoch from (closed_at - created_at)) / 3600))::numeric, 1)
                            from public.tickets
                            where closed_at is not null and closed_at > now() - interval '90 days')
  ) into r;
  return r;
end $$;

revoke all on function public.admin_indicators() from public, anon;
grant execute on function public.admin_indicators() to authenticated;

-- Geração diária (06h de Brasília). Já criado no banco; aqui só para documentar:
-- create extension if not exists pg_cron with schema pg_catalog;
-- select cron.schedule('visitas-preventivas-diarias', '0 9 * * *', $$select private.generate_preventive_visits(90)$$);
