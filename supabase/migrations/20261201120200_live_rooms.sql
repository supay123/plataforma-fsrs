-- Modo en vivo, parte 2: salas, jugadores, respuestas y ranking final.
--
-- Las tablas de la sala son UNLOGGED: se escriben más rápido y son datos que
-- se pueden perder sin consecuencias graves (una caída del servidor cierra las
-- salas abiertas). Se borran 7 días después de crearse; el resultado queda en
-- `live_rankings`, que sí es una tabla normal.
--
-- Los clientes no leen ni escriben estas tablas: todo pasa por la Edge
-- Function `live-room` (service_role), para que la respuesta correcta no llegue
-- al navegador antes de cerrar cada pregunta. Los eventos en vivo salen por
-- Realtime (canales privados) y las políticas de `realtime.messages` de abajo
-- limitan quién los escucha.

create unlogged table public.live_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete cascade,
  topic_id uuid references public.topics(id) on delete set null,
  topic_name text not null,
  question_count integer not null,
  timer_seconds integer,
  max_points integer not null,
  min_points integer not null,
  seconds_to_min_points integer not null,
  max_students integer not null,
  lag_warning_students integer not null,
  status text not null default 'lobby',
  current_position integer not null default 0,
  question_started_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  revealed_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint live_rooms_code_format check (code ~ '^[A-Z0-9]{3}-[A-Z0-9]{4}$'),
  constraint live_rooms_status_valid check (
    status in ('lobby', 'question', 'closing', 'results', 'finished', 'closed')
  ),
  constraint live_rooms_question_count_positive check (question_count >= 1),
  constraint live_rooms_timer_valid check (
    timer_seconds is null or timer_seconds between 5 and 3600
  ),
  constraint live_rooms_position_valid check (
    current_position between 0 and question_count
  )
);

comment on table public.live_rooms is
  'Live mode room (UNLOGGED, purged after 7 days). status: lobby -> question -> closing -> results -> question ... -> finished -> closed. The college settings are copied here when the room is created so later changes do not affect a room in progress.';

-- El código no se repite entre salas activas; una sala activa por anfitrión
-- (una sala terminada cuenta hasta que el anfitrión la cierra).
create unique index live_rooms_active_code_unique
  on public.live_rooms (code)
  where status in ('lobby', 'question', 'closing', 'results');
create unique index live_rooms_host_active_unique
  on public.live_rooms (host_id)
  where status in ('lobby', 'question', 'closing', 'results', 'finished');
create index live_rooms_college_id_idx on public.live_rooms (college_id);
create index live_rooms_topic_id_idx on public.live_rooms (topic_id);
create index live_rooms_created_at_idx on public.live_rooms (created_at);

create unlogged table public.live_room_questions (
  room_id uuid not null references public.live_rooms(id) on delete cascade,
  position integer not null,
  question_id uuid,
  statement text not null,
  option_a text not null,
  option_b text not null,
  option_c text not null,
  option_d text not null,
  correct_option character(1) not null,
  explanation text,
  primary key (room_id, position),
  constraint live_room_questions_position_positive check (position >= 1),
  constraint live_room_questions_correct_option_valid check (
    correct_option in ('A', 'B', 'C', 'D')
  )
);

comment on table public.live_room_questions is
  'Copy of the questions drawn for a room, in the order every player answers them. Copied so editing or deleting the original does not change a room in progress.';

create unlogged table public.live_room_players (
  room_id uuid not null references public.live_rooms(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  display_name text not null,
  points integer not null default 0,
  correct_count integer not null default 0,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (room_id, player_id)
);

comment on table public.live_room_players is
  'Students inside a room. left_at is set when a student leaves after the room started (their points stay in the final ranking); before that the row is deleted.';

create index live_room_players_player_id_idx on public.live_room_players (player_id);

create unlogged table public.live_room_answers (
  room_id uuid not null,
  position integer not null,
  player_id uuid not null,
  selected_option character(1) not null,
  is_correct boolean not null,
  elapsed_ms integer not null,
  points integer not null default 0,
  answered_at timestamptz not null default now(),
  primary key (room_id, position, player_id),
  foreign key (room_id, position)
    references public.live_room_questions (room_id, position) on delete cascade,
  foreign key (room_id, player_id)
    references public.live_room_players (room_id, player_id) on delete cascade,
  constraint live_room_answers_option_valid check (
    selected_option in ('A', 'B', 'C', 'D')
  ),
  constraint live_room_answers_elapsed_non_negative check (elapsed_ms >= 0)
);

comment on table public.live_room_answers is
  'One answer per player and question. Points are 0 until the host closes the question; the server computes them from elapsed_ms (measured with the server clock).';

-- Resultado final de cada sala terminada. Persistente: se borra solo con el
-- anfitrión (o su colegio).
create table public.live_rankings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete cascade,
  room_code text not null,
  topic_name text not null,
  question_count integer not null,
  timer_seconds integer,
  player_count integer not null,
  created_at timestamptz not null default now()
);

