# Supabase Edge Functions

The backend exposes twelve Edge Functions. Shared authentication, validation,
error handling, CSV, XLSX, session serialization, and FSRS scheduling live in
`supabase/functions/_shared`.

Endpoints accept `POST` unless noted (`GET public/colleges`, `GET public/teachers`). Except for the
public ones (`login-with-code`, `recover-password`, `complaints`,
`public`, `free-mode`, and `registration`), callers must send a valid user access token in
`Authorization: Bearer <token>`. Public endpoints require the project's
publishable key. A function can expose several endpoints as sub-paths
(`/functions/v1/<function>/<path>`), dispatched by `_shared/router.ts`. Service-role credentials are never
accepted from, or returned to, a client.

## Code organization

Each function is bundled independently by Supabase, but its module graph may
import source files from `supabase/functions/_shared`. Endpoint-specific
request contracts live beside the handler:

```text
admin-renew-access/
├── deno.json
├── deno.lock
├── index.ts
└── interfaces.ts
```

Shared domain contracts use named `*.interfaces.ts` modules under `_shared/interfaces`.
Database table, view, and RPC names are centralized in
`_shared/database.constants.ts`; schema-derived Supabase types live in
`_shared/database.types.ts`.

Every endpoint has its own pinned `deno.json` and lockfile so a function can be
checked and deployed without inheriting dependencies that it does not use.
Regenerate database types after schema changes with:

```sh
pnpm exec supabase gen types --local --schema public \
  > supabase/functions/_shared/database.types.ts
```

## Function catalog

