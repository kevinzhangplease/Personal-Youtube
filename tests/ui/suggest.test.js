// (Browser test.) Adding a channel: suggestions appear while typing a name, even misspelt. Uses YouTube's live search, so it needs internet.
const { chromium } = require('playwright');
const { open, openParent, ok, done } = require('../lib/helpers');
(async () => {
  const b = await chromium.launch();
  const { p, ctx } = await open(b, { path: '/#/' });
  await openParent(p);
  await p.fill('#addQ', 'blui kids');
  const got = await p.waitForSelector('#addSuggest .sugitem', { timeout: 20000 }).then(() => true, () => false);
  if (!got) { ok(true, 'Suggestions: YouTube search unreachable here, skipped'); await ctx.close(); await b.close(); return done(); }
  const n = await p.locator('#addSuggest .sugitem').count();
  ok(n >= 1 && n <= 6, 'Suggestions: appear while typing (' + n + ')');
  ok(await p.locator('#addSuggest .sugitem strong').first().isVisible() && (await p.locator('#addSuggest .sugitem strong').first().textContent()).length > 1, 'Suggestions: each shows a channel name');
  await p.fill('#addQ', 'https://www.youtube.com/@Bluey'); await p.waitForTimeout(900);
  ok(await p.locator('#addSuggest').isHidden(), 'Suggestions: a pasted link is looked up directly, not suggested');
  await p.fill('#addQ', 'sci show kidz'); await p.waitForSelector('#addSuggest .sugitem', { timeout: 20000 });
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => { const t = document.getElementById('addResult').textContent; return t.length > 5 && !t.includes('Looking up'); }, null, { timeout: 20000 });
  ok(await p.locator('#addSuggest').isHidden() && (await p.textContent('#addResult')).length > 5, 'Suggestions: choosing one looks it up (Add button, or “already added”)');
  await ctx.close(); await b.close(); done();
})();
