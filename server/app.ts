import { readFileSync, readdirSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname } from "node:path";
import type { Booking, ErrorMessage, EventType } from "../generated/sdk/index.ts";
import { findSlot, isBooked, listSlots, upcomingBookings } from "./calendar.ts";

const maxBodyBytes = 16 * 1024;
const mime: Record<string, string> = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
};

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  try {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > maxBodyBytes) {
        request.resume();
        return;
      }
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    return;
  }
}

function parseEventType(body: Record<string, unknown>): EventType | ErrorMessage {
  const { id, title, description, durationMinutes } = body;
  if (typeof id !== "string" || !/^[a-z0-9-]{1,40}$/.test(id)) {
    return { message: "ID должен содержать от 1 до 40 строчных латинских букв, цифр или дефисов." };
  }
  if (typeof title !== "string" || !title.trim() || [...title].length > 80) {
    return { message: "Введите название длиной до 80 символов." };
  }
  if (typeof description !== "string" || !description.trim() || [...description].length > 300) {
    return { message: "Введите описание длиной до 300 символов." };
  }
  if (typeof durationMinutes !== "number" || !Number.isInteger(durationMinutes)
      || durationMinutes < 1 || durationMinutes > 540) {
    return { message: "Укажите длительность в целых минутах от 1 до 540." };
  }
  return { id, title, description, durationMinutes };
}

export function createApp(now = Date.now) {
  const bookings: Booking[] = [];
  const eventTypes: EventType[] = [
    {
      id: "intro",
      title: "Знакомство",
      description: "Познакомимся, обсудим ваш вопрос и наметим следующие шаги.",
      durationMinutes: 15,
    },
    {
      id: "consultation",
      title: "Консультация",
      description: "Разберём конкретную задачу и сравним варианты решения.",
      durationMinutes: 30,
    },
    {
      id: "workshop",
      title: "Рабочая сессия",
      description: "Поработаем над проектом вместе и составим план действий.",
      durationMinutes: 60,
    },
  ];

  const files = new Map([
    ["/", { type: "text/html", body: readFileSync("dist/index.html") }],
  ]);
  for (const name of readdirSync("dist/assets")) {
    const path = `/assets/${name}`;
    files.set(path, { type: mime[extname(name)], body: readFileSync("dist" + path) });
  }

  return createServer(async (request, response) => {
    const path = request.url!.split("?")[0];
    if (path === "/api/event-types" && request.method === "GET") {
      return sendJson(response, 200, eventTypes);
    }

    if (path === "/api/event-types" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return sendJson(response, 400, { message: "Отправьте объект JSON." });
      const eventType = parseEventType(body);
      if ("message" in eventType) return sendJson(response, 400, eventType);
      if (eventTypes.some(type => type.id === eventType.id)) {
        return sendJson(response, 409, { message: "Этот ID уже занят. Выберите другой." });
      }
      eventTypes.push(eventType);
      return sendJson(response, 201, eventType);
    }

    if (path === "/api/slots" && request.method === "GET") {
      const eventTypeId = new URLSearchParams(request.url!.slice(path.length)).get("eventTypeId");
      const eventType = eventTypes.find(type => type.id === eventTypeId);
      if (!eventType) return sendJson(response, 400, { message: "Неизвестный тип встречи." });
      return sendJson(response, 200, listSlots(now(), eventType.durationMinutes, bookings));
    }

    if (path === "/api/bookings" && request.method === "GET") {
      return sendJson(response, 200, upcomingBookings(now(), bookings));
    }

    if (path === "/api/bookings" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return sendJson(response, 400, { message: "Отправьте объект JSON." });
      const eventType = eventTypes.find(type => type.id === body.eventTypeId);
      if (!eventType) return sendJson(response, 400, { message: "Неизвестный тип встречи." });
      const { guestName } = body;
      if (typeof guestName !== "string" || !guestName.trim() || [...guestName].length > 60) {
        return sendJson(response, 400, { message: "Введите псевдоним длиной до 60 символов." });
      }
      const slot = findSlot(now(), eventType.durationMinutes, body.startsAt);
      if (!slot) return sendJson(response, 400, { message: "Выберите время из расписания." });
      if (isBooked(slot, bookings)) {
        return sendJson(response, 409, { message: "Это время уже занято. Выберите другой слот." });
      }
      const booking = { eventTypeId: eventType.id, ...slot, guestName };
      bookings.push(booking);
      return sendJson(response, 201, booking);
    }

    const file = files.get(path);
    if (file && request.method === "GET") {
      response.writeHead(200, { "Content-Type": file.type + "; charset=utf-8" });
      response.end(file.body);
      return;
    }
    response.writeHead(404).end();
  });
}
