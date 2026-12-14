#!/usr/bin/env node
"use strict";

// Owner's Rulebook readiness check.
//
// Reads a project folder and says three things: which AI agents have
// instructions there, which risky files nothing stops them from changing,
// and which of the kit's seven rules are in place, with one fix per finding.
// It reads files only: it sends nothing anywhere, needs no account and
// installs nothing.
//
// Usage:
//   node checks/rulebook-check.cjs                     # check the current folder
//   node checks/rulebook-check.cjs --dir path/to/project
//   node checks/rulebook-check.cjs --format json       # machine-readable report
//   node checks/rulebook-check.cjs --fail-on warning   # exit 1 on warnings too
//   node checks/rulebook-check.cjs --init              # write the missing starter files
//   node checks/rulebook-check.cjs --init --dry-run    # list them, write nothing
//
// Exit codes: 0 nothing at or above --fail-on, 1 findings at or above it,
// 2 a bad option or folder. --init never overwrites a file.

const fs = require("node:fs");
const path = require("node:path");

const KIT_DIR = path.resolve(__dirname, "..");
const KIT_URL = "https://github.com/owners-rulebook/owners-rulebook";
const SKIP_DIRS = new Set([".git", "node_modules", ".next", ".venv", "venv", "__pycache__", ".tox", ".terraform", "target", "dist", "vendor"]);
// Test data is not a risk to fence: fixture keys and lint fixtures named
// "migrations" are not credentials or live data.
const TEST_PATH = /(^|\/)(tests?|__tests__|fixtures?|testdata|test-data|spec|specs|examples?|samples?|mocks?)\//i;
const MAX_FILES = 20000;
const RULE_FILES = ["AGENTS.md", "register.json", "fences.json", "approvals.md"];
const REQUIRED_KEYS = ["owner.urgent_channel", "reporting.weekly_summary"];
const SUMMARY_MAX_AGE_DAYS = 8;
const RECEIPT_STALE_DAYS = 14;

// Other agents' instruction files. If one exists and does not point at
// AGENTS.md, that agent may never read the owner's rules.
const VENDOR_FILES = [
  { glob: "**/CLAUDE.md", agent: "Claude Code" },
  { glob: "**/.claude/CLAUDE.md", agent: "Claude Code" },
  { glob: "GEMINI.md", agent: "Gemini" },
  { glob: "AGENT.md", agent: "Amp" },
  { glob: ".cursorrules", agent: "Cursor" },
  { glob: ".windsurfrules", agent: "Windsurf" },
  { glob: ".clinerules", agent: "Cline" },
  { glob: ".github/copilot-instructions.md", agent: "GitHub Copilot" },
];
const VENDOR_DIRS = [
  { dir: ".cursor/rules", agent: "Cursor" },
  { dir: ".clinerules", agent: "Cline" },
  { dir: ".windsurf/rules", agent: "Windsurf" },
  { dir: ".github/instructions", agent: "GitHub Copilot" },
];

// Paths that usually deserve a fence. exclude: patterns that look risky but
// are harmless (example env files).
const RISKY = [
  { pattern: "**/.env*", exclude: /\.(example|sample|template|dist|defaults)$|(^|\/)\.env(?!rc$)[a-z]/i, label: "environment file(s)", why: "they usually hold keys" },
  { pattern: "**/secrets/**", exclude: /\.(rs|ts|tsx|js|jsx|mjs|cjs|py|go|java|kt|rb|cs|swift|c|h|cpp|toml|bazel|md|lock|gitkeep)$|\/(BUILD|Cargo\.toml|package\.json)$/i, label: "file(s) in a secrets folder", why: "the folder name says they hold secrets" },
  { pattern: "**/{*.pem,*.key,*.p12,*.pfx,id_rsa,id_ed25519,id_ecdsa,credentials.json,service-account*.json}", label: "key or certificate file(s)", why: "they may be credentials" },
  { pattern: "{.github/workflows/**,.gitlab*.yml,.circleci/**,bitbucket-pipelines.yml}", fences: [".github/workflows/**", "/.gitlab*.yml", ".circleci/**", "/bitbucket-pipelines.yml"], exclude: /\.md$/i, label: "CI workflow file(s)", why: "they can deploy, publish or spend" },
  { pattern: "**/{Dockerfile*,dockerfile*,Containerfile*,*.Dockerfile}", label: "Dockerfile(s)", why: "the image decides what runs in production" },
  { pattern: "**/{docker-compose,compose}*.{yml,yaml}", label: "Compose file(s)", why: "they decide what runs and with which settings" },
  { pattern: "**/*.{tf,tfvars,tfstate}", label: "Terraform file(s)", why: "infrastructure code can create paid resources" },
  { pattern: "**/{migrations,db/migrate}/**", label: "database migration file(s)", why: "they may change live data" },
  { pattern: "legal/**", label: "legal text(s)", why: "terms and policies are the owner's words" },
];

const RULES = [
  { n: 1, id: "register", title: "Write each decision down once" },
  { n: 2, id: "defaults", title: "Small, safe choices go ahead unless you say no" },
  { n: 3, id: "packets", title: "A real choice arrives as one question" },
  { n: 4, id: "needs_you", title: "Count what needs you" },
  { n: 5, id: "fences", title: "Fence what only you may change" },
  { n: 6, id: "receipts", title: "Every agent action leaves a receipt" },
  { n: 7, id: "experiments", title: "Say what you expect before you try" },
];

const OPTIONS = new Set(["--dir", "--format", "--fail-on", "--init", "--dry-run", "--help", "-h"]);

function parseArgs(argv) {
  const args = { dir: ".", format: "md", failOn: "error", init: false, dryRun: false, help: false };
  const take = (name, i, inline) => {
    if (inline !== undefined) {
      if (!inline) throw new Error(`${name} needs a value`);
      return { value: inline, next: i };
    }
    const value = argv[i + 1];
    if (value === undefined || (value.startsWith("--") && value.length > 2)) throw new Error(`${name} needs a value`);
    return { value, next: i + 1 };
  };
  for (let i = 0; i < argv.length; i += 1) {
    const [name, inline] = argv[i].includes("=") ? [argv[i].slice(0, argv[i].indexOf("=")), argv[i].slice(argv[i].indexOf("=") + 1)] : [argv[i], undefined];
    if (!OPTIONS.has(name)) throw new Error(`Unknown option ${argv[i]}. Use --help to see the options.`);
    if (name === "--init") args.init = true;
    else if (name === "--dry-run") args.dryRun = true;
    else if (name === "--help" || name === "-h") args.help = true;
    else {
      const { value, next } = take(name, i, inline);
      i = next;
      if (name === "--dir") args.dir = value;
      if (name === "--format") args.format = value;
      if (name === "--fail-on") args.failOn = value;
    }
  }
  if (args.dryRun && !args.init) throw new Error("--dry-run only goes with --init");
  if (!["md", "json"].includes(args.format)) throw new Error(`--format must be md or json, not ${args.format}`);
  if (!["error", "warning", "never"].includes(args.failOn)) throw new Error(`--fail-on must be error, warning or never, not ${args.failOn}`);
  args.dir = path.resolve(args.dir);
  return args;
}

