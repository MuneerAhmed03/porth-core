import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const source = new URL('../skills/porth/', import.meta.url)
const usage = `Usage: porth skill install [--global] [--agent claude|codex] [--force]
       porth skill print

Install in the current project, or in your home directory with --global.
Detect Claude Code and Codex automatically. If neither is detected, install both.
Use --force to replace changed copies of bundled files.`

function destinations(agent, global) {
  const home = homedir()
  const base = global ? home : process.cwd()
  const targets = {
    claude: { dir: '.claude', markers: ['.claude', 'CLAUDE.md'] },
    codex: { dir: '.agents', markers: ['.agents', '.codex', 'AGENTS.md'] }
  }
  if (agent !== undefined && !Object.hasOwn(targets, agent)) {
    throw new Error('Expected --agent claude or --agent codex')
  }
  const all = Object.values(targets)
  const detected = all.filter(({ markers }) =>
    markers.some(marker => existsSync(join(base, marker)) || existsSync(join(home, marker))))
  const selected = agent ? [targets[agent]] : detected.length ? detected : all
  return selected.map(({ dir }) => join(base, dir, 'skills', 'porth'))
}

// Check every component before writing, including existing agent directory links.
function checkPath(path, directory) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (stat && !(directory ? stat.isDirectory() : stat.isFile())) {
    throw new Error('Refusing to replace or follow ' + path)
  }
  return Boolean(stat)
}

function install(targets, force) {
  const files = ['SKILL.md', 'LICENSE', ...readdirSync(new URL('references/', source))
    .filter(name => name.endsWith('.md')).map(name => 'references/' + name)]
  const changes = []
  for (const target of targets) {
    for (const part of ['../..', '..', '.', 'references']) checkPath(join(target, part), true)
    for (const file of files) {
      const path = join(target, file)
      const content = readFileSync(new URL(file === 'LICENSE' ? '../../LICENSE' : file, source))
      if (checkPath(path, false)) {
        if (readFileSync(path).equals(content)) continue
        if (!force) throw new Error(path + ' differs. Back up edits and rerun with --force to replace it.')
      }
      changes.push({ path, content })
    }
  }
  for (const target of targets) mkdirSync(join(target, 'references'), { recursive: true })
  for (const { path, content } of changes) {
    const temp = path + '.' + randomUUID()
    writeFileSync(temp, content, { flag: 'wx' })
    renameSync(temp, path)
  }
  for (const target of targets) console.log('Installed:', join(target, 'SKILL.md'))
}

export function runSkill(args) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      global: { type: 'boolean' },
      agent: { type: 'string' },
      force: { type: 'boolean' }
    }
  })
  if (!args.length || values.help) return console.log(usage)
  if (args.length === 1 && args[0] === 'print') {
    return process.stdout.write(readFileSync(new URL('SKILL.md', source)))
  }
  if (positionals.length !== 1 || positionals[0] !== 'install') throw new Error(usage)
  install(destinations(values.agent, values.global), values.force)
}
