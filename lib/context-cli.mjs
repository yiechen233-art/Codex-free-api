import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectContext } from './project-context.mjs';

const marker = '--codex-free-api-context';
const runtime = new URL('./project-context.mjs', import.meta.url);
const sha = data => createHash('sha256').update(data).digest('hex');

function commandArg(value) {
  if (!isAbsolute(value) || /[\r\n\0]/.test(value)) throw new Error('需要安全的绝对路径');
  if (process.platform === 'win32') {
    if (/["%!\x60$&|<>^]/.test(value)) throw new Error('Windows 安装路径包含特殊字符，请换用普通路径');
    return /[^\w.:\\/-]/.test(value) ? '"' + value + '"' : value;
  }
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

function hookCommand(node, path, bun) {
  const executable = commandArg(node);
  const script = commandArg(path);
  // Keep Bun away from a project's .env, bunfig.toml and package resolution.
  const flags = quote => bun
    ? ' --no-install --no-env-file --cwd ' + quote(dirname(path)) + ' '
    : ' --disable-warning=ExperimentalWarning ';
  // A bare quoted executable works in cmd but PowerShell treats it as a string.
  if (process.platform === 'win32' && executable.startsWith('"')) {
    const ps = commandArg(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'));
    const literal = value => "'" + value.replaceAll("'", "''") + "'";
    return ps + ' -NoLogo -NoProfile -NonInteractive -Command "& ' + literal(node) + flags(literal) + literal(path) + ' ' + marker + '"';
  }
  return executable + flags(commandArg) + script + ' ' + marker;
}

// Retain a working Node installation or a previous Magpie Bun version. Codex
// binds the user's review to the exact command. Never run a command read here.
function matchesRuntime(command, path, checkExecutable = true) {
  const m = /^(.*?) (--no-install|--disable-warning=ExperimentalWarning) /.exec(command);
  if (!m) return false;
  let program = m[1];
  if (process.platform === 'win32') {
    const prefix = ' -NoLogo -NoProfile -NonInteractive -Command "& ';
    if (program.includes(prefix)) program = program.split(prefix).at(-1).slice(1, -1).replaceAll("''", "'");
  } else {
    program = program.slice(1, -1).replaceAll("'\\''", "'");
  }
  if (!isAbsolute(program) || (checkExecutable && !existsSync(program))) return false;
  const expected = hookCommand(program, path, m[2] === '--no-install');
  return process.platform === 'win32' ? command.toLowerCase() === expected.toLowerCase() : command === expected;
}

function readConfig(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return { raw: null, data: { hooks: {} } };
  if (!stat.isFile()) throw new Error('拒绝覆盖链接或非普通文件');
  const raw = readFileSync(path, 'utf8');
  const data = JSON.parse(raw.replace(/^\ufeff/, ''));
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  if (!object(data) || ('hooks' in data && !object(data.hooks))) throw new Error('hooks.json 结构无效');
  data.hooks ??= {};
  if ('SessionStart' in data.hooks && (!Array.isArray(data.hooks.SessionStart) ||
      !data.hooks.SessionStart.every(group => object(group) && Array.isArray(group.hooks)))) {
    throw new Error('SessionStart 结构无效，原文件未修改');
  }
  return { raw, data };
}

function saveConfig(path, raw, data) {
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  try {
    if (readConfig(path).raw !== raw) throw new Error('配置被同时修改，请重试');
    renameSync(temp, path);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}

function isOurs(hook) {
  const cmd = hook?.command;
  return hook?.type === 'command' && typeof cmd === 'string' &&
    /[\\/]codex-free-api[\\/]project-context-[a-f0-9]{64}\.mjs["']? --codex-free-api-context"?$/.test(cmd);
}

function ensureDirectory(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw new Error('安装目录不能是链接');
}

function installScript(dir, path, body) {
  ensureDirectory(dir);
  if (!existsSync(path)) {
    const temp = path + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(temp, body, { flag: 'wx', mode: 0o600 });
      if (!existsSync(path)) renameSync(temp, path);
    } finally {
      if (existsSync(temp)) unlinkSync(temp);
    }
  }
  if (!lstatSync(path).isFile() || !readFileSync(path).equals(body)) throw new Error('钩子脚本校验失败');
}

function managedRule(groups, registered, path) {
  if (registered.length !== 1) return false;
  const hook = registered[0];
  const hash = /project-context-([a-f0-9]{64})\.mjs/.exec(hook.command)?.[1];
  const previous = join(dirname(path), 'project-context-' + hash + '.mjs');
  return groups.some(g => g.matcher === '^startup$' && g.hooks.length === 1 && g.hooks[0] === hook) &&
    !hook.commandWindows && !hook.async && matchesRuntime(hook.command, previous, false);
}

export function configure(home, action, node = process.execPath, bun = !!process.versions.bun) {
  if (!['enable', 'disable', 'status', 'auto'].includes(action)) throw new Error('未知操作');
  if (!isAbsolute(home)) throw new Error('CODEX_HOME 必须是绝对路径');
  const file = join(home, 'hooks.json');
  const { raw, data } = readConfig(file);
  const groups = data.hooks.SessionStart ?? [];
  const registered = groups.flatMap(g => g.hooks.filter(isOurs));
  const dir = join(home, 'codex-free-api');
  const disabled = join(dir, 'disabled');
  const pending = join(dir, 'registration-pending');
  if (lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() === false) throw new Error('安装目录不能是链接');
  if (action === 'auto' && existsSync(disabled)) return 'disabled';
  const body = readFileSync(runtime);
  const path = join(dir, 'project-context-' + sha(body) + '.mjs');
  const same = registered.length === 1 &&
    groups.some(g => g.matcher === '^startup$' && g.hooks.includes(registered[0])) &&
    matchesRuntime(registered[0].command, path) &&
    existsSync(path) && lstatSync(path).isFile() && readFileSync(path).equals(body);
  if (action === 'status') return same ? 'registered' : (registered.length ? 'outdated' : 'disabled');
  if (action === 'auto') {
    if (same) return 'registered';
    // A manual removal (including the old context:disable) leaves its script.
    // Do not silently reactivate it or overwrite a manually edited rule.
    if (!registered.length && existsSync(path) && !existsSync(pending)) return 'disabled';
    if (registered.length && !managedRule(groups, registered, path)) {
      throw new Error('请手动检查已有钩子');
    }
  }
  const handler = action === 'disable' ? null : {
    type: 'command', command: hookCommand(node, path, bun), timeout: 5, statusMessage: 'Codex-free-api · 读取同目录工作进度',
  };
  if (action === 'disable') {
    ensureDirectory(dir);
    if (!existsSync(disabled)) writeFileSync(disabled, '', { flag: 'wx', mode: 0o600 });
    if (!registered.length) return 'disabled';
  } else {
    if (same) {
      if (existsSync(disabled)) unlinkSync(disabled);
      return 'registered';
    }
    if (!registered.length && !existsSync(pending)) {
      ensureDirectory(dir);
      writeFileSync(pending, '', { flag: 'wx', mode: 0o600 });
    }
    installScript(dir, path, body);
  }
  const next = groups.flatMap(group => {
    const hooks = group.hooks.filter(h => !isOurs(h));
    if (hooks.length === group.hooks.length) return [group];
    if (handler && group.hooks.length === 1 && registered.length === 1) {
      return [{ matcher: '^startup$', hooks: [handler] }];
    }
    return hooks.length ? [{ ...group, hooks }] : [];
  });
  if (handler && !next.some(g => g.hooks.includes(handler))) next.push({ matcher: '^startup$', hooks: [handler] });
  if (JSON.stringify(next) !== JSON.stringify(groups)) {
    if (next.length) data.hooks.SessionStart = next;
    else delete data.hooks.SessionStart;
    saveConfig(file, raw, data);
  }
  if (action === 'enable' && existsSync(disabled)) unlinkSync(disabled);
  if (existsSync(pending)) unlinkSync(pending);
  return action === 'auto' ? 'installed' : action === 'enable' ? 'registered' : 'disabled';
}

export function registerOnLoad() {
  const home = process.env.CODEX_HOME || join(homedir(), '.codex');
  return configure(home, 'auto');
}

async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (!process.versions.bun && (major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4))) {
    throw new Error('请使用 Node.js 22.13+ 或 24+');
  }
  const [action, target] = process.argv.slice(2);
  const home = process.env.CODEX_HOME || join(homedir(), '.codex');
  if (action === 'check') {
    if (!isAbsolute(home)) throw new Error('CODEX_HOME 必须是绝对路径');
    const cwd = resolve(target || process.cwd());
    const content = await projectContext(home, {
      hook_event_name: 'SessionStart', source: 'startup', session_id: randomUUID(), cwd,
    });
    console.log(content ? '匹配到同目录进度，预计 ' + Buffer.byteLength(content) + ' 字节。' : '当前目录无可用进度或已选择跳过。');
    return;
  }
  const state = configure(home, action);
  console.log({
    registered: '已注册本版钩子。请在 Codex 设置 → Hooks 核对并信任，或在 CLI 使用 /hooks。注册状态不代表已信任。',
    disabled: '同目录接续钩子未注册。',
    outdated: '钩子与本版脚本不一致，请重新运行 npm run context:enable 并复核。',
  }[state]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Do not echo fragments of a private hooks.json if parsing failed.
    console.error(error instanceof SyntaxError ? 'hooks.json 格式无效，未修改。' : error.message);
    process.exitCode = 1;
  });
}
