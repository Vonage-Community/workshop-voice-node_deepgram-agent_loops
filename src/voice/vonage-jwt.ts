// -----------------------------------------------------------------------------
// The Vonage JWT, shared by every request this app makes to the Voice API.
//
// Two places call Vonage rather than waiting to be called: the human transfer
// (`transfer-to-human.ts`) and the workshop's outbound "call me"
// (`call-me.ts`). Both authenticate the same way — a short-lived RS256 JWT
// signed with the application's private key — so the signer lives here once.
//
// Hand-rolled with node:crypto rather than pulled from an SDK: it's a standard
// JWT with Vonage's `application_id` and `jti` claims, and keeping the
// dependency list short is a project value.
// -----------------------------------------------------------------------------

import { randomUUID, sign } from "node:crypto";

/** Base URL of the Vonage Voice API. */
export const VOICE_API_BASE = "https://api.nexmo.com";

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Generate a short-lived (60s) Vonage JWT for Voice API calls, signed RS256 with
 * the application private key. Claims: application_id, iat, exp, jti.
 */
export function generateVonageJwt(appId: string, privateKeyPem: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = { application_id: appId, iat: now, exp: now + 60, jti: randomUUID() };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = sign("RSA-SHA256", Buffer.from(signingInput), privateKeyPem);
  return `${signingInput}.${base64url(signature)}`;
}
