// Pulls articles from a fixed set of reputable feeds.
//
// The outlets are the ones projects/dashboard/README.md already records as
// working well. Each feed declares which dashboard sections it can supply;
// the LLM then picks the important stories within a section. Crucially, the
// LLM may only cite URLs that appear here — that's what makes fabricated or
// homepage links structurally impossible rather than a rule it might forget.

const RSSParser = require('rss-parser');

// 4 days rather than 3: markets go quiet over a weekend, and a Saturday refresh
// on a 3-day window left the Markets section nearly empty.
const MAX_AGE_DAYS = 4;
const MAX_ITEMS_PER_FEED = 15;

const FEEDS = [
  // Broad breaking news — "anything major everyone should know about"
  { outlet: 'NPR', url: 'https://feeds.npr.org/1001/rss.xml', sections: ['majornews'] },
  { outlet: 'CBS News', url: 'https://www.cbsnews.com/latest/rss/main', sections: ['majornews'] },
  // PBS's own /feed/rss/news serves malformed XML ("Attribute without value");
  // the FeedBurner mirror parses cleanly.
  { outlet: 'PBS NewsHour', url: 'https://feeds.feedburner.com/NewsHour', sections: ['majornews', 'everything'] },
  { outlet: 'CBC', url: 'https://www.cbc.ca/webfeed/rss/rss-topstories', sections: ['majornews', 'everything'] },

  // Tech, AI & research
  { outlet: 'TechCrunch', url: 'https://techcrunch.com/feed/', sections: ['tech'] },
  { outlet: 'CNBC Technology', url: 'https://www.cnbc.com/id/19854910/device/rss/rss.html', sections: ['tech'] },

  // Markets. WSJ's RSSMarketsMain feed is deliberately absent — it still
  // responds but has served nothing newer than Jan 2025.
  { outlet: 'CNBC Markets', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html', sections: ['markets'] },
  { outlet: 'CNBC Investing', url: 'https://www.cnbc.com/id/15839069/device/rss/rss.html', sections: ['markets'] },
  { outlet: 'Yahoo Finance', url: 'https://finance.yahoo.com/news/rssindex', sections: ['markets'] },

  // Everything else: politics & economy, wars, jobs market
  { outlet: 'NPR Politics', url: 'https://feeds.npr.org/1014/rss.xml', sections: ['everything'] },
  { outlet: 'NPR Economy', url: 'https://feeds.npr.org/1017/rss.xml', sections: ['everything'] },
  { outlet: 'CBC Politics', url: 'https://www.cbc.ca/webfeed/rss/rss-politics', sections: ['everything'] },
  { outlet: 'The Daily Star', url: 'https://www.thedailystar.net/rss.xml', sections: ['everything'] },
];

function cleanSnippet(item) {
  const raw = item.contentSnippet || item.content || item.summary || '';
  return String(raw).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
}

async function fetchFeed(parser, feed, cutoff) {
  try {
    const parsed = await parser.parseURL(feed.url);
    return (parsed.items || [])
      .slice(0, MAX_ITEMS_PER_FEED)
      .map((item) => {
        const published = item.isoDate || item.pubDate;
        return {
          title: (item.title || '').trim(),
          link: item.link,
          snippet: cleanSnippet(item),
          publishedAt: published ? new Date(published).toISOString() : null,
          outlet: feed.outlet,
          sections: feed.sections,
        };
      })
      .filter((a) => a.title && a.link)
      // Stale items crowd out real news and make the page feel repetitive.
      .filter((a) => !a.publishedAt || new Date(a.publishedAt) >= cutoff);
  } catch (err) {
    // A single dead feed must never fail the whole refresh.
    console.error(`[news] ${feed.outlet} failed: ${err.message}`);
    return [];
  }
}

async function fetchNews() {
  const parser = new RSSParser({ timeout: 15000 });
  const cutoff = new Date(Date.now() - MAX_AGE_DAYS * 24 * 3600 * 1000);

  const results = await Promise.all(FEEDS.map((f) => fetchFeed(parser, f, cutoff)));
  const all = results.flat();

  // Same story syndicated twice — keep the first.
  const seen = new Set();
  const deduped = all.filter((a) => {
    if (seen.has(a.link)) return false;
    seen.add(a.link);
    return true;
  });

  // Group by section for the incremental-refresh diff in cache.js.
  const bySection = { majornews: [], tech: [], markets: [], everything: [] };
  for (const article of deduped) {
    for (const section of article.sections) {
      if (bySection[section]) bySection[section].push(article);
    }
  }

  for (const key of Object.keys(bySection)) {
    bySection[key].sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  }

  return { bySection, all: deduped };
}

module.exports = { fetchNews, FEEDS };
