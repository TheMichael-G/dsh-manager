/**
 * Persistent state for the skill & MCP manager.
 *
 * One JSON document under `<DSH_HOME>/skill-mcp-manager/state.json` is the only
 * durable input. Reads tolerate unknown fields so a newer writer cannot lose
 * data through an older reader; writes are serialized and atomic
 * (write-temp + rename) so a crash never leaves a half-written document.
 */
import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export const STATE_SCHEMA = 2

/** Absolute paths and the in-process write chain for one state directory. */
export class Store {
  /** @param dir - absolute state directory. */
  constructor(dir) {
    this.dir = dir
    this.file = join(dir, 'state.json')
    this.legacyRegistry = join(dir, 'registry.json')
    this.skillsDir = join(dir, 'skills')
    this.tail = Promise.resolve()
    this.cache = undefined
  }

  /** Read the document, importing legacy state once when it is absent. */
  async load() {
    if (this.cache !== undefined) return this.cache
    let text
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
      const imported = await this.importLegacy()
      this.cache = imported
      await this.save(imported)
      return imported
    }
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      await this.quarantine('state.json')
      const fresh = emptyState()
      this.cache = fresh
      return fresh
    }
    this.cache = normalize(parsed)
    return this.cache
  }

  /** Serialize one mutation against the current document. */
  async update(mutate) {
    const run = this.tail.then(async () => {
      const current = await this.load()
      const next = await mutate(clone(current))
      const normalized = normalize(next)
      this.cache = normalized
      await this.save(normalized)
      return normalized
    })
    this.tail = run.catch(() => undefined)
    return run
  }

  /** Write the document atomically. */
  async save(state) {
    await mkdir(this.dir, { recursive: true })
    const temp = `${this.file}.tmp-${process.pid}-${Date.now()}`
    await writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
    await rename(temp, this.file)
  }

  /** Move an unreadable file aside instead of destroying what a user may need. */
  async quarantine(name) {
    const source = join(this.dir, name)
    const target = join(this.dir, `${name}.corrupt-${Date.now()}`)
    try {
      await rename(source, target)
    } catch {
      // Nothing to preserve.
    }
  }

  /** One-time import of the previous plugin's registry; the source file stays untouched. */
  async importLegacy() {
    const state = emptyState()
    let text
    try {
      text = await readFile(this.legacyRegistry, 'utf8')
    } catch {
      return state
    }
    let legacy
    try {
      legacy = JSON.parse(text)
    } catch {
      return state
    }
    const entries = Array.isArray(legacy?.entries) ? legacy.entries : []
    for (const entry of entries) {
      if (typeof entry?.name !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(entry.name)) continue
      const raw = entry.rawConfig !== undefined && typeof entry.rawConfig === 'object'
        ? entry.rawConfig
        : entry
      const server = fromLegacyEntry(raw, entry)
      if (server === undefined) continue
      state.servers[entry.name] = server
    }
    state.imported = { legacyRegistry: this.legacyRegistry, at: new Date().toISOString() }
    return state
  }

  /** Remove the state directory's own files (used by tests). */
  async reset() {
    this.cache = undefined
    this.tail = Promise.resolve()
    await rm(this.file, { force: true })
  }
}

/** An empty document. */
export function emptyState() {
  return { schema: STATE_SCHEMA, skills: {}, servers: {}, imported: undefined }
}

/** Deep-clone plain JSON state. */
function clone(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value))
}

/** Coerce unknown input into the current shape without dropping unknown keys. */
function normalize(input) {
  const state = input !== null && typeof input === 'object' ? input : {}
  if (!('skills' in state) || state.skills === null || typeof state.skills !== 'object') state.skills = {}
  if (!('servers' in state) || state.servers === null || typeof state.servers !== 'object') state.servers = {}
  if (typeof state.schema !== 'number') state.schema = STATE_SCHEMA
  for (const [name, override] of Object.entries(state.skills)) {
    if (typeof name !== 'string' || override === null || typeof override !== 'object') {
      delete state.skills[name]
      continue
    }
    if (typeof override.enabled !== 'boolean') override.enabled = true
  }
  for (const [name, server] of Object.entries(state.servers)) {
    if (server === null || typeof server !== 'object') {
      delete state.servers[name]
      continue
    }
    if (typeof server.enabled !== 'boolean') server.enabled = true
  }
  return state
}

/** Project one legacy registry entry onto the current server record. */
function fromLegacyEntry(raw, entry) {
  const transport = raw.transport === 'streamable-http' ? 'streamable-http' : 'stdio'
  if (transport === 'stdio') {
    if (typeof raw.command !== 'string' || raw.command === '') return undefined
    return {
      transport,
      command: raw.command,
      args: Array.isArray(raw.args) ? raw.args.filter(value => typeof value === 'string') : [],
      env: stringRecord(raw.env),
      cwd: typeof raw.cwd === 'string' && raw.cwd !== '' ? raw.cwd : null,
      enabled: entry.enabled !== false,
      notes: typeof entry.notes === 'string' ? entry.notes : '',
      startupTimeoutMs: numberOrUndefined(raw.startupTimeoutMs),
      toolCallTimeoutMs: numberOrUndefined(raw.toolCallTimeoutMs),
    }
  }
  if (typeof raw.url !== 'string' || raw.url === '') return undefined
  return {
    transport,
    url: raw.url,
    headers: stringRecord(raw.headers),
    enabled: entry.enabled !== false,
    notes: typeof entry.notes === 'string' ? entry.notes : '',
    startupTimeoutMs: numberOrUndefined(raw.startupTimeoutMs),
    toolCallTimeoutMs: numberOrUndefined(raw.toolCallTimeoutMs),
  }
}

function stringRecord(value) {
  const out = {}
  if (value === null || typeof value !== 'object') return out
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') out[key] = item
  }
  return out
}

function numberOrUndefined(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

/** Resolve the state directory from the harness home. */
export function stateDirectory(dshHome) {
  return join(dshHome, 'skill-mcp-manager')
}

/** Ensure the parent of a file exists. */
export async function ensureParent(file) {
  await mkdir(dirname(file), { recursive: true })
}