| Function | Allowed role | Purpose |
| --- | --- | --- |
| `login-with-code` | Public | Authenticates an active admin, teacher, or in-range student using the application code and password. |
| `admin-create-user` | Admin | Creates a teacher or student in Auth and `profiles`, optionally generates a temporary password, and records an audit event. |
| `admin-update-user` | Admin | Changes a teacher/student/host code, name, college, or active status and records the changed fields. |
| `admin-reset-user-credentials` | Admin | Changes a teacher/student/host code and password, optionally generating the password, with rollback of the code if the Auth update fails. |
| `admin-student-account` | Admin | A student's account as seen by the admin: `GET /admin-student-account/profile?user_id=` returns the same profile the student sees in `GET /account/profile`; `PUT /admin-student-account/profile` replaces the editable fields with the same rules; `PUT /admin-student-account/email` (`user_id`, `email`) changes the email without verification, also for sign-in, and voids pending email-change codes and reset links (`409 email_taken`); `PUT /admin-student-account/group` (`user_id`, `teacher_id`) moves the student to another teacher's group through `edge_change_student_group`: ends the enrollments in other teachers' courses (their progress is deleted after 7 days unless the student returns), enrolls the student in the new teacher's courses and takes the teacher's college (`400 invalid_teacher`); the `GET` response also includes `group_teacher_ids`; `POST /admin-student-account/password-reset` (`user_id`) emails the student the same reset link as `POST /account/password-reset` (`409 student_email_required` if the student has no email); `DELETE /admin-student-account/password-reset?user_id=` voids it; `PUT /admin-student-account/role` (`user_id`, `role` = `student`/`host`) switches between student and live-mode host through `edge_change_learner_role`, deleting at once the data of the previous role, closing the host's open rooms and revoking sessions (`400 invalid_role`). Every route works for students and hosts; `404 user_not_found` otherwise. |
| `admin-renew-access` | Admin | Replaces a student's inclusive access-date range and optionally reactivates the profile. |
| `import-questions` | Admin, teacher | Validates or confirms an official-template XLSX/JSON question import. A teacher is restricted to their own courses. |
| `questions` | Admin, teacher | Lists a topic's current questions (`GET /questions?topic_id=...`), edits one (`PUT /questions?id=...` with `statement`, `option_a`-`option_d`, `correct_option`, optional `explanation`; keeps the id so history and FSRS are preserved), archives one (`DELETE /questions?id=...`) or all of them (`DELETE /questions/topic?topic_id=...`). Archived questions no longer appear in new sessions but their historical results are kept. A teacher is restricted to their own courses. |
| `practice-session` | Student | `POST /start` atomically resumes the student's in-progress session for a topic or creates one with up to 20 due-first/new questions, and returns them with an AES-GCM encrypted answer key so the browser corrects instantly. `POST /submit` saves every pending answer at once, applies FSRS (`Again`/`Good`) with the answer key from the database, and closes the session, awarding the xp earned. `GET /xp-rules` returns the college xp amounts and the student level. Repeated submission is safe. |
| `medals` | Admin, teacher and student (see routes) | Medals and stars. `GET /settings` returns the college medal configuration (admin passes `?college_id=`; teacher and student get their own college; defaults when there is no row). `PUT /settings` (admin) updates or creates it. `GET /me` returns the student current medal and stars. `GET /topic-stars` returns the student best stars per topic. `POST /calculate` applies the stars of a completed session (grade computed on the server from the stored session; idempotent). Settings and student medal rows are created by database triggers, so there are no create endpoints. |
| `route-mode` | Admin, teacher, student | Route mode (route courses, each with topics and lessons unlocked in order with >= 80% score; route courses are independent of the `courses` of "Mi aprendizaje"). Management by admin or the owning teacher: `POST /route-mode/courses` (`name`, `description?`, `teacher_id` required only for admin; `409 route_course_name_taken` for a repeated name of the same teacher), `PUT /route-mode/courses?id=`, `DELETE /route-mode/courses?id=` (deletes its topics and lessons), `GET /route-mode/courses[?teacher_id=][&page=1]` (10 per page; answers `courses`, `page`, `page_size`, `total`, `total_pages`), `POST /route-mode/topics` (`route_course_id`, `name`, `description?`), `PUT /route-mode/topics?id=` , `DELETE /route-mode/topics?id=`, `POST /route-mode/lessons` (`topic_id`, `title`: creates the lesson with no content, not ready), `PUT /route-mode/lessons?id=` (`title`: rename), `PUT /route-mode/lessons/content?id=` (`lesson`: `text`, `questions_to_show` and a bank of 1-100 `questions` with `statement`, `option_a`-`option_d`, `correct_option`, optional `explanation`; `questions_to_show` cannot exceed the bank size; questions are upserted by position so awarded xp is kept, extra trailing ones are deleted; marks the lesson ready), `DELETE /route-mode/lessons?id=`. Reads, each role sees its own: `GET /route-mode/topics[?route_course_id=][&teacher_id=]` and `GET /route-mode/lessons?topic_id=` (students get only ready lessons with `status` `locked`/`available`/`completed` and `best_percent`) and `GET /route-mode/lessons/content?id=` (text and questions; managers get the whole bank; students get it only if the lesson is unlocked, receive `questions_to_show` questions drawn at random from the bank on every request, and never receive `correct_option` or `explanation` in the clear: they come in the AES-GCM `answer_key` (same format as `practice-session`) so the browser grades each question instantly; `403 lesson_locked` otherwise). Student: `GET /route-mode/progress` (`courses` of the route of the teachers the student is enrolled with, plus `topics` with their `route_course_id`, lessons and unlocks; the unlock row is per route course) and `POST /route-mode/attempts` (`lesson_id`, `answers` of `question_id` + `selected_option`; exactly `questions_to_show` distinct questions of the lesson, scored over that count): the backend grades with the database key, stores the attempt, awards xp only for questions answered correctly for the first time (`route_question_xp_awards`, `xp_per_correct` of the college, no streak bonus, no medal stars) and answers with `correct_count`, `score_percent`, `passed`, `xp`, `next_lesson_id`; `403 lesson_locked` if the previous lesson is not passed. Route questions are separate from `questions` and never feed FSRS. |
| `achievements` | Student | "Mis logros". `GET /streak` returns the day streak (days active in a row up to today; still alive if only today is missing), best streak and recent active days. `GET /last-grades` returns the grade of the last completed normal-mode session. Medal and level reuse `GET /medals/me` and `GET /practice-session/xp-rules`. |
| `ranking` | Admin, teacher and student (see routes) | Ranking by college and group (teacher). `GET /settings` returns the college ranking configuration (admin passes `?college_id=`; teacher and student get their own; defaults to disabled when there is no row). `PUT /settings` (admin) updates or creates it. `PUT /cache` (student, teacher) creates or replaces the caller cache for one ranking type. `GET /cache` (student, teacher) reads a page of the caller cache. The settings row is created by a database trigger, so there is no create endpoint. |
| `live-room` | Admin, host and student (see routes) | Live mode (Kahoot-style rooms). `GET/PUT /settings` read and update the college configuration (admin writes; host and student read their own). Host: `GET /question-counts`, `POST /rooms`, `POST /rooms/start`, `/rooms/remove-player`, `/rooms/close-question`, `/rooms/next-question`, `/rooms/reveal-final`, `/rooms/close`, `/rooms/close-active`, `GET /rankings`, `/rankings/entries` and `DELETE /rankings?id=`. Student: `POST /rooms/join`, `/rooms/leave`, `/rooms/answer`. Host and student: `GET /rooms/current` and `/rooms/state`. Live events go out through private Realtime channels. |
| `live-guest` | Public (publishable key) | External guests of live mode. `POST /check` (`code`) says whether the room can be joined as a guest; `POST /join` (`code`, `name` up to 20 characters) creates a temporary Auth user without profile (`app_metadata.live_guest`), puts it in the room and returns `{ session, room }`. Errors: `room_not_found`, `room_started`, `guests_not_allowed`, `name_taken`, `room_full` (guests never exceed the room maximum). The account is deleted when the room closes or if the guest leaves before the start; inside the room it uses the player routes of `live-room` (`/rooms/current`, `/rooms/state`, `/rooms/answer`, `/rooms/leave`). |
| `get-session-review` | Student, teacher, admin | Returns the completed result and detailed answers. Students see only their own sessions; teachers see only their courses. |
| `export-data` | Teacher, admin | Streams a paginated UTF-8 CSV. Teachers are restricted to their own data; admins may filter across the platform. |
| `complaints` | Public | `POST /complaints/sheets` receives a Libro de Reclamaciones sheet, numbers it from `private.complaint_sheet_number_seq`, renders the official sheet as a PDF (jsPDF) and emails it with the evidence through Gmail to the business, with a copy to the consumer. At most 2 numbered sheets per IP per day (Lima time); only the IP hash and sheet number are kept, for one day. Complaints themselves are never stored. |
| `public` | Public | Read-only public data. `GET /public/colleges` lists the active colleges; `GET /public/teachers` lists the groups (teachers) a new student can choose, with the college each group belongs to; `GET /public/theme` returns the colors of an institution (`?inst=<college code>`, `theme: null` when it has none); `GET /public/payment-config` returns the Mercado Pago `public_key` the browser needs to turn the Yape phone and approval code into a token (`503 payments_unavailable` while `MERCADOPAGO_PUBLIC_KEY` is not set). |
| `free-mode` | Public | Free mode of the home page. Questions come from the protected demo college (code `CHANCON-DEMO`), never from real colleges. `GET /free-mode/catalog` lists groups → courses → topics for the three cascading selectors (only topics with at least 10 active questions). `GET /free-mode/questions?topic_id=` returns 10 random active questions with `correct_option` and `explanation`, with no session, FSRS or xp. `POST /free-mode/leads` appends the person who tried it to a Google Sheet; leads are NOT stored in the database (only hashed rate-limit attempts, in `lead_rate_limits`). Duplicates are not checked. |
| `promotions` | Public + admin | Promotions: public test links with an exclusive price, over a topic of any college (the demo one by default). Admin (user session, `requireProfile(["admin"])`): `GET /promotions/catalog?college_id=`, `GET /promotions`, `POST /promotions`, `PUT /promotions?id=`, `DELETE /promotions?id=` (cascades to attempts). Public (publishable key; the device is a random token kept in the browser): `GET /promotions/status`, `POST /promotions/attempts`, `POST /promotions/attempts/finish`. Mixed auth: `auth: ["user", "publishable"]`. |
| `registration` | Public | Student self sign-up, one endpoint per step: `POST /registration/student/validate` validates the form and stores a pending registration in `student_registrations` (password as a bcrypt hash only); `POST /registration/request-code` emails the 6-digit code; `POST /registration/validateCode` verifies it; `POST /registration/payment` charges the chosen plan with Yape through Mercado Pago; `GET /registration/payment` reports its status and activates the account once Mercado Pago approves it. No account exists until the first payment is confirmed. |
| `mercadopago` | Mercado Pago signature | `POST /mercadopago/webhook` receives Mercado Pago **Order** notifications (`type: order`), verifies `x-signature` (HMAC-SHA256 of `id:<data.id in lowercase>;request-id:<x-request-id>;ts:<ts>;`) with the secret stored in Vault as `mercadopago_webhook_secret`, fetches the order (`GET /v1/orders/{id}`) and applies it. Called by Mercado Pago, never by the app. |
| `account` | Student | Profile of any student: `GET /account/profile`, `PUT /account/profile`, `POST /account/email-change`, `POST /account/email-change/confirm`, `POST /account/password-reset` (emails the reset link; `409 email_required` until the student adds a verified email), and `DELETE /account/password-reset` (voids a link sent by mistake). |
| `password-reset` | Public | `POST /password-reset/request-link` emails the link from the student login ("¿Olvidaste tu contraseña?"); `GET /password-reset?code=...` says whether it is still valid without using it; `POST /password-reset` uses it once, saves the new password, and closes every session of that user only. |
| `invitations` | Admin | Student invitations: `GET /invitations` lists the ones not accepted yet (pending or expired), `POST /invitations` invites a student by email with an optional group (teacher), `POST /invitations/resend` sends a new link, and `DELETE /invitations?id=...` cancels one. Students are no longer created directly from the admin screen. |
| `student-invitation` | Public | The invited student uses the emailed link: `GET /student-invitation?code=...` returns the fixed data (email, group, college, access period) and `POST /student-invitation` completes the profile, creates the account and enrolls the student in the group's courses. If the admin did not fix a group, the student chooses one and the college is derived from it. |

