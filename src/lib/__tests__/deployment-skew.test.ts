import { describe, expect, it } from "vitest";
import {
  isStaleDeploymentError,
  STALE_DEPLOYMENT_FORM_MESSAGE,
} from "@/lib/utils/deployment-skew";
import { parseError } from "@/lib/utils/errors";

describe("isStaleDeploymentError", () => {
  it("detects client-side Next.js Server Action not found error", () => {
    const err = new Error(
      'Server Action "603f76b2c4123ba0c7adc4efb535edc43af0422a2f" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action'
    );
    expect(isStaleDeploymentError(err)).toBe(true);
  });

  it("detects server-side Next.js Failed to find Server Action error", () => {
    const err = new Error(
      'Failed to find Server Action "603f76b2c4123ba0c7adc4efb535edc43af0422a2f". This request might be from an older or newer deployment.'
    );
    expect(isStaleDeploymentError(err)).toBe(true);
  });

  it("detects MPA Server Action not found error without action id", () => {
    const err = new Error(
      "Failed to find Server Action. This request might be from an older or newer deployment."
    );
    expect(isStaleDeploymentError(err)).toBe(true);
  });

  it("detects Next.js internal E974 and E975 error codes", () => {
    const e974 = Object.assign(new Error("Unknown error"), {
      __NEXT_ERROR_CODE: "E974",
    });
    const e975 = Object.assign(new Error("Unknown error"), {
      __NEXT_ERROR_CODE: "E975",
    });
    expect(isStaleDeploymentError(e974)).toBe(true);
    expect(isStaleDeploymentError(e975)).toBe(true);
  });

  it("detects chunk load errors after deploy", () => {
    const chunkErr = new Error("Loading chunk 4821 failed.");
    chunkErr.name = "ChunkLoadError";
    expect(isStaleDeploymentError(chunkErr)).toBe(true);

    const dynamicImportErr = new Error(
      "Failed to fetch dynamically imported module: https://mobimarket-ua.vercel.app/_next/static/chunks/123.js"
    );
    expect(isStaleDeploymentError(dynamicImportErr)).toBe(true);
  });

  it("detects plain string error messages", () => {
    expect(
      isStaleDeploymentError(
        "Read more: https://nextjs.org/docs/messages/failed-to-find-server-action"
      )
    ).toBe(true);
  });

  it("does not misclassify ordinary auth, network, or DB errors", () => {
    expect(isStaleDeploymentError(new Error("Unauthorized"))).toBe(false);
    expect(isStaleDeploymentError(new Error("Failed to fetch"))).toBe(false);
    expect(
      isStaleDeploymentError(
        new Error('duplicate key value violates unique constraint "customers_phone_key"')
      )
    ).toBe(false);
    expect(isStaleDeploymentError(null)).toBe(false);
    expect(isStaleDeploymentError(undefined)).toBe(false);
    expect(isStaleDeploymentError({})).toBe(false);
  });
});

describe("parseError with stale deployment errors", () => {
  it("translates stale Server Action errors into Ukrainian guidance", () => {
    const err = new Error(
      'Server Action "603f76b2c4123ba0c7adc4efb535edc43af0422a2f" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action'
    );
    const parsed = parseError(err);
    expect(parsed).toBe(STALE_DEPLOYMENT_FORM_MESSAGE);
    expect(parsed).not.toContain("nextjs.org");
    expect(parsed).not.toContain("603f76b2");
  });

  it("keeps existing Postgres error translations intact", () => {
    const err = new Error(
      'duplicate key value violates unique constraint "customers_phone_key"'
    );
    expect(parseError(err)).toContain("Клієнт із таким номером телефону вже є в базі");
  });
});