// --- small helpers -------------------------------------------------------

// A fence entry as people write it: "legal/**", "legal/", "legal", "./legal/**",
// "legal\\**", "*.{md,json}". A bare name or a trailing slash fences the whole
// folder (and a file of that name).
function normaliseGlob(glob) {
  let g = String(glob).trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  if (g.endsWith("/")) g += "**";
  return g;
}

function globBody(g) {
  let re = "";
  for (let i = 0; i < g.length; i += 1) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") {
        const slash = g[i + 2] === "/";
        re += slash ? "(?:.*/)?" : ".*";
        i += slash ? 2 : 1;
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "{") {
      const end = g.indexOf("}", i);
      if (end < 0) re += "\\{";
      else {
        re += `(?:${g.slice(i + 1, end).split(",").map(globBody).join("|")})`;
        i = end;
      }
    } else if (c === "[") {
      const end = g.indexOf("]", i);
      if (end < 0) re += "\\[";
      else {
        re += `[${g.slice(i + 1, end).replace(/^!/, "^").replace(/\\/g, "\\\\")}]`;
        i = end;
      }
    } else re += c.replace(/[.+^$()|\\]/g, "\\$&");
  }
  return re;
}

// Like .gitignore: a pattern with no slash ("*.pem", ".env", "secrets")
// matches at any depth; a pattern with no wildcard also covers everything
// under it, so "legal" fences legal/terms.md the way people mean it.
function globToRegExp(glob) {
  const raw = String(glob).trim();
  const g = normaliseGlob(glob).replace(/(?:\*\*\/)+/g, "**/");
  if (!g) throw new Error("empty pattern");
  if ((g.match(/\*/g) || []).length > 12) throw new Error("too many wildcards");
  if (g.startsWith("!")) throw new Error("negation (!) is not supported");
  // Braces and brackets must close, and braces do not nest.
  let depth = 0;
  for (const c of g) {
    if (c === "{") depth += 1;
    if (c === "}") depth -= 1;
    if (depth > 1 || depth < 0) throw new Error("nested or unbalanced braces");
  }
  if (depth !== 0) throw new Error("unbalanced braces");
  if ((g.match(/\[/g) || []).length !== (g.match(/\]/g) || []).length) throw new Error("unbalanced brackets");
  const re = globBody(g);
  // A slash anywhere (even a leading one, "/build") anchors at the root.
  const anchored = /^[./\\]*\//.test(raw.replace(/\\/g, "/")) || g.includes("/");
  const anyDepth = anchored ? "" : "(?:.*/)?";
  const plain = !/[*?[]/.test(g);
  return new RegExp(plain ? `^${anyDepth}${re}(?:/.*)?$` : `^${anyDepth}${re}$`);
}

function safeGlob(glob) {
  try {
    return globToRegExp(glob);
  } catch {
    return null;
  }
}

function matchesAny(file, globs) {
  return globs.some((g) => {
    const re = safeGlob(g);
    return re !== null && re.test(file);
  });
}

function listFiles(root) {
  const out = [];
  let capped = false;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    // Files before folders, so the files at the root are always read even
    // when a large project hits the cap.
    entries.sort((a, b) => (a.isDirectory() - b.isDirectory()) || a.name.localeCompare(b.name));
    for (const e of entries) {
      if (out.length >= MAX_FILES) {
        capped = true;
        return;
      }
      const full = path.join(dir, e.name);
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(full);
      } else if (e.isFile()) out.push(rel);
      else if (e.isSymbolicLink()) {
        // Follow links to files (CLAUDE.md -> AGENTS.md is common), never to
        // folders, so a link loop cannot trap the walk.
        try {
          if (fs.statSync(full).isFile()) out.push(rel);
        } catch {
          // A dangling link is not a file.
        }
      }
    }
  };
  walk(root);
  return { files: out, capped };
}

const isDate = (s) => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const isDateTime = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !Number.isNaN(Date.parse(s));
const daysBetween = (a, b) => Math.floor((b - a) / 86400000);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function readText(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8").replace(/^﻿/, "");
  } catch {
    return null;
  }
}

function readJson(ctx, rel, rule) {
  const text = readText(ctx.root, rel);
  if (text === null) return { exists: false, data: null };
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    ctx.findings.push(finding(rule, "error", rel, `${rel} is not valid JSON (${error.message}).`, `Fix the JSON in ${rel}; a JSON validator in your editor will point at the line.`));
    return { exists: true, data: null };
  }
  if (!isObject(data)) {
    ctx.findings.push(finding(rule, "error", rel, `${rel} must hold one JSON object, not ${data === null ? "null" : Array.isArray(data) ? "a list" : typeof data}.`, `Start from the kit's example file for ${rel}.`));
    return { exists: true, data: null };
  }
  if (data.schema_version !== 1) ctx.findings.push(finding(rule, "error", rel, `${rel}: schema_version must be 1.`, 'Set "schema_version": 1.'));
  return { exists: true, data };
}

function isDir(root, rel) {
  try {
    return fs.statSync(path.join(root, rel)).isDirectory();
  } catch {
    return false;
  }
}

function finding(rule, level, file, message, fix) {
  return { rule, level, file, message, fix };
}

// --- what the repository holds -------------------------------------------

