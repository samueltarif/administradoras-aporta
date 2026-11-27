-- Relatório do técnico (comprovação do atendimento) + descrição e fase nos anexos.

alter table public.ticket_attachments
  add column if not exists description text check (description is null or length(description) <= 500),
  add column if not exists phase text not null default 'other' check (phase in ('before', 'after', 'other'));

create table if not exists public.ticket_service_reports (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  visit_id uuid references public.technical_visits(id) on delete set null,
  author_id uuid not null references public.user_profiles(user_id),
  arrival_condition text not null check (length(trim(arrival_condition)) >= 3 and length(arrival_condition) <= 4000),
  work_done text not null check (length(trim(work_done)) >= 3 and length(work_done) <= 4000),
  result_notes text check (result_notes is null or length(result_notes) <= 4000),
  created_at timestamptz not null default now()
);
create index if not exists ticket_reports_ticket_idx on public.ticket_service_reports(ticket_id, created_at);
create index if not exists ticket_reports_author_idx on public.ticket_service_reports(author_id);
create index if not exists ticket_reports_visit_idx on public.ticket_service_reports(visit_id);
alter table public.ticket_service_reports enable row level security;

-- Quem enxerga o chamado enxerga o relatório (cliente, administradora e equipe); só a equipe escreve.
create policy reports_read on public.ticket_service_reports for select to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_id));
create policy reports_staff_insert on public.ticket_service_reports for insert to authenticated
  with check (private.is_staff() and author_id = (select auth.uid())
    and exists (select 1 from public.tickets t where t.id = ticket_id));

-- Nomes de quem participa do chamado: agora inclui autores de relatórios, anexos e (para a equipe) notas.
create or replace function public.ticket_people(p_ticket uuid)
returns table(user_id uuid, display_name text)
language sql stable security definer set search_path = ''
as $$
  with t as (
    select * from public.tickets where id = p_ticket and private.can_read_ticket(customer_id, created_by)
  ), ids as (
    select created_by as uid from t union select assigned_to from t
    union select m.author_id from public.ticket_messages m join t on m.ticket_id = t.id
    union select h.actor_id from public.ticket_status_history h join t on h.ticket_id = t.id
    union select r.author_id from public.ticket_service_reports r join t on r.ticket_id = t.id
    union select a.uploaded_by from public.ticket_attachments a join t on a.ticket_id = t.id
      where a.visibility = 'public' or private.is_staff()
    union select n.author_id from public.ticket_internal_notes n join t on n.ticket_id = t.id
      where private.is_staff()
  )
  select p.user_id, p.display_name from public.user_profiles p join ids on ids.uid = p.user_id;
$$;
