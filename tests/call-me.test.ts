import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, verify } from "node:crypto";
import {
  buildCallMeRequest,
  placeCall,
  readCallMeEnv,
  TRIAL_CALLER_ID,
} from "../src/voice/call-me.js";

// A throwaway key generated per run — never a key file in the repo.
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const config = {
  baseUrl: "https://demo.ngrok-free.app/",
  to: "15551234567",
  from: TRIAL_CALLER_ID,
};

describe("buildCallMeRequest", () => {
  it("rings the given number and points Vonage at our existing webhooks", () => {
    expect(buildCallMeRequest(config)).toEqual({
      to: [{ type: "phone", number: "15551234567" }],
      from: { type: "phone", number: "123456789" },
      // Same /answer route an inbound call uses — the inbound path is reused as-is.
      answer_url: ["https://demo.ngrok-free.app/answer"],
      answer_method: "GET",
      event_url: ["https://demo.ngrok-free.app/event"],
      event_method: "POST",
    });
  });
});

describe("readCallMeEnv", () => {
  const env = {
    VONAGE_APP_ID: "app-1",
    VONAGE_PRIVATE_KEY_PATH: "./private.key",
    BASE_URL: "https://demo.ngrok-free.app",
    MY_PHONE_NUMBER: "15551234567",
  };

  it("uses the trial caller ID when there's no Vonage number", () => {
    expect(readCallMeEnv(env).config.from).toBe("123456789");
  });

  it("uses your Vonage number when you have one", () => {
    expect(readCallMeEnv({ ...env, VONAGE_NUMBER: "12015550100" }).config.from).toBe(
      "12015550100",
    );
  });

  it("names every missing setting at once", () => {
    expect(() => readCallMeEnv({ VONAGE_APP_ID: "app-1" })).toThrow(
      "Set these in .env first: VONAGE_PRIVATE_KEY_PATH, BASE_URL, MY_PHONE_NUMBER",
    );
  });
});

describe("placeCall", () => {
  it("posts to /v1/calls with a signed JWT and returns the call uuid", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ uuid: "call-123", status: "started" }), { status: 201 }),
    );

    const uuid = await placeCall(config, { appId: "app-1", privateKeyPem }, fetchImpl);

    expect(uuid).toBe("call-123");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.nexmo.com/v1/calls");
    expect(JSON.parse(init.body as string).answer_url).toEqual([
      "https://demo.ngrok-free.app/answer",
    ]);

    // The bearer token is a real RS256 JWT for this application.
    const jwt = (init.headers as Record<string, string>).Authorization.replace("Bearer ", "");
    const [header, payload, signature] = jwt.split(".");
    expect(JSON.parse(Buffer.from(payload!, "base64url").toString()).application_id).toBe("app-1");
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(`${header}.${payload}`),
        publicKey,
        Buffer.from(signature!, "base64url"),
      ),
    ).toBe(true);
  });

  it("surfaces Vonage's error instead of reporting a call that never happened", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response('{"title":"Unauthorized"}', { status: 401 }),
    );

    await expect(
      placeCall(config, { appId: "app-1", privateKeyPem }, fetchImpl),
    ).rejects.toThrow('Vonage returned 401: {"title":"Unauthorized"}');
  });
});