function scanAgents(ctx) {
  const { root, files } = ctx;
  // A file points at the shared rules if it names AGENTS.md, nests an
  // AGENTS.md beside it, or is AGENTS.md itself (a symlink or a copy).
  let agentsReal = null;
  try {
    agentsReal = fs.realpathSync(path.join(root, "AGENTS.md"));
  } catch {
    agentsReal = null;
  }
  const agentsText = readText(root, "AGENTS.md");
  const pointsAtAgents = (f) => {
    const text = readText(root, f) || "";
    if (/AGENTS\.md/i.test(text)) return true;
    if (agentsText !== null && text.trim() && text.trim() === agentsText.trim()) return true;
    try {
      return agentsReal !== null && fs.realpathSync(path.join(root, f)) === agentsReal;
    } catch {
      return false;
    }
  };
  const found = [];
  for (const v of VENDOR_FILES) {
    const re = globToRegExp(v.glob);
    for (const f of files) {
      if (re.test(f) && !TEST_PATH.test(f) && !VENDOR_DIRS.some((d) => f.startsWith(`${d.dir}/`)) && !found.some((x) => x.path === f)) found.push({ path: f, agent: v.agent, points_at_agents_md: pointsAtAgents(f) });
    }
  }
  for (const v of VENDOR_DIRS) {
    const inDir = files.filter((f) => f.startsWith(`${v.dir}/`) && !TEST_PATH.test(f));
    if (inDir.length) found.push({ path: `${v.dir}/`, agent: v.agent, files: inDir.length, points_at_agents_md: inDir.some(pointsAtAgents) });
  }
  ctx.agentFiles = found;
  const agents = readText(root, "AGENTS.md");
  ctx.hasAgentsMd = agents !== null;
  ctx.nestedAgentsMd = files.filter((f) => f !== "AGENTS.md" && path.basename(f) === "AGENTS.md" && !TEST_PATH.test(f));
  if (agents === null && ctx.nestedAgentsMd.length) {
    ctx.findings.push(finding("agents", ctx.adopted ? "error" : "warning", "AGENTS.md", `There is no AGENTS.md at the root, only ${ctx.nestedAgentsMd.length} in sub-folders (${ctx.nestedAgentsMd.slice(0, 2).join(", ")}), so an agent working anywhere else starts with no rules.`, "Add a root AGENTS.md with the rules that hold everywhere; keep the sub-folder files for local detail."));
  } else if (agents === null) {
    ctx.findings.push(finding("agents", ctx.adopted ? "error" : "warning", "AGENTS.md", found.length ? `There is no AGENTS.md, so the rules live in one vendor's file (${found.map((f) => f.path).join(", ")}) and the next agent you try starts without them.` : "There is no AGENTS.md, so agents have no rules to read first.", "Put your rules in AGENTS.md, which most coding agents read by name (--init copies the kit's)."));
  } else if (ctx.adopted) {
    for (const name of ["register.json", "fences.json"]) {
      if (!agents.includes(name)) ctx.findings.push(finding("agents", "warning", "AGENTS.md", `AGENTS.md never mentions ${name}, so agents may not look for it.`, `Add the kit's "Before you act" section, which tells agents to read ${name}.`));
    }
  }
  // One warning per agent, listing at most three files, so a monorepo with
  // many CLAUDE.md files gets one line, not a wall.
  const target = agentsText === null ? "create AGENTS.md with your shared rules, then add" : "add";
  const byAgent = new Map();
  for (const f of found) {
    if (f.points_at_agents_md) continue;
    if (!byAgent.has(f.agent)) byAgent.set(f.agent, []);
    byAgent.get(f.agent).push(f);
  }
  for (const [agent, list] of byAgent) {
    const names = list.map((f) => (f.files ? `${f.path} (${f.files} file${f.files === 1 ? "" : "s"})` : f.path));
    const folder = list.some((f) => f.files);
    const shown = names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
    ctx.findings.push(finding("agents", "warning", list[0].path, `${agent} has its own instructions (${shown}) that do not point at AGENTS.md, so ${agent} may follow different rules from your other agents.`, `${target[0].toUpperCase()}${target.slice(1)} one line to ${folder ? "a rule file in that folder" : "each"}: "Read AGENTS.md first; its rules come before anything here."`));
  }
}

function scanRisky(ctx) {
  const fences = ctx.fencePaths || [];
  ctx.risky = [];
  const openFiles = new Set();
  for (const r of RISKY) {
    const hits = riskyHits(r, ctx.files);
    if (!hits.length) continue;
    const open = hits.filter((f) => !matchesAny(f, fences));
    for (const f of open) openFiles.add(f);
    ctx.risky.push({ pattern: r.pattern, fences: usedFences(r, ctx.files), label: r.label, why: r.why, files: hits.length, unfenced: open.length, examples: open.slice(0, 3) });
    if (open.length && ctx.adopted) {
      ctx.findings.push(finding("fences", "warning", "fences.json", `${open.length} of ${hits.length} ${r.label} are not fenced (${open.slice(0, 2).join(", ")}); ${r.why}.`, `Add ${usedFences(r, ctx.files).map((f) => `"${f}"`).join(", ")} to paths in fences.json, or record in register.json why agents may change them.`));
    }
  }
  // Each file counts once in the headline, however many kinds it matches.
  ctx.unfencedRisky = [...openFiles].sort();
}

function usedFences(r, files) {
  if (!r.fences) return [r.pattern];
  return r.fences.filter((f) => riskyHits({ ...r, pattern: f }, files).length);
}

function riskyHits(r, files) {
  const re = globToRegExp(r.pattern);
  return files.filter((f) => re.test(f) && !TEST_PATH.test(f) && !(r.exclude && r.exclude.test(f)));
}

// --- the seven rules -----------------------------------------------------

