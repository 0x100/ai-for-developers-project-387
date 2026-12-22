import type { Booking, SlotDay } from "../generated/sdk/index.ts";

type Slot = Pick<Booking, "startsAt" | "endsAt">;

const windowDays = 14;
const dayMs = 24 * 60 * 60 * 1000;
const moscowOffsetMs = 3 * 60 * 60 * 1000;
const opening = 9 * 60;
const closing = 18 * 60;
const stepMinutes = 15;

function bookingDates(now: number) {
  const today = now + moscowOffsetMs;
  return Array.from({ length: windowDays }, (_, i) =>
    new Date(today + (i + 1) * dayMs).toISOString().slice(0, 10));
}

function at(date: string, minutes: number) {
  const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");
  return `${date}T${hour}:${minute}:00+03:00`;
}

function daySlots(date: string, duration: number) {
  const slots: Slot[] = [];
  for (let start = opening; start + duration <= closing; start += stepMinutes) {
    slots.push({ startsAt: at(date, start), endsAt: at(date, start + duration) });
  }
  return slots;
}

export function isBooked(slot: Slot, bookings: Booking[]) {
  return bookings.some(booking => slot.startsAt < booking.endsAt && slot.endsAt > booking.startsAt);
}

export function listSlots(now: number, duration: number, bookings: Booking[]): SlotDay[] {
  return bookingDates(now).map(date => ({
    date,
    startsAt: daySlots(date, duration)
      .filter(slot => !isBooked(slot, bookings))
      .map(slot => slot.startsAt),
  }));
}

export function findSlot(now: number, duration: number, startsAt: unknown) {
  if (typeof startsAt !== "string") return;
  const date = startsAt.slice(0, 10);
  if (!bookingDates(now).includes(date)) return;
  return daySlots(date, duration).find(slot => slot.startsAt === startsAt);
}

export function upcomingBookings(now: number, bookings: Booking[]) {
  return bookings
    .filter(booking => Date.parse(booking.startsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
