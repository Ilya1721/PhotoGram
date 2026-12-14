create table public.subscriptions (
  subscriber_id uuid not null references public.profiles (id) on delete cascade,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subscriber_id, creator_id),
  check (subscriber_id <> creator_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_a uuid not null references public.profiles (id) on delete cascade,
  participant_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (participant_a < participant_b),
  unique (participant_a, participant_b)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index subscriptions_creator_id_idx on public.subscriptions (creator_id);
create index conversations_participant_a_idx on public.conversations (participant_a);
create index conversations_participant_b_idx on public.conversations (participant_b);
create index messages_conversation_created_at_idx on public.messages (conversation_id, created_at);

alter table public.subscriptions enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

grant select on public.subscriptions to anon, authenticated;
grant insert, delete on public.subscriptions to authenticated;
grant select, insert on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;

create policy "Subscriptions are publicly readable"
  on public.subscriptions for select
  to anon, authenticated
  using (true);

create policy "Users subscribe as themselves"
  on public.subscriptions for insert
  to authenticated
  with check ((select auth.uid()) = subscriber_id);

create policy "Users unsubscribe as themselves"
  on public.subscriptions for delete
  to authenticated
  using ((select auth.uid()) = subscriber_id);

create policy "Conversation participants can read conversations"
  on public.conversations for select
  to authenticated
  using (
    (select auth.uid()) = participant_a
    or (select auth.uid()) = participant_b
  );

create policy "Users can create conversations they participate in"
  on public.conversations for insert
  to authenticated
  with check (
    (select auth.uid()) = participant_a
    or (select auth.uid()) = participant_b
  );

create policy "Conversation participants can read messages"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations
      where conversations.id = messages.conversation_id
        and (
          conversations.participant_a = (select auth.uid())
          or conversations.participant_b = (select auth.uid())
        )
    )
  );

create policy "Conversation participants can send messages as themselves"
  on public.messages for insert
  to authenticated
  with check (
    (select auth.uid()) = sender_id
    and exists (
      select 1
      from public.conversations
      where conversations.id = messages.conversation_id
        and (
          conversations.participant_a = (select auth.uid())
          or conversations.participant_b = (select auth.uid())
        )
    )
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'messages'
    )
  then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;
end;
$$;