## Main request bodies

- `login-with-code`: `code`, `password`, optional `expected_role`. A `code`
  containing `@` is looked up as the email of a student (`profiles.email`);
  otherwise it is the application code.
- `admin-create-user`: `role`, `user_code`, `full_name`, `college_id`,
  optional `password`; students also require `access_valid_from` and
  `access_valid_until`.
- `admin-update-user`: `user_id` and at least one of `user_code`, `full_name`,
  `college_id`, `is_active`.
- `admin-reset-user-credentials`: `user_id`, optional `user_code`, optional
  `password`.
- `admin-renew-access`: `user_id`, `access_valid_from`,
  `access_valid_until`, optional `reactivate`.
- `import-questions`: `action` (`validate` or `confirm`), `topic_id`,
  `filename`, and either `rows` or `file_base64`.
- `questions`: `GET /questions?topic_id=...` to list the topic's questions,
  `PUT /questions?id=...` to edit one (`statement`, `option_a`–`option_d`,
  `correct_option`, optional `explanation`),
  `DELETE /questions?id=...` to archive one, and
  `DELETE /questions/topic?topic_id=...` to archive all of them.
- `POST practice-session/start`: `topic_id`. Responds `201` with `session`,
  `questions` (pending ones never include `correct_option` or `explanation` in
  clear; already answered ones carry their `feedback`) and `answer_key`
  (`algorithm: "AES-GCM"`, base64 `key`, and `items` keyed by
  `session_question_id`, each with base64 `iv` and `data`; the decrypted data is
  `{ correct_option, explanation }`). The key travels with the payload, so it
  only hides the answers from casual inspection: grading and FSRS always use the
  database on submit. `409 insufficient_active_questions` if the topic has too
  few active questions.
- `POST practice-session/submit`: `session_id` and `answers` (every pending
  question exactly once: `session_question_id`, `selected_option` `A`–`D`,
  `response_time_ms`; at most 20). Responds with the session summary; `409
  incomplete_submission` if an answer is missing or extra.
- `achievements` (student, JSON):
  - `GET /achievements/streak` responds
    `{ current_streak, best_streak, active_today, last_active_date|null, today, recent_active_days: string[] }`.
    Days are `YYYY-MM-DD` in `America/Lima`; `recent_active_days` covers the last 30 days. A day is
    active when the student completes a session (recorded by `practice-session/submit` through
    `record_student_activity`, idempotent; a failure there does not break the submission).
  - `GET /achievements/last-grades` responds
    `{ last_session: { session_id, completed_at, topic_name|null, grade } | null, last_route_lesson: null }`.
    `grade` is 0-20 (same formula as medals). `last_route_lesson` is reserved for Modo Ruta.
