-- La nota mínima pasa a ser "preguntas mínimas": siempre tiene valor y 0 significa
-- que cualquiera que termine la prueba gana.
update public.promotions set minimum_score = 0 where minimum_score is null;
alter table public.promotions
  alter column minimum_score set default 0,
  alter column minimum_score set not null;
comment on column public.promotions.minimum_score is
  'Aciertos mínimos para ganar (0 a question_count). 0 = gana quien termine la prueba.';
