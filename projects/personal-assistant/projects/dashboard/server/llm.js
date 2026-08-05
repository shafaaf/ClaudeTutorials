// The only place an LLM is involved.
//
// Everything it receives is fetched data; everything it returns is validated
// before it reaches the frontend. Two guarantees matter here:
//
//   1. Source URLs are checked against the set of URLs actually fetched, so a
//      fabricated or homepage link is rejected rather than rendered.
//   2. Market figures are supplied as data and echoed, never recalled — the
//      model writes the sentence around numbers it was handed.

const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = 'claude-sonnet-5';
const README_PATH = path.join(__dirname, '..', 'README.md');

const SECTION_BRIEFS = {
  majornews: {
    title: 'Major News',
    guidance:
      'Anything breaking and major that everyone should know about — not disaster-specific. ' +
      'Big, consequential, widely-relevant stories. Skip routine political process and celebrity news.',
  },
  tech: {
    title: 'Tech, AI & Research',
    guidance: 'Tech industry moves plus AI/ML research developments. Substance over product announcements.',
  },
  markets: {
    title: 'Stocks & Markets',
    guidance:
      'Big tech stocks and Bitcoin. Read-only summary — never suggest, recommend, or imply a trade, ' +
      'and never give investment advice. Use ONLY the quote figures provided; do not recall prices from memory.',
  },
  everything: {
    title: 'Everything Else',
    guidance:
      'Grouped under subheadings. Use exactly these, and only those with real material: ' +
      '"Politics & Economy" (USA, Canada, Bangladesh — major developments only), ' +
      '"Wars & Global Affairs", "Jobs Market" (tech-weighted but not exclusive).',
  },
};

let client = null;
function getClient() {
  if (client) return client;
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Missing ANTHROPIC_API_KEY in .env — needed to write the news and Needs Attention text.');
  }
  client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

// Pull the criteria out of the README rather than restating them here, so the
// documented rules and the enforced rules cannot drift apart.
function readCriteria(headingPrefix) {
  try {
    const md = fs.readFileSync(README_PATH, 'utf8');
    const lines = md.split('\n');
    const start = lines.findIndex((l) => l.startsWith('## ') && l.includes(headingPrefix));
    if (start === -1) return '';
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      if (lines[i].startsWith('## ')) { end = i; break; }
    }
    return lines.slice(start, end).join('\n').trim();
  } catch {
    return '';
  }
}

// A tool schema declaring `type: array` does not guarantee an array comes back:
// the model sometimes returns the JSON-encoded string instead. That is easy to
// miss because String.prototype.slice exists, so the failure surfaces later as
// "items.filter is not a function". Normalise once, here.
function asArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

// The SDK throws with a raw JSON body attached, which surfaces in the UI as an
// unreadable blob. Translate the cases that actually happen into something that
// tells you what to go and do.
function friendlyApiError(err) {
  const status = err?.status;
  const type = err?.error?.error?.type;
  const raw = String(err?.message || '');

  if (status === 401 || type === 'authentication_error') {
    return new Error('Anthropic rejected the API key — it may have been deleted or rotated. Put a current key in server/.env and restart the server.');
  }
  if (status === 400 && /credit balance/i.test(raw)) {
    return new Error('Anthropic account is out of credits. Top up at console.anthropic.com → Plans & Billing.');
  }
  if (status === 429) {
    return new Error('Anthropic rate limit hit. Wait a minute and try again.');
  }
  if (status >= 500) {
    return new Error(`Anthropic API is having trouble (HTTP ${status}). Try again shortly.`);
  }
  return err;
}

async function callTool({ system, prompt, toolName, schema, maxTokens = 3000 }) {
  let res;
  try {
    res = await getClient().messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      tools: [{ name: toolName, description: `Return the ${toolName} result.`, input_schema: schema }],
      tool_choice: { type: 'tool', name: toolName },
      messages: [{ role: 'user', content: prompt }],
    });
  } catch (err) {
    throw friendlyApiError(err);
  }
  const block = res.content.find((c) => c.type === 'tool_use');
  if (!block) throw new Error('model returned no structured output');
  return block.input;
}