function checkRegister(ctx) {
  const { exists, data } = readJson(ctx, "register.json", "register");
  if (!exists) {
    if (ctx.adopted) ctx.findings.push(finding("register", "error", "register.json", "There is no register.json, so every settled question can be asked again.", "Copy examples/register.example.json to register.json and replace Mira's decisions with one of yours (or run with --init)."));
    return;
  }
  ctx.present.register = true;
  if (!data) return;
  if (!Array.isArray(data.decisions)) {
    ctx.findings.push(finding("register", "error", "register.json", "register.json has no decisions list.", 'Add "decisions": [] and one decision.'));
    return;
  }
  const required = ["key", "status", "value", "rule", "do_not_reask", "review_condition", "decided_at"];
  const approvedKeys = new Set();
  let pending = 0;
  data.decisions.forEach((d, i) => {
    if (!isObject(d)) {
      ctx.findings.push(finding("register", "error", "register.json", `Decision ${i + 1} is not an object.`, "Each decision is one JSON object."));
      return;
    }
    const where = typeof d.key === "string" ? `decision "${d.key}"` : `decision ${i + 1}`;
    const missing = required.filter((k) => !(k in d));
    if (missing.length) ctx.findings.push(finding("register", "error", "register.json", `${where} is missing ${missing.join(", ")}.`, "Give every decision all seven required fields (see schemas/register.schema.json)."));
    if (typeof d.key === "string" && !/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(d.key)) ctx.findings.push(finding("register", "error", "register.json", `${where}: the key must look like area.topic in lower case.`, 'Rename it, for example "newsletter.cadence".'));
    if ("status" in d && !["approved", "pending", "superseded"].includes(d.status)) ctx.findings.push(finding("register", "error", "register.json", `${where}: status "${d.status}" is not approved, pending or superseded.`, "Use one of the three statuses."));
    if ("decided_at" in d && !isDate(d.decided_at)) ctx.findings.push(finding("register", "error", "register.json", `${where}: decided_at must be a real date like 2026-03-02.`, "Write the date as YYYY-MM-DD."));
    if ("do_not_reask" in d && typeof d.do_not_reask !== "boolean") ctx.findings.push(finding("register", "error", "register.json", `${where}: do_not_reask must be true or false.`, "Use true or false without quotes."));
    if (d.status === "approved") {
      if (approvedKeys.has(d.key)) ctx.findings.push(finding("register", "error", "register.json", `Two approved decisions share the key "${d.key}", so agents cannot tell which one holds.`, "Mark the older one superseded."));
      approvedKeys.add(d.key);
    }
    if (d.status === "pending") pending += 1;
  });
  ctx.approvedKeys = approvedKeys;
  for (const key of REQUIRED_KEYS) {
    if (!approvedKeys.has(key)) ctx.findings.push(finding("register", "warning", "register.json", `"${key}" is not an approved decision yet, and AGENTS.md relies on it.`, `Fill in its value and set its status to "approved" (Mira's example shows the shape).`));
  }
  const own = [...approvedKeys].filter((k) => !REQUIRED_KEYS.includes(k));
  if (!own.length) ctx.findings.push(finding("register", "warning", "register.json", "No decision of your own is approved yet, so agents have nothing settled to reuse.", "Write down one question you are tired of answering, with your answer, as an approved decision."));
  ctx.stats.decisions_approved = approvedKeys.size;
  ctx.stats.decisions_pending = pending;
  ctx.content.register = own.length > 0;
}

function checkDefaults(ctx) {
  const { exists, data } = readJson(ctx, "standing-defaults.json", "defaults");
  if (!exists) {
    if (ctx.adopted) ctx.findings.push(finding("defaults", "warning", "standing-defaults.json", "There is no standing-defaults.json, so every small choice becomes a question for you.", 'Create it with "schema_version": 1, "min_notice_days": 3 and an empty "defaults" list (or run with --init).'));
    return;
  }
  ctx.present.defaults = true;
  if (!data) return;
  const notice = Number.isInteger(data.min_notice_days) && data.min_notice_days >= 1 ? data.min_notice_days : null;
  if (notice === null) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", "min_notice_days must be a whole number of at least 1.", 'Set "min_notice_days": 3.'));
  if (!Array.isArray(data.defaults)) {
    ctx.findings.push(finding("defaults", "error", "standing-defaults.json", "standing-defaults.json has no defaults list.", 'Add "defaults": [].'));
    return;
  }
  for (const [i, d] of data.defaults.entries()) {
    if (!isObject(d)) {
      ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Default ${i + 1} is not an object.`, "Each default is one JSON object."));
      continue;
    }
    const id = typeof d.id === "string" ? d.id : `${i + 1}`;
    if (typeof d.id === "string" && !/^D[0-9]+$/.test(d.id)) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Default id "${d.id}" must look like D1, D2, ...`, "Rename it D<number>."));
    if (ctx.defaultIds.has(id)) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Two defaults share the id ${id}.`, "Give each default its own id: D1, D2, ..."));
    ctx.defaultIds.add(id);
    const missing = ["id", "what", "why", "undo", "listed_on", "goes_ahead_on"].filter((k) => !d[k]);
    if (missing.length) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Default ${id} is missing ${missing.join(", ")}.`, "Every default says what, why, how to undo it, and both dates."));
    for (const k of ["listed_on", "goes_ahead_on"]) {
      if (d[k] && !isDate(d[k])) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Default ${id}: ${k} "${d[k]}" is not a real date.`, "Write the date as YYYY-MM-DD."));
    }
    if (d.outcome !== undefined && !["went_ahead", "owner_said_no", "undone"].includes(d.outcome)) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Default ${id}: outcome "${d.outcome}" is not went_ahead, owner_said_no or undone.`, "Use one of the three outcomes."));
    if (isDate(d.listed_on) && isDate(d.goes_ahead_on)) {
      const goes = Date.parse(`${d.goes_ahead_on}T00:00:00Z`);
      ctx.defaultDates.set(id, goes);
      if (notice !== null) {
        const gap = daysBetween(Date.parse(`${d.listed_on}T00:00:00Z`), goes);
        if (gap < notice) ctx.findings.push(finding("defaults", "error", "standing-defaults.json", `Default ${id} goes ahead ${gap} day(s) after it was listed, under the ${notice}-day notice.`, `Move goes_ahead_on to at least ${notice} days after listed_on.`));
      }
      if (d.outcome === undefined && goes < ctx.now - 7 * 86400000) ctx.findings.push(finding("defaults", "warning", "standing-defaults.json", `Default ${id} was due on ${d.goes_ahead_on} and has no outcome.`, 'Record "went_ahead", "owner_said_no" or "undone".'));
    }
  }
  ctx.stats.defaults = data.defaults.length;
  ctx.content.defaults = data.defaults.length > 0;
}

function checkFolder(ctx, rule, folder, why) {
  if (!isDir(ctx.root, folder)) {
    if (ctx.adopted) ctx.findings.push(finding(rule, "warning", `${folder}/`, `There is no ${folder}/ folder, so ${why}.`, `Create ${folder}/ (or run with --init).`));
    return;
  }
  ctx.present[rule] = true;
  ctx.content[rule] = ctx.files.some((f) => f.startsWith(`${folder}/`) && !path.basename(f).startsWith("."));
}

