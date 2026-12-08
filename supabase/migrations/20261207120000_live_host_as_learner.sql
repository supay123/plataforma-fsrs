-- Modo en vivo: el anfitrión pasa a ser una variante del estudiante.
--
-- Se matricula en cursos como él (puede tener varios profesores), vence igual y
-- el admin lo gestiona en las mismas pantallas. El profesor no lo ve. El grupo
-- deja de guardarse aparte en `live_hosts`.

alter table public.profiles drop constraint profiles_student_dates_required;
alter table public.profiles add constraint profiles_student_dates_required check (
  role not in ('student', 'host')
  or (access_valid_from is not null and access_valid_until is not null)
);

-- Quién estudia: lee los cursos en los que está matriculado.
create function private.is_learner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select p.role in ('student', 'host') and p.is_active
      from public.profiles p
      where p.id = (select auth.uid())
    ),
    false
  )
$$;

revoke all on function private.is_learner() from public, anon;
grant execute on function private.is_learner() to authenticated, service_role;

create function private.is_student_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target_profile_id and p.role = 'student'
  )
$$;

revoke all on function private.is_student_profile(uuid) from public, anon;
grant execute on function private.is_student_profile(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION private.has_valid_student_access()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (
      select
        private.is_learner()
        and p.access_valid_from is not null
        and p.access_valid_until is not null
        and (now() at time zone 'America/Lima')::date
          between p.access_valid_from and p.access_valid_until
      from public.profiles p
      where p.id = (select auth.uid())
    ),
    false
  );
$function$;

CREATE OR REPLACE FUNCTION private.student_is_enrolled(target_course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    exists(
      select 1 from public.course_enrollments ce
      where ce.course_id = target_course_id
      and ce.student_id = (select auth.uid())
      and ce.status = 'active'::public.enrollment_status and private.is_learner()
    ),
    false
  )
$function$;

-- El profesor solo ve y gestiona estudiantes: los anfitriones le son invisibles.

CREATE OR REPLACE FUNCTION private.teacher_can_view_student(target_student_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    exists (
      select 1
      from public.course_enrollments ce
      join public.courses c
        on c.id = ce.course_id
      where ce.student_id = target_student_id
        and ce.status = 'active'::public.enrollment_status
        and c.teacher_id = (select auth.uid())
        and private.is_teacher()
        and private.is_student_profile(target_student_id)
    ),
    false
  );
$function$;

CREATE OR REPLACE FUNCTION private.teacher_can_manage_topic_access(target_topic_id uuid, target_student_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    exists(
      select 1 
      from public.topics t
      join public.courses c on t.course_id = c.id
      join public.course_enrollments ce on ce.course_id = c.id
      and ce.student_id = target_student_id
      and ce.status = 'active'::public.enrollment_status
      where t.id = target_topic_id and c.teacher_id = (select auth.uid())
      and private.is_teacher()
      and private.is_student_profile(target_student_id)
    ), false
  )
$function$;

alter policy course_enrollments_select on public.course_enrollments using (
  (select private.is_admin())
  or student_id = (select auth.uid())
  or (private.teacher_owns_course(course_id) and private.is_student_profile(student_id))
);

alter policy course_enrollments_update on public.course_enrollments using (
  (select private.is_admin())
  or (private.teacher_owns_course(course_id) and private.is_student_profile(student_id))
);

CREATE OR REPLACE FUNCTION public.validate_course_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  course_college uuid;
  student_role public.app_user_role;
  student_college uuid;
begin
  select college_id into course_college
  from public.courses
  where id = new.course_id;

  select role, college_id into student_role, student_college
  from public.profiles
  where id = new.student_id;

  if student_role is null or student_role not in ('student', 'host') then
    raise exception 'student_id must reference a student profile';
  end if;

  if student_college is distinct from course_college then
    raise exception 'student and course must belong to the same college';
  end if;

  if new.status = 'inactive' and new.ended_at is null then
    new.ended_at = now();
  elsif new.status = 'active' then
    new.ended_at = null;
  end if;

  return new;
end;
$function$;

-- Al crear un curso se matricula a todo el grupo. Corre con permisos propios
-- porque el profesor que lo crea no ve las matrículas de los anfitriones.

