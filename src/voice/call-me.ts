// -----------------------------------------------------------------------------
// "Call me" — the agent phones you, instead of you phoning the agent.
//
// Why this exists: a brand-new Vonage trial account can't rent a phone number,
// so nobody can dial in to it. What it *can* do is place a call to the number
// you registered with, using the test caller ID 123456789. So for the workshop
// the direction flips: you run `npm run call-me`, your own phone rings, and
// when you answer you're talking to the same agent an inbound caller would get.
//
// It reuses the inbound path completely. The request hands Vonage our existing
// `/answer` URL, so when you pick up, Vonage asks `/answer` what to do — with
// the new call's `uuid` on the query string — exactly as it would for a call
// that came in. Nothing downstream knows the call went the other way.
//
// Passing the webhook URLs on the request also means nobody has to paste a
// tunnel URL into the Vonage dashboard: whatever BASE_URL is right now is what
// this call uses.
// -----------------------------------------------------------------------------

import { readFileSync } from "node:fs";
import { generateVonageJwt, VOICE_API_BASE } from "./vonage-jwt.js";

/** The caller ID Vonage requires on trial accounts, which can't own a number yet. */
export const TRIAL_CALLER_ID = "123456789";

export interface CallMeConfig {
  /** Public HTTPS base URL of the tunnel, e.g. https://x.ngrok-free.app */
  baseUrl: string;
  /** The number to ring — on a trial account, the one you signed up with. */
  to: string;
  /** Caller ID. Your Vonage number if you have one; the trial caller ID if not. */
  from: string;
}

/** The body of `POST /v1/calls`. */
export interface CreateCallRequest {
  to: Array<{ type: "phone"; number: string }>;
  from: { type: "phone"; number: string };
  answer_url: string[];
  answer_method: "GET";
  event_url: string[];
  event_method: "POST";
}

/**
 * Build the create-call request. Pure, so the shape is easy to test.
 *
 * `answer_method` is GET because that's what our `/answer` route accepts — the
 * same method an inbound call uses.
 */
export function buildCallMeRequest(config: CallMeConfig): CreateCallRequest {
  const base = config.baseUrl.replace(/\/+$/, "");
  return {
    to: [{ type: "phone", number: config.to }],
    from: { type: "phone", number: config.from },
    answer_url: [`${base}/answer`],
    answer_method: "GET",
    event_url: [`${base}/event`],
    event_method: "POST",
  };
}

/**
 * Read the call-me settings from the environment.
 *
 * Throws with every missing name at once, so a half-filled `.env` is fixed in
 * one pass rather than one error at a time.
 */
export function readCallMeEnv(env: NodeJS.ProcessEnv = process.env): {
  config: CallMeConfig;
  appId: string;
  keyPath: string;
} {
  const required = ["VONAGE_APP_ID", "VONAGE_PRIVATE_KEY_PATH", "BASE_URL", "MY_PHONE_NUMBER"];
  const missing = required.filter((name) => !env[name]);
  if (missing.length) {
    throw new Error(`Set these in .env first: ${missing.join(", ")}`);
  }

  return {
    appId: env.VONAGE_APP_ID!,
    keyPath: env.VONAGE_PRIVATE_KEY_PATH!,
    config: {
      baseUrl: env.BASE_URL!,
      to: env.MY_PHONE_NUMBER!,
      // Blank VONAGE_NUMBER means a trial account with no number of its own.
      from: env.VONAGE_NUMBER || TRIAL_CALLER_ID,
    },
  };
}

/**
 * Place the call. Returns the new call's UUID.
 *
 * `fetchImpl` is injectable so tests never reach the real Voice API.
 */
export async function placeCall(
  config: CallMeConfig,
  auth: { appId: string; privateKeyPem: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const jwt = generateVonageJwt(auth.appId, auth.privateKeyPem);

  const response = await fetchImpl(`${VOICE_API_BASE}/v1/calls`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" },
    body: JSON.stringify(buildCallMeRequest(config)),
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Vonage returned ${response.status}: ${body}`);
  }

  const { uuid } = JSON.parse(body) as { uuid?: string };
  return uuid ?? "";
}

/** Convenience for the CLI: read the env and the key file, then place the call. */
export async function callMeFromEnv(env: NodeJS.ProcessEnv = process.env): Promise<{
  uuid: string;
  config: CallMeConfig;
}> {
  const { config, appId, keyPath } = readCallMeEnv(env);
  const privateKeyPem = readFileSync(keyPath, "utf8");
  const uuid = await placeCall(config, { appId, privateKeyPem });
  return { uuid, config };
}
