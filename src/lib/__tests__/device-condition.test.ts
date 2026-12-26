import { describe, it, expect } from "vitest";
import { parseDeviceFindings, readDeviceFindings } from "../device-condition";

const one = "https://example.org/device.jpg";
const two = "https://example.org/other.jpg";
const valid = { part: "frame", state: "wear", note: " Подряпина ", photos: [one] };
function parse(data: unknown) {
  const form = new FormData();
  form.set("public_condition", JSON.stringify(data));
  return parseDeviceFindings(form, [one]);
}

describe("public device inspection", () => {
  it("distinguishes a legacy submission from an explicit clear", () => {
    expect(parseDeviceFindings(new FormData(), [])).toBeUndefined();
    expect(parse([])).toBeNull();
    expect(readDeviceFindings(null, [one])).toEqual([]);
  });
  it("keeps the order and allows multiple observations for one part", () => {
    const result = parse([valid, { ...valid, note: "Вм’ятина", photos: [] }]);
    expect(result?.map(row => row.note)).toEqual(["Подряпина", "Вм’ятина"]);
  });
  it("does not publish unknown keys, private fields or stale photo references", () => {
    expect(readDeviceFindings([{ ...valid, internal_notes: "secret" }, valid], [two]))
      .toEqual([{ ...valid, note: "Подряпина", photos: [] }]);
    expect(readDeviceFindings([{ ...valid, photos: [one, one, two, "https://example.org/diag-cert-file.png"] }],
      [one, "https://example.org/diag-cert-file.png"])[0]?.photos).toEqual([one]);
    expect(() => parse([{ ...valid, photos: [two] }])).toThrow();
  });
  it("rejects invalid input before purchase or edit", () => {
    for (const value of [{ ...valid, state: "fake" }, { ...valid, part: "imei" },
      { ...valid, note: "   " }, { ...valid, note: "a".repeat(301) }]) {
      expect(() => parse([value])).toThrow();
    }
    expect(() => parse(Array(13).fill(valid))).toThrow();
    expect(parse([{ ...valid, state: "intact", note: "" }])).toHaveLength(1);
  });
});