/* ---------------------------------------------------------------- sections */

const POINT_SCHEMA = {
  type: 'object',
  properties: {
    text: { type: 'string', description: 'The visible headline. Short, plain-language, engaging, never clickbait. No stacked numbers or jargon.' },
    detail: { type: 'string', description: '2-3 sentence plain-language expansion.' },
    example: { type: 'string', description: 'One concrete example that makes it real.' },
    sourceName: { type: 'string', description: 'Outlet name.' },
    sourceUrl: { type: 'string', description: 'MUST be copied exactly from an article URL provided in the prompt.' },
  },
  required: ['text', 'detail', 'example', 'sourceName', 'sourceUrl'],
};

function sectionSchema(section) {
  if (section === 'everything') {
    return {
      type: 'object',
      properties: {
        groups: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              subheading: { type: 'string' },
              points: { type: 'array', items: POINT_SCHEMA },
            },
            required: ['subheading', 'points'],
          },
        },
      },
      required: ['groups'],
    };
  }
  return {
    type: 'object',
    properties: { points: { type: 'array', items: POINT_SCHEMA } },
    required: ['points'],
  };
}

function renderArticles(articles) {
  return articles
    .map((a, i) => `[${i + 1}] ${a.outlet} — ${a.title}\n    url: ${a.link}\n    ${a.snippet}`)
    .join('\n\n');
}

function renderQuotes(quotes) {
  if (!quotes?.length) return '';
  const rows = quotes
    .map((q) => `  ${q.symbol} (${q.name}): $${q.price}, ${q.changePct >= 0 ? '+' : ''}${q.changePct}% vs prior close $${q.priorClose ?? 'n/a'}`)
    .join('\n');
  return `\nLIVE QUOTE DATA (use these exact figures; do not recall prices from memory):\n${rows}\n`;
}

function collectPoints(result, section) {
  return section === 'everything'
    ? asArray(result.groups).flatMap((g) => asArray(g.points))
    : asArray(result.points);
}

async function generateSection(section, articles, quotes) {
  const brief = SECTION_BRIEFS[section];
  const allowed = new Set(articles.map((a) => a.link));

  const system = [
    "You write the news digests for Shafaaf's personal dashboard.",
    'Tone: plain language, direct, engaging, never sensationalized or clickbait.',
    'The whole page must be readable in under 20 minutes — that is a cap, not a target.',
    '',
    'Formatting rules from the project README (authoritative):',
    readCriteria('News Sections'),
    '',
    'HARD CONSTRAINT: every sourceUrl you return must be copied character-for-character from a',
    'url: line in the article list. Never invent a URL, never link a homepage or category page,',
    'never modify a URL. If you cannot source a claim from the list, leave the claim out.',
  ].join('\n');

  const count = section === 'everything' ? '2-3 points per subheading' : '4-6 points';
  const prompt = [
    `SECTION: ${brief.title}`,
    `WHAT BELONGS HERE: ${brief.guidance}`,
    '',
    `Write ${count}. Pick the most consequential stories; ignore the rest.`,
    renderQuotes(quotes),
    '',
    'ARTICLES AVAILABLE:',
    renderArticles(articles),
  ].join('\n');

  const schema = sectionSchema(section);

  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await callTool({
      system, prompt, toolName: 'emit_section', schema,
      maxTokens: section === 'everything' ? 4000 : 3000,
    });

    const points = collectPoints(result, section);
    const bad = points.filter((p) => !allowed.has(p.sourceUrl));

    if (!bad.length && points.length) {
      // `payload` is what gets cached and rendered — already normalised, so no
      // caller has to re-handle the string-instead-of-array case.
      const payload = section === 'everything'
        ? asArray(result.groups).map((g) => ({ subheading: g.subheading, points: asArray(g.points) }))
        : points;
      return { ok: true, payload, points };
    }

    console.error(
      `[llm] ${section} attempt ${attempt}: ${bad.length} invalid source URL(s)` +
      (bad.length ? ` — e.g. ${bad[0].sourceUrl}` : ' / empty result')
    );
  }

  return { ok: false, payload: [], points: [] };
}

