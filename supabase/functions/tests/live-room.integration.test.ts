import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { TABLES } from "../_shared/database.constants.ts";
import type { Database } from "../_shared/database.types.ts";
import { TestData } from "./test-data.ts";

const url = Deno.env.get("SUPABASE_URL");
const publishableKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  Deno.env.get("SUPABASE_ANON_KEY");
const secretKey = Deno.env.get("SUPABASE_SECRET_KEY") ??
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const enabled = Boolean(url && publishableKey && secretKey);
const password = "Prueba-Live-2026!x";
// Cada pregunta se muestra sola 5 s antes de aceptar respuestas (migración live_question_intro).
const QUESTION_INTRO_MS = 5200;
const waitForQuestionIntro = () =>
  new Promise((resolve) => setTimeout(resolve, QUESTION_INTRO_MS));

Deno.test({
  name: "live mode: a full room from creation to the saved final ranking",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const adminClient = createClient<Database>(url!, secretKey!, {
      auth: { persistSession: false },
    });
    await using created = new TestData(adminClient);
    const suffix = crypto.randomUUID().slice(0, 8);

    const createUser = async (name: string) => {
      const email = `${name}.${suffix}@live.test`;
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      assert.ifError(error);
      created.user(data.user.id);
      return { id: data.user.id, email };
    };
    const signIn = async (email: string) => {
      const client = createClient<Database>(url!, publishableKey!, {
        auth: { persistSession: false },
      });
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      assert.ifError(error);
      client.realtime.setAuth(data.session.access_token);
      return { client, token: data.session.access_token };
    };
    const call = async (
      token: string,
      method: "GET" | "POST",
      path: string,
      body?: Record<string, unknown>,
    ) => {
      const response = await fetch(`${url}/functions/v1/live-room${path}`, {
        method,
        headers: {
          apikey: publishableKey!,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status, body: await response.json() };
    };
    const expectCall = async (
      expectedStatus: number,
      ...args: Parameters<typeof call>
    ) => {
      const result = await call(...args);
      assert.equal(result.status, expectedStatus, JSON.stringify(result.body));
      return result.body;
    };

    const { data: college, error: collegeError } = await adminClient
      .from(TABLES.colleges)
      .insert({ code: `LIV-${suffix}`, name: `Live ${suffix}` })
      .select("id")
      .single();
    assert.ifError(collegeError);
    created.college(college.id);

    const teacher = await createUser("teacher");
    const host = await createUser("host");
    const studentOne = await createUser("one");
    const studentTwo = await createUser("two");
    const outsider = await createUser("outsider");
    const accessFrom = "2000-01-01";
    const accessUntil = "2999-12-31";
    const profile = (
      user: { id: string },
      role: "teacher" | "host" | "student",
      name: string,
    ) => ({
      id: user.id,
      college_id: college.id,
      role,
      user_code: `${name}-${suffix}`,
      full_name: `${name} ${suffix}`,
      given_names: name,
      family_names: "Prueba Live",
      ...(role === "student"
        ? { access_valid_from: accessFrom, access_valid_until: accessUntil }
        : {}),
    });
    const { error: profilesError } = await adminClient.from(TABLES.profiles)
      .insert([
        profile(teacher, "teacher", "Teacher"),
        profile(host, "host", "Host"),
        profile(studentOne, "student", "Ana"),
        profile(studentTwo, "student", "Beto"),
        profile(outsider, "student", "Fuera"),
      ]);
    assert.ifError(profilesError);

    const { data: course, error: courseError } = await adminClient
      .from(TABLES.courses)
      .insert({
        college_id: college.id,
        teacher_id: teacher.id,
        name: `Live course ${suffix}`,
        created_by: teacher.id,
      })
      .select("id")
      .single();
    assert.ifError(courseError);
    const { data: topic, error: topicError } = await adminClient
      .from(TABLES.topics)
      .insert({
        course_id: course.id,
        name: `Live topic ${suffix}`,
        position: 1,
        status: "active",
        created_by: teacher.id,
      })
      .select("id")
      .single();
    assert.ifError(topicError);
    const { error: questionsError } = await adminClient.from(TABLES.questions)
      .insert(Array.from({ length: 3 }, (_, index) => ({
        topic_id: topic.id,
        statement: `Live question ${index + 1}`,
        option_a: "A",
        option_b: "B",
        option_c: "C",
        option_d: "D",
        correct_option: "B",
        explanation: "Because B.",
        status: "active" as const,
        created_by: teacher.id,
      })));
    assert.ifError(questionsError);
    const { error: enrollmentError } = await adminClient.from(
      TABLES.courseEnrollments,
    ).insert([studentOne, studentTwo].map((student) => ({
      course_id: course.id,
      student_id: student.id,
      status: "active" as const,
    })));
    assert.ifError(enrollmentError);
    const { error: groupError } = await adminClient.from(TABLES.liveHosts)
      .insert({ host_id: host.id, teacher_id: teacher.id });
    assert.ifError(groupError);

    const hostSession = await signIn(host.email);
    const oneSession = await signIn(studentOne.email);
    const twoSession = await signIn(studentTwo.email);
    const outsiderSession = await signIn(outsider.email);

    // Desactivado por defecto: no se puede abrir una sala.
    const settings = await expectCall(
      200,
      hostSession.token,
      "GET",
      "/settings",
    );
    assert.equal(settings.enabled, false);
    const disabled = await call(hostSession.token, "POST", "/rooms", {
      topic_id: topic.id,
    });
    assert.equal(disabled.status, 403);
    assert.equal(disabled.body.error.code, "live_disabled");
    const { error: enableError } = await adminClient
      .from(TABLES.collegeLiveSettings)
      .update({ enabled: true })
      .eq("college_id", college.id);
    assert.ifError(enableError);

    const topics = await expectCall(200, hostSession.token, "GET", "/topics");
    assert.deepEqual(
      topics.topics.map((
        item: { topic_id: string; question_count: number },
      ) => [
        item.topic_id,
        item.question_count,
      ]),
      [[topic.id, 3]],
    );
    await expectCall(403, oneSession.token, "GET", "/topics");

    const createdRoom = await expectCall(
      201,
      hostSession.token,
      "POST",
      "/rooms",
      {
        topic_id: topic.id,
        question_count: 2,
      },
    );
    const roomId: string = createdRoom.room.id;
    const code: string = createdRoom.room.code;
    assert.match(code, /^[A-Z0-9]{3}-[A-Z0-9]{4}$/);
    const second = await call(hostSession.token, "POST", "/rooms", {
      topic_id: topic.id,
    });
    assert.equal(second.body.error.code, "host_has_active_room");

    // Solo entran estudiantes del grupo.
    assert.equal(
      (await call(outsiderSession.token, "POST", "/rooms/join", { code })).body
        .error.code,
      "not_in_group",
    );
    assert.equal(
      (await call(oneSession.token, "POST", "/rooms/join", {
        code: "ZZZ-9999",
      }))
        .body.error.code,
      "room_not_found",
    );
    const joined = await expectCall(
      200,
      oneSession.token,
      "POST",
      "/rooms/join",
      { code: code.replace("-", "").toLowerCase() },
    );
    assert.equal(joined.rejoined, false);
    await expectCall(200, twoSession.token, "POST", "/rooms/join", { code });
    const rejoined = await expectCall(
      200,
      oneSession.token,
      "POST",
      "/rooms/join",
      { code },
    );
    assert.equal(rejoined.rejoined, true);

    // Los canales: el estudiante escucha la sala, no el canal del anfitrión; un ajeno, ninguno.
    const subscribe = (
      session: typeof hostSession,
      topicName: string,
      received: string[],
    ) =>
      new Promise<string>((resolve) => {
        const channel = session.client.channel(topicName, {
          config: { private: true },
        });
        channel.on(
          "broadcast",
          { event: "*" },
          (message) => received.push(message.event),
        );
        const timer = setTimeout(() => resolve("TIMEOUT"), 8000);
        channel.subscribe((status) => {
          if (
            ["SUBSCRIBED", "CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(
              status,
            )
          ) {
            clearTimeout(timer);
            resolve(status);
          }
        });
      });
    const hostReceived: string[] = [];
    const studentReceived: string[] = [];
    const hostChannelReceived: string[] = [];
    assert.equal(
      await subscribe(hostSession, `live-room:${roomId}`, hostReceived),
      "SUBSCRIBED",
    );
    assert.equal(
      await subscribe(
        hostSession,
        `live-room-host:${roomId}`,
        hostChannelReceived,
      ),
      "SUBSCRIBED",
    );
    assert.equal(
      await subscribe(oneSession, `live-room:${roomId}`, studentReceived),
      "SUBSCRIBED",
    );
    // Cliente aparte: un canal rechazado deja de recibir en los demás de su cliente.
    const probe = await signIn(studentOne.email);
    assert.equal(
      await subscribe(probe, `live-room-host:${roomId}`, []),
      "CHANNEL_ERROR",
    );
    assert.equal(
      await subscribe(outsiderSession, `live-room:${roomId}`, []),
      "CHANNEL_ERROR",
    );

    const state = await expectCall(
      200,
      hostSession.token,
      "GET",
      `/rooms/state?room_id=${roomId}`,
    );
    assert.deepEqual(
      state.players.map((player: { display_name: string }) =>
        player.display_name
      )
        .sort(),
      ["Ana P. L.", "Beto P. L."],
    );
    await expectCall(403, oneSession.token, "POST", "/rooms/start", {
      room_id: roomId,
    });
    const started = await expectCall(
      200,
      hostSession.token,
      "POST",
      "/rooms/start",
      {
        room_id: roomId,
      },
    );
    assert.equal(started.room.status, "question");
    assert.equal("correct_option" in started.question, false);
    await waitForQuestionIntro();
    assert.equal(
      (await call(outsiderSession.token, "POST", "/rooms/join", { code })).body
        .error.code,
      "not_in_group",
    );

    // Pregunta 1: Ana falla, Beto acierta.
    const studentState = await expectCall(
      200,
      oneSession.token,
      "GET",
      `/rooms/state?room_id=${roomId}`,
    );
    assert.equal("correct_option" in studentState.question, false);
    await expectCall(200, oneSession.token, "POST", "/rooms/answer", {
      room_id: roomId,
      position: 1,
      selected_option: "A",
    });
    assert.equal(
      (await call(oneSession.token, "POST", "/rooms/answer", {
        room_id: roomId,
        position: 1,
        selected_option: "B",
      })).body.error.code,
      "already_answered",
    );
    assert.equal(
      (await call(twoSession.token, "POST", "/rooms/answer", {
        room_id: roomId,
        position: 2,
        selected_option: "B",
      })).body.error.code,
      "question_closed",
    );
    await expectCall(200, twoSession.token, "POST", "/rooms/answer", {
      room_id: roomId,
      position: 1,
      selected_option: "B",
    });
    const closedFirst = await expectCall(
      200,
      hostSession.token,
      "POST",
      "/rooms/close-question",
      { room_id: roomId },
    );
    assert.equal(closedFirst.finished, false);
    assert.equal(closedFirst.correct_option, "B");
    assert.deepEqual(closedFirst.answer_counts.counts, {
      A: 1,
      B: 1,
      C: 0,
      D: 0,
    });
    const topPoints = closedFirst.ranking_top[0].points;
    assert.equal(closedFirst.ranking_top[0].display_name, "Beto P. L.");
    assert.ok(topPoints >= 100 && topPoints <= 1000 && topPoints % 10 === 0);
    assert.equal(
      (await call(oneSession.token, "POST", "/rooms/answer", {
        room_id: roomId,
        position: 1,
        selected_option: "B",
      })).body.error.code,
      "question_closed",
    );
    const wrongResult = (await expectCall(
      200,
      oneSession.token,
      "GET",
      `/rooms/state?room_id=${roomId}`,
    )).result;
    assert.deepEqual(wrongResult, {
      is_correct: false,
      points_earned: 0,
      total_points: 0,
      position: 2,
    });

    // Pregunta 2 (la última): Ana acierta y termina la sala.
    await expectCall(200, hostSession.token, "POST", "/rooms/next-question", {
      room_id: roomId,
    });
    await waitForQuestionIntro();
    assert.equal(
      (await call(hostSession.token, "POST", "/rooms/next-question", {
        room_id: roomId,
      })).body.error.code,
      "invalid_state",
    );
    await expectCall(200, oneSession.token, "POST", "/rooms/answer", {
      room_id: roomId,
      position: 2,
      selected_option: "B",
    });
    const finished = await expectCall(
      200,
      hostSession.token,
      "POST",
      "/rooms/close-question",
      { room_id: roomId },
    );
    assert.equal(finished.finished, true);
    assert.equal(finished.final_ranking.length, 2);
    const notRevealed = await expectCall(
      200,
      oneSession.token,
      "GET",
      `/rooms/state?room_id=${roomId}`,
    );
    assert.equal(notRevealed.final, null);
    await expectCall(200, hostSession.token, "POST", "/rooms/reveal-final", {
      room_id: roomId,
    });
    const revealed = await expectCall(
      200,
      oneSession.token,
      "GET",
      `/rooms/state?room_id=${roomId}`,
    );
    assert.equal(typeof revealed.final.position, "number");

    // El ranking final queda guardado con todos los estudiantes.
    const rankings = await expectCall(
      200,
      hostSession.token,
      "GET",
      "/rankings",
    );
    assert.equal(rankings.rankings.length, 1);
    assert.equal(rankings.rankings[0].player_count, 2);
    const entries = await expectCall(
      200,
      hostSession.token,
      "GET",
      `/rankings/entries?id=${rankings.rankings[0].id}`,
    );
    assert.equal(entries.entries.length, 2);
    await expectCall(403, oneSession.token, "GET", "/rankings");

    await new Promise((resolve) => setTimeout(resolve, 1000));
    assert.ok(hostReceived.includes("question_opened"));
    assert.ok(studentReceived.includes("question_opened"));
    assert.ok(studentReceived.includes("question_closed"));
    assert.ok(studentReceived.includes("room_finished"));
    assert.ok(studentReceived.includes("final_revealed"));
    assert.ok(hostChannelReceived.includes("answer_counts"));
    assert.equal(studentReceived.includes("answer_counts"), false);

    await expectCall(200, hostSession.token, "POST", "/rooms/close", {
      room_id: roomId,
    });
    const current = await expectCall(
      200,
      hostSession.token,
      "GET",
      "/rooms/current",
    );
    assert.equal(current.room, null);

    for (
      const session of [
        hostSession,
        oneSession,
        twoSession,
        outsiderSession,
        probe,
      ]
    ) {
      await session.client.removeAllChannels();
    }

    // El admin borra al anfitrión como a cualquier usuario y con él se va todo lo suyo.
    const adminUser = await createUser("admin");
    const { error: adminProfileError } = await adminClient.from(TABLES.profiles)
      .insert({
        id: adminUser.id,
        role: "admin" as const,
        user_code: `ADMIN-${suffix}`,
        full_name: `Admin ${suffix}`,
      });
    assert.ifError(adminProfileError);
    const adminSession = await signIn(adminUser.email);
    const deleteResponse = await fetch(
      `${url}/functions/v1/admin-delete-user`,
      {
        method: "POST",
        headers: {
          apikey: publishableKey!,
          Authorization: `Bearer ${adminSession.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ user_id: host.id }),
      },
    );
    assert.equal(deleteResponse.status, 200, await deleteResponse.text());
    const remaining = await Promise.all([
      adminClient.from(TABLES.profiles).select("*", {
        count: "exact",
        head: true,
      }).eq("id", host.id),
      adminClient.from(TABLES.liveHosts).select("*", {
        count: "exact",
        head: true,
      }).eq("host_id", host.id),
      adminClient.from(TABLES.liveRooms).select("*", {
        count: "exact",
        head: true,
      }).eq("host_id", host.id),
      adminClient.from(TABLES.liveRankings).select("*", {
        count: "exact",
        head: true,
      }).eq("host_id", host.id),
    ]);
    for (const { count, error } of remaining) {
      assert.ifError(error);
      assert.equal(count, 0, "a deleted host must not keep any data");
    }
  },
});

Deno.test({
  name:
    "live mode: a timer room only closes after the timer and without players it does not start",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const adminClient = createClient<Database>(url!, secretKey!, {
      auth: { persistSession: false },
    });
    await using created = new TestData(adminClient);
    const suffix = crypto.randomUUID().slice(0, 8);
    const email = (name: string) => `${name}.${suffix}@live.test`;
    const makeUser = async (name: string) => {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: email(name),
        password,
        email_confirm: true,
      });
      assert.ifError(error);
      return created.user(data.user.id);
    };
    const { data: college, error: collegeError } = await adminClient
      .from(TABLES.colleges)
      .insert({ code: `LVT-${suffix}`, name: `Live timer ${suffix}` })
      .select("id")
      .single();
    assert.ifError(collegeError);
    created.college(college.id);
    const [teacherId, hostId, studentId] = [
      await makeUser("teacher"),
      await makeUser("host"),
      await makeUser("student"),
    ];
    const { error: profilesError } = await adminClient.from(TABLES.profiles)
      .insert([
        {
          id: teacherId,
          college_id: college.id,
          role: "teacher" as const,
          user_code: `T-${suffix}`,
          full_name: "Teacher Timer",
        },
        {
          id: hostId,
          college_id: college.id,
          role: "host" as const,
          user_code: `H-${suffix}`,
          full_name: "Host Timer",
        },
        {
          id: studentId,
          college_id: college.id,
          role: "student" as const,
          user_code: `S-${suffix}`,
          full_name: "Alumno Timer",
          access_valid_from: "2000-01-01",
          access_valid_until: "2999-12-31",
        },
      ]);
    assert.ifError(profilesError);
    const { data: course } = await adminClient.from(TABLES.courses).insert({
      college_id: college.id,
      teacher_id: teacherId,
      name: `Timer course ${suffix}`,
      created_by: teacherId,
    }).select("id").single();
    const { data: topic } = await adminClient.from(TABLES.topics).insert({
      course_id: course!.id,
      name: `Timer topic ${suffix}`,
      position: 1,
      status: "active",
      created_by: teacherId,
    }).select("id").single();
    await adminClient.from(TABLES.questions).insert({
      topic_id: topic!.id,
      statement: "Timer question",
      option_a: "A",
      option_b: "B",
      option_c: "C",
      option_d: "D",
      correct_option: "A",
      status: "active",
      created_by: teacherId,
    });
    await adminClient.from(TABLES.courseEnrollments).insert({
      course_id: course!.id,
      student_id: studentId,
      status: "active",
    });
    await adminClient.from(TABLES.liveHosts).insert({
      host_id: hostId,
      teacher_id: teacherId,
    });
    await adminClient.from(TABLES.collegeLiveSettings).update({ enabled: true })
      .eq("college_id", college.id);

    const tokenFor = async (name: string) => {
      const client = createClient<Database>(url!, publishableKey!, {
        auth: { persistSession: false },
      });
      const { data, error } = await client.auth.signInWithPassword({
        email: email(name),
        password,
      });
      assert.ifError(error);
      return data.session.access_token;
    };
    const call = async (
      token: string,
      path: string,
      body: Record<string, unknown>,
    ) => {
      const response = await fetch(`${url}/functions/v1/live-room${path}`, {
        method: "POST",
        headers: {
          apikey: publishableKey!,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };
    const hostToken = await tokenFor("host");
    const studentToken = await tokenFor("student");

    const room = await call(hostToken, "/rooms", {
      topic_id: topic!.id,
      timer_seconds: 5,
    });
    assert.equal(room.status, 201, JSON.stringify(room.body));
    assert.equal(room.body.room.question_count, 1);
    assert.equal(room.body.room.timer_seconds, 5);
    const roomId: string = room.body.room.id;

    const empty = await call(hostToken, "/rooms/start", { room_id: roomId });
    assert.equal(empty.body.error.code, "no_players");
    await call(studentToken, "/rooms/join", { code: room.body.room.code });
    assert.equal(
      (await call(hostToken, "/rooms/start", { room_id: roomId })).status,
      200,
    );
    const early = await call(hostToken, "/rooms/close-question", {
      room_id: roomId,
    });
    assert.equal(early.body.error.code, "timer_running");
    // 5 s de introducción + 5 s de timer.
    await new Promise((resolve) => setTimeout(resolve, 10_500));
    const closed = await call(hostToken, "/rooms/close-question", {
      room_id: roomId,
    });
    assert.equal(closed.status, 200, JSON.stringify(closed.body));
    assert.equal(closed.body.finished, true);
  },
});

Deno.test({
  name:
    "live mode: simultaneous answers reach the host as exact, ordered counts",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const studentCount = 40;
    const adminClient = createClient<Database>(url!, secretKey!, {
      auth: { persistSession: false },
    });
    await using created = new TestData(adminClient);
    const suffix = crypto.randomUUID().slice(0, 8);
    const makeUser = async (name: string) => {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: `${name}.${suffix}@live.test`,
        password,
        email_confirm: true,
      });
      assert.ifError(error);
      return created.user(data.user.id);
    };
    const { data: college, error: collegeError } = await adminClient
      .from(TABLES.colleges)
      .insert({ code: `LVC-${suffix}`, name: `Live burst ${suffix}` })
      .select("id")
      .single();
    assert.ifError(collegeError);
    created.college(college.id);

    const teacherId = await makeUser("teacher");
    const hostId = await makeUser("host");
    const studentIds: string[] = [];
    for (let start = 0; start < studentCount; start += 20) {
      studentIds.push(
        ...await Promise.all(
          Array.from(
            { length: Math.min(20, studentCount - start) },
            (_, offset) => makeUser(`s${start + offset}`),
          ),
        ),
      );
    }
    const { error: profilesError } = await adminClient.from(TABLES.profiles)
      .insert([
        {
          id: teacherId,
          college_id: college.id,
          role: "teacher" as const,
          user_code: `T-${suffix}`,
          full_name: "Teacher Burst",
        },
        {
          id: hostId,
          college_id: college.id,
          role: "host" as const,
          user_code: `H-${suffix}`,
          full_name: "Host Burst",
        },
        ...studentIds.map((id, index) => ({
          id,
          college_id: college.id,
          role: "student" as const,
          user_code: `S${index}-${suffix}`,
          full_name: `Alumno ${index}`,
          access_valid_from: "2000-01-01",
          access_valid_until: "2999-12-31",
        })),
      ]);
    assert.ifError(profilesError);
    const { data: course } = await adminClient.from(TABLES.courses).insert({
      college_id: college.id,
      teacher_id: teacherId,
      name: `Burst course ${suffix}`,
      created_by: teacherId,
    }).select("id").single();
    const { data: topic } = await adminClient.from(TABLES.topics).insert({
      course_id: course!.id,
      name: `Burst topic ${suffix}`,
      position: 1,
      status: "active",
      created_by: teacherId,
    }).select("id").single();
    await adminClient.from(TABLES.questions).insert({
      topic_id: topic!.id,
      statement: "Burst question",
      option_a: "A",
      option_b: "B",
      option_c: "C",
      option_d: "D",
      correct_option: "A",
      status: "active",
      created_by: teacherId,
    });
    await adminClient.from(TABLES.courseEnrollments).insert(
      studentIds.map((id) => ({
        course_id: course!.id,
        student_id: id,
        status: "active" as const,
      })),
    );
    await adminClient.from(TABLES.liveHosts).insert({
      host_id: hostId,
      teacher_id: teacherId,
    });
    await adminClient.from(TABLES.collegeLiveSettings).update({
      enabled: true,
    }).eq("college_id", college.id);

    const signIn = async (id: string, name: string) => {
      const client = createClient<Database>(url!, publishableKey!, {
        auth: { persistSession: false },
      });
      const { data, error } = await client.auth.signInWithPassword({
        email: `${name}.${suffix}@live.test`,
        password,
      });
      assert.ifError(error);
      client.realtime.setAuth(data.session.access_token);
      return { id, client, token: data.session.access_token };
    };
    const call = async (
      token: string,
      path: string,
      body: Record<string, unknown>,
    ) => {
      const response = await fetch(`${url}/functions/v1/live-room${path}`, {
        method: "POST",
        headers: {
          apikey: publishableKey!,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };
    const host = await signIn(hostId, "host");
    const students = await Promise.all(
      studentIds.map((id, index) => signIn(id, `s${index}`)),
    );

    const room = await call(host.token, "/rooms", { topic_id: topic!.id });
    assert.equal(room.status, 201, JSON.stringify(room.body));
    const roomId: string = room.body.room.id;
    const joins = await Promise.all(
      students.map((student) =>
        call(student.token, "/rooms/join", { code: room.body.room.code })
      ),
    );
    assert.ok(joins.every((join) => join.status === 200));

    const answered: number[] = [];
    const subscribed = await new Promise<string>((resolve) => {
      const channel = host.client.channel(`live-room-host:${roomId}`, {
        config: { private: true },
      });
      channel.on(
        "broadcast",
        { event: "answer_counts" },
        (message) => answered.push(message.payload.answered),
      );
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR") {
          resolve(status);
        }
      });
    });
    assert.equal(subscribed, "SUBSCRIBED");
    assert.equal(
      (await call(host.token, "/rooms/start", { room_id: roomId })).status,
      200,
    );
    await waitForQuestionIntro();

    const results = await Promise.all(
      students.map((student) =>
        call(student.token, "/rooms/answer", {
          room_id: roomId,
          position: 1,
          selected_option: "A",
        })
      ),
    );
    assert.ok(
      results.every((result) => result.status === 200),
      JSON.stringify(results.filter((result) => result.status !== 200)),
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Cada respuesta produce exactamente un aviso: 1, 2, 3 … hasta el total, en ese orden.
    assert.deepEqual(
      answered,
      Array.from({ length: studentCount }, (_, index) => index + 1),
    );
    await host.client.removeAllChannels();
  },
});
