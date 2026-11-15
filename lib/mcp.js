/**
 * MCP fleet reconciliation over `ctx.mcpManager`.
 *
 * Stored servers are the manager's own; profile rows and other plugins'
 * registrations are read-only here. Every operation is delegated to the
 * manager so connection policy, credential templates, and tool registration
 * keep the behavior the platform already documents.
 */
import { HttpError } from './skills.js'

const SERVER_NAME = /^[A-Za-z0-9_-]{1,32}$/

/** Validate one stored server entry against the manager's accepted shape. */
export function validateServer(name, entry) {
  if (!SERVER_NAME.test(name)) {
    throw new HttpError(400, 'invalid-name', 'server name must match [A-Za-z0-9_-]{1,32}')
  }
  if (entry === null || typeof entry !== 'object') {
    throw new HttpError(400, 'invalid', 'server entry is required')
  }
  const transport = entry.transport
  if (transport !== 'stdio' && transport !== 'streamable-http') {
    throw new HttpError(400, 'invalid-transport', 'transport must be "stdio" or "streamable-http"')
  }
  if (transport === 'stdio') {
    if (typeof entry.command !== 'string' || entry.command === '') {
      throw new HttpError(400, 'invalid', 'stdio requires a command')
    }
    if (entry.url !== undefined && entry.url !== null && entry.url !== '') {
      throw new HttpError(400, 'invalid', 'stdio must not set url')
    }
  } else {
    if (typeof entry.url !== 'string' || entry.url === '') {
      throw new HttpError(400, 'invalid', 'streamable-http requires a url')
    }
    if (entry.command !== undefined && entry.command !== null && entry.command !== '') {
      throw new HttpError(400, 'invalid', 'streamable-http must not set command')
    }
  }
  for (const field of ['startupTimeoutMs', 'toolCallTimeoutMs']) {
    const value = entry[field]
    if (value !== undefined && (!Number.isInteger(value) || value <= 0)) {
      throw new HttpError(400, 'invalid', `${field} must be a positive integer`)
    }
  }
  return entry
}