/* ---------------------------------------------------------- needs attention */

// Needs Attention is a tracker. Only threads whose fingerprint changed since the
// last sync are sent here — everything else keeps the verdict it already had, so
// a daily refresh costs a fraction of a full re-read.

const GROUPS = ['waiting_on_you', 'waiting_on_them'];

// A 30-day backfill can turn up 100+ threads. Asking for a verdict on all of
// them in one call overflows max_tokens and comes back unusable, so the work is
// split into batches small enough to answer completely and reliably. An
// incremental run normally fits in a single batch.
const BATCH_SIZE = 15;

const ATTENTION_SCHEMA = {
  type: 'object',
  properties: {
    threads: {
      type: 'array',
      description: 'One entry per thread you were given. Every thread must appear exactly once.',
      items: {
        type: 'object',
        properties: {
          threadId: { type: 'string', description: 'Copied exactly from the threadId given for that thread.' },
          verdict: {
            type: 'string',
            enum: ['waiting_on_you', 'waiting_on_them', 'resolved', 'ignore'],
            description: 'waiting_on_you = someone asked Shafaaf and he has not replied. waiting_on_them = he wrote and nobody replied. resolved = the loose end is genuinely closed. ignore = promotional/automated/no real ask.',
          },
          title: { type: 'string', description: 'Short human label, usually the subject plus who it is with.' },
          sentence: { type: 'string', description: 'One sentence: who, and the concrete ask or what is being waited on.' },
          priority: {
            type: 'string',
            enum: ['high', 'medium', 'low'],
            description:
              'Weigh time-sensitivity and consequence over dollar value — a routine transactional email ' +
              'is not high just because money is mentioned. But let a concrete dollar amount above the ' +
              "README's threshold raise an otherwise-routine item to medium/high. Only meaningful for " +
              'waiting_on_you / waiting_on_them verdicts; still return something reasonable for resolved/ignore.',
          },
        },
        required: ['threadId', 'verdict', 'title', 'sentence', 'priority'],
      },
    },
    milestones: {
      type: 'array',
      maxItems: 5,
      description: 'Genuinely important upcoming calendar events. Empty is fine and common.',
      items: {
        type: 'object',
        properties: {
          href: { type: 'string', description: 'Copied exactly from the href given for that event.' },
          title: { type: 'string' },
          sentence: { type: 'string', description: 'One sentence: when it is and why it matters.' },
        },
        required: ['href', 'title', 'sentence'],
      },
    },
  },
  required: ['threads', 'milestones'],
};

function renderThreads(threads) {
  return threads.map((t) => {
    const msgs = t.messages.map((m) =>
      `    ${m.isFromMe ? 'SHAFAAF' : m.from} (${m.date}):\n      ${m.body.replace(/\n/g, '\n      ').slice(0, 700)}`
    ).join('\n');
    return [
      `- threadId: ${t.threadId}`,
      `  subject: "${t.subject}"`,
      `  ${t.messageCount} message(s); last message ${t.lastMessageFromMe ? 'FROM Shafaaf' : 'TO Shafaaf'}`,
      msgs,
    ].join('\n');
  }).join('\n\n') || '  (none)';
}

function renderUpcoming(events) {
  return events.map((e) =>
    `- ${e.dateLabel} ${e.timeLabel} — ${e.title} (calendar: ${e.calendarName})\n    href: ${e.href}`
  ).join('\n') || '  (none)';
}

