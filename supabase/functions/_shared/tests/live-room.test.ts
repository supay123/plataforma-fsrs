import assert from "node:assert/strict";
import { AppError } from "../errors.ts";
import {
  calculateLivePoints,
  DEFAULT_LIVE_SETTINGS,
  mergeLiveSettings,
  normalizeLiveCode,
  optionalIntegerInRange,
  rankLivePlayers,
} from "../live-room.ts";

const settings = DEFAULT_LIVE_SETTINGS;

Deno.test("a wrong answer earns no points", () => {
  assert.equal(
    calculateLivePoints({
      isCorrect: false,
      elapsedSeconds: 1,
      timerSeconds: null,
      settings,
    }),
    0,
  );
});

Deno.test("an instant correct answer earns the maximum", () => {
  assert.equal(
    calculateLivePoints({
      isCorrect: true,
      elapsedSeconds: 0,
      timerSeconds: null,
      settings,
    }),
    1000,
  );
});

Deno.test("points reach the minimum at the configured seconds and stay there", () => {
  for (const elapsedSeconds of [120, 121, 600]) {
    assert.equal(
      calculateLivePoints({
        isCorrect: true,
        elapsedSeconds,
        timerSeconds: null,
        settings,
      }),
      100,
    );
  }
});

Deno.test("a timer shorter than the curve reaches the minimum with the timer", () => {
  assert.equal(
    calculateLivePoints({
      isCorrect: true,
      elapsedSeconds: 20,
      timerSeconds: 20,
      settings,
    }),
    100,
  );
});

Deno.test("a timer longer than the curve keeps the configured curve", () => {
  assert.equal(
    calculateLivePoints({
      isCorrect: true,
      elapsedSeconds: 120,
      timerSeconds: 300,
      settings,
    }),
    100,
  );
});

Deno.test("points are always multiples of ten", () => {
  for (let elapsedSeconds = 0; elapsedSeconds <= 130; elapsedSeconds += 1) {
    const points = calculateLivePoints({
      isCorrect: true,
      elapsedSeconds,
      timerSeconds: null,
      settings,
    });
    assert.equal(points % 10, 0);
    assert.ok(points >= 100 && points <= 1000);
  }
});

Deno.test("settings keep the saved values for fields that are not sent", () => {
  assert.deepEqual(
    mergeLiveSettings(settings, { enabled: true }),
    { ...settings, enabled: true },
  );
});

Deno.test("settings reject points that are not multiples of ten", () => {
  assert.throws(
    () => mergeLiveSettings(settings, { max_points: 995 }),
    (error) => error instanceof AppError && error.status === 400,
  );
});

Deno.test("settings reject a maximum not greater than the minimum", () => {
  assert.throws(() => mergeLiveSettings(settings, { max_points: 100 }));
});

Deno.test("settings reject a student limit below the lag warning", () => {
  assert.throws(() => mergeLiveSettings(settings, { max_students: 10 }));
});

Deno.test("ranking orders by points, then correct answers, then who joined first", () => {
  const ranked = rankLivePlayers([
    {
      player_id: "c",
      points: 500,
      correct_count: 3,
      joined_at: "2026-12-01T10:00:03Z",
    },
    {
      player_id: "a",
      points: 900,
      correct_count: 2,
      joined_at: "2026-12-01T10:00:02Z",
    },
    {
      player_id: "b",
      points: 500,
      correct_count: 3,
      joined_at: "2026-12-01T10:00:01Z",
    },
    {
      player_id: "d",
      points: 500,
      correct_count: 4,
      joined_at: "2026-12-01T10:00:04Z",
    },
  ]);
  assert.deepEqual(
    ranked.map((player) => [player.player_id, player.position]),
    [
      ["a", 1],
      ["d", 2],
      ["b", 3],
      ["c", 4],
    ],
  );
});

Deno.test("room codes accept any case and an optional dash", () => {
  assert.equal(normalizeLiveCode("as3-kj34"), "AS3-KJ34");
  assert.equal(normalizeLiveCode(" AS3KJ34 "), "AS3-KJ34");
});

Deno.test("room codes with the wrong shape are rejected", () => {
  for (const code of ["AS3-KJ3", "AS-3KJ34", "AS3_KJ34", "", undefined, 123]) {
    assert.throws(
      () => normalizeLiveCode(code),
      (error) =>
        error instanceof AppError && error.code === "invalid_room_code",
    );
  }
});

Deno.test("optional integers keep null for no value and reject out of range", () => {
  assert.equal(optionalIntegerInRange(undefined, "timer", 5, 3600), null);
  assert.equal(optionalIntegerInRange(null, "timer", 5, 3600), null);
  assert.equal(optionalIntegerInRange(30, "timer", 5, 3600), 30);
  assert.throws(() => optionalIntegerInRange(4, "timer", 5, 3600));
  assert.throws(() => optionalIntegerInRange(1.5, "timer", 5, 3600));
});
