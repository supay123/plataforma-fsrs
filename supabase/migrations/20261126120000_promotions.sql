-- Promociones: pruebas públicas por link, creadas por el admin sobre un tema de
-- la institución demo (como el modo gratuito). Quien termina la prueba ve si
-- gana el precio exclusivo según la nota mínima y los intentos del link.
--
-- Los intentos solo se guardan al enviar la última pregunta, enlazados a un
-- token anónimo del dispositivo (no a la IP). Al borrar la promoción se borra
-- todo lo relacionado en cascada. Sin políticas y sin permisos para
-- anon/authenticated: solo service_role (Edge Function `promotions`).

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  question_count integer not null,
  minimum_score integer,
  price_soles numeric(8, 2) not null,
  max_attempts integer not null default 1,
  claim_code text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promotions_question_count_range check (question_count between 1 and 100),
  constraint promotions_minimum_score_range
    check (minimum_score is null or minimum_score between 0 and question_count),
  constraint promotions_price_not_negative check (price_soles >= 0),
  constraint promotions_max_attempts_range check (max_attempts between 1 and 20),
  constraint promotions_claim_code_not_blank
    check (claim_code is null or btrim(claim_code) <> '')
);

comment on table public.promotions is
  'Links de prueba pública con precio exclusivo. minimum_score null = todos los que terminan ganan. claim_code es opcional y va en el mensaje de WhatsApp.';

create index promotions_topic_id_idx on public.promotions (topic_id);
create index promotions_created_at_idx on public.promotions (created_at desc);

create table public.promotion_attempts (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotions(id) on delete cascade,
  device_token uuid not null,
  attempt_number integer not null,
  correct_count integer not null,
  created_at timestamptz not null default now(),
  constraint promotion_attempts_number_positive check (attempt_number > 0),
  constraint promotion_attempts_correct_count_not_negative check (correct_count >= 0),
  constraint promotion_attempts_unique_number
    unique (promotion_id, device_token, attempt_number)
);

comment on table public.promotion_attempts is
  'Intentos terminados de una promoción, por token anónimo de dispositivo. La restricción única evita que dos envíos simultáneos superen el máximo.';

alter table public.promotions enable row level security;
alter table public.promotion_attempts enable row level security;
revoke all on table public.promotions, public.promotion_attempts from public, anon, authenticated;
grant select, insert, update, delete on table public.promotions, public.promotion_attempts to service_role;
