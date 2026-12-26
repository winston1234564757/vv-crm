import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { intakePath, photoCookie, type IntakeKind } from "./intake-photo";

export function ownerFolder(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export async function ownsIntakePhotos(urls: string[], kind: IntakeKind) {
  if (!urls.length) return true;
  const secret = (await cookies()).get(photoCookie)?.value;
  return (
    !!secret &&
    urls.every(
      (url) => intakePath(url, kind)?.split("/")[1] === ownerFolder(secret),
    )
  );
}
