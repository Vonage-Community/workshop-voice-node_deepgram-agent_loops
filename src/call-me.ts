// `npm run call-me` — ring your own phone and connect it to the agent.
//
// The server (`npm run dev`) and the tunnel must already be running: when you
// answer, Vonage asks the server's /answer route what to do next.

import "dotenv/config";
import { callMeFromEnv, TRIAL_CALLER_ID } from "./voice/call-me.js";

try {
  const { uuid, config } = await callMeFromEnv();
  const callerId = config.from === TRIAL_CALLER_ID ? `${config.from} (trial caller ID)` : config.from;
  console.log(`Calling ${config.to} from ${callerId}…`);
  console.log(`Call ${uuid} placed. Answer your phone.`);
} catch (err) {
  console.error(`Couldn't place the call: ${(err as Error).message}`);
  process.exitCode = 1;
}
