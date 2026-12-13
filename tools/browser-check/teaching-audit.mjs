// Task 0 capture for docs/visualizer-teaching-audit.md.
//
//   node tools/browser-check/teaching-audit.mjs
//
// Runs the four teaching programs in the real app and screenshots five steps
// per program (first step, a loop/recursion iteration, a key moment, the final
// print, the last step) in both themes at desktop size, plus one 390 px shot
// per program at its key moment. Screenshots and a manifest land in the OS
// temp directory; the audit document references them by path.
//
// This is an audit tool, not a gate: `npm run check:browser` stays the
// regression suite and is untouched by this file.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { freePort, launch } from "./cdp.mjs";

const ROOT = new URL("../../", import.meta.url);
const OUT = join(tmpdir(), "codelens-teaching-audit");

// Five cursor positions per program: the first step, a loop/recursion
// iteration, the key moment, the final print, the last step. Indices come from
// the real traces of these exact sources (dumped with tracer.run_trace); the
// trace-length assertions below fail the run if the tracer disagrees.
const PROGRAMS = [
  {
    id: "run-length",
    traceLength: 41,
    key: 15,
    steps: [
      { index: 1, label: "first" },
      { index: 11, label: "loop" }, // count += 1, second run of a's
      { index: 15, label: "key" }, // out += "a3": the run is emitted
      { index: 38, label: "print" },
      { index: 40, label: "last" },
    ],
  },
  {
    id: "flood-fill",
    traceLength: 425,
    key: 83,
    steps: [
      { index: 1, label: "first" },
      { index: 16, label: "loop" }, // grid[r][c] = 2: first cell recolored
      { index: 83, label: "key" }, // r >= 4 is True: the wall stops recursion
      { index: 85, label: "return" }, // base-case return
      { index: 424, label: "last" },
    ],
  },
  {
    id: "group-anagrams",
    traceLength: 35,
    key: 13,
    steps: [
      { index: 1, label: "first" },
      { index: 9, label: "loop" }, // second word starts
      { index: 13, label: "key" }, // tea joins the "aet" group
      { index: 32, label: "print" },
      { index: 34, label: "last" },
    ],
  },
  {
    id: "palindrome",
    traceLength: 28,
    key: 23,
    steps: [
      { index: 1, label: "first" },
      { index: 9, label: "loop" }, // right -= 1, first pass done
      { index: 23, label: "key" }, // left < right is False: pointers met
      { index: 25, label: "print" },
      { index: 27, label: "last" },
    ],
  },
];

const manifest = [];
const problems = [];

function note(ok, label, detail = "") {
  console.log(`${ok ? "OK  " : "BAD "} ${label}${detail ? ` :: ${detail}` : ""}`);
  if (!ok) problems.push(`${label} ${detail}`);
}

async function setTheme(browser, want) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const current = await browser.evaluate(
      `document.documentElement.getAttribute("data-theme")`,
    );
    if (current === want) return true;
    const clicked = await browser.evaluate(`(() => {
      const el = [...document.querySelectorAll("button")].find((button) =>
        (button.getAttribute("aria-label") ?? "").startsWith("Switch to"),
      );
      if (!el) return false;
      el.click();
      return true;
    })()`);
    if (!clicked) return false;
    await sleep(250);
  }
  return false;
}

async function seek(browser, index) {
  await browser.setValue('input[aria-label="Step"]', index);
  // Let the step's entrance/exit animations settle before the shutter.
  await sleep(700);
  const at = await browser.evaluate(
    `Number(document.querySelector('input[aria-label="Step"]').value)`,
  );
  return at === index;
}

/** What the stage says at this step, read from the live DOM for the manifest. */
function describe(browser) {
  return browser.evaluate(`(() => {
    const stage = document.querySelector(".motion-stage");
    if (!stage) return null;
    return {
      head: stage.querySelector(".motion-stage-head")?.innerText.replace(/\\n/g, " | ") ?? null,
      event: stage.querySelector(".motion-event")?.textContent ?? null,
      explain: stage.querySelector(".motion-explain")?.textContent ?? null,
      currentLine:
        document.querySelector(".focus-code-line.is-current .focus-ln")?.textContent ??
        document.querySelector(".code-line.current .ln")?.textContent ??
        null,
      cells: stage.querySelectorAll(".motion-cell").length,
      objects: [...stage.querySelectorAll(".motion-object-label")].map((el) => el.textContent),
      scalars: [...stage.querySelectorAll(".motion-scalar")].map(
        (el) => el.querySelector(".motion-scalar-name")?.textContent,
      ),
      frames: stage.querySelectorAll(".motion-frame").length,
      output: stage.querySelector(".motion-output-text")?.textContent ?? null,
      result: stage.querySelector(".motion-result-status")?.textContent ?? null,
    };
  })()`);
}

