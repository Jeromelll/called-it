-- Called It: a forecast ledger with blind second opinions.
--
-- Access model, in one paragraph: a call (the statement someone commits to) is
-- owned by its author and readable by the people the author invited by email.
-- A forecast is a row anyone with access to the call may add, once. The rule
-- that makes the product work is on public.forecasts: you can read other
-- people's forecasts on a call only after you have committed your own. The
-- owner's probability therefore stays hidden until the reviewer has filed
-- theirs, and the database enforces it rather than the page.

create table public.calls (
  id            bigint generated always as identity primary key,
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  owner_name    text not null default coalesce(auth.jwt()->>'name', ''),
  statement     text not null check (char_length(statement) between 8 and 280),
  category      text not null default 'other'
                  check (category in ('delivery', 'revenue', 'hiring', 'ops', 'market', 'other')),
  resolve_by    date not null,
  status        text not null default 'open' check (status in ('open', 'resolved')),
  outcome       boolean,
  outcome_note  text,
  resolved_at   timestamptz,
  created_at    timestamptz not null default now(),
  constraint calls_state_check check (
    (status = 'open' and outcome is null and resolved_at is null)
    or (status = 'resolved' and outcome is not null and resolved_at is not null)
  )
);

create index calls_owner_idx on public.calls (owner_id);
create index calls_status_idx on public.calls (status);

-- Who may read and forecast on a call. Invites are by email address, matched
-- against the signed-in user's address.
create table public.call_members (
  call_id       bigint not null references public.calls(id) on delete cascade,
  member_email  text not null check (member_email = lower(member_email) and position('@' in member_email) > 1),
  invited_by    text not null default auth.uid() references auth."user"(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (call_id, member_email)
);

create index call_members_email_idx on public.call_members (member_email);

create table public.forecasts (
  id              bigint generated always as identity primary key,
  call_id         bigint not null references public.calls(id) on delete cascade,
  forecaster_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  forecaster_name text not null default coalesce(auth.jwt()->>'name', ''),
  probability     smallint not null check (probability between 1 and 99),
  rationale       text,
  created_at      timestamptz not null default now(),
  unique (call_id, forecaster_id)
);

create index forecasts_call_idx on public.forecasts (call_id);
create index forecasts_forecaster_idx on public.forecasts (forecaster_id);

-- Helpers the policies read through. They run as the migration owner so a
-- policy on one table can look at another without recursing into its policies.
create schema private;

create function private.my_member_call_ids() returns setof bigint
  language sql stable security definer set search_path = ''
  as $$ select call_id from public.call_members
        where member_email = lower(coalesce(auth.email(), '')) $$;

create function private.my_owned_call_ids() returns setof bigint
  language sql stable security definer set search_path = ''
  as $$ select id from public.calls where owner_id = (select auth.uid()) $$;

create function private.my_forecasted_call_ids() returns setof bigint
  language sql stable security definer set search_path = ''
  as $$ select call_id from public.forecasts where forecaster_id = (select auth.uid()) $$;

-- Calls I may still add a forecast to: mine or shared with me, open, and not
-- past the date the call was supposed to resolve by.
create function private.my_open_call_ids() returns setof bigint
  language sql stable security definer set search_path = ''
  as $$ select c.id from public.calls c
        where c.status = 'open'
          and c.resolve_by >= current_date
          and (c.owner_id = (select auth.uid())
               or exists (select 1 from public.call_members m
                          where m.call_id = c.id
                            and m.member_email = lower(coalesce(auth.email(), '')))) $$;

grant usage on schema private to authenticated;
grant execute on function private.my_member_call_ids() to authenticated;
grant execute on function private.my_owned_call_ids() to authenticated;
grant execute on function private.my_forecasted_call_ids() to authenticated;
grant execute on function private.my_open_call_ids() to authenticated;

-- calls: the author writes, invited members read.
alter table public.calls enable row level security;

create policy "calls_select_own_or_member" on public.calls for select to authenticated
  using (owner_id = (select auth.uid()) or id in (select private.my_member_call_ids()));

create policy "calls_insert_own" on public.calls for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "calls_update_own" on public.calls for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "calls_delete_own_open" on public.calls for delete to authenticated
  using (owner_id = (select auth.uid()) and status = 'open');

-- Column grants keep a call honest: the statement, its category and its
-- resolve-by date cannot be rewritten once made. Only the resolution is
-- writable, and only through these four columns.
grant select, delete on public.calls to authenticated;
grant insert (statement, category, resolve_by) on public.calls to authenticated;
grant update (status, outcome, outcome_note, resolved_at) on public.calls to authenticated;

-- call_members: the author invites and removes; an invitee sees their own row.
alter table public.call_members enable row level security;

create policy "members_select_own_or_owner" on public.call_members for select to authenticated
  using (member_email = lower(coalesce(auth.email(), ''))
         or call_id in (select private.my_owned_call_ids()));

create policy "members_insert_owner" on public.call_members for insert to authenticated
  with check (call_id in (select private.my_owned_call_ids()));

create policy "members_delete_owner" on public.call_members for delete to authenticated
  using (call_id in (select private.my_owned_call_ids()));

grant select, insert, delete on public.call_members to authenticated;

-- forecasts: your own rows always; other people's rows on a call only once you
-- have filed your own forecast on it.
alter table public.forecasts enable row level security;

create policy "forecasts_select_own_or_revealed" on public.forecasts for select to authenticated
  using (forecaster_id = (select auth.uid())
         or call_id in (select private.my_forecasted_call_ids()));

create policy "forecasts_insert_own_on_open_call" on public.forecasts for insert to authenticated
  with check (forecaster_id = (select auth.uid())
              and call_id in (select private.my_open_call_ids()));

create policy "forecasts_update_own_open" on public.forecasts for update to authenticated
  using (forecaster_id = (select auth.uid()) and call_id in (select private.my_open_call_ids()))
  with check (forecaster_id = (select auth.uid()) and call_id in (select private.my_open_call_ids()));

create policy "forecasts_delete_own_open" on public.forecasts for delete to authenticated
  using (forecaster_id = (select auth.uid()) and call_id in (select private.my_open_call_ids()));

-- The forecaster's name is filled in by SQL from the session, so the client
-- cannot write it; the client writes only the call, the probability and the
-- rationale.
grant select, delete on public.forecasts to authenticated;
grant insert (call_id, probability, rationale) on public.forecasts to authenticated;
grant update (probability, rationale) on public.forecasts to authenticated;