/** Project a stored record onto the manager's registration entry. */
function toRegistration(entry) {
  const base = {
    transport: entry.transport,
    ...entry.startupTimeoutMs === undefined ? {} : { startupTimeoutMs: entry.startupTimeoutMs },
    ...entry.toolCallTimeoutMs === undefined ? {} : { toolCallTimeoutMs: entry.toolCallTimeoutMs },
  }
  if (entry.transport === 'stdio') {
    return {
      ...base,
      command: entry.command,
      ...Array.isArray(entry.args) && entry.args.length > 0 ? { args: [...entry.args] } : {},
      ...isRecord(entry.env) && Object.keys(entry.env).length > 0 ? { env: { ...entry.env } } : {},
      ...typeof entry.cwd === 'string' && entry.cwd !== '' ? { cwd: entry.cwd } : {},
    }
  }
  return {
    ...base,
    url: entry.url,
    ...isRecord(entry.headers) && Object.keys(entry.headers).length > 0 ? { headers: { ...entry.headers } } : {},
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Reconcile stored entries with the live manager. */
export class McpFleet {
  /** @param options - `{getStore, getManager, logger}`. */
  constructor({ getStore, getManager, logger }) {
    this.getStore = getStore
    this.getManager = getManager
    this.logger = logger
    /** name -> disposer for this plugin's active registrations. */
    this.registrations = new Map()
    /** name -> last error text for a failed add/update. */
    this.errors = new Map()
  }

  /** The manager, or undefined when the profile does not mount it. */
  manager() {
    return this.getManager()
  }

  /** Whether a stored name collides with a configured or foreign registration. */
  externalNames() {
    const manager = this.manager()
    if (manager === undefined) return new Map()
    const stored = new Set(Object.keys(this.getStore().servers))
    const out = new Map()
    for (const view of manager.list()) {
      if (!stored.has(view.name)) continue
      if (this.registrations.has(view.name)) continue
      if (view.configured) out.set(view.name, 'profile')
    }
    return out
  }

  /** Register every enabled stored server that does not collide. */
  async reconcile() {
    const manager = this.manager()
    if (manager === undefined) return
    const state = this.getStore()
    const external = this.externalNames()
    for (const name of [...this.registrations.keys()]) {
      if (!(name in state.servers) || state.servers[name]?.enabled === false) this.release(name)
    }
    for (const [name, entry] of Object.entries(state.servers)) {
      if (entry?.enabled === false) continue
      if (external.has(name)) continue
      if (this.registrations.has(name)) continue
      try {
        validateServer(name, entry)
        const dispose = manager.register(name, toRegistration(entry))
        this.registrations.set(name, dispose)
        this.errors.delete(name)
      } catch (error) {
        this.errors.set(name, String(error?.message ?? error))
        this.logger?.warn(`skill-mcp: could not register MCP server "${name}": ${String(error?.message ?? error)}`)
      }
    }
  }

  /** Release one registration without removing stored intent. */
  release(name) {
    const dispose = this.registrations.get(name)
    if (dispose === undefined) return
    this.registrations.delete(name)
    try {
      dispose()
    } catch (error) {
      this.logger?.warn(`skill-mcp: removing MCP server "${name}" failed: ${String(error?.message ?? error)}`)
    }
  }

  /** Release every registration owned by this plugin. */
  dispose() {
    for (const name of [...this.registrations.keys()]) this.release(name)
  }

  /** Wait until one name leaves the manager's list, bounded. */
  async waitReleased(name, timeoutMs = 5000) {
    const manager = this.manager()
    if (manager === undefined) return true
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      if (!manager.list().some(view => view.name === name)) return true
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    return !manager.list().some(view => view.name === name)
  }

  /**
   * Add or replace one stored server and bring the live fleet in line.
   * @param name - server key.
   * @param entry - validated entry.
   * @param replacing - whether a previous registration exists.
   */
  async apply(name, entry, replacing) {
    const manager = this.manager()
    if (manager === undefined) throw new HttpError(409, 'unavailable', 'the MCP manager service is not mounted')
    if (replacing) this.release(name)
    if (entry.enabled !== false) {
      if (!replacing) {
        const taken = manager.list().some(view => view.name === name)
        if (taken) throw new HttpError(409, 'name-taken', `server "${name}" is already provided by the profile or another plugin`)
      }
      if (replacing) {
        const free = await this.waitReleased(name)
        if (!free) throw new HttpError(409, 'closing', `server "${name}" is still closing; retry shortly`)
      }
      try {
        const dispose = manager.register(name, toRegistration(entry))
        this.registrations.set(name, dispose)
        this.errors.delete(name)
      } catch (error) {
        const message = String(error?.message ?? error)
        this.errors.set(name, message)
        throw new HttpError(409, 'register-failed', message)
      }
    }
  }

  /** Merged view: live manager rows plus stored rows the manager does not know. */
  list() {
    const manager = this.manager()
    const state = this.getStore()
    const rows = []
    const seen = new Set()
    for (const view of manager === undefined ? [] : manager.list()) {
      const stored = state.servers[view.name]
      let origin = 'plugin'
      if (this.registrations.has(view.name)) origin = 'manager'
      else if (view.configured) origin = 'profile'
      rows.push({
        name: view.name,
        origin,
        status: view.status,
        configured: view.configured,
        enabled: stored?.enabled !== false,
        notes: typeof stored?.notes === 'string' ? stored.notes : '',
        ...stored === undefined ? {} : { entry: publicEntry(stored) },
        ...this.errors.has(view.name) ? { lastError: this.errors.get(view.name) } : {},
      })
      seen.add(view.name)
    }
    for (const [name, entry] of Object.entries(state.servers)) {
      if (seen.has(name)) continue
      rows.push({
        name,
        origin: 'store',
        status: { state: entry?.enabled === false ? 'disabled' : 'closed', ...entry?.enabled === false ? {} : { result: { closeConfirmed: true } } },
        configured: false,
        enabled: entry?.enabled !== false,
        notes: typeof entry?.notes === 'string' ? entry.notes : '',
        entry: publicEntry(entry),
        ...this.errors.has(name) ? { lastError: this.errors.get(name) } : {},
      })
    }
    return rows.sort((left, right) => left.name.localeCompare(right.name))
  }
}

/** Strip manager-owned bookkeeping from a stored entry for display. */
function publicEntry(entry) {
  const out = { transport: entry.transport }
  for (const field of ['command', 'url', 'cwd', 'notes']) {
    if (typeof entry[field] === 'string' && entry[field] !== '') out[field] = entry[field]
  }
  for (const field of ['args', 'env', 'headers']) {
    if (entry[field] !== undefined && entry[field] !== null) out[field] = entry[field]
  }
  if (typeof entry.startupTimeoutMs === 'number') out.startupTimeoutMs = entry.startupTimeoutMs
  if (typeof entry.toolCallTimeoutMs === 'number') out.toolCallTimeoutMs = entry.toolCallTimeoutMs
  if (typeof entry.enabled === 'boolean') out.enabled = entry.enabled
  return out
}
