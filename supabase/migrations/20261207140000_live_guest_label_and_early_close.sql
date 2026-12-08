-- Modo en vivo: los invitados se distinguen por una etiqueta y el anfitrión
-- puede cerrar una pregunta antes de que termine su tiempo.

-- Se guarda en la sala y en el ranking porque la cuenta del invitado se borra.
alter table public.live_room_players add column is_guest boolean not null default false;
alter table public.live_ranking_entries add column is_guest boolean not null default false;

-- A quien no respondió se le dice "se acabó el tiempo" solo si de verdad se acabó.
alter table public.live_rooms add column question_time_expired boolean not null default false;

CREATE OR REPLACE FUNCTION public.edge_live_join_room(p_code text, p_player_id uuid, p_display_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_room public.live_rooms%rowtype;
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

  -- Un invitado entra si la sala los admite; un estudiante, si comparte al
  -- menos un profesor con el anfitrión.
  if private.is_live_guest(p_player_id) then
    if not v_room.allow_guests then
      raise exception 'guests_not_allowed';
    end if;
    if exists (
      select 1 from public.live_room_players p
      where p.room_id = v_room.id
        and lower(p.display_name) = lower(p_display_name)
    ) then
      raise exception 'name_taken';
    end if;
    -- Cualquiera con el código crea cuentas: el máximo de la sala las limita.
    if (
      select count(*) from public.live_room_players p
      where p.room_id = v_room.id and p.left_at is null
    ) >= v_room.max_students then
      raise exception 'room_full';
    end if;
  elsif not exists (
    select 1
    from public.course_enrollments player_enrollment
    join public.courses player_course on player_course.id = player_enrollment.course_id
    join public.courses host_course
      on host_course.teacher_id = player_course.teacher_id
    join public.course_enrollments host_enrollment
      on host_enrollment.course_id = host_course.id
    where player_enrollment.student_id = p_player_id
      and player_enrollment.status = 'active'
      and host_enrollment.student_id = v_room.host_id
      and host_enrollment.status = 'active'
      and player_course.college_id = v_room.college_id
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
  insert into public.live_room_players (room_id, player_id, display_name, is_guest)
  values (v_room.id, p_player_id, p_display_name, private.is_live_guest(p_player_id));
  return jsonb_build_object('room_id', v_room.id, 'rejoined', false);
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_live_apply_points(p_room_id uuid, p_host_id uuid, p_points jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      ranking_id, position, player_id, display_name, points, correct_count, is_guest
    )
    select
      v_ranking_id,
      (row_number() over (
        order by p.points desc, p.correct_count desc, p.joined_at, p.player_id
      ))::integer,
      p.player_id, p.display_name, p.points, p.correct_count, p.is_guest
    from public.live_room_players p
    where p.room_id = v_room.id;
  else
    update public.live_rooms set status = 'results' where id = v_room.id;
  end if;

  return jsonb_build_object('finished', v_finished, 'ranking_id', v_ranking_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_live_lock_question(p_room_id uuid, p_host_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Solo al cerrarla por primera vez: si el cierre se repite, ya quedó anotado.
  -- El medio segundo absorbe la diferencia de reloj del cierre automático.
  if v_room.status = 'question' then
    update public.live_rooms
    set status = 'closing',
        question_time_expired = coalesce(
          now() >= v_room.question_started_at
            + make_interval(secs => v_room.timer_seconds - 0.5),
          false
        )
    where id = v_room.id;
  end if;
  return v_room.current_position;
end;
$function$;