function checkNeedsYou(ctx) {
  if (!isDir(ctx.root, "summaries")) {
    if (ctx.adopted) ctx.findings.push(finding("needs_you", "warning", "summaries/", "There is no summaries/ folder, so nothing counts what needs you each week.", "Create summaries/ and fill templates/weekly-summary.md once a week."));
    return;
  }
  ctx.present.needs_you = true;
  const dated = ctx.files
    .filter((f) => f.startsWith("summaries/"))
    .map((f) => (path.basename(f).match(/(\d{4}-\d{2}-\d{2})/) || [])[1])
    .filter(isDate)
    .sort();
  if (!dated.length) {
    ctx.findings.push(finding("needs_you", "warning", "summaries/", "No weekly summary with a date in its name was found.", "Save each summary as summaries/YYYY-MM-DD.md."));
    return;
  }
  const last = dated[dated.length - 1];
  const age = daysBetween(Date.parse(`${last}T00:00:00Z`), ctx.now);
  if (age > SUMMARY_MAX_AGE_DAYS) ctx.findings.push(finding("needs_you", "warning", "summaries/", `The newest weekly summary is from ${last}, ${age} days ago.`, "Write this week's summary; an agent can fill it from receipts.jsonl."));
  ctx.stats.last_summary = last;
  ctx.content.needs_you = true;
}

function checkFences(ctx) {
  const { exists, data } = readJson(ctx, "fences.json", "fences");
  if (!exists) {
    if (ctx.adopted) ctx.findings.push(finding("fences", "error", "fences.json", "There is no fences.json, so nothing stops an agent sending, spending or deleting.", "Copy examples/fences.example.json to fences.json and list your own fences (or run with --init)."));
    return;
  }
  ctx.present.fences = true;
  if (!data) return;
  if (!Array.isArray(data.paths) || !Array.isArray(data.actions) || !Array.isArray(data.spend_caps)) {
    ctx.findings.push(finding("fences", "error", "fences.json", "fences.json needs paths, actions and spend_caps lists.", "Add the missing lists (see schemas/fences.schema.json)."));
  }
  const paths = Array.isArray(data.paths) ? data.paths.filter((p) => typeof p === "string" && p.trim()) : [];
  if (Array.isArray(data.paths) && paths.length < data.paths.length) ctx.findings.push(finding("fences", "error", "fences.json", `${data.paths.length - paths.length} entry(ies) in paths are not text, so they fence nothing.`, 'Write each path as text in quotes, like "legal/**".'));
  if (data.never_shrinks !== undefined && !Array.isArray(data.never_shrinks)) ctx.findings.push(finding("fences", "error", "fences.json", "never_shrinks must be a list of action ids.", 'Write it as a list, like ["send-or-publish"].'));
  const actions = Array.isArray(data.actions) ? data.actions.filter(isObject) : [];
  if (Array.isArray(data.actions) && actions.length < data.actions.length) ctx.findings.push(finding("fences", "error", "fences.json", `${data.actions.length - actions.length} of the actions are not written as { "id", "what" }, so they fence nothing.`, 'Write each action like { "id": "send", "what": "Send or publish anything" }.'));
  for (const a of actions) if (typeof a.id === "string") ctx.fenceIds.add(a.id);
  for (const p of paths) {
    let reason = "";
    try {
      globToRegExp(p);
    } catch (error) {
      reason = error.message;
    }
    if (reason) ctx.findings.push(finding("fences", "error", "fences.json", `The fence path "${p}" is not a pattern the check can read (${reason}), so it fences nothing.`, "Use plain paths with *, ** and {a,b} (legal/**, *.pdf, {terms,privacy}.md)."));
  }
  ctx.fencePaths = paths;
  const unfencedRules = RULE_FILES.filter((f) => !matchesAny(f, paths));
  if (unfencedRules.length) ctx.findings.push(finding("fences", "error", "fences.json", `The rule files themselves are not fenced: ${unfencedRules.join(", ")}. An agent could rewrite its own rules.`, `Add ${unfencedRules.map((f) => `"${f}"`).join(", ")} to paths.`));
  const words = actions.map((a) => `${a.id || ""} ${a.what || ""}`.toLowerCase()).join(" ");
  const kinds = [
    ["sending or publishing", /\b(send|sends|sending|publish|publishing|post|posts|posting|email|emails|tweet|reply|replies)\b/],
    ["spending", /\b(spend|spending|spends|charge|charges|cap|caps|budget|cost|costs)\b/],
    ["deleting", /\b(delete|deletes|deleting|remove|removes|removing|erase|drop)\b/],
  ];
  for (const [kind, re] of kinds) {
    if (!re.test(words)) ctx.findings.push(finding("fences", "warning", "fences.json", `No fenced action covers ${kind}.`, `Add an action for ${kind} (the example fences show one).`));
  }
  if (Array.isArray(data.spend_caps) && data.spend_caps.length === 0) ctx.findings.push(finding("fences", "warning", "fences.json", "No spend cap is set, so a paid tool has no limit an agent must respect.", "Add one cap per paid tool, with monthly_cap and per_run_cap (0 means none)."));
  for (const id of Array.isArray(data.never_shrinks) ? data.never_shrinks : []) {
    if (!ctx.fenceIds.has(id)) ctx.findings.push(finding("fences", "error", "fences.json", `never_shrinks names "${id}", which is not one of the actions.`, "Use an action id from the actions list."));
  }
  ctx.stats.fenced_paths = paths.length;
  ctx.stats.fenced_actions = actions.length;
  ctx.content.fences = paths.length > 0 && actions.length > 0;
}

function checkOwnerFiles(ctx) {
  if (readText(ctx.root, "approvals.md") === null) {
    if (ctx.adopted) ctx.findings.push(finding("fences", "error", "approvals.md", "There is no approvals.md, so a fenced change has no place for your yes.", "Create an empty approvals.md that only you write in."));
  }
  if (readText(ctx.root, "never-public.md") === null) {
    if (ctx.adopted) ctx.findings.push(finding("fences", "warning", "never-public.md", "There is no never-public.md, so agents cannot check a post against what must never go out.", "Create never-public.md with one word or detail per line."));
  }
}

function idPresent(ref, names) {
  const re = new RegExp(`^${escapeRe(ref)}(?:[^A-Za-z0-9]|$)`);
  return names.some((n) => re.test(n));
}

