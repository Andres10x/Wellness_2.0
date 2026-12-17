-- Keep rate limits across cancellations without storing another copy of the address.
create table public.kin_mail_attempts (
  link_id uuid primary key,
  sender uuid not null references auth.users(id) on delete cascade,
  destination_hash text not null,
  started_at timestamptz not null default now()
);
alter table public.kin_mail_attempts enable row level security;
revoke all on public.kin_mail_attempts from public, anon, authenticated;
create index kin_mail_sender on public.kin_mail_attempts(sender, started_at);

-- The caller can only reserve delivery to an existing, verified account's
-- own pending invitation. The client never supplies the delivery address.
create function public.reserve_kin_email(invitation uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  destination_email text;
  fingerprint text;
begin
  perform 1 from auth.users where id=me and email_confirmed_at is not null;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,0));
  select destination into destination_email from public.kin_links
    where id=invitation and sender=me and recipient is null and expires>now();
  if not found then return null; end if;
  -- SMTP cannot guarantee idempotency after a timeout. Reserve only once.
  if exists(select 1 from public.kin_mail_attempts where link_id=invitation) then return null; end if;
  delete from public.kin_mail_attempts where sender=me and started_at < now()-interval '8 days';
  fingerprint := encode(sha256(convert_to(me::text || destination_email,'UTF8')),'hex');
  if (select count(*) from public.kin_mail_attempts where sender=me and started_at>now()-interval '1 day')>=10
    or exists(select 1 from public.kin_mail_attempts where sender=me and destination_hash=fingerprint and started_at>now()-interval '1 day')
    then return null; end if;
  insert into public.kin_mail_attempts(link_id,sender,destination_hash) values(invitation,me,fingerprint);
  return destination_email;
end $$;
revoke all on function public.reserve_kin_email(uuid) from public, anon;
grant execute on function public.reserve_kin_email(uuid) to authenticated;
