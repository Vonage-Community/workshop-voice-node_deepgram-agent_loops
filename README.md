# Build a Voice Agent That Tells You What to Fix

**A Vonage + Deepgram build guide.** About 45 minutes. Beginner-friendly if you've used a terminal before.

Your phone rings, and an AI agent answers it. Ask it about an order and it looks it up. Ask it for something it can't do and it hands you to a human. Every call gets written to a small database. Then a second program reads those calls, finds the patterns, and asks *you* what to do about them.

That second part is the point. Everyone is talking about self-improving agents right now. This is the honest version: the agent doesn't rewrite itself. It notices things and hands you the decision.

**What you'll build:**

- A phone agent that calls you, checks order status with one tool, gives up gracefully when that tool is slow, and transfers anything it can't handle
- A regression test suite that replays your agent's logic in under a second
- A review loop that reads your call history and turns repeated behavior into plain-English questions
- A local dashboard where you answer those questions with one click

**Built with:** Vonage Voice API · Deepgram Voice Agent · Node.js · SQLite

**On this page:** [What you'll need](#01-what-youll-need) · [How it works](#02-how-it-works) · [The build](#03-the-build) · [Make it yours](#04-make-it-yours) · [Quick reference](#05-quick-reference)

---

## 01. What you'll need

Set these up before the session so you spend it building, not filling in signup forms.

### Accounts

- **Vonage.** [Sign up for free](https://developer.vonage.com/sign-up). Sign up with **your own mobile number** and verify it. A free trial account can only call the number it was registered with, and that's the number the agent will ring.
- **Deepgram.** [Sign up](https://console.deepgram.com/signup). New accounts come with free credit, which is more than enough for tonight.
- **ngrok.** [Sign up](https://dashboard.ngrok.com/signup) for a free account. It gives your laptop a public URL that Vonage can reach.

### Software

- **Node.js 20 or newer** and **git**
- **ngrok**, installed and logged in: `ngrok config add-authtoken <your-token>` (the token is on your ngrok dashboard)

### Housekeeping

You'll create a Vonage private key and a Deepgram API key tonight. Both go in a `.env` file that git ignores, so they never get committed. When you're done, delete the Vonage application from the dashboard; that kills the key.

---

## 02. How it works

Two minutes of grounding before we build.

A voice agent has two very different jobs, and the trick is keeping them apart.

**The live call has to be fast.** Someone is waiting on the line. So the agent gets one job (order status), one tool, a hard 1.5-second limit on that tool, and a fixed line to say when anything goes wrong. No retries, no thinking it over. When a caller asks for something else, the agent hands them to a person instead of improvising.

**Improving the agent happens later, offline.** After every call, the agent writes a record: what was said, what the tool returned, how long it took, and how the call ended. Nothing reads those records during the call. Afterwards, two small programs do:

```
 LIVE (during the call)                 OFFLINE (whenever you run it)
 ──────────────────────                 ─────────────────────────────
 Your phone ⇄ Vonage ⇄ your laptop      npm run review
                        ⇅               reads the calls, finds patterns,
                     Deepgram           writes plain-English questions
                        │
                        ▼               npm run eval
                   data/calls.db  ───▶  replays your test cases through the
                                        agent's real logic, in about a second
```

| Piece | What it does | Where it lives |
|---|---|---|
| The agent | Answers the phone, looks up orders, hands off | `src/` |
| The tool | A fake order database with a few test orders | `src/tools/order-status.ts` |
| Call records | One row per call, written before hang-up | `data/calls.db` |
| The review loop | Finds patterns in calls and proposes tests | `loops/src/review/` |
| The eval runner | Replays every test case against the agent's logic | `loops/src/runner/` |
| The dashboard | Shows the questions and lets you answer them | `loops/src/dashboard/` |

The review loop never changes the agent. It doesn't use an AI model either; it counts. When the same thing happens enough times, it writes a question, and you decide.

---

## 03. The build

Every step tells you what you should see. If you don't see it, check [Troubleshooting](#troubleshooting).

### 1. Clone and install

```bash
git clone https://github.com/Vonage-Community/workshop-voice-node_deepgram-agent_loops.git
cd workshop-voice-node_deepgram-agent_loops
npm install
```

One install sets up both the agent and the loops.

**You should see** `found 0 vulnerabilities` twice.

### 2. Create your Vonage application

1. Open the [Vonage dashboard → Applications](https://dashboard.nexmo.com/applications) and click **Create a new application**.
2. Give it a name, like `voice-agent-workshop`.
3. Click **Generate public and private key**. A file called `private.key` downloads. Move it into the `workshop-voice-node_deepgram-agent_loops` folder, keeping that exact name.
4. Turn on **Voice**. It asks for an Answer URL and an Event URL. Enter `https://example.com/answer` and `https://example.com/event`. This app sends its own URLs with every call, so these are never used.
5. Create the application with the button at the bottom of the page, then copy the **Application ID**.

You don't need to buy a phone number. Trial accounts can't, and this agent calls you instead.

### 3. Get your Deepgram key

In the [Deepgram console](https://console.deepgram.com/), go to **API Keys** and create a key. Copy it now; Deepgram only shows it once.

### 4. Start the tunnel

In a new terminal window:

```bash
ngrok http 3000
```

**You should see** a `Forwarding` line with an `https://…` URL. Copy that URL and leave this window running.

### 5. Fill in your settings

```bash
cp .env.example .env
```

Open `.env` and set these four:

| Setting | What goes there |
|---|---|
| `VONAGE_APP_ID` | The Application ID from step 2 |
| `MY_PHONE_NUMBER` | The mobile number you signed up to Vonage with. Digits only, country code first: `15551234567` |
| `DEEPGRAM_API_KEY` | The key from step 3 |
| `BASE_URL` | The ngrok URL from step 4 |

Leave everything else as it is. `VONAGE_NUMBER` and `SUPPORT_PHONE_NUMBER` stay blank on a trial account.

### 6. Start the agent

```bash
npm run dev
```

**You should see** `Order-status voice agent listening on :3000`. Leave it running.

### 7. Call yourself

In a third terminal window:

```bash
npm run call-me
```

**You should see** `Call … placed. Answer your phone.` Your phone rings, showing caller ID `123456789`. That's the test number Vonage uses on trial accounts.

Answer it. The agent introduces itself. Say:

> "Where is order A1001?"

It looks the order up and tells you it's in transit. Hang up when you're done.

**In the `npm run dev` window**, you'll see the whole conversation go by: what you said, the tool call, how long it took, and finally `outcome=completed`.

### 8. Open the dashboard

```bash
npm run dashboard
```

Open [http://localhost:4000](http://localhost:4000). Your call is under **Recent Calls**. The other panels are empty, and each one tells you the command that fills it.

### 9. Run the loop

Run these in order, and watch the dashboard after each one:

```bash
npm run eval
```

**You should see** `4 passed, 0 failed`. These four hand-written tests are the agent's job description: answer known orders, fall back when the lookup is too slow, treat "not found" as an answer, and hand billing questions to a person. No phone call happens. The runner replays the agent's real decision code with a fake tool answer plugged in.

```bash
npm run seed-calls
```

This loads ten days of made-up call history so there's something to find. **You should see** `10 inserted`.

```bash
npm run review
```

**You should see** a few patterns found and proposals written. On the dashboard, **Proposals** now has cards, each led by a question, like:

> 3 callers asked about returns and got transferred. Is transferring the right behavior, or should this agent handle returns?

Click **Add to Suite** on one. It moves to **Decisions → Working as intended**. Then:

```bash
npm run eval
```

**You should see** one more test than before, all passing. On the dashboard, under **Last Eval Runs**, the newest run shows one more pass than the run beneath it, and the test you just added is the last line, tagged **from calls**. You wrote the other four. That one came from call history.

### 10. Make a pattern of your own

Now give the loop something real to find. Run `npm run call-me` twice more. Both times, say:

> "Hi, I want to cancel my order."

The agent says it'll connect you to support. On a trial account there's no one to transfer to, so just hang up. The handoff is still recorded.

After the **first** cancellation, run `npm run review`. Nothing new. One call isn't a pattern.

After the **second**, run it again. **You should see** a new proposal about cancellations, and its input is exactly what you said. You just wrote a test case by talking to a phone.

---

## 04. Make it yours

### Change the voice

Open `.env` and set:

```
DEEPGRAM_SPEAK_MODEL=aura-2-draco-en
AGENT_VERSION=order-status-v2
```

`aura-2-draco-en` and `aura-2-pandora-en` are British, `aura-2-hyperion-en` is Australian, and there are [about forty more](https://developers.deepgram.com/docs/tts-models). Changing `AGENT_VERSION` labels every call from now on, so you can tell the new agent from the old one.

Settings are read when the server starts, so stop `npm run dev` (Ctrl-C), start it again, and run `npm run call-me`. The new call shows up on the dashboard as `order-status-v2`.

### Try to trip it up

Call it and try these:

| Say | What should happen |
|---|---|
| "Where is order A1002?" | Delivered, with a date |
| "Where is order SLOW123?" | Any ID starting with `SLOW` takes too long. You'll hear the fallback line, not a made-up answer |
| "Where is order XYZ999?" | Not found. That's an answer, not a failure |
| "There's a charge on my card I don't recognize" | Handed off as billing |
| "Can you connect me to Dave? I think he works there" | Handed off as a request for a person. One call is enough for the review loop to propose a test, because a caller asking for a human is always worth a look |
| Ask about two different orders | The second one hits the one-lookup-per-call limit |

Call enough times and run `npm run review` again. Patterns you created will start showing up as questions.

### Break it on purpose

This is what the test suite is for. Open `src/agent/tool-policy.ts` and find the line that starts with `["billing", …`. Delete it, save, and run:

```bash
npm run eval
```

**You should see** red. The test for "I want to dispute a charge" fails, because the agent no longer recognizes a billing question. Picture shipping that change on a Friday. Now put it back:

```bash
git checkout src/agent/tool-policy.ts
```

### Going further

Ideas for after tonight:

- **Point the tool at a real API.** The agent's one tool is a fake order database in `src/tools/order-status.ts`. Swap it for something real with a public API, like weather or train times, and keep the 1.5-second limit and the fallback.
- **Run the review on a schedule.** A weekly `npm run review` that emails you the questions turns this into part of how you work.
- **Put `npm run eval` in CI.** It exits with an error when a test fails, so every change to the agent gets checked before it ships.

The full story behind each piece is in the blog series: [Add Tools and Human Transfer to a Vonage + Deepgram Voice Agent](https://developer.vonage.com/en/blog/add-tools-and-human-transfer-to-a-vonage-deepgram-voice-agent).

---

## 05. Quick reference

### Commands

All run from the repo root.

| Command | What it does |
|---|---|
| `npm install` | Installs the agent and the loops |
| `npm run dev` | Starts the agent server on port 3000 |
| `npm run call-me` | Rings `MY_PHONE_NUMBER` and connects it to the agent |
| `npm run dashboard` | Opens the dashboard on [localhost:4000](http://localhost:4000) |
| `npm run eval` | Runs every test case and reports pass/fail |
| `npm run seed-calls` | Loads ten days of sample call history |
| `npm run review` | Reads the calls and writes proposals |
| `npm test` | Runs the agent's unit tests |

### Key files

| File | What it is |
|---|---|
| `.env` | Your settings and keys. Never committed |
| `src/agent/agent-config.ts` | The agent's instructions and models |
| `src/agent/tool-policy.ts` | Which requests get handed to a person |
| `src/tools/order-status.ts` | The fake order database |
| `loops/eval-cases/seed-cases.json` | The four hand-written test cases |
| `data/calls.db` | Every call, every test, every decision |

### Troubleshooting

**`npm run call-me` says "Set these in .env first: …"**
It lists exactly which settings are missing. Fill them in and try again.

**`Vonage returned 401`**
The Application ID and `private.key` don't match. Check that `private.key` is the file downloaded when you created *this* application, and that it's in the repo folder.

**The call is placed but your phone doesn't ring**
On a trial account, `MY_PHONE_NUMBER` must be the exact number you signed up with: digits only, country code first, no `+` or spaces.

**Your phone rings, but you hear nothing or it hangs up**
Vonage couldn't reach your laptop. Check that ngrok is still running and that `BASE_URL` matches its current URL. If you restarted ngrok, the URL changed: update `BASE_URL`, then restart `npm run dev`.

**`NODE_MODULE_VERSION … requires …`**
The database module was built for a different Node version than the one you're running. That's common if you use nvm. Run `npm rebuild better-sqlite3`, then the same command again inside `loops/`.

**A call doesn't show up on the dashboard**
Calls are recorded when they end. Hang up, and give the dashboard a few seconds to refresh.

**Your trial account can't place calls at all**
Ask the organizer. There are backup credentials for tonight.
