-- The account creates and revokes capabilities. Store hashes, never raw
-- credentials or a second copy of the medical records.
create table public.kin_record_grants (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.health_trees(owner) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 60),
  channel text not null check (channel in ('mcp','api')),
  include_notes boolean not null default false,
  hours integer not null check (hours in (1,24,168)),
  created_at timestamptz not null default now(),
  key_hash text unique not null check (key_hash ~ '^[a-f0-9]{64}$'),
  selections text[] not null check (
    array_ndims(selections)=1 and cardinality(selections) between 1 and 50 and
    array_position(selections,null) is null and
    array_to_string(selections, ',') ~ '^[a-f0-9]{64}(,[a-f0-9]{64})*$'
  ),
  record_count integer generated always as (cardinality(selections)) stored,
  last_used_at timestamptz,
  requests integer not null default 0
);
create index kin_record_grants_owner on public.kin_record_grants(owner,created_at desc);
alter table public.kin_record_grants enable row level security;
revoke all on public.kin_record_grants from public,anon,authenticated,service_role;
grant insert (label,channel,include_notes,hours,key_hash,selections),
      select (id,label,channel,include_notes,hours,created_at,record_count,last_used_at),
      delete on public.kin_record_grants to authenticated;
create policy manage_read on public.kin_record_grants for select to authenticated
 using(owner=(select auth.uid()));
create policy manage_issue on public.kin_record_grants for insert to authenticated
 with check(owner=(select auth.uid()));
create policy manage_revoke on public.kin_record_grants for delete to authenticated
 using(owner=(select auth.uid()));

-- Only the Edge Function service can redeem a high-entropy bearer credential.
-- Neither the service role nor the caller needs SELECT on health_trees.
create schema kin_connect_private;
revoke all on schema kin_connect_private from public,anon,authenticated;
grant usage on schema kin_connect_private to service_role;
create function kin_connect_private.redeem(token_hash text, purpose text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 g public.kin_record_grants%rowtype;
 entries jsonb;
 result jsonb;
begin
 if auth.uid() is not null or purpose not in ('mcp','api') or token_hash !~ '^[a-f0-9]{64}$'
   then return null; end if;
 select * into g from public.kin_record_grants k
 where k.key_hash=token_hash and k.channel=purpose
   and k.created_at+make_interval(hours=>k.hours)>clock_timestamp()
 for update;
 if not found then return null; end if;
 if g.last_used_at >= date_trunc('minute',now()) and g.requests>=60
   then return jsonb_build_object('error','limited'); end if;
 update public.kin_record_grants set last_used_at=now(),
   requests=case when g.last_used_at >= date_trunc('minute',now()) then g.requests+1 else 1 end
 where id=g.id;

 -- Exactly one personal profile. No relative, photo, attachment, email, or account ID.
 select case when count(*)=1 then (jsonb_agg(person->'entries'))->0 end into entries
 from public.health_trees t
 join auth.users u on u.id=t.owner and u.email_confirmed_at is not null
 cross join lateral jsonb_array_elements(t.body->'members') person
 where t.owner=g.owner and person->>'id'='7' and person->>'role'='You';
 if jsonb_typeof(entries) is distinct from 'array' then return null; end if;

 -- See recordFingerprint in credentials.ts. NUL cannot occur in Postgres
 -- text. Bind the ordinal and every visible field, never just an array index.
 with fields as (
   select ord-1 as idx, e->>'group' as category, e->>'name' as title,
     case when e->>'group'='Procedures' then e->>'procedureDate' end as day,
     case when g.include_notes then e->>'detail' end as notes
   from jsonb_array_elements(entries) with ordinality as r(e,ord)
   where e->>'group' in ('Conditions','Medications','Allergies','Procedures','Immunizations')
     and jsonb_typeof(e->'name')='string'
     and (not g.include_notes or jsonb_typeof(e->'detail')='string')
 ), matched as (
   select * from fields where encode(sha256(
     convert_to(idx::text,'UTF8') || decode('00','hex') ||
     convert_to(category,'UTF8') || decode('00','hex') ||
     convert_to(title,'UTF8') || decode('00','hex') ||
     convert_to(coalesce(day,''),'UTF8') || decode('00','hex') ||
     convert_to(coalesce(notes,''),'UTF8')
   ),'hex')=any(g.selections)
 )
 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'group',category,'name',title,'detail',notes,'procedureDate',day
 )) order by idx) into result from matched;
 if coalesce(jsonb_array_length(result),0)<>g.record_count
   then return jsonb_build_object('error','changed'); end if;
 return result;
end $$;
revoke all on function kin_connect_private.redeem(text,text) from public,anon,authenticated;
grant execute on function kin_connect_private.redeem(text,text) to service_role;
create function public.kin_record_access(token_hash text, purpose text)
returns jsonb language sql volatile security invoker set search_path='' as $$
  select kin_connect_private.redeem(token_hash,purpose)
$$;
revoke all on function public.kin_record_access(text,text) from public,anon,authenticated;
grant execute on function public.kin_record_access(text,text) to service_role;
