create table catches (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  pond text not null check (length(pond) < 80),
  sp text not null check (length(sp) < 60),
  len real,
  device text not null
);
alter table catches enable row level security;
create policy "read" on catches for select to anon using (true);
create policy "add" on catches for insert to anon with check (true);
grant select, insert on catches to anon;
