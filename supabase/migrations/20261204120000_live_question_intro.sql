-- Cada pregunta se muestra primero sola durante 5 segundos (los estudiantes ven
-- "Preparado… Vamos") y recién entonces aparecen las alternativas. Para que esos
-- 5 segundos no le quiten tiempo ni puntos a nadie, la pregunta "empieza" 5 s
-- después de abrirse: `question_started_at` queda en el futuro y de ahí cuentan
-- el timer, los puntos y el cierre. El mismo valor (5) está en el frontend
-- (`QUESTION_INTRO_SECONDS`).

create or replace function public.edge_live_start_room(
  p_room_id uuid,
  p_host_id uuid
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.live_rooms%rowtype;
  v_players integer;
begin
  select * into v_room
  from public.live_rooms r
  where r.id = p_room_id and r.host_id = p_host_id
  for update;
  if v_room.id is null then
    raise exception 'room_not_found';
  end if;
  if v_room.status <> 'lobby' then
    raise exception 'invalid_state';
  end if;
  select count(*) into v_players
  from public.live_room_players p
  where p.room_id = v_room.id and p.left_at is null;
  if v_players = 0 then
    raise exception 'no_players';
  end if;
  if v_players > v_room.max_students then
    raise exception 'too_many_students';
  end if;
  update public.live_rooms
  set status = 'question', current_position = 1,
      started_at = now(),
      question_started_at = now() + interval '5 seconds'
  where id = v_room.id;
  return v_players;
end;
$$;

create or replace function public.edge_live_next_question(
  p_room_id uuid,
  p_host_id uuid
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.live_rooms%rowtype;
begin
  select * into v_room
  from public.live_rooms r
  where r.id = p_room_id and r.host_id = p_host_id
  for update;
  if v_room.id is null then
    raise exception 'room_not_found';
  end if;
  if v_room.status <> 'results' then
    raise exception 'invalid_state';
  end if;
  update public.live_rooms
  set status = 'question',
      current_position = v_room.current_position + 1,
      question_started_at = now() + interval '5 seconds'
  where id = v_room.id;
  return v_room.current_position + 1;
end;
$$;

-- Igual que antes, pero no acepta respuestas mientras la pregunta se muestra sola:
-- las alternativas viajan en el aviso de la pregunta y no deben poder usarse antes.
create or replace function public.edge_live_submit_answer(
  p_room_id uuid,
  p_player_id uuid,
  p_position integer,
  p_option text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.live_rooms%rowtype;
  v_correct character(1);
  v_elapsed_ms integer;
  v_inserted integer;
  v_option character(1) := upper(p_option);
begin
  select * into v_room
  from public.live_rooms r where r.id = p_room_id for update;
  if v_room.id is null then
    raise exception 'room_not_found';
  end if;
  if not exists (
    select 1 from public.live_room_players p
    where p.room_id = p_room_id and p.player_id = p_player_id
      and p.left_at is null
  ) then
    raise exception 'not_in_room';
  end if;
  if v_room.status <> 'question' or v_room.current_position <> p_position
    or now() < v_room.question_started_at then
    raise exception 'question_closed';
  end if;

  v_elapsed_ms := greatest(
    0,
    floor(extract(epoch from (now() - v_room.question_started_at)) * 1000)
  )::integer;
  -- 1,5 s de margen para la red del estudiante.
  if v_room.timer_seconds is not null
    and v_elapsed_ms > v_room.timer_seconds * 1000 + 1500 then
    raise exception 'question_closed';
  end if;

  select q.correct_option into v_correct
  from public.live_room_questions q
  where q.room_id = p_room_id and q.position = p_position;

  insert into public.live_room_answers (
    room_id, position, player_id, selected_option, is_correct, elapsed_ms
  )
  values (
    p_room_id, p_position, p_player_id, v_option, v_option = v_correct,
    v_elapsed_ms
  )
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    raise exception 'already_answered';
  end if;

  perform realtime.send(
    public.edge_live_answer_counts(p_room_id, p_position),
    'answer_counts',
    'live-room-host:' || p_room_id::text,
    true
  );
end;
$$;