- `medals` (all responses are JSON):
  - `GET /medals/settings[?college_id=]` (admin, teacher, student) responds
    `{ college_id, is_default, enabled, star_range_ends: number[12], grade_range_ends: number[6], medals: [{ code, name, min_stars, max_stars|null }], grade_ranges: [{ stars, min_grade, max_grade }] }`.
    `400 college_required` if an admin omits `college_id`.
  - `PUT /medals/settings` (admin): `{ college_id, enabled?, star_range_ends?, grade_range_ends? }`;
    omitted fields keep their value and a missing row is created. Validation: `star_range_ends` has
    12 strictly increasing integers >= 0; `grade_range_ends` has 6 strictly increasing integers
    in 0-19 (the +3 range ends at 20). `400 validation_error` otherwise. Responds like `GET /settings`.
  - `GET /medals/me` (student) responds `{ enabled: false }` or
    `{ enabled: true, stars, medal: MedalRange, next_medal: MedalRange|null, stars_to_next: number|null }`.
    The medal is computed with the current ranges of the college.
  - `GET /medals/topic-stars` (student) responds `{ enabled, topics: [{ topic_id, best_stars, completed }] }`
    (topics never practiced are absent = 0 stars).
  - `POST /medals/calculate` (student): `{ session_id }` only. `404 session_not_found`,
    `409 session_not_completed`. Responds `{ enabled: false }` or
    `{ enabled: true, grade, stars_for_grade, stars_delta, stars_before, stars, medal_before, medal, topic_id, topic_best_stars, topic_completed }`.
    `grade` is `correct_count / total_questions * 20` rounded to 2 decimals; `stars_delta` is the
    change actually applied (after the floor at 0). Repeating the call returns the same result.
    Medal codes: `postulante_1..3`, `pre_universitario_1..3`, `candidato_1..3`, `pre_ingresante_1..3`, `ingresante`.
- `live-room` (all responses are JSON). Live-mode configuration per college.
  - `GET /live-room/settings[?college_id=]` (admin, host, student) responds `{ college_id, enabled,
    lag_warning_students, max_students, max_points, min_points, seconds_to_min_points }`. The admin passes
    `?college_id=`; host and student get their own college. Without a row it responds the defaults (disabled, 30, 60,
    1000, 100, 120).
  - `PUT /live-room/settings` (admin): `{ college_id, enabled?, lag_warning_students?, max_students?, max_points?,
    min_points?, seconds_to_min_points? }`. Fields that are not sent keep their saved value. Points are multiples of
    10, `max_points > min_points` and `max_students >= lag_warning_students` (`400 validation_error` otherwise);
    `404 college_not_found`. Responds the saved configuration.
  - Rooms (host unless noted). Errors come as `{ error: { code, message, details? } }`. Codes shared by several
    routes: `404 room_not_found` (also when the room belongs to another host), `409 invalid_state` (the room is not in
    a state that allows the action), `403 forbidden` (role not allowed).
  - `GET /live-room/question-counts?course_id=` (host): `{ counts: { <topic_id>: n } }`, active questions of each
    active topic of a course the host is enrolled in (`404 course_not_found` otherwise). Courses and topics themselves
    are read like a student does.
  - `POST /live-room/rooms`: `{ topic_id, question_count?, timer_seconds?, allow_guests? }` (`allow_guests` defaults to `true`). Without `question_count` it is 10 (or
    all the topic has); without `timer_seconds`, no time limit (5 to 3600 otherwise). Draws the questions at random,
    generates the code and copies the college settings. Responds `201 { room }`. `403 live_disabled` (the college
    has live mode off; running rooms are unaffected), `409 host_has_active_room`
    (resume it with `GET /rooms/current`), `404 topic_not_available`, `409 not_enough_questions`.
  - `GET /live-room/rooms/current` (host, student): `{ room }` of the room the user directs or is inside (a finished
    room counts until the host closes it), or `{ room: null }`.
  - `GET /live-room/rooms/state?room_id=` (host, student): everything needed to repaint after a reload. Host:
    `players`, `question`, `answer_counts`, and once the question is closed `correct_option`, `explanation`,
    `ranking` (everyone, each with `previous_position`, the place held before that question) or, when finished,
    `final_ranking`. Student: `question` (never with the correct option),
    `my_answer`, `result` while in results (`is_correct`, `points_earned`, `total_points`, `position`; no total of
    students) and `final` only after the host revealed the podium. `server_now` lets clients correct their clock.
  - `POST /live-room/rooms/join` (student): `{ code }` (any case, dash optional). Only students actively enrolled with
    one of the host's teachers; only before the start, except for someone already inside. Responds `{ room, rejoined }`.
    `400 invalid_room_code`, `404 room_not_found`, `409 room_started`, `403 not_in_group`,
    `409 already_in_other_room`.
  - `POST /live-room/rooms/leave` (student): `{ room_id }`. Before the start the student disappears from the list;
    after, their points stay in the final ranking. Repeating it has no effect.
  - `POST /live-room/rooms/remove-player` (host): `{ room_id, player_id }`. Removes a student from the lobby and sends
    `player_removed` to the room channel. `409 room_started` once the room has started.
  - `POST /live-room/rooms/close-active` (host): closes every open room of the host (a room left open without a tab).
    Responds `{ status: "closed", closed }`.
  - Every question opens with a 5 s intro: `question_started_at` is set 5 s ahead, so timer, points and closing count
    from then and answers sent before that moment get `409 question_closed`.
  - `POST /live-room/rooms/start`: `{ room_id }`. `409 no_players`, `409 too_many_students` (more students than
    `max_students`; `details.max_students`). Opens question 1.
  - `POST /live-room/rooms/answer` (student): `{ room_id, position, selected_option }`. Only the first answer counts and
    it does not reveal whether it was right. The host gets one `answer_counts` notice per answer, emitted by the SQL function inside the same transaction, so the counts are exact and in order even with simultaneous answers. Time is measured with the server clock; with a timer, answers are
    accepted up to 1.5 s after it ends. `409 question_closed`, `409 already_answered`, `403 not_in_room`.
  - `POST /live-room/rooms/close-question`: `{ room_id }`. Closes the question, also before its timer ends (each player's result says
    `time_expired`). Computes points, updates totals and notifies the room; on the last question it finishes
    the room and saves the final ranking. If it fails halfway, repeat it. Responds `{ finished, position,
    correct_option, explanation, answer_counts, ranking_top, final_ranking }`.
  - `POST /live-room/rooms/next-question`: `{ room_id }`. Opens the next question; responds `{ room, question,
    answer_counts, server_now }` (same as `start`).
  - `POST /live-room/rooms/reveal-final`: `{ room_id }`. The host finished the podium animation: students receive
    `final_revealed` with their points and position.
  - `POST /live-room/rooms/close`: `{ room_id }`. Closes the room and notifies the students inside. Repeatable.
  - `GET /live-room/rankings` and `GET /live-room/rankings/entries?id=`: the host's saved final rankings (latest 50)
    and every student of one of them. Another host's ranking answers `404 ranking_not_found`.
  - Realtime: private channels `live-room:<room_id>` (host and students inside; events `question_opened`,
    `question_closed` with every player's result keyed by id, `room_finished`, `final_revealed`, `room_closed`) and
    `live-room-host:<room_id>` (host only; `player_joined`, `player_left`, `answer_counts`). Clients subscribe with
    `{ config: { private: true } }`; a student that subscribes to the host channel gets `CHANNEL_ERROR`.
  - Points per answer (used by the rooms in later steps): only correct answers score; they fall in a straight line
    from `max_points` to `min_points` over `min(timer, seconds_to_min_points)` seconds (without a timer, over
    `seconds_to_min_points`) and stay at `min_points` afterwards, rounded to multiples of 10.
- `ranking` (all responses are JSON). Types: `NIVEL`, `MEDALLAS`, `NOTA`. Group = students actively
  enrolled in the courses of the caller's teacher (a teacher sees their own students; a student with
  several teachers competes with all of their students), same college. Names are public as
  `Name F. F.` (given names plus family-name initials).
  - `GET /ranking/settings[?college_id=]` (admin, teacher, student) responds
    `{ college_id, is_default, enabled, categories: RankingType[], available_categories: RankingType[], visible }`.
    `available_categories` is empty when disabled and drops `MEDALLAS` when the college has medals off;
    `visible` is `available_categories.length > 0`. Defaults: `enabled: false`, all categories.
  - `PUT /ranking/settings` (admin): `{ college_id, enabled?, categories? }` (non-empty, no repeats);
    omitted fields keep their value; creates the row when missing. `404 college_not_found`.
  - `PUT /ranking/cache` (student, teacher): `{ type }`. Computes the whole ranking of the group and
    upserts one `cache_ranking` row per (user, type) with `expires_at = now + 1 hour`; also purges expired
    rows. Responds `{ type, total_participants, generated_at, expires_at }`. `403 ranking_disabled` /
    `ranking_category_disabled` when the college has it off.
  - `GET /ranking/cache?type=&page=&page_size=` (student, teacher): `page` from 1, `page_size` default 30
    (max 100). Each call renews `expires_at` to now + 1 hour (sliding). Responds
    `{ type, page, page_size, total_pages, total_participants, my_position|null, items: [{ position, display_name, is_me, level?, xp?, stars?, medal?: { code, name }, grade?, completed_sessions? }], generated_at, expires_at }`.
    `my_position` is `null` for teachers and for students without a place (NOTA excludes students with no
    completed session). A page beyond the last returns empty `items`. Missing or expired cache (an expired row
    is deleted on the spot): `404 ranking_cache_not_found`; the client must call `PUT /ranking/cache` and retry.
  - Ordering (descending): NIVEL = level, xp; MEDALLAS = stars; NOTA = average of the per-course
    `course_correct_percentage` (same figure as "Mi aprendizaje"). Ties: whoever reached it first
    (`updated_at`, or last completed session for NOTA), then user id. Positions are unique (1, 2, 3...).
  - Cleanup: lazy on read, opportunistic inside `PUT /cache`, and the `purge-expired-ranking-cache`
    pg_cron job (every 15 minutes, `select public.edge_purge_expired_ranking_cache()`). If pg_cron is not
    available in an environment, schedule that function with any external scheduler.
