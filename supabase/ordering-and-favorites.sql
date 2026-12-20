-- Run once in the Supabase SQL editor after schema.sql. Safe to rerun.
alter table public.foods add column if not exists is_favorite boolean not null default false;
alter table public.foods add column if not exists sort_order integer;
alter table public.entries add column if not exists sort_order integer;

-- Each reorder is atomic and checks that the submitted list has the current members.
create or replace function public.reorder_foods(p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  expected integer;
  changed integer;
begin
  if auth.uid() is null or p_ids is null then
    raise exception 'Sign in and provide the complete food list.';
  end if;
  select count(*) into expected from public.foods where user_id = auth.uid();
  if cardinality(p_ids) <> expected
    or (select count(distinct id) from unnest(p_ids) as items(id)) <> expected
    or (select count(*) from public.foods where user_id = auth.uid() and id = any(p_ids)) <> expected then
    raise exception 'The food list changed. Reload and try again.';
  end if;
  update public.foods as food set sort_order = item.position::integer
    from unnest(p_ids) with ordinality as item(id, position)
    where food.id = item.id and food.user_id = auth.uid();
  get diagnostics changed = row_count;
  if changed <> expected then raise exception 'The food list changed. Reload and try again.'; end if;
end;
$$;

create or replace function public.reorder_entries(p_date date, p_kind text, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  expected integer;
  changed integer;
begin
  if auth.uid() is null or p_date is null or p_kind is null or p_kind not in ('eaten', 'planned') or p_ids is null then
    raise exception 'Sign in and provide a valid diary list.';
  end if;
  select count(*) into expected from public.entries
    where user_id = auth.uid() and date = p_date and kind = p_kind;
  if cardinality(p_ids) <> expected
    or (select count(distinct id) from unnest(p_ids) as items(id)) <> expected
    or (select count(*) from public.entries where user_id = auth.uid() and date = p_date and kind = p_kind and id = any(p_ids)) <> expected then
    raise exception 'The diary list changed. Reload and try again.';
  end if;
  update public.entries as entry set sort_order = item.position::integer
    from unnest(p_ids) with ordinality as item(id, position)
    where entry.id = item.id and entry.user_id = auth.uid() and entry.date = p_date and entry.kind = p_kind;
  get diagnostics changed = row_count;
  if changed <> expected then raise exception 'The diary list changed. Reload and try again.'; end if;
end;
$$;

revoke all on function public.reorder_foods(uuid[]) from public, anon;
revoke all on function public.reorder_entries(date, text, uuid[]) from public, anon;
grant execute on function public.reorder_foods(uuid[]) to authenticated;
grant execute on function public.reorder_entries(date, text, uuid[]) to authenticated;
