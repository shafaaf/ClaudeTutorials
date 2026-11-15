# teamsTutorial2 — Pro/Con Debate Research Team

A Claude Code tutorial project demonstrating **parallel subagent orchestration**: two
subagents research the same topic from opposite, deliberately partisan angles, go back
and forth rebutting each other, and the main agent synthesizes a balanced final report.

This is a working example of:
- Launching multiple subagents **in parallel** (single message, multiple `Agent` calls)
- **Continuing** a specific named subagent later (`SendMessage`) instead of starting fresh
- The main agent acting as **moderator/synthesizer** rather than doing the research itself

## The team

| Role | Agent | Job |
|---|---|---|
| For | `advocate` (`.claude/agents/advocate.md`) | Builds the strongest possible case *in favor* of the topic |
| Against | `skeptic` (`.claude/agents/skeptic.md`) | Builds the strongest possible case *against* the topic |
| Moderator | main agent (this Claude Code session) | Runs the rounds, reads both sides, writes the final synthesis |

Both subagents are told, explicitly, that this is a disclosed rhetorical exercise
(steelmanning both sides) — they must still cite real, checkable evidence and never
fabricate sources or facts to win the argument.

## How it runs

`/debate <topic>` (see `.claude/commands/debate.md`) drives two rounds:

1. **Round 1 — opening positions (parallel).** The main agent launches `advocate` and
   `skeptic` at the same time, each researching the topic independently and writing its
   own findings file.
2. **Round 2 — rebuttal (parallel).** The main agent hands each agent the *other side's*
   round-1 position and asks it to rebut it directly, appending to its own findings file.
3. **Synthesis.** The main agent reads both finished findings files and writes a balanced
   final report — not just "on one hand / on the other hand," but calling out where the
   two sides actually clashed and giving its own take.

## Output layout

Each run creates a folder under `reports/` named after the topic:

```
reports/<topic-slug>/
  advocate/
    findings.md      # advocate's methodology + Round 1 position + Round 2 rebuttal
  skeptic/
    findings.md      # skeptic's methodology + Round 1 position + Round 2 rebuttal
  final-report.md    # main agent's synthesis and verdict
```

`findings.md` always starts with a **Methodology** section explaining how that agent
researched the topic (what it searched, what sources it weighed), so the reasoning is
auditable, not just the conclusion.

## Usage

```
/debate "should remote work be the default for software teams"
```

Then check `reports/<slug>/final-report.md` for the synthesis, or the two `advocate/` /
`skeptic/` folders for the full research trail behind it.