CREATE OR REPLACE FUNCTION public.sync_new_course_enrollments()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.teacher_id::text, 0));

  insert into public.course_enrollments (
    course_id,
    student_id,
    status,
    enrolled_by,
    ended_at
  )
  select
    new.id,
    assigned.student_id,
    'active'::public.enrollment_status,
    coalesce(new.created_by, (select auth.uid())),
    null
  from (
    select distinct ce.student_id
    from public.course_enrollments ce
    join public.courses existing_course on existing_course.id = ce.course_id
    where existing_course.teacher_id = new.teacher_id
      and existing_course.id <> new.id
  ) assigned
  on conflict (course_id, student_id) do nothing;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_sync_teacher_students(p_teacher_id uuid, p_student_ids uuid[] DEFAULT '{}'::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  target_college_id uuid;
  normalized_student_ids uuid[];
begin
  if not (select private.is_admin()) then
    raise exception 'Only administrators can synchronize teacher assignments'
      using errcode = '42501';
  end if;

  select p.college_id
    into target_college_id
  from public.profiles p
  where p.id = p_teacher_id
    and p.role = 'teacher'::public.app_user_role;

  if target_college_id is null then
    raise exception 'The selected teacher does not exist or has no college';
  end if;

  if not exists (
    select 1
    from public.courses c
    where c.teacher_id = p_teacher_id
      and c.status <> 'archived'::public.course_status
  ) then
    raise exception 'The selected teacher must have at least one course before assigning students';
  end if;

  select coalesce(array_agg(distinct requested.student_id), '{}'::uuid[])
    into normalized_student_ids
  from unnest(coalesce(p_student_ids, '{}'::uuid[])) as requested(student_id)
  where requested.student_id is not null;

  if exists (
    select 1
    from unnest(normalized_student_ids) as requested(student_id)
    left join public.profiles student on student.id = requested.student_id
    where student.id is null
       or student.role not in ('student', 'host')
       or student.college_id is distinct from target_college_id
  ) then
    raise exception 'Every selected profile must be a student from the teacher college';
  end if;

  -- Serialize assignment changes with course creation for the same teacher so
  -- neither operation can miss enrollments created by the other transaction.
  perform pg_advisory_xact_lock(hashtextextended(p_teacher_id::text, 0));

  delete from public.course_enrollments ce
  using public.courses c
  where ce.course_id = c.id
    and c.teacher_id = p_teacher_id
    and not (ce.student_id = any(normalized_student_ids));

  insert into public.course_enrollments (
    course_id,
    student_id,
    status,
    enrolled_by,
    ended_at
  )
  select
    c.id,
    requested.student_id,
    'active'::public.enrollment_status,
    (select auth.uid()),
    null
  from public.courses c
  cross join unnest(normalized_student_ids) as requested(student_id)
  where c.teacher_id = p_teacher_id
    and c.status <> 'archived'::public.course_status
  on conflict (course_id, student_id) do nothing;
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_change_student_group(p_student_id uuid, p_teacher_id uuid, p_actor_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  teacher_college_id uuid;
begin
  perform 1
  from public.profiles p
  where p.id = p_student_id
    and p.role in ('student', 'host')
  for update;
  if not found then
    raise exception 'user_not_found';
  end if;

  select p.college_id into teacher_college_id
  from public.edge_registration_teachers() t
  join public.profiles p on p.id = t.teacher_id
  where t.teacher_id = p_teacher_id;
  if teacher_college_id is null then
    raise exception 'invalid_teacher';
  end if;

  -- Se serializa con la creación de cursos del mismo profesor, como en la
  -- activación del autoservicio, para no perder un curso creado a la vez.
  perform pg_advisory_xact_lock(hashtextextended(p_teacher_id::text, 0));

  with left_courses as (
    update public.course_enrollments e
    set status = 'inactive'::public.enrollment_status, ended_at = now()
    from public.courses c
    where c.id = e.course_id
      and e.student_id = p_student_id
      and e.status = 'active'::public.enrollment_status
      and c.teacher_id <> p_teacher_id
    returning e.course_id
  )
  insert into public.student_progress_purges (student_id, course_id, purge_after)
  select p_student_id, l.course_id, now() + interval '7 days'
  from left_courses l
  on conflict (student_id, course_id)
    do update set purge_after = excluded.purge_after;

  with joined_courses as (
    insert into public.course_enrollments (
      course_id, student_id, status, enrolled_by, ended_at
    )
    select c.id, p_student_id, 'active'::public.enrollment_status, p_actor_id, null
    from public.courses c
    where c.teacher_id = p_teacher_id
      and c.college_id = teacher_college_id
      and c.status <> 'archived'::public.course_status
    on conflict (course_id, student_id) do update
      set status = 'active'::public.enrollment_status, ended_at = null
    returning course_id
  )
  -- Volver a un curso antes de los 7 días conserva su progreso.
  delete from public.student_progress_purges s
  using joined_courses j
  where s.student_id = p_student_id and s.course_id = j.course_id;

  update public.profiles
  set college_id = teacher_college_id
  where id = p_student_id;

  return teacher_college_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_apply_renewal_payment(p_payment_id uuid, p_months integer)
 RETURNS TABLE(period_start date, period_end date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  payment public.plan_payments%rowtype;
  student public.profiles%rowtype;
  paid_day date;
  new_start date;
  new_end date;
begin
  if p_months is null or p_months < 1 then
    raise exception 'invalid_months';
  end if;

  select * into payment
  from public.plan_payments p
  where p.id = p_payment_id
  for update;

  if payment.id is null then
    raise exception 'payment_not_found';
  end if;
  if payment.status <> 'succeeded' then
    raise exception 'payment_not_succeeded';
  end if;
  if payment.applied_at is not null then
    raise exception 'payment_already_applied';
  end if;

  select * into student
  from public.profiles s
  where s.id = payment.profile_id and s.role in ('student', 'host')
  for update;

  if student.id is null then
    raise exception 'student_not_found';
  end if;

  paid_day := (payment.paid_at at time zone 'America/Lima')::date;
  new_start := greatest(coalesce(student.access_valid_until + 1, paid_day), paid_day);
  new_end := (new_start + make_interval(months => p_months))::date - 1;

  update public.profiles s
  set access_valid_from = case
      when s.access_valid_from is null or s.access_valid_until < paid_day then new_start
      else s.access_valid_from
    end,
    access_valid_until = new_end
  where s.id = student.id;

  update public.plan_payments p
  set applied_at = now(),
    period_start = new_start,
    period_end = new_end
  where p.id = payment.id;

  return query select new_start, new_end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.edge_accept_student_invitation(p_invitation_id uuid, p_user_id uuid, p_user_code text, p_given_names text, p_family_names text, p_email text, p_phone text, p_identity_document_type identity_document_type, p_identity_document_number text, p_teacher_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  invitation public.student_invitations%rowtype;
  effective_teacher_id uuid;
  teacher_college_id uuid;
begin
  select * into invitation
  from public.student_invitations i
  where i.id = p_invitation_id
  for update;

  if invitation.id is null then
    raise exception 'invalid_invitation';
  end if;
  if p_email is null
    or lower(btrim(p_email)) <> lower(btrim(invitation.email)) then
    raise exception 'invalid_invitation';
  end if;

  if invitation.teacher_id is not null then
    effective_teacher_id := invitation.teacher_id;
    select p.college_id into teacher_college_id
    from public.profiles p
    where p.id = effective_teacher_id
      and p.role = 'teacher'::public.app_user_role;
    if teacher_college_id is null then
      raise exception 'invalid_teacher';
    end if;
  else
    if p_teacher_id is null then
      raise exception 'teacher_required';
    end if;
    effective_teacher_id := p_teacher_id;
    select p.college_id into teacher_college_id
    from public.edge_registration_teachers() t
    join public.profiles p on p.id = t.teacher_id
    where t.teacher_id = p_teacher_id;
    if teacher_college_id is null then
      raise exception 'invalid_teacher';
    end if;
    if invitation.college_id is not null
      and teacher_college_id <> invitation.college_id then
      raise exception 'invalid_teacher';
    end if;
  end if;

  delete from public.student_invitations i where i.id = invitation.id;

  insert into public.profiles (
    id, college_id, role, user_code, full_name, given_names, family_names,
    email, phone, identity_document_type, identity_document_number,
    is_active, access_valid_from, access_valid_until, created_by
  )
  values (
    p_user_id, teacher_college_id,
    case when invitation.is_host
      then 'host'::public.app_user_role
      else 'student'::public.app_user_role end,
    btrim(p_user_code),
    btrim(p_given_names) || ' ' || btrim(p_family_names),
    btrim(p_given_names), btrim(p_family_names), invitation.email,
    btrim(p_phone), p_identity_document_type, btrim(p_identity_document_number),
    true, invitation.access_valid_from, invitation.access_valid_until,
    invitation.invited_by
  );

  if effective_teacher_id is not null then
    perform pg_advisory_xact_lock(
      hashtextextended(effective_teacher_id::text, 0)
    );

    insert into public.course_enrollments (
      course_id, student_id, status, enrolled_by, ended_at
    )
    select c.id, p_user_id, 'active'::public.enrollment_status, null, null
    from public.courses c
    where c.teacher_id = effective_teacher_id
      and c.college_id = teacher_college_id
      and c.status <> 'archived'::public.course_status
    on conflict (course_id, student_id) do nothing;
  end if;

  insert into public.audit_logs (
    actor_user_id, college_id, action, entity_type, entity_id, metadata
  )
  values (
    p_user_id, teacher_college_id, 'invitation.accepted', 'profile', p_user_id,
    '{}'::jsonb
  );

  return p_user_id;
end;
$function$;

-- Los anfitriones que ya existen pasan a estar matriculados en su grupo.
insert into public.course_enrollments (course_id, student_id, status)
select c.id, h.host_id, 'active'
from public.live_hosts h
join public.profiles p on p.id = h.host_id and p.role = 'host'
join public.courses c
  on c.teacher_id = h.teacher_id and c.college_id = p.college_id
where c.status <> 'archived'
on conflict (course_id, student_id) do nothing;

CREATE OR REPLACE FUNCTION public.edge_live_create_room(p_host_id uuid, p_topic_id uuid, p_question_count integer DEFAULT NULL::integer, p_timer_seconds integer DEFAULT NULL::integer)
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
$function$;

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

  -- Entra quien comparte al menos un profesor con el anfitrión.
  if not exists (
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

drop table public.live_hosts;

-- Cambia entre estudiante y anfitrión. Los datos propios del rol que deja se
-- borran en la misma transacción; la cuenta, sus grupos y sus fechas quedan.
create function public.edge_change_learner_role(
  p_user_id uuid,
  p_role public.app_user_role
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_current_role public.app_user_role;
begin
  select p.role into v_current_role
  from public.profiles p
  where p.id = p_user_id and p.role in ('student', 'host')
  for update;
  if v_current_role is null then
    raise exception 'user_not_found';
  end if;
  if p_role not in ('student', 'host') or p_role = v_current_role then
    raise exception 'invalid_role';
  end if;

  if v_current_role = 'student' then
    delete from public.assessment_sessions where student_id = p_user_id;
    delete from public.student_question_cards where student_id = p_user_id;
    delete from public.student_levels where student_id = p_user_id;
    delete from public.student_medals where student_id = p_user_id;
    delete from public.student_topic_stars where student_id = p_user_id;
    delete from public.student_activity_days where student_id = p_user_id;
    delete from public.route_lesson_attempts where student_id = p_user_id;
    delete from public.route_question_xp_awards where student_id = p_user_id;
    delete from public.student_progress_purges where student_id = p_user_id;
    delete from public.cache_ranking where user_id = p_user_id;
    delete from public.live_room_players where player_id = p_user_id;
  else
    delete from public.live_rooms where host_id = p_user_id;
    delete from public.live_rankings where host_id = p_user_id;
  end if;

  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

revoke all on function public.edge_change_learner_role(uuid, public.app_user_role)
  from public, anon, authenticated;
grant execute on function public.edge_change_learner_role(uuid, public.app_user_role)
  to service_role;
