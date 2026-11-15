/**
 * The single implementation of every user-visible and agent-visible operation.
 *
 * The browser panel calls these through this plugin's own HTTP routes and the
 * two model-facing tools call the same methods, so both callers can never
 * disagree about validation, persistence, or refusal reasons.
 */
import { isSkillName, HttpError, OWNED_SOURCE } from './skills.js'
import { validateServer } from './mcp.js'

const DEFAULT_CATALOG_DESCRIPTION_MAX = 500

/** Shared operation surface. */
export class Manager {
  /**
   * @param options - `{skillStore, fleet, store, getSkills, getMcpManager, logger}`.
   */
  constructor(options) {
    Object.assign(this, options)
  }

  /** Resolve a cwd for a skill lookup; a live agent's directory when given. */
  async cwdFor(agent) {
    const workingDirectory = typeof this.getWorkingDirectory === 'function' ? this.getWorkingDirectory() : undefined
    if (workingDirectory === undefined) return undefined
    try {
      if (agent !== undefined) return await workingDirectory.ensure(agent)
      return workingDirectory.defaultDirectory
    } catch {
      return workingDirectory.defaultDirectory
    }
  }

  /**
   * Resolve the viewing scope for a panel read: one agent preset's layer, so the
   * panel lists what a session on that preset actually sees.
   *
   * Which preset matters. A preset supplies skills through the providers in its
   * own composition, so two presets legitimately list different skills: the
   * shipped `cordis` preset adds `customSkillDirs` pointing at the
   * `dsh-agent-preset` package's own creator skills, while `standard` does not
   * and therefore never lists them. Reading the default preset is the right
   * starting point, and the panel exposes the choice so the answer to "why is
   * that skill missing" is visible instead of silent.
   *
   * @param presetId - Preset to read through; omitted reads the default.
   * @returns `{scope, release, preset}`; `release` must be awaited after the read.
   */
  async acquirePanelScope(presetId) {
    const presets = typeof this.getAgentPresets === 'function' ? this.getAgentPresets() : undefined
    if (presets === undefined || typeof presets.acquireScope !== 'function') {
      return { scope: undefined, release: async () => {}, preset: undefined }
    }
    const leaseOf = async id => {
      const lease = await presets.acquireScope(id)
      if (lease === undefined || lease === null) return undefined
      return lease
    }
    let lease
    let applied = presetId
    try {
      lease = await leaseOf(presetId)
    } catch {
      // An unknown or failed preset must not blank the panel: fall back to the
      // default, and only then to the global layer. Report the fallback
      // honestly (`applied` undefined means "the registry's default") so the
      // caller never labels a default-scoped list with the preset it asked for.
      applied = undefined
      try {
        lease = presetId === undefined ? undefined : await leaseOf(undefined)
      } catch {
        lease = undefined
      }
    }
    if (lease === undefined) return { scope: undefined, release: async () => {}, preset: undefined }
    return {
      scope: lease.key,
      release: async () => {
        await lease[Symbol.asyncDispose]?.()
      },
      preset: applied,
    }
  }

  /**
   * The presets a panel read can choose between, plus the current default.
   * @returns `{defaultId, items}` or undefined when no preset service is mounted.
   */
  async listPresets() {
    const presets = typeof this.getAgentPresets === 'function' ? this.getAgentPresets() : undefined
    if (presets === undefined || typeof presets.list !== 'function') return undefined
    try {
      const rows = await presets.list()
      let defaultId
      try {
        const current = typeof presets.resolve === 'function' ? await presets.resolve() : undefined
        defaultId = current?.id
      } catch {
        defaultId = undefined
      }
      const items = (Array.isArray(rows) ? rows : []).map(row => ({
        id: String(row?.id ?? ''),
        ...(typeof row?.name === 'string' ? { name: row.name } : {}),
        ...(row?.isDefault === true || row?.id === defaultId ? { isDefault: true } : {}),
        ...(row?.failure === undefined ? {} : { broken: true }),
      }))
      return { defaultId, items: items.filter(item => item.id !== '') }
    } catch {
      return undefined
    }
  }

