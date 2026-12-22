import { test } from "node:test";
import assert from "node:assert/strict";
import type { ErrorMessage, SlotDay } from "../generated/sdk/index.ts";
import { createApp } from "../server/app.ts";
import { apiRequest } from "./contract.ts";
import { postJson, startServer } from "./http.ts";

const beforeMidnight = Date.parse("2026-12-31T20:59:59Z");
const workshop = {
  eventTypeId: "workshop",
  startsAt: "2027-01-01T10:00:00+03:00",
  guestName: "Лис",
};

async function slots(baseURL: string, eventTypeId: string) {
  const response = await apiRequest(`${baseURL}/api/slots?eventTypeId=${eventTypeId}`);
  assert.equal(response.status, 200);
  return await response.json() as SlotDay[];
}

test("окно записи сдвигается в полночь по Москве", async t => {
  let now = beforeMidnight;
  const baseURL = await startServer(t, createApp(() => now));
  const days = await slots(baseURL, "workshop");
  assert.equal(days.length, 14);
  assert.equal(days[0].date, "2027-01-01");
  assert.equal(days[13].date, "2027-01-14");
  assert.equal(days[0].startsAt.length, 33);
  assert.equal(days[0].startsAt[0], "2027-01-01T09:00:00+03:00");
  assert.equal(days[0].startsAt[1], "2027-01-01T09:15:00+03:00");
  assert.equal(days[13].startsAt.at(-1), "2027-01-14T17:00:00+03:00");

  now = Date.parse("2026-12-31T21:00:00Z");
  const next = await slots(baseURL, "workshop");
  assert.equal(next[0].date, "2027-01-02");
  assert.equal(next[13].date, "2027-01-15");
  assert.equal((await postJson(`${baseURL}/api/bookings`, workshop)).status, 400);
});

test("бронирование в последний слот заканчивается в 18:00", async t => {
  const baseURL = await startServer(t, createApp(() => beforeMidnight));
  const last = { ...workshop, startsAt: "2027-01-14T17:00:00+03:00" };
  const response = await postJson(`${baseURL}/api/bookings`, last);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ...last, endsAt: "2027-01-14T18:00:00+03:00" });
});

test("частичное пересечение разных типов встреч запрещено, соседство разрешено", async t => {
  const baseURL = await startServer(t, createApp(() => beforeMidnight));
  const url = `${baseURL}/api/bookings`;
  assert.equal((await postJson(url, workshop)).status, 201);
  const consultation = (time: string) => postJson(url, {
    eventTypeId: "consultation",
    startsAt: `2027-01-01T${time}:00+03:00`,
    guestName: "Сова",
  });
  const conflict = await consultation("10:30");
  assert.equal(conflict.status, 409);
  assert.match((await conflict.json() as ErrorMessage).message, /занят/);
  assert.equal((await consultation("09:45")).status, 409);
  assert.equal((await consultation("11:00")).status, 201);
  assert.equal((await consultation("09:30")).status, 201);
});

test("день без свободного времени остаётся в расписании всех типов", async t => {
  const baseURL = await startServer(t, createApp(() => beforeMidnight));
  const allDay = { id: "day", title: "Тренинг", description: "Весь день", durationMinutes: 540 };
  assert.equal((await postJson(`${baseURL}/api/event-types`, allDay)).status, 201);
  const startsAt = "2027-01-01T09:00:00+03:00";
  const booking = { ...workshop, eventTypeId: "day", startsAt };
  assert.equal((await postJson(`${baseURL}/api/bookings`, booking)).status, 201);
  const days = await slots(baseURL, "intro");
  assert.deepEqual(days[0], { date: "2027-01-01", startsAt: [] });
  assert.equal(days[1].startsAt.length, 36);
});

test("владелец видит будущие бронирования по порядку", async t => {
  let now = beforeMidnight;
  const url = `${await startServer(t, createApp(() => now))}/api/bookings`;
  const later = { ...workshop, startsAt: "2027-01-02T09:00:00+03:00", guestName: "Сова" };
  assert.equal((await postJson(url, later)).status, 201);
  assert.equal((await postJson(url, workshop)).status, 201);
  const response = await apiRequest(url);
  assert.equal(response.status, 200);
  const tomorrow = { ...later, endsAt: "2027-01-02T10:00:00+03:00" };
  assert.deepEqual(await response.json(), [
    { ...workshop, endsAt: "2027-01-01T11:00:00+03:00" },
    tomorrow,
  ]);
  now = Date.parse("2027-01-01T10:00:00+03:00");
  assert.deepEqual(await (await apiRequest(url)).json(), [tomorrow]);
});

test("неверное время, тип встречи и псевдоним не создают запись", async t => {
  const baseURL = await startServer(t, createApp(() => beforeMidnight));
  const url = `${baseURL}/api/bookings`;
  assert.equal((await apiRequest(`${baseURL}/api/slots?eventTypeId=missing`)).status, 400);
  assert.equal((await apiRequest(`${baseURL}/api/slots`)).status, 400);
  for (const body of [
    null,
    { ...workshop, eventTypeId: "missing" },
    { ...workshop, startsAt: "2026-12-31T10:00:00+03:00" },
    { ...workshop, startsAt: "2027-01-15T10:00:00+03:00" },
    { ...workshop, startsAt: "2027-01-01T08:45:00+03:00" },
    { ...workshop, startsAt: "2027-01-01T10:01:00+03:00" },
    { ...workshop, startsAt: "2027-01-01T17:15:00+03:00" },
    { ...workshop, startsAt: "2027-01-01T07:00:00Z" },
    { ...workshop, startsAt: undefined },
    { ...workshop, guestName: 42 },
    { ...workshop, guestName: "   " },
    { ...workshop, guestName: "ы".repeat(61) },
  ]) {
    const response = await postJson(url, body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.match((await response.json() as ErrorMessage).message, /\S/);
  }
  assert.deepEqual(await (await apiRequest(url)).json(), []);
});

test("только один из двух одновременных запросов занимает время", async t => {
  const url = `${await startServer(t, createApp(() => beforeMidnight))}/api/bookings`;
  const responses = await Promise.all([
    postJson(url, workshop),
    postJson(url, { ...workshop, eventTypeId: "intro", guestName: "Сова" }),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  const confirmed = await responses.find(response => response.status === 201)!.json();
  assert.deepEqual(await (await apiRequest(url)).json(), [confirmed]);
});

test("пересечение на одну минуту скрывает слот и запрещает запись", async t => {
  const baseURL = await startServer(t, createApp(() => beforeMidnight));
  const url = `${baseURL}/api/bookings`;
  const review = { id: "review", title: "Разбор", description: "Разбор кода", durationMinutes: 31 };
  assert.equal((await postJson(`${baseURL}/api/event-types`, review)).status, 201);
  const booking = { ...workshop, eventTypeId: "review", startsAt: "2027-01-01T09:30:00+03:00" };
  const response = await postJson(url, booking);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ...booking, endsAt: "2027-01-01T10:01:00+03:00" });
  assert.equal((await slots(baseURL, "workshop"))[0].startsAt[0], "2027-01-01T10:15:00+03:00");
  assert.equal((await postJson(url, workshop)).status, 409);
});