comment on table public.live_rankings is
  'Final result of a finished live room. Only the Edge Function reads it; the host sees their own and the admin deletes them by deleting the host.';

create index live_rankings_host_id_idx on public.live_rankings (host_id, created_at desc);
create index live_rankings_college_id_idx on public.live_rankings (college_id);

create table public.live_ranking_entries (
  ranking_id uuid not null references public.live_rankings(id) on delete cascade,
  position integer not null,
  player_id uuid references public.profiles(id) on delete set null,
  display_name text not null,
  points integer not null,
  correct_count integer not null,
  primary key (ranking_id, position)
);

comment on table public.live_ranking_entries is
  'Every student of a finished room with their points, ordered by position. player_id is set null if the student is deleted; the name and points stay.';

create index live_ranking_entries_player_id_idx on public.live_ranking_entries (player_id);

alter table public.live_rooms enable row level security;
alter table public.live_room_questions enable row level security;
alter table public.live_room_players enable row level security;
alter table public.live_room_answers enable row level security;
alter table public.live_rankings enable row level security;
alter table public.live_ranking_entries enable row level security;

revoke all on public.live_rooms, public.live_room_questions,
  public.live_room_players, public.live_room_answers,
  public.live_rankings, public.live_ranking_entries
  from anon, authenticated;