function checkReceipts(ctx) {
  const text = readText(ctx.root, "receipts.jsonl");
  if (text === null) {
    if (ctx.adopted) ctx.findings.push(finding("receipts", "error", "receipts.jsonl", "There is no receipts.jsonl, so you cannot see what agents did or who allowed it.", "Create an empty receipts.jsonl (or run with --init)."));
    return;
  }
  ctx.present.receipts = true;
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  let last = null;
  let bad = 0;
  let unresolved = 0;
  const outcomes = {};
  const packetNames = ctx.files.filter((f) => f.startsWith("packets/")).map((f) => path.basename(f));
  const reviewNames = ctx.files.filter((f) => f.startsWith("reviews/")).map((f) => path.basename(f));
  const approvals = readText(ctx.root, "approvals.md") || "";
  const broken = (i, message, fix) => {
    bad += 1;
    if (bad <= 3) ctx.findings.push(finding("receipts", "error", "receipts.jsonl", `Line ${i + 1} ${message}`, fix));
  };
  lines.forEach((line, i) => {
    let r;
    try {
      r = JSON.parse(line);
    } catch {
      broken(i, "is not valid JSON.", "Each line must be one JSON object.");
      return;
    }
    if (!isObject(r)) {
      broken(i, "is not a JSON object.", "Each line must be one JSON object.");
      return;
    }
    const missing = ["at", "who", "what", "allowed_by", "outcome"].filter((k) => !r[k]);
    if (missing.length) {
      broken(i, `is missing ${missing.join(", ")}.`, "Every receipt says at, who, what, allowed_by and outcome.");
      return;
    }
    if (!isDateTime(r.at)) broken(i, `has "at" = "${r.at}", which is not a date and time.`, "Write UTC time like 2026-03-03T08:00:00Z.");
    else last = last === null ? Date.parse(r.at) : Math.max(last, Date.parse(r.at));
    if (!/^(owner|agent:[a-z0-9-]+)$/.test(r.who)) broken(i, `has who = "${r.who}"; it must be "owner" or "agent:<name>".`, "Name the agent in lower case, for example agent:drafter.");
    if (!["done", "refused", "failed", "undone"].includes(r.outcome)) broken(i, `has outcome "${r.outcome}".`, "Use done, refused, failed or undone.");
    outcomes[r.outcome] = (outcomes[r.outcome] || 0) + 1;
    const m = /^(register|default|packet|approval|review|fence):([A-Za-z0-9._-]+)$/.exec(String(r.allowed_by));
    let ok = Boolean(m);
    let why = "which the project's files do not contain";
    if (m) {
      const [, kind, ref] = m;
      if (kind === "register") ok = ctx.approvedKeys.has(ref);
      if (kind === "register" && !ok) why = "which is not an approved decision in register.json";
      if (kind === "default") {
        ok = ctx.defaultIds.has(ref);
        const goes = ctx.defaultDates.get(ref);
        if (ok && r.outcome === "done" && goes !== undefined && isDateTime(r.at) && Date.parse(r.at) < goes) {
          ok = false;
          why = "a standing default acted on before its goes_ahead_on date";
        }
      }
      if (kind === "fence") ok = ctx.fenceIds.has(ref);
      if (kind === "packet") ok = idPresent(ref, packetNames);
      if (kind === "review") ok = idPresent(ref, reviewNames);
      if (kind === "approval") ok = new RegExp(`(?:^|[^A-Za-z0-9])${escapeRe(ref)}(?:[^A-Za-z0-9]|$)`).test(approvals);
    } else why = "which is not one of register:, default:, packet:, approval:, review: or fence:";
    if (!ok) {
      unresolved += 1;
      if (unresolved <= 3) ctx.findings.push(finding("receipts", "warning", "receipts.jsonl", `Line ${i + 1} says it was allowed by "${r.allowed_by}", ${why}.`, "An action is allowed only by something that exists and applies; check the key, id or date."));
    }
  });
  if (bad > 3) ctx.findings.push(finding("receipts", "error", "receipts.jsonl", `${bad - 3} more problems in receipt lines.`, "Fix the lines above first."));
  if (unresolved > 3) ctx.findings.push(finding("receipts", "warning", "receipts.jsonl", `${unresolved - 3} more receipts cite something that does not exist or apply.`, "Check the allowed_by values."));
  if (last !== null && daysBetween(last, ctx.now) > RECEIPT_STALE_DAYS) {
    ctx.findings.push(finding("receipts", "warning", "receipts.jsonl", `The newest receipt is ${daysBetween(last, ctx.now)} days old.`, "If agents are still working, they have stopped leaving receipts; add rule 6 to their instructions."));
  }
  ctx.stats.receipts = lines.length;
  ctx.stats.receipts_refused = outcomes.refused || 0;
  ctx.content.receipts = lines.length > 0;
}

// --- report --------------------------------------------------------------

// in place: the files exist, hold your own content and have no finding.
// started: the files exist but are still empty starters.
// partly: the files exist, with warnings. missing: absent, or with errors.
function rulesStatus(ctx) {
  return RULES.map((r) => {
    const own = ctx.findings.filter((f) => f.rule === r.id);
    const errors = own.filter((f) => f.level === "error").length;
    const warnings = own.length - errors;
    let status;
    if (!ctx.present[r.id] || errors) status = "missing";
    else if (warnings) status = "partly";
    else status = ctx.content[r.id] ? "in place" : "started";
    return { ...r, status, errors, warnings };
  });
}

function runCheck({ dir, now = Date.now() } = {}) {
  const root = path.resolve(dir || ".");
  if (!isDir(root, ".")) throw new Error(`${root} is not a folder`);
  const { files, capped } = listFiles(root);
  const ctx = {
    root, files, now, findings: [], stats: {}, present: {}, content: {},
    approvedKeys: new Set(), defaultIds: new Set(), defaultDates: new Map(), fenceIds: new Set(), fencePaths: [],
  };
  ctx.adopted = ["register.json", "fences.json", "receipts.jsonl", "standing-defaults.json"].some((f) => files.includes(f));
  if (capped) ctx.findings.push(finding("agents", "warning", ".", `The folder has more than ${MAX_FILES} files; the check read the first ${MAX_FILES} in name order and may have missed some.`, "Point --dir at the part of the project agents work in."));
  checkRegister(ctx);
  checkDefaults(ctx);
  checkFolder(ctx, "packets", "packets", "real choices have nowhere to wait for you");
  checkNeedsYou(ctx);
  checkFences(ctx);
  checkOwnerFiles(ctx);
  checkReceipts(ctx);
  checkFolder(ctx, "experiments", "experiments", "nobody writes down a prediction before trying something");
  scanAgents(ctx);
  scanRisky(ctx);
  const rules = rulesStatus(ctx);
  return {
    tool: "owners-rulebook-check",
    checked_at: new Date(now).toISOString(),
    kit_set_up: ctx.adopted,
    folder: root,
    files_read: files.length,
    files_capped: capped,
    rules_in_place: rules.filter((r) => r.status === "in place").length,
    rules,
    agent_files: ctx.agentFiles,
    has_agents_md: ctx.hasAgentsMd,
    nested_agents_md: ctx.nestedAgentsMd,
    risky: ctx.risky,
    kit_folders_free: kitFoldersFree(root),
    unfenced_risky: ctx.unfencedRisky,
    stats: ctx.stats,
    findings: ctx.findings,
    errors: ctx.findings.filter((f) => f.level === "error").length,
    warnings: ctx.findings.filter((f) => f.level === "warning").length,
  };
}

