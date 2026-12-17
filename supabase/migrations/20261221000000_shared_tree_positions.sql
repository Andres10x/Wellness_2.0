-- Keep the existing function signature, ownership, execute grants and access checks.
-- Roll back by replacing kin_shared with its definition from 20261220000000.
create or replace function public.kin_shared(link uuid, target text default null, expected integer default null,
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
    -- Build a fresh point for this visible profile only. Never return the
    -- positions map or any extra fields a client stored alongside x and y.
    'position',case when jsonb_typeof(point->'x')='number' and jsonb_typeof(point->'y')='number'
      then jsonb_build_object('x',point->'x','y',point->'y') end,
    'parents',array(select p from jsonb_array_elements_text(m->'parents') p where p=any(visible)),
    'entries',case when k.medical then array(select jsonb_build_object('group',e->>'group','name',e->>'name','detail',e->>'detail')
      from jsonb_array_elements(m->'entries') e) else '{}'::jsonb[] end))
    into result from jsonb_array_elements(t.body->'members') m
    cross join lateral (select t.body->'positions'->(m->>'id') as point) layout
    where m->>'id'=any(visible);
  return jsonb_build_object('viewerId',case when k.sender_member=any(visible) then k.sender_member end,'version',t.version,'members',coalesce(result,'[]'),'role',k.privilege,'medical',k.medical);
end $$;
