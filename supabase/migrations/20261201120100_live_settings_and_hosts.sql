-- Modo en vivo, parte 1: configuración por institución, grupo del anfitrión e
-- invitación de anfitriones. Todo es aditivo.

-- Configuración del modo en vivo de cada institución (1 a 1). Se crea con la
-- institución y viene desactivada.
create table public.college_live_settings (
  college_id uuid primary key references public.colleges(id) on delete cascade,
  enabled boolean not null default false,
  lag_warning_students integer not null default 30,
  max_students integer not null default 60,
  max_points integer not null default 1000,
  min_points integer not null default 100,
  seconds_to_min_points integer not null default 120,
  updated_at timestamptz not null default now(),
  constraint college_live_settings_lag_warning_positive check (lag_warning_students >= 1),
  constraint college_live_settings_max_students_valid check (max_students >= lag_warning_students),
  constraint college_live_settings_min_points_valid check (
    min_points >= 10 and min_points % 10 = 0
  ),
  constraint college_live_settings_max_points_valid check (
    max_points > min_points and max_points % 10 = 0
  ),
  constraint college_live_settings_seconds_positive check (seconds_to_min_points >= 1)
);

comment on table public.college_live_settings is
  'Live mode configuration of a college (1 to 1): enabled flag (off by default), student count that raises the lag warning, hard student limit per room, maximum and minimum points per question, and seconds for the points to fall from maximum to minimum. Created with the college.';

create trigger college_live_settings_set_updated_at
  before update on public.college_live_settings
  for each row execute function public.set_updated_at();

alter table public.college_live_settings enable row level security;

create policy college_live_settings_select on public.college_live_settings
  for select to authenticated
  using (
    (select private.is_admin())
    or college_id = (select private.current_college_id())
  );
create policy college_live_settings_insert on public.college_live_settings
  for insert to authenticated
  with check ((select private.is_admin()));
create policy college_live_settings_update on public.college_live_settings
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create function private.create_college_live_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.college_live_settings (college_id)
  values (new.id)
  on conflict do nothing;
  return new;
end;
$$;

create trigger colleges_create_live_settings
  after insert on public.colleges
  for each row execute function private.create_college_live_settings();

insert into public.college_live_settings (college_id)
select id from public.colleges
on conflict do nothing;

-- Grupo (profesor) del que el anfitrión elige temas y acepta alumnos. No es una
-- relación de jerarquía: el profesor no ve ni gestiona al anfitrión. Si el
-- profesor se borra, el anfitrión queda sin grupo hasta que el admin lo cambie.
create table public.live_hosts (
  host_id uuid primary key references public.profiles(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.live_hosts is
  'Group (teacher) of each host. Topics and students of live rooms come from this teacher. Only service_role and the host read it.';

create index live_hosts_teacher_id_idx on public.live_hosts (teacher_id);

alter table public.live_hosts enable row level security;

create policy live_hosts_select on public.live_hosts
  for select to authenticated
  using (
    (select private.is_admin())
    or host_id = (select auth.uid())
  );

-- Invitaciones: el admin marca si la persona invitada será anfitrión.
alter table public.student_invitations
  add column is_host boolean not null default false;

comment on column public.student_invitations.is_host is
  'When true, accepting the invitation creates a host (live mode) instead of a student: no course enrollments, and the group is stored in live_hosts.';

-- Igual que antes, con una rama para anfitriones: perfil con rol `host`, su
-- grupo en live_hosts y sin matrícula en los cursos del profesor.
create or replace function public.edge_accept_student_invitation(
  p_invitation_id uuid,
  p_user_id uuid,
  p_user_code text,
  p_given_names text,
  p_family_names text,
  p_email text,
  p_phone text,
  p_identity_document_type public.identity_document_type,
  p_identity_document_number text,
  p_teacher_id uuid default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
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

  if invitation.is_host then
    insert into public.live_hosts (host_id, teacher_id)
    values (p_user_id, effective_teacher_id);
  elsif effective_teacher_id is not null then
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
$$;
