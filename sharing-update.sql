-- Run once, after sharing-setup.sql.
alter table catches add column local_id text, add column secret text;

-- Everyone can read shared catches, but never the private token.
revoke select, update, delete on catches from anon, authenticated;
grant select (id, created_at, pond, sp, len, device) on catches to anon;

create function remove_catch(p_secret text, p_local text) returns void
language sql security definer set search_path = public as
$$ delete from catches where secret = p_secret and local_id = p_local $$;
grant execute on function remove_catch(text, text) to anon;
