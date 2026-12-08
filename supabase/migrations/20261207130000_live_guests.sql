-- Modo en vivo: invitados externos.
--
-- Un invitado es un usuario de Auth sin perfil, marcado con
-- `app_metadata.live_guest`: al no tener perfil, ninguna regla de la app le da
-- acceso a nada; solo la sala lo reconoce como jugador. Se borra al cerrarse su
-- sala o al salir antes de que empiece.

-- Los jugadores ya no son siempre perfiles.
alter table public.live_room_players
  drop constraint live_room_players_player_id_fkey,
  add constraint live_room_players_player_id_fkey
    foreign key (player_id) references auth.users(id) on delete cascade;
alter table public.live_ranking_entries
  drop constraint live_ranking_entries_player_id_fkey,
  add constraint live_ranking_entries_player_id_fkey
    foreign key (player_id) references auth.users(id) on delete set null;

alter table public.live_rooms add column allow_guests boolean not null default true;

create function private.is_live_guest(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = target_user_id and u.raw_app_meta_data ->> 'live_guest' = 'true'
  )
$$;

revoke all on function private.is_live_guest(uuid) from public, anon, authenticated;

create function private.delete_room_guests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.users u
  using public.live_room_players p
  where p.room_id = old.id
    and u.id = p.player_id
    and u.raw_app_meta_data ->> 'live_guest' = 'true';
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger live_rooms_delete_guests_on_close
  after update of status on public.live_rooms
  for each row when (new.status = 'closed' and old.status <> 'closed')
  execute function private.delete_room_guests();
create trigger live_rooms_delete_guests_on_delete
  before delete on public.live_rooms
  for each row execute function private.delete_room_guests();

drop function public.edge_live_create_room(uuid, uuid, integer, integer);

CREATE OR REPLACE FUNCTION public.edge_live_create_room(p_host_id uuid, p_topic_id uuid, p_question_count integer DEFAULT NULL::integer, p_timer_seconds integer DEFAULT NULL::integer, p_allow_guests boolean DEFAULT true)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_host public.profiles%rowtype;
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

  select t.name into v_topic_name
  from public.topics t
  join public.courses c on c.id = t.course_id
  join public.course_enrollments e
    on e.course_id = c.id and e.student_id = p_host_id and e.status = 'active'
  where t.id = p_topic_id
    and t.status = 'active'
    and c.status = 'active'
    and c.college_id = v_host.college_id
    and not exists (
      select 1 from public.student_topic_access a
      where a.topic_id = t.id and a.student_id = p_host_id and a.is_blocked
    );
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
        max_students, lag_warning_students, allow_guests
      )
      values (
        v_code, p_host_id, v_host.college_id, p_topic_id, v_topic_name,
        v_count, p_timer_seconds, v_settings.max_points, v_settings.min_points,
        v_settings.seconds_to_min_points, v_settings.max_students,
        v_settings.lag_warning_students, p_allow_guests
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
$function$;

revoke all on function public.edge_live_create_room(uuid, uuid, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.edge_live_create_room(uuid, uuid, integer, integer, boolean)
  to service_role;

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
  insert into public.live_room_players (room_id, player_id, display_name)
  values (v_room.id, p_player_id, p_display_name);
  return jsonb_build_object('room_id', v_room.id, 'rejoined', false);
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_live_leave_room(p_room_id uuid, p_player_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- Ya empezada, la cuenta de un invitado se conserva hasta cerrar la sala
    -- para que sus puntos sigan en el ranking final.
    delete from auth.users u
    where u.id = p_player_id and private.is_live_guest(p_player_id);
  else
    update public.live_room_players
    set left_at = now()
    where room_id = p_room_id and player_id = p_player_id
      and left_at is null;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_live_purge_old_rooms()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_purged integer;
begin
  delete from public.live_rooms where created_at < now() - interval '7 days';
  get diagnostics v_purged = row_count;
  -- Invitados que quedaron sin sala (por ejemplo, si falló su ingreso).
  delete from auth.users u
  where u.raw_app_meta_data ->> 'live_guest' = 'true'
    and u.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.live_room_players p where p.player_id = u.id
    );
  return v_purged;
end;
$function$;
