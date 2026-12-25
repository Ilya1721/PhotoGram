create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_date_text text;
  v_date_of_birth date;
  v_interests text[] := '{}'::text[];
  v_interests_data jsonb;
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

  v_date_text := nullif(new.raw_user_meta_data ->> 'date_of_birth', '');
  if v_date_text is not null then
    if v_date_text !~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
      raise exception 'Invalid signup date of birth.' using errcode = '22007';
    end if;

    v_date_of_birth := to_date(v_date_text, 'YYYY-MM-DD');
    if to_char(v_date_of_birth, 'YYYY-MM-DD') <> v_date_text or v_date_of_birth > current_date then
      raise exception 'Invalid signup date of birth.' using errcode = '22007';
    end if;
  end if;

  v_interests_data := new.raw_user_meta_data -> 'interests';
  if jsonb_typeof(v_interests_data) = 'array' then
    select coalesce(array_agg(selected.interest), '{}'::text[])
    into v_interests
    from (
      select distinct left(trim(value), 60) as interest
      from jsonb_array_elements_text(v_interests_data) as signup_interest(value)
      where char_length(trim(value)) between 1 and 60
      limit 30
    ) as selected;
  end if;

  insert into public.profiles (
    id,
    username,
    first_name,
    last_name,
    date_of_birth,
    country,
    region,
    city,
    gender,
    relationship_status,
    interests
  )
  values (
    new.id,
    v_username,
    coalesce(nullif(new.raw_user_meta_data ->> 'first_name', ''), 'Photo'),
    coalesce(nullif(new.raw_user_meta_data ->> 'last_name', ''), 'Gram'),
    v_date_of_birth,
    nullif(left(trim(new.raw_user_meta_data ->> 'country'), 100), ''),
    nullif(left(trim(new.raw_user_meta_data ->> 'region'), 100), ''),
    nullif(left(trim(new.raw_user_meta_data ->> 'city'), 100), ''),
    case
      when new.raw_user_meta_data ->> 'gender' in ('Woman', 'Man', 'Non-binary', 'Prefer not to say')
        then new.raw_user_meta_data ->> 'gender'
      else null
    end,
    case
      when new.raw_user_meta_data ->> 'relationship_status' in ('Single', 'Taken', 'Private')
        then new.raw_user_meta_data ->> 'relationship_status'
      else null
    end,
    v_interests
  );

  return new;
end;
$$;
