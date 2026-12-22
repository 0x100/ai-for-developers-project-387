import { createBooking, listBookings, listEventTypes, listSlots, type Booking, type SlotDay } from "../generated/sdk";

const dayLabel = new Intl.DateTimeFormat("ru", {
  weekday: "short", day: "numeric", month: "long", timeZone: "Europe/Moscow",
});
const shortDate = new Intl.DateTimeFormat("ru", {
  day: "numeric", month: "short", timeZone: "Europe/Moscow",
});

function time(start: string) {
  return start.slice(11, 16);
}

function endTime(start: string, durationMinutes: number) {
  const [hours, minutes] = start.slice(11, 16).split(":").map(Number);
  const end = hours * 60 + minutes + durationMinutes;
  return `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

function interval(booking: Booking) {
  return `${dayLabel.format(new Date(booking.startsAt))} · ${time(booking.startsAt)}–${time(booking.endsAt)} МСК`;
}

export async function showMeetings(signal: AbortSignal) {
  const meetings = document.querySelector("#meetings")!;
  meetings.textContent = "Загружаем встречи…";
  const [bookings, types] = await Promise.all([listBookings({ signal }), listEventTypes({ signal })]);
  if (signal.aborted) return;
  if (!bookings.data || !types.data) {
    meetings.textContent = "Не удалось загрузить встречи. Обновите страницу.";
    return;
  }
  if (!bookings.data.length) {
    meetings.textContent = "Пока никто не записался.";
    return;
  }

  const titles = new Map(types.data.map(type => [type.id, type.title]));
  const list = document.createElement("ul");
  for (const booking of bookings.data) {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = titles.get(booking.eventTypeId) ?? booking.eventTypeId;
    const when = document.createElement("span");
    when.textContent = interval(booking);
    const guestName = document.createElement("p");
    guestName.textContent = `Гость · ${booking.guestName}`;
    row.append(when, title, guestName);
    list.append(row);
  }
  meetings.replaceChildren(list);
}

const schedule = document.querySelector<HTMLElement>("#schedule")!;
const confirmation = document.querySelector<HTMLElement>("#confirmation")!;
const status = document.querySelector("#booking-status")!;
const dates = document.querySelector("#dates")!;
const times = document.querySelector("#times")!;
const form = document.querySelector<HTMLFormElement>("#reservation")!;
const guest = form.querySelector("input")!;
const submit = form.querySelector("button")!;
const selection = form.querySelector("#selection")!;
const notice = form.querySelector('[role="alert"]')!;

export async function showBooking(eventTypeId: string, signal: AbortSignal) {
  schedule.hidden = true;
  schedule.inert = false;
  confirmation.hidden = true;
  status.textContent = "Загружаем расписание…";
  const [types, slots] = await Promise.all([
    listEventTypes({ signal }),
    listSlots({ query: { eventTypeId }, signal }),
  ]);
  if (signal.aborted) return;
  const type = types.data?.find(type => type.id === eventTypeId);
  if (!type || !slots.data) {
    status.textContent = slots.response?.status === 400
      ? "Тип встречи недоступен. Выберите другой в каталоге."
      : "Не удалось загрузить расписание. Обновите страницу.";
    return;
  }

  const durationMinutes = type.durationMinutes;
  status.textContent = "";
  form.reset();
  notice.textContent = "";
  schedule.querySelector("h1")!.textContent = type.title;
  schedule.querySelector(".demo-note")!.textContent = `${durationMinutes} мин · Московское время (UTC+3)`;
  schedule.hidden = false;
  let startsAt = "";

  function resetSelection() {
    startsAt = "";
    submit.disabled = true;
    selection.textContent = "Выберите свободное время.";
    for (const option of times.querySelectorAll("button")) {
      option.ariaPressed = "false";
    }
  }

  function selectDay(day: SlotDay) {
    resetSelection();
    document.querySelector("#day")!.textContent = dayLabel.format(new Date(day.date));
    for (const button of dates.querySelectorAll("button")) {
      button.ariaPressed = String(button.value === day.date);
    }
    times.replaceChildren();
    if (!day.startsAt.length) {
      times.textContent = "На этот день свободного времени нет.";
    }
    for (const start of day.startsAt) {
      const button = document.createElement("button");
      button.textContent = time(start);
      button.ariaPressed = "false";
      button.onclick = () => {
        for (const option of times.querySelectorAll("button")) {
          option.ariaPressed = String(option === button);
        }
        startsAt = start;
        notice.textContent = "";
        selection.textContent = `${dayLabel.format(new Date(start))} · ${time(start)}–${endTime(start, durationMinutes)} МСК`;
        submit.disabled = false;
        guest.focus();
      };
      times.append(button);
    }
  }

  function showDays(days: SlotDay[], selectedDate?: string) {
    dates.replaceChildren();
    for (const day of days) {
      const button = document.createElement("button");
      button.value = day.date;
      button.textContent = shortDate.format(new Date(day.date));
      button.onclick = () => selectDay(day);
      dates.append(button);
    }
    selectDay(days.find(day => day.date === selectedDate) ?? days.find(day => day.startsAt.length) ?? days[0]);
  }

  showDays(slots.data);
  form.onsubmit = async event => {
    event.preventDefault();
    if (!startsAt || submit.disabled) return;
    submit.disabled = true;
    notice.textContent = "";
    const body = { eventTypeId, startsAt, guestName: guest.value.trim() };
    schedule.inert = true;
    const { data, error, response } = await createBooking({ body });
    if (signal.aborted) return;
    if (data) {
      schedule.hidden = true;
      confirmation.querySelector("h2")!.textContent = type.title;
      confirmation.querySelector("p")!.textContent = interval(data);
      confirmation.hidden = false;
      window.scrollTo(0, 0);
      return;
    }
    notice.textContent = response && error?.message ? error.message : "Не удалось записаться. Попробуйте ещё раз.";
    if (response?.status === 409) {
      const updated = await listSlots({ query: { eventTypeId }, signal });
      if (signal.aborted) return;
      if (!updated.data) {
        resetSelection();
        schedule.hidden = true;
        status.textContent = "Это время уже занято. Не удалось загрузить расписание. Обновите страницу.";
        return;
      }
      showDays(updated.data, body.startsAt.slice(0, 10));
    } else {
      submit.disabled = false;
    }
    schedule.inert = false;
  };
}
