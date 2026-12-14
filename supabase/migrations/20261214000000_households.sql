-- The health app uses a separate, owner-only tree per account.
create table public.health_trees (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  version integer not null default 1 check(version > 0),
  body jsonb not null check(jsonb_typeof(body->'members')='array' and octet_length(body::text)<1048576)
);
alter table public.health_trees enable row level security;
revoke all on public.health_trees from public, anon, authenticated;
grant select,insert,update on public.health_trees to authenticated;
create policy private_tree on public.health_trees for all to authenticated
 using (owner=(select auth.uid())) with check (owner=(select auth.uid()));

create table public.kin_links (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null references auth.users(id) on delete cascade,
 sender_member text not null,
 destination text not null,
 recipient uuid references auth.users(id) on delete cascade,
 recipient_member text,
 expires timestamptz not null default now()+interval '7 days',
 check(sender<>recipient),
 unique(sender,sender_member), unique(sender,destination)
);
create index kin_inbox on public.kin_links(destination) where recipient is null;
create index kin_received on public.kin_links(recipient);
alter table public.kin_links enable row level security;
revoke all on public.kin_links from public,anon,authenticated;

-- Only expose the local member id and the other party's confirmed address.
create function public.kin_connections(op text default 'list', person text default null,
 address text default null, link uuid default null)
returns table (id uuid, email text, member text, state text)
language plpgsql security definer set search_path='' as $$
declare
 me uuid := auth.uid();
 mine text;
 target text := lower(trim(address));
begin
 select lower(u.email) into mine from auth.users u
 where u.id=me and u.email_confirmed_at is not null;
 if mine is null then raise exception 'Confirmed email required'; end if;

 if op in ('invite','accept') then
   -- Serialize changes per account, including reciprocal invitations.
   perform 1 from public.health_trees t where t.owner=me and person<>'7'
     and t.body->'members' @> jsonb_build_array(jsonb_build_object('id',person)) for update;
   if not found then raise exception 'Choose a relative'; end if;
   delete from public.kin_links k where k.sender=me and k.recipient is null and k.expires<=now();
   if exists(select 1 from public.kin_links k where
     (k.sender=me and k.sender_member=person) or (k.recipient=me and k.recipient_member=person))
     then raise exception 'Profile already linked'; end if;
 end if;

 case op
 when 'invite' then
   if target is null or target=mine or length(target)>254 or target !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
     then raise exception 'Invalid destination'; end if;
   if exists(select 1 from public.kin_links k join auth.users u on u.id=k.sender
     where lower(u.email)=target and (k.recipient=me or
       (k.recipient is null and k.destination=mine and k.expires>now())))
     then raise exception 'Check existing connections'; end if;
   if (select count(*) from public.kin_links k where k.sender=me and k.recipient is null)>=30
     then raise exception 'Too many pending invitations'; end if;
   insert into public.kin_links(sender,sender_member,destination) values(me,person,target);
 when 'accept' then
   update public.kin_links k set recipient=me,recipient_member=person
   where k.id=link and k.recipient is null and k.destination=mine and k.expires>now()
     and k.sender<>me and not exists(select 1 from public.kin_links other
       where (other.sender=k.sender and other.recipient=me) or (other.sender=me and other.recipient=k.sender));
   if not found then raise exception 'Invitation unavailable'; end if;
 when 'remove' then
   delete from public.kin_links k where k.id=link and (k.sender=me or k.recipient=me
     or (k.recipient is null and k.destination=mine));
   if not found then raise exception 'Connection unavailable'; end if;
 when 'list' then null;
 else raise exception 'Invalid operation';
 end case;

 return query select k.id,
 case when k.sender=me then coalesce(lower(r.email),k.destination) else lower(s.email) end,
 case when k.sender=me then k.sender_member else k.recipient_member end,
 case when k.recipient is not null then 'Connected' when k.sender=me then 'Pending' else 'Incoming' end
 from public.kin_links k join auth.users s on s.id=k.sender left join auth.users r on r.id=k.recipient
 where (k.recipient is not null and me in (k.sender,k.recipient))
 or (k.recipient is null and k.expires>now() and (k.sender=me or k.destination=mine));
end $$;
revoke all on function public.kin_connections(text,text,text,uuid) from public,anon;
grant execute on function public.kin_connections(text,text,text,uuid) to authenticated;