- `get-session-review`: `session_id`.
- `export-data`: optional `college_id`, `teacher_id`, `course_id`,
  `student_id`, and `topic_id` filters.
- `POST complaints/sheets` (`multipart/form-data`): `data` (the sheet as
  JSON), optional `evidence` files (images or PDF, up to 10 and 5 MB in
  total), `test=true` for a test sheet (no number, no IP limit, emailed only to
  the business), and `sheet_number` to retry a send that failed. Responds with
  `sheet_number` (`null` for a test sheet), `submitted_at`, and `pdf` (base64).
  Errors: `429 complaint_daily_limit`, and `503 complaint_not_sent` with
  `details.sheet_number` so the retry reuses the number and leaves no gaps.
- `GET public/colleges`: no body. Responds with `colleges` (`id`, `name`).
  Creates `Chancón – Particular` once if no college is active.
- `GET public/theme?inst=<college code>`: colors of an institution for the login
  page. Responds `{ theme: null }` (200, not an error) when `inst` is missing, the
  college does not exist or it has no colors; otherwise `{ theme: { light, dark } }`,
  each one `null` or `{ primary, secondary, base, blocks }` (`#rrggbb`). Emailed
  links (invitation, password reset) carry `&instId=<college code>` so the browser
  loads these colors before sign-in.
