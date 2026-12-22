import assert from "node:assert/strict";
import Ajv from "ajv";
import contract from "../generated/openapi.json" with { type: "json" };

const ajv = new Ajv({ strict: false, formats: { int32: true } });
ajv.addSchema(contract, "api");

export async function apiRequest(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const method = init?.method?.toLowerCase() ?? "get";
  const path = new URL(url).pathname.replaceAll("/", "~1");
  const schema = `api#/paths/${path}/${method}/responses/${response.status}/content/application~1json/schema`;
  const validate = ajv.getSchema(schema);
  assert.ok(validate, `Нет ответа в OpenAPI: ${method} ${url} → ${response.status}`);
  assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
  const body = await response.clone().json();
  assert.ok(validate(body), ajv.errorsText(validate.errors));
  return response;
}
