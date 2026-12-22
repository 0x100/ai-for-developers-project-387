import "@typespec/http";

using TypeSpec.Http;

@service(#{ title: "Созвон" })
@route("/api")
namespace Calendar;

model EventType {
  @pattern("^[a-z0-9-]{1,40}$")
  id: string;
  @minLength(1)
  @maxLength(80)
  @pattern("\\S")
  title: string;
  @minLength(1)
  @maxLength(300)
  @pattern("\\S")
  description: string;
  @minValue(1)
  @maxValue(540)
  durationMinutes: int32;
}

@route("/event-types")
@get op listEventTypes(): EventType[];

model ErrorMessage {
  message: string;
}

alias BadRequest = BadRequestResponse & Body<ErrorMessage>;
alias Conflict = ConflictResponse & Body<ErrorMessage>;

@route("/event-types")
@post op createEventType(@body eventType: EventType): CreatedResponse & Body<EventType> | BadRequest | Conflict;

@pattern("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:00\\+03:00$")
scalar MoscowTime extends string;

model SlotDay {
  @pattern("^\\d{4}-\\d{2}-\\d{2}$")
  date: string;
  startsAt: MoscowTime[];
}

model BookingRequest {
  eventTypeId: EventType.id;
  startsAt: MoscowTime;
  @minLength(1)
  @maxLength(60)
  @pattern("\\S")
  guestName: string;
}

model Booking extends BookingRequest {
  endsAt: MoscowTime;
}

@route("/slots")
@get op listSlots(@query eventTypeId: EventType.id): SlotDay[] | BadRequest;

@route("/bookings")
@post op createBooking(@body booking: BookingRequest): CreatedResponse & Body<Booking> | BadRequest | Conflict;

@route("/bookings")
@get op listBookings(): Booking[];
