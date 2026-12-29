import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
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

function hookCommand(node, path) {
  const executable = commandArg(node);
  const script = commandArg(path);
  const flag = ' --disable-warning=ExperimentalWarning ';
  // A bare quoted executable works in cmd but PowerShell treats it as a string.
  if (process.platform === 'win32' && executable.startsWith('"')) {
    const ps = commandArg(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'));
    const literal = value => "'" + value.replaceAll("'", "''") + "'";
    return ps + ' -NoLogo -NoProfile -NonInteractive -Command "& ' + literal(node) + flag + literal(path) + ' ' + marker + '"';
  }
  return executable + flag + script + ' ' + marker;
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

function installScript(dir, path, body) {
  if (!existsSync(dir)) mkdirSync(dir, { mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw new Error('安装目录不能是链接');
  if (!existsSync(path)) writeFileSync(path, body, { flag: 'wx', mode: 0o600 });
  if (!lstatSync(path).isFile() || !readFileSync(path).equals(body)) throw new Error('钩子脚本校验失败');
}

export function configure(home, action, node = process.execPath) {
  if (!['enable', 'disable', 'status'].includes(action)) throw new Error('未知操作');
  if (!isAbsolute(home)) throw new Error('CODEX_HOME 必须是绝对路径');
  const file = join(home, 'hooks.json');
  const { raw, data } = readConfig(file);
  const groups = data.hooks.SessionStart ?? [];
  const registered = groups.flatMap(g => g.hooks.filter(isOurs));
  const dir = join(home, 'codex-free-api');
  const body = readFileSync(runtime);
  const path = join(dir, 'project-context-' + sha(body) + '.mjs');
  let command = hookCommand(node, path);
  // cmd, PowerShell and npm can spell the exact same executable node.EXE or
  // node.exe. Keep the reviewed command byte-for-byte on a case-only change.
  if (process.platform === 'win32' && registered.length === 1 &&
      registered[0].command.toLowerCase() === command.toLowerCase()) {
    command = registered[0].command;
  }
  const handler = { type: 'command', command, timeout: 5, statusMessage: 'Codex-free-api · 读取同目录工作进度' };
  if (action === 'status') {
    const enabled = registered.length === 1 && registered[0].command === command &&
      groups.some(g => g.matcher === '^startup$' && g.hooks.includes(registered[0])) &&
      existsSync(path) && lstatSync(path).isFile() && readFileSync(path).equals(body);
    return enabled ? 'registered' : (registered.length ? 'outdated' : 'disabled');
  }
  if (action === 'disable' && !registered.length) return 'disabled';
  if (action === 'enable') {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    installScript(dir, path, body);
  }
  const next = groups.flatMap(group => {
    const hooks = group.hooks.filter(h => !isOurs(h));
    if (hooks.length === group.hooks.length) return [group];
    return hooks.length ? [{ ...group, hooks }] : [];
  });
  if (action === 'enable') next.push({ matcher: '^startup$', hooks: [handler] });
  if (JSON.stringify(next) !== JSON.stringify(groups)) {
    if (next.length) data.hooks.SessionStart = next;
    else delete data.hooks.SessionStart;
    saveConfig(file, raw, data);
  }
  return action === 'enable' ? 'registered' : 'disabled';
}

async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (process.versions.bun || major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4)) {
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