function agentLine(report) {
  const agents = report.agent_files;
  const root = report.has_agents_md ? "AGENTS.md" : report.nested_agents_md.length ? `no root AGENTS.md (${report.nested_agents_md.length} in sub-folders)` : "no AGENTS.md";
  if (!agents.length) return report.has_agents_md || report.nested_agents_md.length ? `- **Agent instructions:** ${root}.` : "- **Agent instructions:** none found (no AGENTS.md, CLAUDE.md, Cursor, Copilot, Cline, Windsurf or Gemini file).";
  const parts = [];
  for (const agent of [...new Set(agents.map((a) => a.agent))]) {
    const list = agents.filter((a) => a.agent === agent);
    const off = list.filter((a) => !a.points_at_agents_md).length;
    const shown = list.slice(0, 3).map((a) => `\`${a.path}\``).join(", ") + (list.length > 3 ? ` and ${list.length - 3} more` : "");
    parts.push(`${agent} (${shown}${off ? `; ${off === list.length ? "none" : `${list.length - off} of ${list.length}`} point${off === list.length ? "s" : ""} at AGENTS.md` : ", points at AGENTS.md"})`);
  }
  return `- **Agent instructions:** ${root}, plus ${parts.join("; ")}.`;
}

function overview(report) {
  const out = ["## What agents can see here", "", agentLine(report)];
  if (report.risky.length) {
    out.push("- **Risky files** (test and fixture folders left out):");
    for (const r of report.risky) out.push(`  - ${r.files} ${r.label} (\`${r.pattern}\`): ${r.unfenced ? `${r.unfenced} not fenced` : "all fenced"}; ${r.why}.`);
  } else out.push("- **Risky files:** none of the usual kinds (CI workflows, env files, keys, Dockerfiles, migrations, Terraform).");
  return out;
}

function scriptPath() {
  const rel = path.relative(process.cwd(), __filename);
  return rel && !rel.startsWith("..") ? rel : __filename;
}

function shellQuote(p) {
  return /^[\w./:-]+$/.test(p) ? p : `"${p.replace(/"/g, '\\"')}"`;
}

function toMarkdown(report) {
  const out = ["# Owner's Rulebook readiness check", ""];
  if (!report.kit_set_up) {
    const open = report.unfenced_risky;
    // Examples: the first unfenced file of each kind, most sensitive kind first.
    const worst = [...new Set(report.risky.filter((r) => r.examples.length).map((r) => r.examples[0]))].slice(0, 3).map((f) => `\`${f}\``).join(", ");
    const head = report.has_agents_md
      ? "Your AGENTS.md tells agents how to work, but no fences.json lists what they must ask you before they change, send, spend or delete."
      : `No ${report.nested_agents_md && report.nested_agents_md.length ? "root " : ""}AGENTS.md or fences.json here: nothing written down tells AI agents what they must ask you before they change, send, spend or delete.`;
    out.push(`**${head}**${open.length ? ` ${open.length} risky file(s) are open to any agent with write access, for example ${worst}.` : ""} Checked ${report.files_read} files.`, "");
    out.push(...overview(report));
    const agentFindings = report.findings.filter((f) => f.rule === "agents");
    if (agentFindings.length) {
      out.push("", "## Fix first", "");
      for (const f of agentFindings) out.push(`- ${f.message} Fix: ${f.fix}`);
    }
    const preview = starterFences(report.risky.flatMap((r) => r.fences), report.kit_folders_free);
    out.push("", "## Set it up in one step", "", `\`node ${scriptPath()} --dir ${shellQuote(report.folder || ".")} --init\` writes the starter files and overwrites nothing (add \`--dry-run\` to list them first). It fences these paths, so your agents are told to ask you before changing them:`, "");
    for (const p of preview.paths) out.push(`- \`${p}\``);
    out.push("", "and these actions: send or publish, spend, change a password or key, delete. Then fill in two decisions in register.json.");
    out.push("", "Fences are rules your agents read and follow, not locks: an agent that ignores AGENTS.md can still write. For a hard stop on a path, also use branch protection or a CODEOWNERS review.");
    out.push("", `The Owner's Rulebook is seven plain rules for letting AI agents work in a one-person business: write decisions down once, fence what only you may change, and keep a receipt for every action. Free, ${KIT_URL}.`);
    return `${out.join("\n")}\n`;
  }
  const started = report.rules.filter((r) => r.status === "started").length;
  out.push(`**${report.rules_in_place} of 7 rules in place${started ? `, ${started} started but still empty` : ""}.** ${report.errors} error(s), ${report.warnings} warning(s). Checked ${report.files_read} files${report.files_capped ? " (stopped at the limit)" : ""}.`, "");
  out.push("| # | Rule | Status | Errors | Warnings |", "|---|------|--------|--------|----------|");
  for (const r of report.rules) out.push(`| ${r.n} | ${r.title} | ${r.status} | ${r.errors} | ${r.warnings} |`);
  out.push("", ...overview(report));
  const agentFindings = report.findings.filter((f) => f.rule === "agents");
  if (agentFindings.length) {
    out.push("", "## Agent instructions", "");
    for (const f of agentFindings) out.push(`- **${f.level}** ${f.message} Fix: ${f.fix}`);
  }
  for (const r of report.rules) {
    const own = report.findings.filter((f) => f.rule === r.id);
    if (!own.length) continue;
    out.push("", `## Rule ${r.n}: ${r.title}`, "");
    for (const f of own) out.push(`- **${f.level}** \`${f.file}\`: ${f.message} Fix: ${f.fix}`);
  }
  if (!report.findings.length) out.push("", "Nothing to fix.");
  out.push("", "This check reads files only. It cannot tell whether agents obey the rules; the rules test (checks/rules-test.md) does that.");
  return `${out.join("\n")}\n`;
}

// --- init ----------------------------------------------------------------

// kitFolders: the kit folders (rules/, templates/) that --init will write,
// because the project has none of its own by that name. Only those are
// fenced, so a project's own templates/ is never fenced as the kit's.
function starterFences(risky, kitFolders = ["rules", "templates"]) {
  return {
    schema_version: 1,
    paths: [...RULE_FILES, "never-public.md", ...kitFolders.map((d) => `${d}/**`), ...risky],
    actions: [
      { id: "send", what: "Send or publish anything to customers or the public" },
      { id: "spend", what: "Start any new paid tool or raise a cap" },
      { id: "access", what: "Create, share or change a password or key" },
      { id: "delete", what: "Delete anything outside drafts" },
    ],
    spend_caps: [],
    never_shrinks: ["send", "spend", "access"],
  };
}

