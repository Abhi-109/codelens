// Page sweep: one screenshot per page, per theme, per width.
//
//   npm run check:pages
//
// Starts the Vite dev server and a headless Chrome (the same cdp.mjs driver
// check:browser uses, so this adds no dependency), walks every route in
// src/routes.jsx at desktop and 390px in both themes, and writes PNGs plus a
// text report to the OS temp directory. The report carries what a screenshot
// alone cannot show at a glance: horizontal overflow, the theme that was
// actually painted, and whether every headline really is drawn in --text-h
// with the letter-spacing the design rules ask for (>= -0.01em).
//
// CHROME_PATH overrides the browser.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { freePort, launch } from "./cdp.mjs";

const ROOT = new URL("../../", import.meta.url);
const OUT = join(tmpdir(), "codelens-page-shots");

/** Every route in src/routes.jsx, with one concrete example where the route
 *  takes parameters. The order is the order the screenshots come out in. */
const ROUTES = [
  ["home", "/"],
  ["get-started", "/get-started"],
  ["python-visualizer", "/visualizer/python"],
  ["data-structures", "/visualizer/data-structures"],
  ["data-structure-array", "/visualizer/data-structures/array"],
  ["learn", "/learn"],
  ["lesson", "/learn/getting-started/introduction"],
  ["docs", "/docs"],
  ["doc", "/docs/getting-started"],
  ["about", "/about"],
  ["not-found", "/no-such-page"],
];

const THEMES = ["light", "dark"];

/** [name, width, height] — the two desktop widths the hero is laid out at,
 *  then the 390px phone. */
const WIDTHS = [
  ["1280", 1280, 900],
  ["1920", 1920, 1080],
  ["390", 390, 844],
];

/** A full-page capture, tall pages included (capped so one screenshot can
 *  never become a multi-megabyte panorama). */
async function capture(browser, file) {
  const size = await browser.evaluate(`(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }))()`);
  const result = await browser.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: {
      x: 0,
      y: 0,
      width: Math.max(size.width, 1),
      height: Math.min(Math.max(size.height, 1), 6000),
      scale: 1,
    },
  });
  writeFileSync(join(OUT, file), Buffer.from(result.data, "base64"));
  return size;
}

/** Navigate the single-page app the way the router does. */
async function openRoute(browser, path) {
  await browser.evaluate(`(() => {
    window.history.pushState(null, "", ${JSON.stringify(path)});
    window.dispatchEvent(new PopStateEvent("popstate"));
    return true;
  })()`);
  // The router renders synchronously, but the shell and any lazy chunk still
  // have to land before a screenshot is worth taking.
  await browser.waitFor(
    `document.querySelector('#root') && document.querySelector('#root').childElementCount > 0`,
    30000,
    "a rendered page",
  );
  await sleep(450);
  if (path.startsWith("/visualizer/python")) {
    // The playground is lazy-loaded and boots Pyodide; wait for what a
    // learner sees rather than for a fixed delay, and carry on if it is
    // slow - the screenshot is still worth taking.
    try {
      await browser.waitFor(
        `document.querySelector('textarea[aria-label="Your Python code"]')`,
        45000,
        "the code editor",
      );
    } catch {
      console.log(`  (the code editor did not appear on ${path}; capturing anyway)`);
    }
    await sleep(600);
  }
}

/** Paint the theme the way src/theme.js would: remembered choice first, then
 *  the attribute every token in tokens.css hangs off. */
function applyTheme(browser, theme) {
  return browser.evaluate(`(() => {
    const theme = ${JSON.stringify(theme)};
    try { window.localStorage.setItem("codelens-theme", theme); } catch {}
    document.documentElement.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      if (bg) meta.setAttribute("content", bg);
    }
    return document.documentElement.getAttribute("data-theme");
  })()`);
}

/** The theme switch animates (200ms on background/border/shadow), and a
 *  headless tab only advances style when something pokes it - so a screenshot
 *  taken on a fixed delay can catch a surface halfway between the two
 *  themes. Wait for the transitions to actually finish instead. */
async function settle(browser, timeout = 4000) {
  const done = await browser.evaluate(`(async () => {
    const deadline = Date.now() + ${timeout};
    while (Date.now() < deadline) {
      const running = document.getAnimations().filter(
        (a) => a.transitionProperty !== undefined && a.playState === "running",
      );
      if (running.length === 0) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  })()`);
  if (!done) console.log("  (transitions were still running; capturing anyway)");
}

/** What a screenshot cannot answer on its own: overflow, the painted theme,
 *  and how every headline is actually drawn. */
