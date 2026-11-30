import assert from "node:assert/strict";
import { AppError } from "../errors.ts";
import {
  gradeAnswers,
  parsePromotionInput,
  promotionState,
} from "../promotions.ts";

const validBody = {
  name: " Promo Álgebra ",
  question_count: 10,
  minimum_score: 7,
  price_soles: 12.9,
  max_attempts: 2,
  claim_code: " FTG-GSE ",
};

Deno.test("parses a valid promotion and trims the claim code", () => {
  assert.deepEqual(parsePromotionInput(validBody), {
    name: "Promo Álgebra",
    question_count: 10,
    minimum_score: 7,
    price_soles: 12.9,
    max_attempts: 2,
    claim_code: "FTG-GSE",
  });
});

Deno.test("defaults to one attempt, a minimum of 0 and no code", () => {
  assert.deepEqual(
    parsePromotionInput({ name: "Promo", question_count: 5, price_soles: 10 }),
    {
      name: "Promo",
      question_count: 5,
      minimum_score: 0,
      price_soles: 10,
      max_attempts: 1,
      claim_code: null,
    },
  );
});

Deno.test("rejects a minimum score above the question count", () => {
  assert.throws(
    () => parsePromotionInput({ ...validBody, minimum_score: 11 }),
    AppError,
  );
  assert.throws(
    () => parsePromotionInput({ ...validBody, price_soles: -1 }),
    AppError,
  );
  assert.throws(
    () => parsePromotionInput({ ...validBody, max_attempts: 0 }),
    AppError,
  );
});

Deno.test("state: with a minimum of 0, finishing once wins", () => {
  const rules = { minimumScore: 0, maxAttempts: 1 };
  assert.equal(promotionState(rules, []), "ready");
  assert.equal(promotionState(rules, [0]), "won");
});

Deno.test("state: failing with attempts left retries, then gives encouragement", () => {
  const rules = { minimumScore: 7, maxAttempts: 2 };
  assert.equal(promotionState(rules, [3]), "retry");
  assert.equal(promotionState(rules, [3, 5]), "exhausted");
  assert.equal(promotionState(rules, [3, 7]), "won");
  assert.equal(promotionState({ minimumScore: 0, maxAttempts: 1 }, [0]), "won");
});

Deno.test("grades the answers against the correct options", () => {
  const correct = new Map([["q1", "A"], ["q2", "B"], ["q3", "C"]]);
  assert.equal(gradeAnswers(correct, { q1: "A", q2: "D", q3: "C" }, 3), 2);
});

Deno.test("rejects tampered submissions", () => {
  const correct = new Map([["q1", "A"], ["q2", "B"]]);
  assert.throws(() => gradeAnswers(correct, { q1: "A" }, 2), AppError);
  assert.throws(
    () => gradeAnswers(correct, { q1: "A", other: "B" }, 2),
    AppError,
  );
  assert.throws(() => gradeAnswers(correct, { q1: "A", q2: "Z" }, 2), AppError);
  assert.throws(() => gradeAnswers(correct, [], 2), AppError);
});