-- Realtime: canal `live-room:<sala>` para todos los miembros (anfitrión y
-- estudiantes dentro) y `live-room-host:<sala>` solo para el anfitrión. Los
-- clientes solo escuchan y marcan presencia; no publican mensajes propios.
create function private.can_use_live_topic(p_topic text, p_publishing boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room_id uuid;
  v_host_only boolean;
begin
  if p_topic like 'live-room:%' then
    v_host_only := false;
  elsif p_topic like 'live-room-host:%' then
    v_host_only := true;
  else
    return false;
  end if;
  -- Un topic mal formado no debe romper la consulta de Realtime.
  begin
    v_room_id := split_part(p_topic, ':', 2)::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  if p_publishing and v_host_only then
    return false;
  end if;
  return exists (
    select 1 from public.live_rooms r
    where r.id = v_room_id
      and (
        r.host_id = (select auth.uid())
        or (
          not v_host_only
          and exists (
            select 1 from public.live_room_players p
            where p.room_id = r.id and p.player_id = (select auth.uid())
          )
        )
      )
  );
end;
$$;

revoke all on function private.can_use_live_topic(text, boolean)
  from public, anon;
grant execute on function private.can_use_live_topic(text, boolean)
  to authenticated;

create policy live_room_receive on realtime.messages
  for select to authenticated
  using (
    extension in ('broadcast', 'presence')
    and private.can_use_live_topic((select realtime.topic()), false)
  );

create policy live_room_presence_track on realtime.messages
  for insert to authenticated
  with check (
    extension = 'presence'
    and private.can_use_live_topic((select realtime.topic()), true)
  );

-- Todas las funciones siguientes: SECURITY DEFINER, solo service_role.

create function public.edge_live_broadcast(
  p_topic text,
  p_event text,
  p_payload jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, true);
end;
$$;

-- Crea la sala: valida, copia la configuración del colegio y sortea las
-- preguntas del tema. Devuelve el id de la sala.
create function public.edge_live_create_room(
  p_host_id uuid,
  p_topic_id uuid,
  p_question_count integer default null,
  p_timer_seconds integer default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_host public.profiles%rowtype;
  v_teacher_id uuid;
  v_settings public.college_live_settings%rowtype;
  v_topic_name text;
  v_available integer;
  v_count integer;
  v_room_id uuid;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_constraint text;
  v_attempt integer;
  v_char integer;
begin
  select * into v_host from public.profiles where id = p_host_id;
  if v_host.id is null or v_host.role <> 'host'::public.app_user_role then
    raise exception 'forbidden';
  end if;

  select * into v_settings
  from public.college_live_settings where college_id = v_host.college_id;
  if v_settings.college_id is null or not v_settings.enabled then
    raise exception 'live_disabled';
  end if;

  select h.teacher_id into v_teacher_id
  from public.live_hosts h where h.host_id = p_host_id;
  if v_teacher_id is null then
    raise exception 'host_without_group';
  end if;

  select t.name into v_topic_name
  from public.topics t
  join public.courses c on c.id = t.course_id
  where t.id = p_topic_id
    and t.status = 'active'
    and c.status = 'active'
    and c.teacher_id = v_teacher_id
    and c.college_id = v_host.college_id;
  if v_topic_name is null then
    raise exception 'topic_not_available';
  end if;

  select count(*) into v_available
  from public.questions q
  where q.topic_id = p_topic_id and q.status = 'active';
  if v_available = 0 then
    raise exception 'not_enough_questions';
  end if;
  v_count := coalesce(p_question_count, least(10, v_available));
  if v_count < 1 then
    raise exception 'invalid_question_count';
  end if;
  if v_count > v_available then
    raise exception 'not_enough_questions';
  end if;

  update public.live_rooms
  set status = 'closed', closed_at = now()
  where host_id = p_host_id and status = 'finished';
  if exists (
    select 1 from public.live_rooms
    where host_id = p_host_id
      and status in ('lobby', 'question', 'closing', 'results')
  ) then
    raise exception 'host_has_active_room';
  end if;

  for v_attempt in 1..30 loop
    v_code := '';
    for v_char in 1..7 loop
      v_code := v_code || substr(
        v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1
      );
    end loop;
    v_code := substr(v_code, 1, 3) || '-' || substr(v_code, 4);
    begin
      insert into public.live_rooms (
        code, host_id, college_id, topic_id, topic_name, question_count,
        timer_seconds, max_points, min_points, seconds_to_min_points,
        max_students, lag_warning_students
      )
      values (
        v_code, p_host_id, v_host.college_id, p_topic_id, v_topic_name,
        v_count, p_timer_seconds, v_settings.max_points, v_settings.min_points,
        v_settings.seconds_to_min_points, v_settings.max_students,
        v_settings.lag_warning_students
      )
      returning id into v_room_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'live_rooms_host_active_unique' then
        raise exception 'host_has_active_room';
      end if;
      v_room_id := null;
    end;
  end loop;
  if v_room_id is null then
    raise exception 'code_generation_failed';
  end if;

  insert into public.live_room_questions (
    room_id, position, question_id, statement, option_a, option_b, option_c,
    option_d, correct_option, explanation
  )
  select
    v_room_id, (row_number() over (order by random()))::integer, s.id,
    s.statement, s.option_a, s.option_b, s.option_c, s.option_d,
    s.correct_option, s.explanation
  from (
    select q.*
    from public.questions q
    where q.topic_id = p_topic_id and q.status = 'active'
    order by random()
    limit v_count
  ) s;

  return v_room_id;
end;
$$;

-- Un estudiante entra con el código. Devuelve { room_id, rejoined }.
create function public.edge_live_join_room(
  p_code text,
  p_player_id uuid,
  p_display_name text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.live_rooms%rowtype;
  v_teacher_id uuid;
  v_player public.live_room_players%rowtype;
begin
  select * into v_room
  from public.live_rooms r
  where r.code = upper(btrim(p_code))
    and r.status in ('lobby', 'question', 'closing', 'results')
  for update;
  if v_room.id is null then
    raise exception 'room_not_found';
  end if;

  select h.teacher_id into v_teacher_id
  from public.live_hosts h where h.host_id = v_room.host_id;
  if v_teacher_id is null or not exists (
    select 1
    from public.course_enrollments e
    join public.courses c on c.id = e.course_id
    where e.student_id = p_player_id
      and e.status = 'active'
      and c.teacher_id = v_teacher_id
      and c.college_id = v_room.college_id
  ) then
    raise exception 'not_in_group';
  end if;

  if exists (
    select 1
    from public.live_room_players p
    join public.live_rooms r on r.id = p.room_id
    where p.player_id = p_player_id
      and p.left_at is null
      and r.id <> v_room.id
      and r.status in ('lobby', 'question', 'closing', 'results', 'finished')
  ) then
    raise exception 'already_in_other_room';
  end if;

  select * into v_player
  from public.live_room_players p
  where p.room_id = v_room.id and p.player_id = p_player_id;

  if v_player.player_id is not null then
    if v_player.left_at is null then
      return jsonb_build_object('room_id', v_room.id, 'rejoined', true);
    end if;
    if v_room.status <> 'lobby' then
      raise exception 'room_started';
    end if;
    update public.live_room_players
    set left_at = null
    where room_id = v_room.id and player_id = p_player_id;
    return jsonb_build_object('room_id', v_room.id, 'rejoined', true);
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'room_started';
  end if;
  insert into public.live_room_players (room_id, player_id, display_name)
  values (v_room.id, p_player_id, p_display_name);
  return jsonb_build_object('room_id', v_room.id, 'rejoined', false);
end;
$$;

create function public.edge_live_leave_room(
  p_room_id uuid,
  p_player_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  select r.status into v_status
  from public.live_rooms r where r.id = p_room_id for update;
  if v_status is null then
    return;
  end if;
  if v_status = 'lobby' then
    delete from public.live_room_players
    where room_id = p_room_id and player_id = p_player_id;
  else
    update public.live_room_players
    set left_at = now()
    where room_id = p_room_id and player_id = p_player_id
      and left_at is null;
  end if;
end;
$$;

-- Empieza el cuestionario. Devuelve cuántos estudiantes hay dentro.
create function public.edge_live_start_room(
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
      started_at = now(), question_started_at = now()
  where id = v_room.id;
  return v_players;
end;
$$;

-- Registra la respuesta de un estudiante y avisa al anfitrión del conteo
-- actualizado por alternativa. El tiempo se mide con el reloj del servidor.
--
-- El bloqueo es exclusivo (`for update`) y el aviso sale dentro de la misma
-- transacción a propósito: así las respuestas de una sala se cuentan una tras
-- otra y los avisos salen en el mismo orden que el conteo. Con un bloqueo
-- compartido, dos respuestas simultáneas contaban sin ver a la otra (números
-- repetidos y saltados), y avisando desde fuera de la transacción los avisos
-- podían cruzarse. Las salas distintas no se bloquean entre sí.
create function public.edge_live_submit_answer(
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
  if v_room.status <> 'question' or v_room.current_position <> p_position then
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

-- Conteo de respuestas de una pregunta: por alternativa y cuántos respondieron.
create function public.edge_live_answer_counts(
  p_room_id uuid,
  p_position integer
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'position', p_position,
    'answered', count(a.player_id),
    'total_players', (
      select count(*) from public.live_room_players p
      where p.room_id = p_room_id and p.left_at is null
    ),
    'counts', jsonb_build_object(
      'A', count(*) filter (where a.selected_option = 'A'),
      'B', count(*) filter (where a.selected_option = 'B'),
      'C', count(*) filter (where a.selected_option = 'C'),
      'D', count(*) filter (where a.selected_option = 'D')
    )
  )
  from public.live_room_answers a
  where a.room_id = p_room_id and a.position = p_position;
$$;

-- Primer paso para cerrar la pregunta: deja de aceptar respuestas. Con timer,
-- solo se puede cerrar cuando se acabó. Se puede repetir si el segundo paso
-- falló. Devuelve la posición de la pregunta.
create function public.edge_live_lock_question(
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
  if v_room.status not in ('question', 'closing') then
    raise exception 'invalid_state';
  end if;
  if v_room.status = 'question' and v_room.timer_seconds is not null
    and now() < v_room.question_started_at
      + make_interval(secs => v_room.timer_seconds - 0.5) then
    raise exception 'timer_running';
  end if;
  update public.live_rooms set status = 'closing' where id = v_room.id;
  return v_room.current_position;
end;
$$;

-- Segundo paso: guarda los puntos de la pregunta ([{player_id, points}]), los
-- suma al total de cada estudiante y pasa a resultados o, si era la última
-- pregunta, termina la sala y guarda el ranking final.
-- Devuelve { finished, ranking_id }.
create function public.edge_live_apply_points(
  p_room_id uuid,
  p_host_id uuid,
  p_points jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.live_rooms%rowtype;
  v_ranking_id uuid;
  v_finished boolean;
begin
  select * into v_room
  from public.live_rooms r
  where r.id = p_room_id and r.host_id = p_host_id
  for update;
  if v_room.id is null then
    raise exception 'room_not_found';
  end if;
  if v_room.status <> 'closing' then
    raise exception 'invalid_state';
  end if;

  update public.live_room_answers a
  set points = x.points
  from jsonb_to_recordset(p_points) as x(player_id uuid, points integer)
  where a.room_id = v_room.id
    and a.position = v_room.current_position
    and a.player_id = x.player_id;

  update public.live_room_players p
  set points = p.points + a.points,
      correct_count = p.correct_count + case when a.is_correct then 1 else 0 end
  from public.live_room_answers a
  where a.room_id = v_room.id
    and a.position = v_room.current_position
    and p.room_id = a.room_id
    and p.player_id = a.player_id;

  v_finished := v_room.current_position >= v_room.question_count;
  if v_finished then
    update public.live_rooms
    set status = 'finished', finished_at = now()
    where id = v_room.id;

    insert into public.live_rankings (
      host_id, college_id, room_code, topic_name, question_count,
      timer_seconds, player_count
    )
    values (
      v_room.host_id, v_room.college_id, v_room.code, v_room.topic_name,
      v_room.question_count, v_room.timer_seconds,
      (select count(*) from public.live_room_players where room_id = v_room.id)
    )
    returning id into v_ranking_id;

    insert into public.live_ranking_entries (
      ranking_id, position, player_id, display_name, points, correct_count
    )
    select
      v_ranking_id,
      (row_number() over (
        order by p.points desc, p.correct_count desc, p.joined_at, p.player_id
      ))::integer,
      p.player_id, p.display_name, p.points, p.correct_count
    from public.live_room_players p
    where p.room_id = v_room.id;
  else
    update public.live_rooms set status = 'results' where id = v_room.id;
  end if;

  return jsonb_build_object('finished', v_finished, 'ranking_id', v_ranking_id);
end;
$$;

create function public.edge_live_next_question(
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
      question_started_at = now()
  where id = v_room.id;
  return v_room.current_position + 1;
end;
$$;

-- El anfitrión terminó la animación del podio: los estudiantes ya pueden ver
-- su puesto final. Se puede repetir sin efecto.
create function public.edge_live_reveal_final(
  p_room_id uuid,
  p_host_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  select r.status into v_status
  from public.live_rooms r
  where r.id = p_room_id and r.host_id = p_host_id
  for update;
  if v_status is null then
    raise exception 'room_not_found';
  end if;
  if v_status <> 'finished' then
    raise exception 'invalid_state';
  end if;
  update public.live_rooms
  set revealed_at = coalesce(revealed_at, now())
  where id = p_room_id;
end;
$$;

-- Cierra la sala (el anfitrión cierra la ventana o abandona). Se puede repetir.
create function public.edge_live_close_room(
  p_room_id uuid,
  p_host_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.live_rooms
  set status = 'closed', closed_at = coalesce(closed_at, now())
  where id = p_room_id and host_id = p_host_id and status <> 'closed';
  if not found and not exists (
    select 1 from public.live_rooms
    where id = p_room_id and host_id = p_host_id
  ) then
    raise exception 'room_not_found';
  end if;
end;
$$;

create function public.edge_live_purge_old_rooms()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_purged integer;
begin
  delete from public.live_rooms where created_at < now() - interval '7 days';
  get diagnostics v_purged = row_count;
  return v_purged;
end;
$$;

revoke all on function
  public.edge_live_broadcast(text, text, jsonb),
  public.edge_live_create_room(uuid, uuid, integer, integer),
  public.edge_live_join_room(text, uuid, text),
  public.edge_live_leave_room(uuid, uuid),
  public.edge_live_start_room(uuid, uuid),
  public.edge_live_submit_answer(uuid, uuid, integer, text),
  public.edge_live_answer_counts(uuid, integer),
  public.edge_live_lock_question(uuid, uuid),
  public.edge_live_apply_points(uuid, uuid, jsonb),
  public.edge_live_next_question(uuid, uuid),
  public.edge_live_reveal_final(uuid, uuid),
  public.edge_live_close_room(uuid, uuid),
  public.edge_live_purge_old_rooms()
  from public, anon, authenticated;
grant execute on function
  public.edge_live_broadcast(text, text, jsonb),
  public.edge_live_create_room(uuid, uuid, integer, integer),
  public.edge_live_join_room(text, uuid, text),
  public.edge_live_leave_room(uuid, uuid),
  public.edge_live_start_room(uuid, uuid),
  public.edge_live_submit_answer(uuid, uuid, integer, text),
  public.edge_live_answer_counts(uuid, integer),
  public.edge_live_lock_question(uuid, uuid),
  public.edge_live_apply_points(uuid, uuid, jsonb),
  public.edge_live_next_question(uuid, uuid),
  public.edge_live_reveal_final(uuid, uuid),
  public.edge_live_close_room(uuid, uuid),
  public.edge_live_purge_old_rooms()
  to service_role;

select cron.schedule(
  'purge-old-live-rooms',
  '17 3 * * *',
  $$select public.edge_live_purge_old_rooms()$$
);