function probe(browser) {
  return browser.evaluate(`(() => {
    const root = document.documentElement;
    // --text-h as the browser resolves it, so a hex token and a computed
    // rgb() colour can be compared on equal terms.
    const sample = document.createElement("span");
    sample.style.color = "var(--text-h)";
    root.append(sample);
    const textH = getComputedStyle(sample).color;
    sample.remove();

    const headlines = [...document.querySelectorAll("main h1, main h2, h1, h2")].map((el) => {
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      const spacing = style.letterSpacing === "normal" ? 0 : parseFloat(style.letterSpacing);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || "").trim().slice(0, 60),
        colour: style.color,
        // An uppercase small-caps heading is a section *label* (11px mono,
        // the eyebrow style), not a headline: the design rule about
        // --text-h and tracking is about headlines, so labels are exempt
        // and are reported as such instead of being judged.
        label: style.textTransform === "uppercase",
        usesTextH: style.color === textH,
        // -0.01em of the headline's own size, in px.
        spacingOk: spacing >= -0.01 * size,
      };
    });

    return {
      theme: root.getAttribute("data-theme"),
      bg: getComputedStyle(root).getPropertyValue("--bg").trim(),
      overflow: root.scrollWidth - root.clientWidth,
      headlines,
    };
  })()`);
}

// --- dev server -------------------------------------------------------------

async function waitForServer(url) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {}
    await sleep(200);
  }
  throw new Error(`the dev server did not answer at ${url}`);
}

function startServer(port) {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  return spawn(`${npm} run dev -- --port ${port} --strictPort`, {
    cwd: ROOT,
    stdio: "ignore",
    shell: true,
    env: { ...process.env, CODELENS_PLANNER_DEV_MOCK: "1" },
  });
}

function stopServer(server) {
  if (!server?.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    server.kill();
  }
}

// --- main -------------------------------------------------------------------

async function main() {
  mkdirSync(OUT, { recursive: true });
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const server = startServer(port);
  let browser = null;
  const notes = [];

  try {
    await waitForServer(base);
    browser = await launch(`${base}/`, { outDir: OUT });
    // Cold start: the first screenshot must not race the dev server's first
    // transform of index.css, or it would capture an unstyled page.
    await browser.waitFor(
      `document.documentElement && getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()`,
      60000,
      "tokens.css",
    );
    await browser.waitFor(
      `document.querySelector('#root') && document.querySelector('#root').childElementCount > 0`,
      60000,
      "a rendered page",
    );

    for (const [name, path] of ROUTES) {
      for (const theme of THEMES) {
        for (const [width, px, height] of WIDTHS) {
          await browser.send("Emulation.setDeviceMetricsOverride", {
            width: px,
            height,
            deviceScaleFactor: 1,
            mobile: px < 500,
          });
          await openRoute(browser, path);
          const painted = await applyTheme(browser, theme);
          await settle(browser);
          const state = await probe(browser);
          const file = `${name}-${theme}-${width}.png`;
          const size = await capture(browser, file);

          const problems = [];
          if (painted !== theme) problems.push(`painted ${painted}, wanted ${theme}`);
          if (state.overflow > 1) problems.push(`horizontal overflow ${state.overflow}px`);
          for (const head of state.headlines) {
            if (head.label) continue;
            if (!head.usesTextH) problems.push(`${head.tag} not in --text-h: "${head.text}" (${head.colour})`);
            if (!head.spacingOk) problems.push(`${head.tag} letter-spacing tighter than -0.01em: "${head.text}"`);
          }
          const line = `${file}  ${size.width}x${size.height}  bg ${state.bg}` +
            (problems.length ? `\n    ! ${problems.join("\n    ! ")}` : "");
          console.log(line);
          if (problems.length) notes.push(line);
        }
      }
    }

    const consoleProblems = browser
      .consoleMessages()
      .filter((entry) => entry.level === "error")
      .map((entry) => `${entry.url ?? ""} ${entry.text}`);
    if (consoleProblems.length) {
      const block = `console errors:\n  ${consoleProblems.join("\n  ")}`;
      console.log(block);
      notes.push(block);
    }
  } finally {
    browser?.close();
    stopServer(server);
  }

  const report =
    `page sweep — ${ROUTES.length} routes x ${THEMES.length} themes x ${WIDTHS.length} widths\n` +
    `screenshots: ${OUT}\n\n` +
    (notes.length ? `notes:\n\n${notes.join("\n\n")}\n` : "no overflow, no headline off-token, no console errors\n");
  writeFileSync(join(OUT, "report.txt"), report);
  console.log(`\nscreenshots and report.txt in ${OUT}`);
  if (notes.length) console.log(`${notes.length} route/theme/width combinations need a look.`);
}

await main();