// `changed` = threads that actually moved. `upcoming` = next 14 days of events.
// `existing` = what is already on the card, so the model can see what it is
// revising rather than judging in a vacuum.
async function generateAttention({ changed = [], upcoming = [], existing = [] } = {}) {
  const allowedHrefs = new Set(upcoming.map((e) => e.href).filter(Boolean));

  const system = [
    "You maintain the Needs Attention card on Shafaaf's dashboard.",
    'Apply these criteria from the project README exactly — they are authoritative:',
    '',
    readCriteria('Needs Attention'),
    '',
    'HARD CONSTRAINTS:',
    '- Every threadId you return must be copied exactly from a threadId given below.',
    '- Return every thread you were given exactly once, each with a verdict.',
    '- Every milestone href must be copied exactly from an href line below.',
    '- Never invent a thread, an event, or a link.',
    '- Most threads are noise and should be "ignore". Only a handful will be real.',
    '',
    'Use "ignore" for promotional mail, newsletters, receipts and automated notices.',
    'Use "resolved" only when the loose end is genuinely closed — a reply that merely',
    'acknowledges ("will look into it") does not resolve anything.',
  ].join('\n');

  const existingLines = existing.length
    ? existing.map((e) => `- ${e.threadId}: [${e.group}] ${e.title}`).join('\n')
    : '  (nothing tracked yet)';

  // One batch of threads. Milestones are only requested on the first batch —
  // the calendar doesn't change between batches, so asking repeatedly would
  // just pay for the same answer several times.
  async function runBatch(batch, withMilestones) {
    const ids = new Set(batch.map((t) => t.threadId));

    const prompt = [
      'ALREADY ON THE CARD (context — unchanged unless they also appear below):',
      existingLines, '',
      'THREADS THAT CHANGED SINCE THE LAST SYNC (judge each one):',
      renderThreads(batch), '',
      withMilestones
        ? 'UPCOMING CALENDAR EVENTS, NEXT 14 DAYS (pick only the genuinely important ones):'
        : 'UPCOMING CALENDAR EVENTS: (already handled — return an empty milestones array)',
      withMilestones ? renderUpcoming(upcoming) : '  (none)',
    ].join('\n');

    for (let attempt = 1; attempt <= 2; attempt++) {
      const result = await callTool({
        system, prompt, toolName: 'emit_attention',
        schema: ATTENTION_SCHEMA, maxTokens: 8000,
      });

      const threads = asArray(result.threads).filter((t) => ids.has(t.threadId));
      const milestones = withMilestones
        ? asArray(result.milestones).filter((m) => allowedHrefs.has(m.href)).slice(0, 5)
        : [];

      if (threads.length) {
        const missing = batch.length - threads.length;
        if (missing > 0) {
          // Not fatal: refresh.js records unjudged threads as ignored so they
          // don't come back and get paid for on every future refresh.
          console.warn(`[llm] attention batch: ${missing} of ${batch.length} thread(s) not returned`);
        }
        return { ok: true, threads, milestones };
      }

      console.error(`[llm] attention batch attempt ${attempt}: no recognised threads returned`);
    }
    return { ok: false, threads: [], milestones: [] };
  }

  const batches = [];
  for (let i = 0; i < changed.length; i += BATCH_SIZE) batches.push(changed.slice(i, i + BATCH_SIZE));
  if (!batches.length) batches.push([]);

  const allThreads = [];
  let milestones = [];
  let calls = 0;
  let anyOk = false;

  for (const [i, batch] of batches.entries()) {
    const out = await runBatch(batch, i === 0);
    calls += 1;
    if (out.ok) {
      anyOk = true;
      allThreads.push(...out.threads);
      if (i === 0) milestones = out.milestones;
    }
  }

  return { ok: anyOk, threads: allThreads, milestones, calls };
}

module.exports = { generateSection, generateAttention, GROUPS, SECTION_BRIEFS, MODEL };
