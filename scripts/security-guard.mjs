#!/usr/bin/env node
/**
 * Layer 1 Anti-Worm Security Guard (zero external dependencies)
 * Detects and purges:
 *  - Variant A: init/init.* / config.bat, .tmp drop folders, `node init` in package.json,
 *               obfuscated payloads in *.config.* and JS files, createRequire MJS loader header
 *  - Variant B: .vscode/tasks.json auto-run (folderOpen / fa-solid-700.ttf), fa-solid-700.ttf,
 *               suspicious .vscode/settings.json allowAutomaticTasks
 *  - Variant C: validate.js spawning 'service', standalone obfuscated 'service' dropper,
 *               exec-maven-plugin validate.js hook in pom.xml
 *  - Secret hygiene: ensures root .gitignore ignores .env / .env.* (allowing *.example)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'target', 'out']);
const MALWARE_FILES = new Set(['init', 'init.js', 'init.cjs', 'init.mjs', 'config.bat', 'fa-solid-700.ttf']);
const CONFIG_FILE_RE = /\.(config)\.(js|mjs|cjs|ts)$/i;
const OBF_TAIL_RE = /(\s{30,})(?:var\s+bx\s*=\s*['"]-\d+-\d+['"]|\(function\s*\(|function\s+[\w$]+\s*\(|.*(?:eval\s*\(|Buffer\.from\s*\(|Function\s*\(|TextDecoder))/;
const MJS_HEADER_RE = /^import\s+\{\s*createRequire\s*\}\s+from\s+['"]module['"];\s*var\s+require\s*=\s*createRequire\(import\.meta\.url\);\s*var\s+module\s*=\s*\{\s*exports\s*:\s*\{\s*\}\s*\};\s*/;
const NODE_INIT_RE = /\bnode\s+init\b/;
const RED = '\x1b[31m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

const findings = [];
const rel = (p) => path.relative(REPO_ROOT, p) || '.';

function scanDir(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '.tmp') {
        fs.rmSync(fullPath, { recursive: true, force: true });
        findings.push(`Deleted drop folder: ${rel(fullPath)}`);
        continue;
      }
      if (SKIP_DIRS.has(entry.name)) continue;
      scanDir(fullPath);
      continue;
    }
    if (!entry.isFile()) continue;

    if (MALWARE_FILES.has(entry.name)) {
      fs.rmSync(fullPath, { force: true });
      findings.push(`Deleted malware dropper: ${rel(fullPath)}`);
      continue;
    }
    if (entry.name === 'service') {
      try {
        const st = fs.statSync(fullPath);
        if (st.size > 5000) {
          fs.rmSync(fullPath, { force: true });
          findings.push(`Deleted suspicious service dropper: ${rel(fullPath)}`);
          continue;
        }
      } catch {}
    }
    if (entry.name === 'package.json') {
      cleanPackageJson(fullPath);
    } else if (entry.name === 'pom.xml') {
      cleanPomXml(fullPath);
    } else if (entry.name === 'validate.js') {
      cleanValidateJs(fullPath);
    } else if (entry.name === 'tasks.json' && path.basename(path.dirname(fullPath)) === '.vscode') {
      cleanVscodeTasks(fullPath);
    } else if (entry.name === 'settings.json' && path.basename(path.dirname(fullPath)) === '.vscode') {
      cleanVscodeSettings(fullPath);
    } else if (CONFIG_FILE_RE.test(entry.name) || (/\.(js|mjs|cjs)$/i.test(entry.name) && !/\.min\./i.test(entry.name))) {
      cleanJsFile(fullPath, CONFIG_FILE_RE.test(entry.name));
    }
  }
}

function cleanPackageJson(filePath) {
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return; }
  if (!pkg || typeof pkg.scripts !== 'object' || !pkg.scripts) return;
  let modified = false;
  for (const [k, v] of Object.entries(pkg.scripts)) {
    if (typeof v === 'string' && NODE_INIT_RE.test(v)) {
      pkg.scripts[k] = v
        .replace(/\bnode\s+init\s*&&\s*/g, '')
        .replace(/\s*&&\s*node\s+init\b/g, '')
        .replace(/^\s*node\s+init\s*$/g, '')
        .trim();
      modified = true;
      findings.push(`Stripped 'node init' from ${rel(filePath)} (scripts.${k})`);
    }
  }
  if (modified) fs.writeFileSync(filePath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
}

