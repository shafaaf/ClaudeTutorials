// Shared authenticated Google API clients, built from the refresh token in .env.
const { google } = require('googleapis');

let cached = null;

function getClients() {
  if (cached) return cached;

  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;

  // Name only what is actually missing. The previous message listed all three
  // regardless, which sent you to re-check values that were already correct.
  const missing = [];
  if (!GOOGLE_CLIENT_ID) missing.push('GOOGLE_CLIENT_ID');
  if (!GOOGLE_CLIENT_SECRET) missing.push('GOOGLE_CLIENT_SECRET');

  if (missing.length) {
    throw new Error(`Missing ${missing.join(' and ')} in server/.env — copy them from your Google Cloud OAuth client.`);
  }
  if (!GOOGLE_REFRESH_TOKEN) {
    throw new Error('Not signed in to Google yet. Run `npm run auth` in server/, approve access, and paste the printed GOOGLE_REFRESH_TOKEN into .env.');
  }

  const auth = new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: GOOGLE_REFRESH_TOKEN });

  cached = {
    calendar: google.calendar({ version: 'v3', auth }),
    gmail: google.gmail({ version: 'v1', auth }),
  };
  return cached;
}

module.exports = { getClients };