async function openProgram(browser, id) {
  await browser.evaluate(
    "location.assign(" + JSON.stringify(`/visualizer/python?example=${id}`) + ")",
  );
  await browser.waitFor(
    `document.querySelector('textarea, .focus-input')`,
    60000,
    "the editor",
  );
  await browser.waitFor(
    `(() => {
      const run = document.querySelector("button.focus-run");
      return Boolean(run) && !run.disabled;
    })()`,
    60000,
    "a runnable editor",
  );
  await browser.click("button.focus-run");
  await browser.waitFor(
    `(() => {
      const status = document.querySelector(".focus-status");
      if (!status) return false;
      return (
        (status.classList.contains("is-completed") || status.classList.contains("is-error")) &&
        Boolean(document.querySelector(".motion-stage"))
      );
    })()`,
    180000,
    "the run to finish",
  );
  await sleep(500);
}

async function shoot(browser, program, step, theme, suffix = "") {
  const name = `${program.id}-${String(step.index).padStart(3, "0")}-${step.label}-${theme}${suffix}`;
  const path = await browser.screenshot(name);
  const info = await describe(browser);
  manifest.push({ program: program.id, ...step, theme, suffix, file: path, ...info });
  console.log(`shot ${name}.png`);
  return path;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const server = spawn(`${npm} run dev -- --port ${port} --strictPort`, {
    cwd: ROOT,
    stdio: "ignore",
    shell: true,
    env: { ...process.env, CODELENS_PLANNER_DEV_MOCK: "1" },
  });

  let browser = null;
  try {
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        const response = await fetch(base);
        if (response.ok) break;
      } catch {
        // not up yet
      }
      await sleep(200);
    }
    browser = await launch(`${base}/visualizer/python?example=${PROGRAMS[0].id}`, {
      outDir: OUT,
    });
    await browser.waitFor(`document.querySelector(".focus-input")`, 60000, "the editor");

    for (const program of PROGRAMS) {
      console.log(`\n=== ${program.id} ===`);
      await openProgram(browser, program.id);
      const max = await browser.evaluate(
        `Number(document.querySelector('input[aria-label="Step"]').max)`,
      );
      note(
        max === program.traceLength - 1,
        `${program.id} trace length matches the recorded trace`,
        `slider max ${max}, expected ${program.traceLength - 1}`,
      );

      for (const theme of ["dark", "light"]) {
        note(await setTheme(browser, theme), `${program.id}: ${theme} theme`);
        for (const step of program.steps) {
          const ok = await seek(browser, step.index);
          note(ok, `${program.id}: seek ${step.label} (${step.index})`, `landed elsewhere`);
          await shoot(browser, program, step, theme);
        }
      }

      // One phone-width shot per program, at its key moment, light theme.
      note(await setTheme(browser, "light"), `${program.id}: light for the phone shot`);
      await browser.send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(400);
      const keyStep = program.steps.find((step) => step.index === program.key);
      await seek(browser, program.key);
      await shoot(browser, program, keyStep, "light", "-390");
      await browser.send("Emulation.clearDeviceMetricsOverride");
      await sleep(300);
    }

    const errors = await browser.consoleMessages();
    note(errors.length === 0, "no console errors", errors.map((e) => e.text).join(" | "));
  } finally {
    browser?.close();
    if (server?.pid) {
      if (process.platform === "win32") {
        spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        server.kill();
      }
    }
  }

  writeFileSync(join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\n${manifest.length} screenshots in ${OUT}`);
  if (problems.length > 0) {
    console.log(`PROBLEMS:\n${problems.join("\n")}`);
    process.exitCode = 1;
  }
}

await main();