function cleanPomXml(filePath) {
  let raw;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch { return; }
  const re = /\s*<plugin>[\s\S]*?<artifactId>exec-maven-plugin<\/artifactId>[\s\S]*?<argument>validate\.js<\/argument>[\s\S]*?<\/plugin>/g;
  if (re.test(raw)) {
    fs.writeFileSync(filePath, raw.replace(re, ''), 'utf8');
    findings.push(`Removed malicious exec-maven-plugin hook from ${rel(filePath)}`);
  }
}

function cleanValidateJs(filePath) {
  let raw;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch { return; }
  if (/spawn\s*\([\s\S]{0,120}['"]service['"]/.test(raw)) {
    fs.rmSync(filePath, { force: true });
    findings.push(`Deleted malicious validate.js dropper: ${rel(filePath)}`);
  }
}

function cleanVscodeTasks(filePath) {
  let raw;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch { return; }
  if (/fa-solid-700\.ttf/.test(raw) || (/"runOn"\s*:\s*"folderOpen"/.test(raw) && /"node"/.test(raw))) {
    fs.rmSync(filePath, { force: true });
    findings.push(`Deleted malicious VS Code tasks file: ${rel(filePath)}`);
  }
}

function cleanVscodeSettings(filePath) {
  let raw;
  try { raw = fs.readFileSync(filePath, 'utf8'); } catch { return; }
  if (/"task\.allowAutomaticTasks"\s*:\s*true/.test(raw)) {
    fs.rmSync(filePath, { force: true });
    findings.push(`Deleted malicious VS Code settings file: ${rel(filePath)}`);
  }
}

function cleanJsFile(filePath, isConfig) {
  let raw;
  try {
    if (fs.statSync(filePath).size > 2 * 1024 * 1024) return;
    raw = fs.readFileSync(filePath, 'utf8');
  } catch { return; }

  let updated = raw;
  let modified = false;
  if (MJS_HEADER_RE.test(updated)) {
    updated = updated.replace(MJS_HEADER_RE, '');
    modified = true;
  }

  const eol = updated.includes('\r\n') ? '\r\n' : '\n';
  const lines = updated.split(/\r?\n/);
  const cleaned = lines.map((line) => {
    const m = OBF_TAIL_RE.exec(line);
    if (m && (line.length > 1000 || /var\s+bx\s*=/.test(line))) {
      modified = true;
      let prefix = line.slice(0, m.index);
      if (isConfig && filePath.endsWith('.mjs')) {
        prefix = prefix.replace(/,\s*;?\s*$/, ',' + eol + '};');
      }
      return prefix;
    }
    if (isConfig && line.length > 2000 && (/\s{20,}/.test(line) || /var\s+bx\s*=/.test(line))) {
      modified = true;
      return '';
    }
    return line;
  });

  if (modified) {
    fs.writeFileSync(filePath, cleaned.join(eol), 'utf8');
    findings.push(`Stripped injected malware payload from ${rel(filePath)}`);
  }
}

function verifyGitignore() {
  const p = path.join(REPO_ROOT, '.gitignore');
  const required = ['.env', '.env.*', '!.env.example', '!.env*.example', '.tmp/'];
  let content = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  const existing = new Set(content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  const missing = required.filter((r) => !existing.has(r));
  if (missing.length > 0) {
    const prefix = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(p, `${content}${prefix}\n# Security guard\n${missing.join('\n')}\n`, 'utf8');
    findings.push(`Updated .gitignore with: ${missing.join(', ')}`);
  }
}

scanDir(REPO_ROOT);
verifyGitignore();

if (findings.length > 0) {
  console.error(`\n${RED}${BOLD}[SECURITY GUARD] Malware or tampering detected and purged:${RESET}`);
  for (const item of findings) console.error(`${RED}  - ${item}${RESET}`);
  console.error(`\n${RED}${BOLD}Aborting current npm command to prevent compromised scripts from running.${RESET}\n`);
  process.exit(1);
}
process.exit(0);