  /**
   * Compact skill rows for the panel and the `list` action.
   * @param cwd - workspace selector for project roots.
   * @param scope - viewing scope; an agent for the model-facing read.
   * @param options - `authoritative: true` when `scope` is an agent, so the
   *   policy this read observed is exactly what that agent gets. A panel read
   *   leases a transient scope that is NOT an agent's chain, so its observed
   *   policy cannot speak for any agent and the stored gate is reported
   *   instead.
   */
  async listSkills(cwd, scope, options = {}) {
    const resolvedCwd = arguments.length === 0 ? await this.cwdFor() : cwd
    const skills = this.getSkills()
    if (skills === undefined) {
      throw new HttpError(409, 'unavailable', 'the skills service is not mounted in this profile')
    }
    const summaries = await skills.list(lookupOf(resolvedCwd, scope))
    const state = await this.store.load()
    return summaries.map(summary => {
      const gated = state.skills[summary.name]?.enabled === false
      const observedOpen = summary.invocation.modelInvocable || summary.invocation.userInvocable
      return {
        name: summary.name,
        description: truncate(summary.description, DEFAULT_CATALOG_DESCRIPTION_MAX),
        ...summary.whenToUse === undefined ? {} : { whenToUse: summary.whenToUse },
        source: summary.source,
        provider: summary.provider,
        modelInvocable: !gated && summary.invocation.modelInvocable,
        userInvocable: !gated && summary.invocation.userInvocable,
        ...gated ? { gate: 'disabled' } : {},
        // Only an agent-scoped read can witness a failure to apply the gate;
        // that is the one case worth warning about.
        ...gated && observedOpen && options.authoritative === true ? { gatePending: true } : {},
        // Owned means "this plugin's own file", identified by the provider and
        // source it publishes under rather than by directory name: a hand-edited
        // `name:` in the frontmatter can differ from the directory it sits in.
        owned: summary.provider === 'skill-mcp' && summary.source === OWNED_SOURCE,
        ...summary.path === undefined ? {} : { path: summary.path },
      }
    })
  }

  /** Full body for one skill, from this plugin's store or a hint for external ones. */
  async getSkill(name, cwd, scope) {
    if (!isSkillName(name)) throw new HttpError(400, 'invalid', 'skill name must be kebab-case')
    const owned = await this.skillStore.read(name)
    if (owned !== undefined) {
      const enabled = await this.skillEnabled(name)
      return {
        name: owned.name,
        description: owned.description,
        ...owned.whenToUse === undefined ? {} : { whenToUse: owned.whenToUse },
        body: owned.body,
        owned: true,
        enabled,
        modelInvocable: owned.modelInvocable,
        userInvocable: owned.userInvocable,
        path: owned.path,
      }
    }
    const skills = this.getSkills()
    if (skills === undefined) throw new HttpError(409, 'unavailable', 'the skills service is not mounted in this profile')
    const lookup = lookupOf(cwd, scope)
    const summary = (await skills.list(lookup)).find(skill => skill.name === name)
    if (summary === undefined) throw new HttpError(404, 'unknown', `skill "${name}" is unknown`)
    const definition = await skills.get(name, lookup)
    const out = {
      name,
      description: summary.description,
      source: summary.source,
      provider: summary.provider,
      owned: false,
      enabled: summary.invocation.modelInvocable || summary.invocation.userInvocable,
      modelInvocable: summary.invocation.modelInvocable,
      userInvocable: summary.invocation.userInvocable,
      ...summary.path === undefined ? {} : { path: summary.path },
      hint: summary.path === undefined
        ? 'Use the `skill` tool to load this external skill; its body is owned by another provider.'
        : `Read ${summary.path} for the full body.`,
    }
    if (definition?.content !== undefined) out.body = truncate(definition.content, 20000)
    return out
  }

  /** Create or replace an owned skill. */
  async writeSkill(input) {
    if (input?.name === undefined || !isSkillName(input.name)) {
      throw new HttpError(400, 'invalid', 'skill name must be kebab-case (lowercase letters, digits, single dashes)')
    }
    if (typeof input.description !== 'string' || input.description.trim() === '') {
      throw new HttpError(400, 'invalid', 'description is required')
    }
    if (input.body !== undefined && typeof input.body !== 'string') {
      throw new HttpError(400, 'invalid', 'body must be text')
    }
    const existing = await this.skillStore.read(input.name)
    const saved = await this.skillStore.write({
      name: input.name,
      description: input.description,
      whenToUse: typeof input.whenToUse === 'string' ? input.whenToUse : undefined,
      modelInvocable: input.modelInvocable !== false,
      userInvocable: input.userInvocable !== false,
      body: input.body ?? '',
    })
    return { ok: true, action: existing === undefined ? 'created' : 'updated', skill: summarizeOwned(saved) }
  }

  /** Delete an owned skill directory. */
  async deleteSkill(name) {
    if (!isSkillName(name)) throw new HttpError(400, 'invalid', 'skill name must be kebab-case')
    const existing = await this.skillStore.read(name)
    if (existing === undefined) {
      throw new HttpError(409, 'external', 'only skills managed by this plugin can be deleted; external skills stay on disk')
    }
    await this.skillStore.delete(name)
    return { ok: true, action: 'deleted', name }
  }

