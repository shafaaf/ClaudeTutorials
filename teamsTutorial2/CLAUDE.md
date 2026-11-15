# teamsTutorial2

Pro/con debate research team tutorial. See `README.md` for the full explanation.

## Roles

- `.claude/agents/advocate.md` — subagent, argues FOR the topic
- `.claude/agents/skeptic.md` — subagent, argues AGAINST the topic
- Main agent (this session) — moderator: runs both rounds, synthesizes the final report

## Ground rules for the main agent

- **Never launch `advocate`/`skeptic` without an explicit topic from the user.** The
  `/debate <topic>` command is the only entry point that should trigger them.
- Round 1 launches (`advocate` + `skeptic`) must go out as parallel `Agent` calls in a
  single message — not sequential turns.
- Round 2 must reuse the *same* named agents via `SendMessage` (so each side keeps its
  own research context), not fresh `Agent` launches.
- Output for a debate run always lives under `reports/<topic-slug>/` — see `README.md`
  for the exact layout (`advocate/findings.md`, `skeptic/findings.md`, `final-report.md`).
- Default output is markdown files in `reports/`, not an Artifact — only publish as an
  Artifact if the user asks for one.