- `GET free-mode/catalog`: no body. Responds with `groups`: `[{ id, name,
  courses: [{ id, name, topics: [{ id, name }] }] }]` (`id` of a group is the
  teacher's, a teacher of the demo college). `503 free_mode_unavailable` if the demo college is missing.
- `GET free-mode/questions?topic_id=<uuid>`: responds with `topic` (`id`,
  `name`) and `questions`: 10 random active questions (`id`, `statement`,
  `option_a`..`option_d`, `correct_option`, `explanation`). `404 topic_not_found`
  if the topic is not an active topic of the demo college, `409
  insufficient_active_questions` if it has fewer than 10.
- `GET promotions/catalog?college_id=` (admin): like `free-mode/catalog` but for that college and with every topic with at least one active question and its `question_count`.
- `GET promotions` (admin): `promotions` with `name`, `college_id/name`, `topic_id`, `question_count`, `minimum_score`, `price_soles`, `max_attempts`, `claim_code`, `teacher_id/name`, `course_id/name`, `topic_name` and `participants` (distinct devices that finished an attempt).
- `POST promotions` / `PUT promotions?id=` (admin): `name` (max 80), `college_id`, `topic_id`, `question_count` (1–100), `minimum_score` (minimum correct answers, 0..question_count, default 0 = finishing is enough), `price_soles` (≥ 0), `max_attempts` (1–20, default 1) and `claim_code` (optional, max 40). `409 insufficient_active_questions` if the topic has fewer questions than `question_count`; `404 topic_not_found` if the topic does not belong to `college_id`.
- `GET promotions/status?promotion_id=&device_token=`: `state` is `ready` (no attempts yet), `retry` (failed, attempts left), `won` or `exhausted` (failed, no attempts left; only possible with a minimum above 0), plus `question_count`, `minimum_score`, `attempts_left` and `correct_count`. `price_soles` and `claim_code` are only revealed when `won`. `404 promotion_not_found` is the "link unavailable" screen.
- `POST promotions/attempts`: `{ promotion_id, device_token }`. Responds with `questions`: `question_count` random active questions with `correct_option` and `explanation` (same shape as the free mode). Stores nothing: an attempt counts when the last question is sent. `409 promotion_not_playable` if the device already won or has no attempts left.
- `POST promotions/attempts/finish`: `{ promotion_id, device_token, answers: { <question_id>: "A".."D" } }`. Grades on the server (exactly `question_count` answers of questions of the topic), stores the attempt and responds with the same body as `status`.
- `POST free-mode/leads`: `given_names`, `family_names`, `email`, `phone`
  (Peruvian mobile, same rules as the sign-up; stored without `+51`),
  `accepted_data_policy: true` (consent, Ley N.° 29733; `400 consent_required`)
  and `website` (honeypot: a hidden field that must be empty; if filled the
  endpoint answers `201 { ok: true }` without saving anything). Responds `201
  { ok: true }`. Limits through `edge_check_lead_rate_limit`: 5 per IP hash per hour
  (`429 lead_ip_limit`) and 3 per email hash per day (`429 lead_email_limit`).
  The lead is never saved in the database: the row `[date (Lima), names,
  surnames, email, +51 WhatsApp]` is appended to the first sheet of the
  Google Sheet whose ID is the Vault secret `leads_sheet_id`
  (`values:append`, `RAW`), authenticating as the same Google account as Gmail
  (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`; the refresh
  token must include the scope `https://www.googleapis.com/auth/spreadsheets`).
  Without the secret or if Google fails the endpoint answers `503
  leads_unavailable` and the lead is saved nowhere, so the person can retry.
  Failures are logged as JSON lines (`event`, `request_id`, and when known
  `status` and `message`; never the person's name, email, WhatsApp or IP).
  View them in Supabase Dashboard → Edge Functions → free-mode → Logs:
  `free_mode.lead_sheet_not_configured` (no `leads_sheet_id` secret),
  `free_mode.lead_sheet_failed` (Google or token error, e.g. `status` 403 for a
  missing scope) and `free_mode.lead_registration_failed` (the rate-limit
  check failed unexpectedly).
- `POST admin-delete-college`: `409 demo_college_protected` for the demo
  college, checked before any user is deleted.
- `GET public/teachers`: no body. Responds with `teachers` (`id`, `name`,
  `college_id`, `college_name`): active teachers of an active college with at
  least one non-archived course. The sign-up form, the admin invitation form
  and the invitation page show them as "Grupo"; a teacher without courses does
  not appear until they create one.
- `POST registration/student/validate`: `teacher_id` (the group; the college
  is taken from the teacher, `400 invalid_teacher` if it is not listed by
  `public/teachers`),
  `given_names`, `family_names`, `email`, `phone` (Peruvian mobile only: 9
  digits starting with 9, with or without `+51`; stored without the prefix),
  `identity_document_type`
  (`DNI`, `CE`, `PASAPORTE`, `RUC`), `identity_document_number`, `password`
  (6+ characters with upper, lower, and digit; no PIN),
  `accepted_terms: true`, and optional `replaces_registration_id` (the
  previous registration of the same browser, sent when the user goes back to
  fix the data). Stores the pending registration and responds `201` with
  `registration_id` and the masked `email`. It does not send the code. Field
  errors carry `details.field`; an email that already has an account returns
  `409 email_taken`. When the payment activates the account, the student is
  enrolled in every non-archived course of that teacher, and later courses of
  the teacher are added automatically (`sync_new_course_enrollments`).
- `POST registration/request-code`: `registration_id`. Sends the first code
  and every resend: at most 5 codes, 60 seconds apart. Responds with the
  masked `email`, `code_expires_at`, and `resend_available_at`.
- `POST registration/validateCode`: `registration_id`, `code`. Codes last 10
  minutes and allow 5 wrong attempts. Responds with `status: "verified"`.
- `POST registration/payment`: `registration_id`, `plan` (`mensual` or
  `semestral`), `token` (single-use Yape token the browser creates with the
  Mercado Pago SDK from the phone and the approval code (OTP) of the Yape app)
  and `phone` (that Yape phone, 9 digits). Optional `device_session_id`: the
  buyer's device id from Mercado Pago's `security.js`, forwarded as the
  `X-meli-session-id` header for the fraud engine (ignored if malformed, never
  blocks the payment). Optional `payer`: `{ first_name, last_name, document_type, document }`
  of the Yape holder (`document_type` is `DNI`, the default, or `CE`; a DNI has
  8 digits and a CE 9 to 12 letters or digits; malformed data returns
  `400 validation_error` with `details.field`). It is sent to Mercado Pago as
  `payer.first_name`, `payer.last_name` and `payer.identification` for the
  fraud engine and is never stored: whoever pays with Yape is often a relative
  of the student, so these are the holder's data, not the student's. Requires a
  verified email, which is also sent as the payer's email. The order also
  describes the product: `description`,
  `items[]` (title, description, `external_code` = plan id, `category_id`
  `learnings`, price) and `payment_method.statement_descriptor` (`CHANCON`).
  Orders rejects unknown fields with `400 unsupported_properties`
  (`notification_url` is not accepted: the webhook is set in the Mercado Pago
  panel, event **Order**). The amount comes from `_shared/plans.ts`,
  never from the request. The row is stored in `plan_payments` before calling
  Mercado Pago (its `id` travels as `external_reference` and
  `X-Idempotency-Key`), then an order is created with the Orders API
  (`POST /v1/orders`, `processing_mode: "automatic"`, payment method `yape` /
  `debit_card`, `payer.entity_type: "individual"` and
  `config.location.state_id: "PE-CUS"`, since every payment is from Cusco for
  now), which answers at once (`processed` or `failed`; a rejection
  may also come as HTTP 402). Responds with `payment_id`,
  `plan`, `amount`, `status` (same values as the `GET`), `status_detail`
  (Mercado Pago's reason, e.g. `bad_filled_card_data`) and
  `livemode`. An approved payment is applied in the same request. If an
  earlier payment of the same owner is still in process it returns
  `409 payment_in_process`. Without `MERCADOPAGO_ACCESS_TOKEN` it returns
  `503 payments_unavailable` and the page falls back to WhatsApp.
- `GET registration/payment?payment_id=…`: responds like the `POST`, with
  `status`: `pending` (Mercado Pago still processing), `processing` (paid,
  account being created), `paid` (account created; access runs from the
  payment day for the plan's months), `failed` (rejected), `cancelled`, or
  `needs_support` (paid after the registration was deleted; listed to the
  administrator). While in process it asks Mercado Pago directly, so payments
  are confirmed even without the webhook (local development). A registration
  with a payment from the last 7 days is not purged.
- `POST account/payment`: `plan`, `token`, `phone`, `payer` and `device_session_id` (both optional, same as in `registration/payment`). Signed-in student, with the plan
  active or expired (expired students can sign in, but the app only shows the
  renewal page). Same response as `registration/payment`; a student without
  email gets `409 payment_email_required`. Once paid, the months are added
  after the current end date or, if the plan already expired, start on the
  payment day (`edge_apply_renewal_payment`).
- `GET account/payment?payment_id=…`: same statuses as
  `registration/payment`, only for the student's own payments.
- Testing: use the **test** credentials of the application (Tus integraciones →
  your app → Test environment → Credentials; both start with `APP_USR-`). With
  OTP `123456`, phone `111111111` is approved (`processed` / `accredited`);
  `111111112` `required_call_for_authorize`, `111111113` `insufficient_amount`,
  `111111114` `processing_error`, `111111115` `invalid_card_token`,
  `111111116` `max_attempts_exceeded`, `111111117`/`111111118`
  `bad_filled_card_data`. Test orders appear in the app's "Test payments" tab;
  webhooks are tried with "Simulate notification" in the Webhooks panel.
- `GET account/profile`: no body. Responds with `profile` (`given_names`,
  `family_names`, `email`, `phone`, `identity_document_type`,
  `identity_document_number`, `college_id`, `college_name`, `group_name`: name of the teacher of their active courses, comma-separated if several, or `null`). Fields the
  student has not filled yet are null (for example, `email` in accounts
  created by an administrator).
- `PUT account/profile`: `given_names`, `family_names`, `phone`,
  `identity_document_type`, `identity_document_number` (same rules as the
  sign-up). The college is read-only for the student (only an administrator
  changes it). Responds with the updated `profile`; `full_name` is recomposed
  by the profiles trigger.
- `POST account/email-change`: `email`. Emails a 6-digit code to the new
  address (10 minutes, 5 wrong attempts, at most 5 codes per day, 60 seconds
  apart). The account email does not change yet. A student without email
  adds one the same way; they keep signing in with their code too. `409 email_taken` if another
  account or verified registration uses it.
- `POST account/email-change/confirm`: `code`. Deletes the request (single
  use), then updates `profiles.email` and the Auth email together. Responds
  with `email`.
- `POST account/password-reset`: no body. Emails a link to
  `<site>/estudiante/reset?code=...` that lasts 1 hour; a new link (at most
  one per minute) invalidates the previous one. The site is the request
  origin when it is in `_shared/app-url.ts`, otherwise production. Responds
  with the masked `email`, `expires_at`, and `resend_available_at`.
- `DELETE account/password-reset`: no body. Deletes the student's pending
  link so it stops working; another one can be requested right away.
  Responds with `status: "cancelled"`.
- `POST password-reset/request-link`: `email`. Sends the reset link to an
  active student (same 1-hour link, at most one per minute; a repeated request
  within that minute still answers `200`). Responds `200 { status: "requested" }`,
  `404 email_not_found` if no student account uses the email, or
  `403 account_inactive` if the account is deactivated.
- `POST invitations`: `email`, `access_valid_from`, `access_valid_until`, optional `is_host` (boolean, default `false`;
  `true` invites a live-mode host instead of a student: same link, form and enrollments, but the account is created with
  role `host`)
  (the end cannot be in the past) and an optional `teacher_id` (group), which
  must be one of the groups listed by `GET public/teachers`; otherwise
  `400 invalid_teacher`. The college is always derived from the group. Without a group, the student
  chooses one while accepting. Legacy clients may still send `college_id`
  instead, which limits the groups the student can choose. Emails a link to
  `<site>/estudiante/invitacion?code=...` that lasts 7 days, never beyond the
  last day of access. Inviting an email that already has an invitation
  is rejected (`409 invitation_exists`); cancel or resend the existing one. A pending self-registration with that email (unpaid) is deleted so
  it does not block the invitation; the same happens when the invitation is
  accepted. One with an approved, unapplied payment is kept. `409 email_taken` if
  the email already has an account. Responds `201` with `invitation`.
- `POST invitations/resend`: `invitation_id`. New link and validity; the old
  link stops working. `409 invitation_access_ended` if the access period
  already ended.
- `DELETE invitations?id=...`: deletes the invitation (its link stops working).
- `GET student-invitation?code=...`: responds with `invitation` (`email`,
  `teacher_id`, `teacher_name`, `college_id`, `college_name`, `is_host`,
  `access_valid_from`, `access_valid_until`, `expires_at`) or
  `404 invalid_invitation`. A null `teacher_id` means the student must choose
  a group.
- `POST student-invitation`: `code`, optional `teacher_id` (required when the
  invitation has no fixed group), `given_names`, `family_names`, `phone`,
  `identity_document_type`, `identity_document_number`, `password` (sign-up
  rules) and `accepted_terms: true`. Invalid data does not spend the link.
  Creates the student with the invitation's email and access period, derives
  the college from the group, enrolls the student in the group's courses (the
  email is already proven by the link), deletes the invitation, and responds
  `201 { status: "accepted" }`.
- `GET password-reset?code=...`: responds `200 { status: "valid", expires_at }`
  or `404 invalid_reset_code`.
- `POST password-reset`: `code`, `password` (sign-up password rule). The
  password is validated before the link is used, so a weak password does not
  spend it. Responds with `status: "password_updated"`.

  Every code (registration, email change, password reset) is stored only as a
  SHA-256 hash and deleted when used; expired rows are removed by the hourly
  pg_cron jobs `purge-expired-student-registrations` and
  `purge-expired-account-codes`. Expired invitations stay listed so they can be
  resent and are purged 30 days after expiring
  (`purge-expired-student-invitations`).

  Unknown paths return `404 not_found`; a known path with another method
  returns `405 method_not_allowed` (`_shared/router.ts`).

  Secrets: `EMAIL_FROM` and `EMAIL_DELIVERY`:
  `gmail` (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`;
  scope `gmail.send`; to also fill the free-mode leads sheet the token needs
  `https://www.googleapis.com/auth/spreadsheets` too), `resend` (`RESEND_API_KEY`), or, locally only,
  `log`. See `supabase/functions/.env.example`.

The XLSX importer reads the first worksheet, has a 5 MB limit, and expects:
`pregunta`, `respuesta_a`, `respuesta_b`, `respuesta_c`, `respuesta_d`,
`respuesta_correcta`, and `explicacion`. The `explicacion` column remains part
of the official structure, but its cell value may be empty and is then stored
as `NULL`.

## FSRS and transaction boundaries

`ts-fsrs` is pinned to `5.4.1`, and the active database configuration stores
the same version. Correct answers use `Rating.Good`; incorrect answers use
`Rating.Again`.

The FSRS calculation runs in TypeScript. Critical multi-table writes are
performed by service-role-only PostgreSQL RPCs:

- `edge_start_session`
- `edge_apply_answer`
- `edge_complete_session`
- `edge_import_questions`

These functions lock the relevant rows and enforce ownership, state, limits,
and retry safety inside the same transaction.

The indexed `edge_find_profile_by_code` and `edge_find_profile_by_email`
helpers are also restricted to the service role and prevent the public login
flow from retrieving the profile table.

Student self-registration uses the service-role-only RPCs
`edge_registration_colleges`, `edge_taken_user_codes`,
`edge_create_student_registration`, and
`edge_activate_student_registration`. A pending registration reserves its
email for 7 days and is replaced when the same person submits again, and an
hourly `pg_cron` job deletes expired rows. Self-registered students sign in
with their email; when the first payment is confirmed,
`_shared/registration-activation.ts` generates a free application code from
the email (admins and teachers still identify students by code), creates the
Auth user from the stored bcrypt hash and the profile, with access from that
day until the next charge date plus `RENEWAL_GRACE_DAYS`
(`_shared/subscription.ts`). A cancelled subscription ends on the last paid
day instead.

## Implemented behavioral assumptions

- Application codes are unique and case-insensitive.
- Student access dates are inclusive and evaluated using Lima calendar dates.
- A student has at most one in-progress session per topic; starting again
  resumes it.
- Every session question must be answered before completion.
- Imports accept every valid, non-duplicate row and preserve rejected-row
  issues in the batch report; the entire file is not rejected because one row
  is invalid.
- A duplicate is the same normalized question statement within a topic,
  ignoring case and repeated whitespace.
- Correct answers and explanations are unavailable until a session is
  completed.
- Sessions do not expire automatically because the requirements do not define
  an inactivity timeout. No `abandon-expired-sessions` function is created
  until that product rule is agreed.

## Local verification

```sh
pnpm check:functions
pnpm test:unit
pnpm test:integration
```

The integration command resets the local Supabase database, starts a temporary
Edge Function server, and exercises authentication, all admin operations,
question validation/import, session start/resume/reload, answer retries,
completion retries, review authorization, CSV export, and final FSRS records.
