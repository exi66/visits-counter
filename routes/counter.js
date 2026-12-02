const express = require("express");
const knex = require("../db");

const router = express.Router();

const MAX_KEY_LENGTH = 255;
const DEFAULT_FONT_SIZE = 11; // px
const FONT_SIZE_RE = /^(\d{1,6}(?:\.\d{1,4})?)(px|rem)?$/i;
const REM_PX = 16;
const MIN_FONT_SIZE = 1;
const MAX_FONT_SIZE = 1000;
const ALIGNMENTS = { left: "xMinYMid", center: "xMidYMid", right: "xMaxYMid" };
const COLOR_RE = /^(#[0-9a-f]{3,8}|[a-z]{1,20})$/i;

// SVG geometry, in viewBox units (see views/counter.ejs)
const VIEWBOX_HEIGHT = 24;
const TEXT_X = 25;
const FONT_SIZE = 18.898;
// Arial advance widths in em, for the characters a compact number can contain
const DIGIT_WIDTH = 0.556;
const CHAR_WIDTHS = { ".": 0.278, K: 0.667, M: 0.833, B: 0.667, T: 0.611 };
const PADDING_RIGHT = 2;

const allowedHosts = (process.env.ALLOWED_HOSTS || "localhost")
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function isAllowedReferrer(referrer) {
  if (!referrer) return false;
  let hostname;
  try {
    hostname = new URL(referrer).hostname.toLowerCase();
  } catch {
    return false;
  }
  return allowedHosts.some(
    (host) => hostname === host || hostname.endsWith("." + host),
  );
}

// Returns the size in px
function parseFontSize(value) {
  const match = FONT_SIZE_RE.exec(value ?? "");
  if (!match) return null;
  const [, number, unit] = match;
  const px = Number(number) * (unit?.toLowerCase() === "rem" ? REM_PX : 1);
  return Math.min(Math.max(px, MIN_FONT_SIZE), MAX_FONT_SIZE);
}

function textWidth(label) {
  const em = [...label].reduce(
    (sum, char) => sum + (CHAR_WIDTHS[char] ?? DIGIT_WIDTH),
    0,
  );
  return em * FONT_SIZE;
}

router.get("/:url", async (req, res) => {
  if (!isAllowedReferrer(req.get("Referer"))) {
    return res.status(403).send("Forbidden: Invalid referrer");
  }

  const url = req.params.url;
  if (url.length > MAX_KEY_LENGTH) {
    return res.status(400).send("Counter key is too long");
  }

  const color = COLOR_RE.test(req.query.color ?? "")
    ? req.query.color
    : "black";

  const [{ visits }] = await knex("counters")
    .insert({ url, visits: 1 })
    .onConflict("url")
    .merge({ visits: knex.raw("?? + 1", ["counters.visits"]) })
    .returning("visits");

  const label = compact.format(visits);
  const viewBoxWidth = TEXT_X + textWidth(label) + PADDING_RIGHT;
  const fontSize = parseFontSize(req.query.size) ?? DEFAULT_FONT_SIZE;
  // The image is sized so that the text renders at the requested font size
  const toPx = (units) => Number(((units * fontSize) / FONT_SIZE).toFixed(4));
  const align = Object.hasOwn(ALIGNMENTS, req.query.align)
    ? req.query.align
    : "left";

  res.set({
    "Content-Type": "image/svg+xml",
    "Cache-Control": "no-cache, no-store, must-revalidate",
    Expires: "0",
  });
  res.render("counter", {
    label,
    color,
    width: toPx(viewBoxWidth),
    height: toPx(VIEWBOX_HEIGHT),
    viewBoxWidth: viewBoxWidth.toFixed(1),
    fontSize: FONT_SIZE,
    preserveAspectRatio: `${ALIGNMENTS[align]} meet`,
  });
});

module.exports = router;
