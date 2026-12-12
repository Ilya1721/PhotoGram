create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (
    char_length(username) between 3 and 30
    and username ~ '^[a-z0-9_]+$'
  ),
  first_name text not null,
  last_name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  image_path text not null,
  caption text not null default '' check (char_length(caption) <= 2200),
  created_at timestamptz not null default now()
);

create table public.likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index posts_created_at_idx on public.posts (created_at desc);
create index posts_user_id_idx on public.posts (user_id);
create index likes_user_id_idx on public.likes (user_id);
create index comments_post_created_at_idx on public.comments (post_id, created_at);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
begin
  v_username := lower(
    regexp_replace(
      coalesce(new.raw_user_meta_data ->> 'username', split_part(coalesce(new.email, ''), '@', 1)),
      '[^a-z0-9_]+',
      '',
      'g'
    )
  );
  v_username := left(v_username, 21);

  if char_length(v_username) < 3 then
    v_username := 'user_' || left(replace(new.id::text, '-', ''), 8);
  elsif exists (select 1 from public.profiles where username = v_username) then
    v_username := v_username || '_' || left(replace(new.id::text, '-', ''), 8);
  end if;

  insert into public.profiles (id, username, first_name, last_name)
  values (
    new.id,
    v_username,
    coalesce(nullif(new.raw_user_meta_data ->> 'first_name', ''), 'Photo'),
    coalesce(nullif(new.raw_user_meta_data ->> 'last_name', ''), 'Gram')
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;

grant select on public.profiles, public.posts, public.likes, public.comments to anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.likes to authenticated;
grant select, insert, update, delete on public.comments to authenticated;

create policy "Profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Posts are publicly readable"
  on public.posts for select
  to anon, authenticated
  using (true);

create policy "Users create their own posts"
  on public.posts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update their own posts"
  on public.posts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own posts"
  on public.posts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Likes are publicly readable"
  on public.likes for select
  to anon, authenticated
  using (true);

create policy "Users like posts as themselves"
  on public.likes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users remove their own likes"
  on public.likes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Comments are publicly readable"
  on public.comments for select
  to anon, authenticated
  using (true);

create policy "Users create comments as themselves"
  on public.comments for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update their own comments"
  on public.comments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own comments"
  on public.comments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-images',
  'post-images',
  true,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Post images are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'post-images');

create policy "Users upload images to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users update images in their own folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete images in their own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
