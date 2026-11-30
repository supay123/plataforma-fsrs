-- Nombre de la promoción, para reconocerla en la lista del admin. Las existentes
-- toman el nombre de su tema.
alter table public.promotions add column name text;
update public.promotions p set name = coalesce((select t.name from public.topics t where t.id = p.topic_id), 'Promoción');
alter table public.promotions
  alter column name set not null,
  add constraint promotions_name_not_blank check (btrim(name) <> '');
