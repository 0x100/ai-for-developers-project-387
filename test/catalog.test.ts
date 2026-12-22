import { test } from "node:test";
import assert from "node:assert/strict";
import type { ErrorMessage, EventType } from "../generated/sdk/index.ts";
import { apiRequest } from "./contract.ts";
import { postJson, startServer } from "./http.ts";

test("каталог содержит три исходных типа встреч", async t => {
  const baseURL = await startServer(t);
  const response = await apiRequest(`${baseURL}/api/event-types`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type")!, /application\/json/);
  const types = await response.json() as EventType[];
  assert.deepEqual(types.map(type => type.durationMinutes).sort((a, b) => a - b), [15, 30, 60]);
  for (const type of types) {
    assert.match(type.id, /^[a-z0-9-]{1,40}$/);
    assert.match(type.title, /\S/);
    assert.match(type.description, /\S/);
  }
  assert.equal(new Set(types.map(type => type.id)).size, 3);
});

const review = {
  id: "review",
  title: "Разбор проекта",
  description: "Обсудим архитектуру и тесты.",
  durationMinutes: 45,
};

test("новый тип встречи сразу виден в каталоге", async t => {
  const url = `${await startServer(t)}/api/event-types`;
  const response = await postJson(url, review);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), review);
  const types = await (await apiRequest(url)).json() as EventType[];
  assert.deepEqual(types.find(type => type.id === review.id), review);
});

test("повторный ID не меняет каталог", async t => {
  const url = `${await startServer(t)}/api/event-types`;
  await postJson(url, review);
  const response = await postJson(url, { ...review, durationMinutes: 5 });
  assert.equal(response.status, 409);
  assert.match((await response.json() as ErrorMessage).message, /ID/);
  const types = await (await apiRequest(url)).json() as EventType[];
  assert.deepEqual(types.filter(type => type.id === review.id), [review]);
});

test("неверные поля и значения вместо объекта отклоняются с объяснением", async t => {
  const url = `${await startServer(t)}/api/event-types`;
  for (const body of [
    { ...review, id: "Review" },
    { ...review, id: "a".repeat(41) },
    { ...review, id: "" },
    { ...review, id: 1 },
    { ...review, title: "   " },
    { ...review, title: "а".repeat(81) },
    { ...review, description: undefined },
    { ...review, description: "а".repeat(301) },
    { ...review, durationMinutes: 0 },
    { ...review, durationMinutes: 541 },
    { ...review, durationMinutes: 10.5 },
    { ...review, durationMinutes: "15" },
    [],
    null,
  ]) {
    const response = await postJson(url, body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.match((await response.json() as ErrorMessage).message, /\S/);
  }
  assert.equal((await postJson(url, review)).status, 201);
});

test("после слишком большого или повреждённого JSON можно повторить запрос", async t => {
  const url = `${await startServer(t)}/api/event-types`;
  for (const body of [" ".repeat(20_000) + JSON.stringify(review), "{", ""]) {
    const response = await apiRequest(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    assert.equal(response.status, 400);
  }
  assert.equal((await postJson(url, review)).status, 201);
});
