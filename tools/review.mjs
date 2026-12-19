// Run from the project with "node tools/review.mjs". Put one or both prompts
// in .test-results/review.json, e.g. {"claude":"…","agy":"…"}. Only prompt
// text varies. The caller never interprets it as a command or CLI option.
import { execFile } from 'node:child_process'
import { constants, mkdtempSync, openSync, fstatSync, readFileSync, closeSync, realpathSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = realpathSync(new URL('../', import.meta.url))
const file = join(root, '.test-results', 'review.json')
const jobs = {
  claude: ['--permission-mode', 'plan', '--permission-prompts', 'none', '--restricted',
    '--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence'],
  agy: ['--mode=plan', '--model=gemini-4-neon-high', '--sandbox', '--disable-slash-commands',
    '--print-timeout=150s'],
}
if (process.argv.length !== 2) throw Error('This command does not take arguments.')
if (realpathSync(file) !== file) throw Error('Use a regular prompt file inside .test-results.')
const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
let requests
try {
  const stat = fstatSync(fd)
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 64000) throw Error('Invalid prompt file.')
  requests = JSON.parse(readFileSync(fd, 'utf8'))
} finally {
  closeSync(fd)
}
if (!requests || typeof requests !== 'object' || !Object.keys(requests).length ||
    Object.entries(requests).some(([name, value]) => !Object.hasOwn(jobs, name) ||
      typeof value !== 'string' || !value.trim() || value.includes('\0')))
  throw Error('Expected a JSON object with a claude or agy question, or both.')

async function review([name, question]) {
  const cwd = mkdtempSync(join(tmpdir(), 'minoky-review-'))
  const prompt = 'Give a read-only design review using only the following text. Do not use tools, read files, run commands, or make changes.\n\n' + question
  const args = [...jobs[name], '-p', prompt]
  // Also enforce read-only project access for the CLI process and descendants
  // on macOS. The CLI can still use its own authentication and log directories.
  const command = process.platform === 'darwin'
    ? ['/usr/bin/sandbox-exec', '-D', 'ROOT=' + root, '-p',
        '(version 1)(allow default)(deny file-write* (subpath (param "ROOT")))', name, ...args]
    : [name, ...args]
  try {
    const { stdout } = await run(command[0], command.slice(1), {
      cwd, env: { ...process.env, PWD: cwd }, timeout: 180000, maxBuffer: 2 ** 20,
    })
    console.log('[' + name + ']\n' + stdout.trim())
  } catch (error) {
    process.exitCode = 1
    console.error('[' + name + '] ' + (error.stderr || error.stdout || error.code || 'Review failed').toString().slice(0, 1500))
  } finally {
    try { rmdirSync(cwd) } catch { /* Leave any CLI artifacts in the temporary directory. */ }
  }
}
await Promise.all(Object.entries(requests).map(review))
