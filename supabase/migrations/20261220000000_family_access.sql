-- Existing links remain private. Only the sender grants access, and only
-- the accepted recipient can use it. Keep health_trees RLS unchanged.
alter table public.kin_links
  add column privilege text not null default 'Private' check (privilege in ('Private','Viewer','Editor','Administrator','Family member')),
  add column whole_tree boolean not null default false,
  add column selected_ids text[] not null default '{}',
  add column medical boolean not null default false;

create table public.kin_history (
  owner uuid not null references auth.users on delete cascade,
  actor uuid references auth.users on delete set null,
  invitation uuid not null,
  changed_at timestamptz not null default now(),
  action text not null,
  member_id text
);
alter table public.kin_history enable row level security;
revoke all on public.kin_history from public,anon,authenticated;
grant select on public.kin_history to authenticated;
create policy owner_history on public.kin_history for select to authenticated using(owner=(select auth.uid()));
create index kin_history_owner on public.kin_history(owner,changed_at desc);

create function public.kin_access(op text,person text default '', address text default '',link uuid default null,
  privilege_name text default 'Private', entire boolean default false, chosen text[] default '{}', records boolean default false)
returns table(id uuid,email text,member text,state text,manager boolean,access jsonb)
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  target uuid:=link;
  profile text;
begin
  if op='invite' then
    select c.id into strict target from public.kin_connections('invite',person,address,null) c
      where c.state='Pending' and c.member=person;
  elsif op<>'permissions' then
    perform public.kin_connections(op,person,address,link);
  end if;
  if op in ('invite','permissions') then
    select k.sender_member into strict profile from public.kin_links k join auth.users u on u.id=k.sender
      where k.id=target and k.sender=me and u.email_confirmed_at is not null
      and (k.recipient is not null or k.expires>now()) for update of k;
    if privilege_name='Private' then
      entire:=false; chosen:='{}'; records:=false;
    elsif privilege_name='Family member' then
      entire:=false; chosen:=array[profile];
    elsif entire then
      chosen:='{}';
    end if;
    if privilege_name<>'Private' and not entire and (
      cardinality(chosen)=0 or exists(select 1 from unnest(chosen) s(value) where not exists(
        select 1 from public.health_trees t, jsonb_array_elements(t.body->'members') m
        where t.owner=me and m->>'id'=s.value))) then raise exception 'Invalid selection'; end if;
    update public.kin_links k set privilege=privilege_name,whole_tree=entire,selected_ids=chosen,medical=records where k.id=target;
    insert into public.kin_history(owner,actor,invitation,action) values(me,me,target,'Access: '||privilege_name);
  end if;
  return query select c.id,c.email,c.member,c.state,k.sender=me,
    jsonb_build_object('role',k.privilege,'all',k.whole_tree,'ids',case when k.sender=me then k.selected_ids else '{}'::text[] end,'medical',k.medical)
    from public.kin_connections('list') c join public.kin_links k on k.id=c.id;
end $$;

-- Project allowed fields only. Never return an owner snapshot or document keys.
create function public.kin_shared(link uuid, target text default null, expected integer default null,
  display_name text default null, relationship text default null, record_index integer default null,
  category text default null, title text default null, notes text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  k public.kin_links;
  t public.health_trees;
  pos integer;
  item jsonb;
  visible text[];
  result jsonb;
begin
  select l.* into strict k from public.kin_links l join auth.users u on u.id=l.recipient
    where l.id=link and l.recipient=auth.uid() and u.email_confirmed_at is not null and l.privilege<>'Private'
    for share of l;
  select * into strict t from public.health_trees where owner=k.sender;
  select array_agg(m->>'id') into visible from jsonb_array_elements(t.body->'members') m
    where k.whole_tree or m->>'id'=any(k.selected_ids);
  if target is not null then
    -- Match the client schema's UTF-16 length limits even for supplementary characters.
    if exists(select 1 from (values (display_name,45),(relationship,28),(title,70),(notes,240)) v(txt,lim)
      where length(txt)+length(regexp_replace(txt,'[\u0001-\uFFFF]','','g'))>lim)
      then raise exception 'Field too long'; end if;
    if coalesce(display_name,'x') !~ '[^[:space:]]' or coalesce(relationship,'x') !~ '[^[:space:]]'
       or coalesce(title,'x') !~ '[^[:space:]]' then raise exception 'Empty field'; end if;
    if k.privilege='Viewer' or not coalesce(target=any(visible),false) or expected is distinct from t.version
      then raise exception 'Unavailable or stale'; end if;
    select n-1,m into strict pos,item from jsonb_array_elements(t.body->'members') with ordinality a(m,n) where m->>'id'=target;
    if record_index is null then
      if coalesce(length(trim(display_name)),0) not between 1 and 45 then raise exception 'Invalid name'; end if;
      item:=item||jsonb_build_object('name',trim(display_name));
      if relationship is not null then
        if k.privilege<>'Administrator' or target='7' or lower(trim(relationship))='you' or length(trim(relationship)) not between 1 and 28
          then raise exception 'Invalid relationship'; end if;
        item:=item||jsonb_build_object('role',trim(relationship));
      end if;
    else
      if not k.medical or record_index<0 or record_index>jsonb_array_length(item->'entries')
        or coalesce(length(trim(title)),0) not between 1 and 70 or length(coalesce(notes,''))>240
        or category is null or category not in ('Conditions','Medications','Allergies','Procedures','Immunizations')
        or (record_index<jsonb_array_length(item->'entries') and item->'entries'->record_index->>'group'<>category)
        then raise exception 'Invalid record'; end if;
      item:=jsonb_set(item,array['entries',record_index::text],
        coalesce(item->'entries'->record_index,'{}'::jsonb)||jsonb_build_object('group',category,'name',trim(title),'detail',coalesce(notes,'')));
    end if;
    update public.health_trees set body=jsonb_set(body,array['members',pos::text],item),version=version+1
      where owner=k.sender and version=expected returning * into strict t;
    insert into public.kin_history(owner,actor,invitation,action,member_id)
      values(k.sender,auth.uid(),link,case when record_index is null then 'Profile updated' else 'Record saved' end,target);
  end if;
  select jsonb_agg(jsonb_build_object('id',m->>'id','name',m->>'name','role',m->>'role',
    'parents',array(select p from jsonb_array_elements_text(m->'parents') p where p=any(visible)),
    'entries',case when k.medical then array(select jsonb_build_object('group',e->>'group','name',e->>'name','detail',e->>'detail')
      from jsonb_array_elements(m->'entries') e) else '{}'::jsonb[] end))
    into result from jsonb_array_elements(t.body->'members') m where m->>'id'=any(visible);
  return jsonb_build_object('viewerId',case when k.sender_member=any(visible) then k.sender_member end,'version',t.version,'members',coalesce(result,'[]'),'role',k.privilege,'medical',k.medical);
end $$;
revoke all on function public.kin_access(text,text,text,uuid,text,boolean,text[],boolean) from public,anon;
revoke all on function public.kin_shared(uuid,text,integer,text,text,integer,text,text,text) from public,anon;
grant execute on function public.kin_access(text,text,text,uuid,text,boolean,text[],boolean) to authenticated;
grant execute on function public.kin_shared(uuid,text,integer,text,text,integer,text,text,text) to authenticated;
