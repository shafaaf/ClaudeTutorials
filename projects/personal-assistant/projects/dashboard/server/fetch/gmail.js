// Fetches recent inbox AND sent threads with full message bodies.
//
// This is deliberately richer than the archived prototype's version, which only
// listed unread inbox subjects. The Needs Attention criteria in
// projects/dashboard/README.md require judging whether a thread is *genuinely
// unresolved* — who spoke last, whether an ask was answered. That judgment needs
// the actual conversation, so this layer hands over whole threads and makes no
// include/exclude decision itself.

const { getClients } = require('../lib/google');

// The backfill covers ~30 days, so it needs far more headroom than an
// incremental run, which usually returns a handful of threads.
const MAX_THREADS_BACKFILL = 60;
const MAX_THREADS_INCREMENTAL = 25;
const MAX_MESSAGES_PER_THREAD = 6;
const MAX_BODY_CHARS = 1200;

// How far back a cold start looks.
const BACKFILL_DAYS = 30;

// Gmail's `after:` is date-granular, not timestamp-granular. Without an overlap
// buffer, mail arriving later on the same day as a sync would fall in the gap
// between "after today" and the next sync and never be seen.
const OVERLAP_DAYS = 1;

function header(headers, name) {
  const h = (headers || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}

function decodeBase64Url(data) {
  if (!data) return '';
  return Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

// Walk the MIME tree and prefer text/plain; fall back to de-tagged text/html.
function extractBody(payload) {
  if (!payload) return '';

  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  if (payload.parts?.length) {
    for (const part of payload.parts) {
      const found = extractBody(part);
      if (found) return found;
    }
  }

  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return decodeBase64Url(payload.body.data)
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
  }

  return '';
}

function cleanBody(raw) {
  return raw
    // Drop quoted reply chains — they balloon token count and add nothing,
    // since the earlier messages are already in the thread separately.
    .split(/^On .*wrote:$/m)[0]
    .split(/^-{2,}\s*Original Message\s*-{2,}/m)[0]
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, MAX_BODY_CHARS);
}

async function fetchThreads(gmail, query, label, maxThreads) {
  let list;
  try {
    const { data } = await gmail.users.threads.list({
      userId: 'me', q: query, maxResults: maxThreads,
    });
    list = data.threads || [];
  } catch (err) {
    console.error(`[gmail] ${label} list failed: ${err.message}`);
    return [];
  }

  const threads = [];
  for (const stub of list) {
    try {
      const { data } = await gmail.users.threads.get({
        userId: 'me', id: stub.id, format: 'full',
      });

      const all = data.messages || [];
      if (!all.length) continue;

      const messages = all
        .slice(-MAX_MESSAGES_PER_THREAD)
        .map((msg) => {
          const h = msg.payload?.headers;
          return {
            from: header(h, 'From'),
            to: header(h, 'To'),
            date: header(h, 'Date'),
            body: cleanBody(extractBody(msg.payload)),
            isFromMe: (msg.labelIds || []).includes('SENT'),
          };
        });

      const last = all[all.length - 1];

      threads.push({
        threadId: stub.id,
        subject: header(all[0]?.payload?.headers, 'Subject') || '(no subject)',
        href: `https://mail.google.com/mail/u/0/#inbox/${stub.id}`,
        source: label,
        messageCount: all.length,
        lastMessageFromMe: messages[messages.length - 1].isFromMe,
        // Identifies the exact state of the conversation. If this is unchanged
        // since the last sync, nothing has happened and the thread does not
        // need to be re-read by the model. Derived from the full message list,
        // not the truncated one, so trimming bodies can't affect it.
        fingerprint: `${last.id}:${all.length}`,
        lastActivityAt: last.internalDate
          ? new Date(Number(last.internalDate)).toISOString()
          : null,
        messages,
      });
    } catch (err) {
      console.error(`[gmail] thread ${stub.id} failed: ${err.message}`);
    }
  }
  return threads;
}

// Gmail wants YYYY/MM/DD for `after:`.
function gmailDate(d) {
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

// Builds the time window for this run.
//
// Cold start reaches back BACKFILL_DAYS. After that we only ask for threads
// touched since the last sync, which is what keeps a daily refresh from
// re-reading (and re-paying for) a month of unchanged mail. Gmail matches
// *threads containing* a message in range, so a three-week-old conversation
// that got a reply this morning still comes back — dormant ones don't.
function buildWindow(since) {
  if (!since) {
    return { clause: `newer_than:${BACKFILL_DAYS}d`, mode: 'backfill', maxThreads: MAX_THREADS_BACKFILL };
  }
  const from = new Date(since.getTime() - OVERLAP_DAYS * 24 * 3600 * 1000);
  return { clause: `after:${gmailDate(from)}`, mode: 'incremental', maxThreads: MAX_THREADS_INCREMENTAL };
}

async function fetchMail({ since = null } = {}) {
  const { gmail } = getClients();
  const { clause, mode, maxThreads } = buildWindow(since);

  // Category filters drop promo/social noise at the API level so the model
  // never has to reason about it. README also tells it to discard marketing.
  const [inbox, sent] = await Promise.all([
    fetchThreads(gmail, `in:inbox ${clause} -category:promotions -category:social`, 'inbox', maxThreads),
    fetchThreads(gmail, `in:sent ${clause}`, 'sent', maxThreads),
  ]);

  // A thread can appear on both sides; keep one copy.
  const seen = new Set();
  const threads = [...inbox, ...sent].filter((t) => {
    if (seen.has(t.threadId)) return false;
    seen.add(t.threadId);
    return true;
  });

  console.log(`[gmail] ${mode} query "${clause}" -> ${threads.length} thread(s)`);
  return { threads, mode, query: clause };
}

// Checks whether tracked threads are still sitting in the inbox. `in:inbox`
// stops matching a thread the moment it's archived, so a thread that just
// disappears from a fetch is ambiguous on its own — it could mean archived,
// or it could mean simply no message in-window. This makes the check
// explicit with a cheap minimal-format read (labelIds only, no bodies).
async function checkArchived(gmail, threadIds) {
  const results = [];
  for (const id of threadIds) {
    try {
      const { data } = await gmail.users.threads.get({ userId: 'me', id, format: 'minimal' });
      const stillInInbox = (data.messages || []).some((m) => (m.labelIds || []).includes('INBOX'));
      results.push({ threadId: id, archived: !stillInInbox });
    } catch (err) {
      // A 404 means the thread itself is gone (deleted) — treat that as
      // archived too. Any other failure (rate limit, network) is left alone
      // rather than guessed at, so a hiccup can't silently drop tracking.
      const status = err?.code || err?.response?.status;
      if (status === 404) {
        results.push({ threadId: id, archived: true });
      } else {
        console.error(`[gmail] archive check for thread ${id} failed: ${err.message}`);
        results.push({ threadId: id, archived: false });
      }
    }
  }
  return results;
}

module.exports = { fetchMail, checkArchived, buildWindow, BACKFILL_DAYS, OVERLAP_DAYS };
