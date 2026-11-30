// Where the channel list lives.
//  - On Vercel (BLOB_READ_WRITE_TOKEN present): one PRIVATE file in Vercel Blob.
//  - Locally (testing): a file at .data/config.json
const fs = require('fs');
const path = require('path');

const KEY = 'kids-youtube/config.json';
const LOCAL = path.join(__dirname, '..', '.data', 'config.json');
const useBlob = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

const EMPTY = () => ({ pin: null, categories: [], channels: [], favourites: [], dailyMinutes: 0, approved: [], hidden: [], picks: [], settings: null });

async function readConfig() {
  try {
    if (useBlob()) {
      const { get } = require('@vercel/blob');
      const r = await get(KEY, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return EMPTY();
      const text = await new Response(r.stream).text();
      return { ...EMPTY(), ...JSON.parse(text) };
    }
    return { ...EMPTY(), ...JSON.parse(fs.readFileSync(LOCAL, 'utf8')) };
  } catch (e) {
    if (e && (e.code === 'ENOENT' || /not.?found/i.test(e.name || ''))) return EMPTY();
    throw e;
  }
}

async function writeConfig(cfg) {
  if (process.env.VERCEL && !useBlob()) {
    const e = new Error('NO_STORAGE'); e.code = 'NO_STORAGE'; throw e;
  }
  const body = JSON.stringify(cfg);
  if (useBlob()) {
    const { put } = require('@vercel/blob');
    await put(KEY, body, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
    return;
  }
  fs.mkdirSync(path.dirname(LOCAL), { recursive: true });
  fs.writeFileSync(LOCAL, body);
}

module.exports = { readConfig, writeConfig };
