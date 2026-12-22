import { createEventType, listEventTypes } from "../generated/sdk";
import { showBooking, showMeetings } from "./booking";
import "./style.css";

async function showCatalog(signal: AbortSignal) {
  const catalog = document.querySelector<HTMLElement>("#catalog")!;
  catalog.textContent = "Загружаем типы встреч…";
  const { data } = await listEventTypes({ signal });
  if (signal.aborted) return;
  if (!data) {
    catalog.textContent = "Не удалось загрузить типы встреч. Обновите страницу.";
    return;
  }

  catalog.replaceChildren();
  for (const type of data) {
    const button = document.createElement("button");
    button.value = type.id;
    const duration = document.createElement("span");
    duration.textContent = `${type.durationMinutes} мин`;
    const title = document.createElement("strong");
    title.textContent = type.title;
    const description = document.createElement("span");
    description.textContent = type.description;
    button.append(duration, title, description);
    button.onclick = () => {
      location.hash = `book/${type.id}`;
    };
    catalog.append(button);
  }
}

let navigation: AbortController;
const typeForm = document.querySelector<HTMLFormElement>("#event-type")!;
const submit = typeForm.querySelector("button")!;
typeForm.onsubmit = async event => {
  event.preventDefault();
  const { signal } = navigation;
  const fields = new FormData(typeForm);
  const alert = typeForm.querySelector('[role="alert"]')!;
  alert.textContent = "";
  submit.disabled = true;
  const { data, error, response } = await createEventType({
    body: {
      id: String(fields.get("id")),
      title: String(fields.get("title")).trim(),
      description: String(fields.get("description")).trim(),
      durationMinutes: Number(fields.get("durationMinutes")),
    },
  });
  if (signal.aborted) return;
  submit.disabled = false;
  if (!data) {
    alert.textContent = response && error?.message
      ? error.message
      : "Не удалось создать тип встречи. Попробуйте ещё раз.";
    return;
  }
  typeForm.reset();
  location.hash = "types";
};

function navigate() {
  navigation?.abort();
  navigation = new AbortController();
  const { signal } = navigation;
  const sections = [...document.querySelectorAll("main > section")];
  const hash = location.hash.slice(1);
  const eventTypeId = /^book\/([a-z0-9-]+)$/.exec(hash)?.[1];
  const page = eventTypeId ? "book" : ["types", "owner"].includes(hash) ? hash : "home";
  for (const section of sections) {
    section.toggleAttribute("hidden", section.id !== page);
  }
  if (page === "types") showCatalog(signal);
  if (eventTypeId) showBooking(eventTypeId, signal);
  if (page === "owner") {
    submit.disabled = false;
    showMeetings(signal);
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", navigate);
navigate();