  /** Enable or disable a skill name on both surfaces. */
  async setSkillEnabled(name, enabled) {
    if (!isSkillName(name)) throw new HttpError(400, 'invalid', 'skill name must be kebab-case')
    if (typeof enabled !== 'boolean') throw new HttpError(400, 'invalid', 'enabled must be a boolean')
    await this.skillStore.setEnabled(name, enabled)
    return { ok: true, name, enabled }
  }

  /** Whether a name currently has any invocation surface. */
  async skillEnabled(name) {
    const state = await this.store.load()
    return state.skills[name]?.enabled !== false
  }

  /** Merged MCP rows. */
  listServers() {
    return this.fleet.list()
  }

  /** Add or update one stored server. */
  async saveServer(input) {
    if (input === null || typeof input !== 'object' || typeof input.name !== 'string') {
      throw new HttpError(400, 'invalid', 'name is required')
    }
    const name = input.name
    validateServer(name, input)
    const state = await this.store.load()
    const replacing = Object.hasOwn(state.servers, name)
    const external = this.fleet.externalNames().get(name)
    if (external !== undefined) {
      throw new HttpError(409, 'external', `server "${name}" is owned by the profile; disable that row to let this panel manage it`)
    }
    const record = {
      transport: input.transport,
      enabled: input.enabled !== false,
      notes: typeof input.notes === 'string' ? input.notes : '',
      ...input.transport === 'stdio' ? {
        command: input.command,
        args: stringArray(input.args),
        env: stringRecord(input.env),
        ...typeof input.cwd === 'string' && input.cwd !== '' ? { cwd: input.cwd } : {},
      } : {
        url: input.url,
        headers: stringRecord(input.headers),
      },
      ...positive(input.startupTimeoutMs) ? { startupTimeoutMs: input.startupTimeoutMs } : {},
      ...positive(input.toolCallTimeoutMs) ? { toolCallTimeoutMs: input.toolCallTimeoutMs } : {},
    }
    await this.fleet.apply(name, record, replacing)
    await this.store.update(next => {
      next.servers[name] = record
      return next
    })
    return { ok: true, action: replacing ? 'updated' : 'added', server: { name, ...record } }
  }

  /** Remove one stored server. */
  async removeServer(name) {
    const state = await this.store.load()
    if (!Object.hasOwn(state.servers, name)) {
      throw new HttpError(409, 'external', `server "${name}" is not managed by this plugin`)
    }
    this.fleet.release(name)
    await this.store.update(next => {
      delete next.servers[name]
      return next
    })
    return { ok: true, action: 'removed', name }
  }

  /** Enable or disable one stored server. */
  async setServerEnabled(name, enabled) {
    const state = await this.store.load()
    const entry = state.servers[name]
    if (entry === undefined) {
      throw new HttpError(409, 'external', `server "${name}" is not managed by this plugin`)
    }
    const record = { ...entry, enabled }
    if (enabled) await this.fleet.apply(name, record, this.fleet.registrations.has(name))
    else this.fleet.release(name)
    await this.store.update(next => {
      next.servers[name] = record
      return next
    })
    return { ok: true, name, enabled }
  }

  /** Probe one server through the manager. */
  async probeServer(name) {
    const manager = this.getMcpManager()
    if (manager === undefined) throw new HttpError(409, 'unavailable', 'the MCP manager service is not mounted')
    try {
      return await manager.probe(name, { maxToolNames: 50, maxPages: 4 })
    } catch (error) {
      throw new HttpError(409, 'probe-failed', String(error?.message ?? error))
    }
  }

  /** Restart one server through the manager. */
  async restartServer(name) {
    const manager = this.getMcpManager()
    if (manager === undefined) throw new HttpError(409, 'unavailable', 'the MCP manager service is not mounted')
    try {
      await manager.restart(name)
      return { ok: true, name, action: 'restarted' }
    } catch (error) {
      throw new HttpError(409, 'restart-failed', String(error?.message ?? error))
    }
  }
}

/** Registry lookup options: cwd selects project roots, scope selects layers. */
function lookupOf(cwd, scope) {
  return {
    ...cwd === undefined ? {} : { cwd },
    ...scope === undefined ? {} : { scope },
  }
}

function summarizeOwned(skill) {
  return {
    name: skill.name,
    description: skill.description,
    ...skill.whenToUse === undefined ? {} : { whenToUse: skill.whenToUse },
    modelInvocable: skill.modelInvocable,
    userInvocable: skill.userInvocable,
    path: skill.path,
  }
}

function truncate(text, max) {
  const normalized = String(text).replaceAll(/\s+/g, ' ').trim()
  return normalized.length <= max ? normalized : `${normalized.slice(0, max - 3)}...`
}

function stringArray(value) {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
}

function stringRecord(value) {
  const out = {}
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') out[key] = item
  }
  return out
}

function positive(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}
