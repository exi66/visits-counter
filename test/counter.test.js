process.env.DB_PATH = ":memory:";
process.env.ALLOWED_HOSTS = "example.com";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const app = require("../app");
const knex = require("../db");

let server;
let base;

before(async () => {
  await knex.migrate.latest();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await knex.destroy();
});

const hit = (key, { referer = "https://example.com/page", query = "" } = {}) =>
  fetch(`${base}/counter/${key}${query}`, {
    headers: referer ? { Referer: referer } : {},
  });

test("increments the counter and returns an uncacheable SVG", async () => {
  const first = await hit("basic");
  assert.equal(first.status, 200);
  assert.match(first.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(first.headers.get("cache-control"), /no-store/);
  assert.match(await first.text(), />1<\/text>/);

  const second = await hit("basic");
  assert.match(await second.text(), />2<\/text>/);
});

test("concurrent hits are all counted and stored in one row", async () => {
  await Promise.all(Array.from({ length: 25 }, () => hit("concurrent")));
  const rows = await knex("counters").where({ url: "concurrent" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].visits, 25);
});

test("referrer check", async (t) => {
  const cases = [
    ["https://example.com/", 200],
    ["https://blog.example.com/post", 200],
    [null, 403],
    ["not a url", 403],
    ["https://evil.com/?example.com", 403],
    ["https://example.com.evil.com/", 403],
    ["https://notexample.com/", 403],
  ];
  for (const [referer, status] of cases) {
    await t.test(String(referer), async () => {
      const res = await hit("referrer", { referer });
      assert.equal(res.status, status);
    });
  }
});

test("rejects too long keys", async () => {
  const res = await hit("a".repeat(256));
  assert.equal(res.status, 400);
});

test("sanitizes color", async () => {
  const bad = await hit("params", { query: '?color="><script>' });
  assert.match(await bad.text(), /stroke="black"/);

  const good = await hit("params", { query: "?color=%23ff0000" });
  assert.match(await good.text(), /stroke="#ff0000"/);
});

test("size sets the text size and the image follows it", async (t) => {
  // the image is 24 / 18.898 times as high as the text
  const cases = [
    ["", "13.9697"],
    ["?size=18.898px", "24"],
    ["?size=18.898", "24"],
    ["?size=1rem", "20.3196"],
    ["?size=1.5REM", "30.4794"],
    ["?size=16px", "20.3196"],
    ["?size=99999px", "1269.9757"],
    ["?size=999rem", "1269.9757"],
    ["?size=0rem", "1.27"],
    ["?size=2em", "13.9697"],
    ['?size="><script>', "13.9697"],
  ];
  for (const [query, height] of cases) {
    await t.test(query || "default", async () => {
      const svg = await (await hit("size", { query })).text();
      assert.ok(svg.includes(`height="${height}"`), svg);
    });
  }
});

test("width grows with the number", async () => {
  const width = async () => {
    const svg = await (await hit("width")).text();
    return parseFloat(svg.match(/<svg width="([^"]+)"/)[1]);
  };
  const short = await width();
  await knex("counters").where({ url: "width" }).update({ visits: 12345 });
  assert.ok((await width()) > short);
});

test("align defaults to left", async (t) => {
  const cases = [
    ["", "xMinYMid"],
    ["?align=left", "xMinYMid"],
    ["?align=center", "xMidYMid"],
    ["?align=right", "xMaxYMid"],
    ["?align=constructor", "xMinYMid"],
  ];
  for (const [query, value] of cases) {
    await t.test(query || "default", async () => {
      const svg = await (await hit("align", { query })).text();
      assert.ok(svg.includes(`preserveAspectRatio="${value} meet"`), svg);
    });
  }
});

test("unknown routes return 404", async () => {
  const res = await fetch(`${base}/nope`);
  assert.equal(res.status, 404);
});
