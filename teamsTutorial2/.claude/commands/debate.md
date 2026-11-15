---
description: Run a two-sided pro/con research debate on a topic and publish a balanced report
argument-hint: <topic>
---

You are orchestrating a two-sided debate research workflow between the `advocate` and
`skeptic` subagents on the topic: **$ARGUMENTS**

If no topic was given, stop and ask the user for one — do not invent a topic or launch
any subagents without one.

## Steps

1. **Set up the run folder.** Slugify the topic (lowercase, spaces/punctuation → hyphens,
   strip anything else) into `<slug>`. Create:
   - `reports/<slug>/advocate/`
   - `reports/<slug>/skeptic/`

2. **Round 1 — opening positions (parallel).** In a single message, launch two `Agent`
   calls at once:
   - `subagent_type: "advocate"`, `name: "advocate-<slug>"`, prompt: the topic, and the
     exact file path `reports/<slug>/advocate/findings.md` to write Round 1 to.
   - `subagent_type: "skeptic"`, `name: "skeptic-<slug>"`, prompt: the topic, and the
     exact file path `reports/<slug>/skeptic/findings.md` to write Round 1 to.
   Both prompts must be self-contained (these agents start with no context) — include the
   full topic and instructions to research it and write their opening position per their
   own agent instructions.

3. **Wait for both Round 1 reports**, then read each agent's summary of its position.

4. **Round 2 — rebuttal (parallel).** In a single message, send `SendMessage` to both
   named agents at once:
   - To `advocate-<slug>`: include the skeptic's Round 1 position verbatim/summarized,
     ask it to append a Round 2 rebuttal to its own `findings.md`.
   - To `skeptic-<slug>`: include the advocate's Round 1 position verbatim/summarized,
     ask it to append a Round 2 rebuttal to its own `findings.md`.

5. **Wait for both Round 2 reports.**

6. **Synthesize.** Read the final `reports/<slug>/advocate/findings.md` and
   `reports/<slug>/skeptic/findings.md` in full. Write `reports/<slug>/final-report.md`:
   - Short intro naming the topic and the two roles.
   - The strongest point(s) from each side.
   - Where the two sides directly clashed in Round 2, and who addressed it better.
   - Your own balanced take/verdict as the moderator — this should be a real synthesis,
     not "there are good points on both sides."

7. **Report back to the user** with the three file paths (`advocate/findings.md`,
   `skeptic/findings.md`, `final-report.md`) and a one-paragraph summary of the verdict.
   Do not publish as an Artifact unless the user asks — the default output is the
   markdown files in `reports/<slug>/`.