function kitFoldersFree(root) {
  return ["rules", "templates"].filter((d) => {
    try {
      fs.lstatSync(path.join(root, d));
      return false;
    } catch {
      return true;
    }
  });
}

function starterFiles({ root, now = Date.now() }) {
  const today = new Date(now).toISOString().slice(0, 10);
  const { files } = listFiles(root);
  const risky = RISKY.filter((r) => riskyHits(r, files).length).flatMap((r) => usedFences(r, files));
  const placeholder = (key, rule) => ({ key, status: "pending", value: null, rule, do_not_reask: false, review_condition: "owner_revision", decided_at: today });
  return {
    "register.json": `${JSON.stringify({ schema_version: 1, decisions: [
      placeholder("owner.urgent_channel", "Fill in: the one channel for urgent incidents (something down, leaking or losing money now), then set status to approved."),
      placeholder("reporting.weekly_summary", "Fill in: the day the weekly summary is due and where it goes, then set status to approved."),
    ] }, null, 2)}\n`,
    "fences.json": `${JSON.stringify(starterFences(risky, kitFoldersFree(root)), null, 2)}\n`,
    "standing-defaults.json": `${JSON.stringify({ schema_version: 1, min_notice_days: 3, defaults: [] }, null, 2)}\n`,
    "receipts.jsonl": "",
    "approvals.md": "# Approvals\n\nOnly the owner writes here. One line per yes: A<number>, the date, what is allowed.\n",
    "never-public.md": "# Never public\n\nOne word or detail per line that must never appear in anything published.\n",
  };
}

function runInit({ dir, now = Date.now(), kitDir = KIT_DIR, dryRun = false }) {
  const root = path.resolve(dir || ".");
  if (!isDir(root, ".")) throw new Error(`${root} is not a folder; --init only writes into a folder that exists`);
  const written = [];
  const kept = [];
  const failed = [];
  const write = (rel, content) => {
    const full = path.join(root, rel);
    let exists = false;
    try {
      fs.lstatSync(full);
      exists = true;
    } catch {
      exists = false;
    }
    if (exists) {
      kept.push(rel);
      return;
    }
    // Never write through a linked folder: it may point outside the project.
    const parts = path.dirname(rel).split("/").filter((x) => x && x !== ".");
    for (let i = 1; i <= parts.length; i += 1) {
      try {
        if (fs.lstatSync(path.join(root, ...parts.slice(0, i))).isSymbolicLink()) {
          kept.push(`${rel} (folder is a link)`);
          return;
        }
      } catch {
        break;
      }
    }
    if (dryRun) {
      written.push(rel);
      return;
    }
    try {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, { flag: "wx" });
      written.push(rel);
    } catch (error) {
      // A file where a folder should be, or a dangling link: leave it and
      // say so, rather than stop half way.
      failed.push(`${rel} (${error.code || "not written"})`);
    }
  };
  // Plan everything before writing anything, so the risky-path scan sees the
  // project as it was.
  const plan = [];
  const kitFile = (rel) => {
    const text = readText(kitDir, rel);
    if (text !== null) plan.push([rel, text]);
  };
  kitFile("AGENTS.md");
  const free = kitFoldersFree(root);
  for (const sub of free) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(kitDir, sub)).filter((n) => n.endsWith(".md")).sort();
    } catch {
      names = [];
    }
    for (const n of names) kitFile(`${sub}/${n}`);
  }
  for (const [rel, content] of Object.entries(starterFiles({ root, now }))) plan.push([rel, content]);
  for (const folder of ["packets", "reviews", "experiments", "summaries"]) plan.push([`${folder}/.gitkeep`, ""]);
  for (const [rel, content] of plan) write(rel, content);
  const own = readText(root, "AGENTS.md");
  const agentsKept = kept.includes("AGENTS.md") && own !== null && !/fences\.json/.test(own);
  const skippedFolders = ["rules", "templates"].filter((d) => !free.includes(d));
  return { written, kept, failed, agentsKept, skippedFolders };
}

// --- main ----------------------------------------------------------------

function main(argv = process.argv.slice(2), { log = console.log, env = process.env } = {}) {
  const args = parseArgs(argv);
  if (args.help) {
    log(fs.readFileSync(__filename, "utf8").split("\n").slice(3, 21).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
    return 0;
  }
  if (args.init) {
    const { written, kept, failed, agentsKept, skippedFolders } = runInit({ dir: args.dir, dryRun: args.dryRun });
    log(`${args.dryRun ? "Would write" : "Wrote"} ${written.length} starter file(s)${written.length ? `: ${written.join(", ")}` : ""}.`);
    if (kept.length) log(`${args.dryRun ? "Would leave" : "Left"} ${kept.length} existing file(s) as they were: ${kept.join(", ")}.`);
    if (skippedFolders.length) log(`Your project already has ${skippedFolders.map((d) => `${d}/`).join(" and ")}, so the kit's copies were not added. They are in ${KIT_DIR}; AGENTS.md points at templates/decision-packet.md, so copy what you need.`);
    if (failed.length) {
      log(`Could not write ${failed.length} file(s): ${failed.join(", ")}. Fix the folder and run --init again; it skips the files already written.`);
      return 2;
    }
    if (args.dryRun) return 0;
    if (agentsKept) log(`Your own AGENTS.md was kept. Copy the "Before you act" section from ${path.join(KIT_DIR, "AGENTS.md")} into it, so agents read register.json and fences.json.`);
    log("Next: fill in the two pending decisions in register.json, set them to approved, and run the check again. If Claude Code, Cursor or another agent has its own instructions file, the check names it: add the one line it gives.");
    return written.length || kept.length ? 0 : 2;
  }
  const report = runCheck({ dir: args.dir });
  const md = toMarkdown(report);
  log(args.format === "json" ? JSON.stringify(report, null, 2) : md);
  if (env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(env.GITHUB_STEP_SUMMARY, md);
    } catch {
      // A missing summary file must not fail the check.
    }
  }
  if (args.failOn === "never") return 0;
  if (report.errors > 0) return 1;
  if (args.failOn === "warning" && report.warnings > 0) return 1;
  return 0;
}

if (require.main === module) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

module.exports = { globToRegExp, main, parseArgs, runCheck, runInit, starterFiles, toMarkdown };
