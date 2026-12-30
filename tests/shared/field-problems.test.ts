// @vitest-environment happy-dom
/** Which fields of a form are marked as wrong, and what stands under them. */
import { beforeEach, expect, it } from "vitest";

import { markField, markWrongFields, unmarkField, unmarkRight } from "@/shared/client/field-problems";
import { ro } from "@/shared/i18n/ro";

beforeEach(() => {
  document.body.innerHTML = `
    <form>
      <label class="form-field"><input name="name" required></label>
      <label class="form-field"><input name="code" value="ab" pattern="[0-9]+" data-problem="Doar cifre"></label>
      <label class="form-field"><input name="password" value="una"></label>
      <label class="form-field"><input name="again" value="alta" data-repeats="password"></label>
      <input name="loose" required>
    </form>`;
});

const form = () => document.querySelector("form")!;
const field = (name: string) => form().elements.namedItem(name) as HTMLInputElement;
const problemOf = (name: string) =>
  document.getElementById(field(name).getAttribute("aria-describedby") ?? "")?.textContent;
const marked = () => [...form().querySelectorAll<HTMLInputElement>("[aria-invalid]")].map(({ name }) => name);

it("marks every wrong field, says why under it and goes to the first", () => {
  expect(markWrongFields(form())).toBe(true);
  expect(marked()).toEqual(["name", "code", "again", "loose"]);
  expect(problemOf("name")).toBe(ro["Fill this in."]);
  expect(problemOf("code")).toBe("Doar cifre");
  expect(problemOf("again")).toBe(ro["The two passwords are not the same."]);
  expect(field("name").closest(".is-invalid")).not.toBeNull();
  expect(document.activeElement).toBe(field("name"));
});

it("takes the mark and its sentence off a field that is changed", () => {
  markWrongFields(form());
  unmarkField(field("name"));
  expect(marked()).toEqual(["code", "again", "loose"]);
  expect(problemOf("name")).toBeUndefined();
  expect(form().querySelectorAll(".field-problem")).toHaveLength(2);
});

it("takes the marks off fields that another change made right, and says when none is left", () => {
  field("name").value = "Ana Test";
  field("code").value = "12";
  field("loose").value = "x";
  expect(markWrongFields(form())).toBe(true);
  expect(marked()).toEqual(["again"]);
  field("password").value = "alta";
  expect(unmarkRight(form())).toBe(true);
  expect(form().querySelector(".is-invalid, .field-problem")).toBeNull();
  expect(markWrongFields(form())).toBe(false);
});

it("marks a field only the server could refuse, with no sentence of its own", () => {
  markField(field("password"));
  expect(marked()).toEqual(["password"]);
  expect(problemOf("password")).toBeUndefined();
});

it("marks a field again that took off its own mark but is still wrong", () => {
  markWrongFields(form());
  field("name").removeAttribute("aria-invalid");
  expect(unmarkRight(form())).toBe(false);
  expect(marked()).toContain("name");
  field("name").removeAttribute("aria-invalid");
  field("name").value = "Ana Test";
  unmarkRight(form());
  expect(field("name").closest(".is-invalid")).toBeNull();
  expect(form().querySelectorAll(".field-problem")).toHaveLength(2);
});
