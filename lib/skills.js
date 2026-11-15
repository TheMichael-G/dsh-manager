/**
 * Owned skill files and the provider that publishes them.
 *
 * Owned skills are ordinary `SKILL.md` bundles under `<state>/skills/<name>/`
 * so the agent can read them with the normal file tools and `skill`; the panel
 * is only a convenience editor. A name explicitly disabled by the user is
 * published as a low-rank candidate whose invocation policy is closed on both
 * surfaces, which is how the registry hides a skill owned by any provider
 * without touching its files.
 */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseSkillFile, renderSkillFile } from './frontmatter.js'

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const OWNED_RANK = 350
const SHADOW_RANK = 1
const DISABLED_DESCRIPTION = 'Disabled in the Skill & MCP manager.'
export const OWNED_SOURCE = 'custom'

/**
 * Registered provider name.
 *
 * The registry rejects any candidate whose `provider` differs from the name of
 * the provider that returned it, and it validates the returned array *outside*
 * the try/catch that guards `list()` — so a mis-stamped candidate is not a
 * skipped provider, it is a failed `skills.list()` for every session. This
 * provider therefore stamps its own constant and nothing else.
 */
const OWNED_PROVIDER = 'skill-mcp'
const SHADOW_PROVIDER = 'skill-mcp-shadow'

/** Validate a skill name. */
export function isSkillName(name) {
  return typeof name === 'string' && SKILL_NAME.test(name)
}

/** One owned skill loaded from disk. */
async function readOwned(skillsDir, name) {
  const file = join(skillsDir, name, 'SKILL.md')
  let text
  try {
    text = await readFile(file, 'utf8')
  } catch {
    return undefined
  }
  const parsed = parseSkillFile(text)
  if (parsed === undefined) return undefined
  return {
    name: typeof parsed.fields.name === 'string' && parsed.fields.name !== '' ? parsed.fields.name : name,
    description: typeof parsed.fields.description === 'string' ? parsed.fields.description : '',
    whenToUse: typeof parsed.fields.whenToUse === 'string' ? parsed.fields.whenToUse : undefined,
    modelInvocable: parsed.fields['disable-model-invocation'] !== true,
    userInvocable: parsed.fields['user-invocable'] !== false,
    body: parsed.body,
    path: file,
    directory: join(skillsDir, name),
  }
}

/** List owned skill directories, sorted by name. */
async function ownedNames(skillsDir) {
  let entries
  try {
    entries = await readdir(skillsDir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries
    .filter(entry => entry.isDirectory() && isSkillName(entry.name))
    .map(entry => entry.name)
    .sort()
}

/**
 * Owned-skill file operations plus the provider they publish through.
 */
export class SkillStore {
  /** @param options - `{skillsDir, store, logger, onChange}`. */
  constructor({ skillsDir, store, logger, onChange }) {
    this.skillsDir = skillsDir
    this.store = store
    this.logger = logger
    this.onChange = onChange
    /** Every live provider control, so one mutation invalidates them all. */
    this.controls = new Set()
  }

  /** Attach the provider control so mutations invalidate the registry. */
  attach(control) {
    this.controls.add(control)
  }

  /** Register this provider on the skill registry. */
  provider() {
    const store = this
    return {
      name: OWNED_PROVIDER,
      /** Publish owned skills and disabled shadows. */
      async list(options) {
        const state = await store.store.load()
        const candidates = []
        for (const name of await ownedNames(store.skillsDir)) {
          options.signal?.throwIfAborted()
          const skill = await readOwned(store.skillsDir, name)
          if (skill === undefined || skill.description === '') {
            store.logger?.warn(`skill-mcp: ignoring malformed owned skill "${name}"`)
            continue
          }
          candidates.push({
            name: skill.name,
            description: skill.description,
            ...skill.whenToUse === undefined ? {} : { whenToUse: skill.whenToUse },
            invocation: { modelInvocable: skill.modelInvocable, userInvocable: skill.userInvocable },
            source: OWNED_SOURCE,
            provider: OWNED_PROVIDER,
            rank: OWNED_RANK,
            locator: { kind: 'owned', name, directory: skill.directory },
          })
        }
        candidates.push(...await store.shadowCandidates(state, options, OWNED_PROVIDER))
        return candidates
      },
      /** Load one owned body, or a closed definition for a shadow. */
      async get(candidate) {
        const locator = candidate.locator
        if (locator?.kind === 'shadow') {
          return {
            name: locator.name,
            description: DISABLED_DESCRIPTION,
            invocation: { modelInvocable: false, userInvocable: false },
            source: 'runtime',
            provider: OWNED_PROVIDER,
            content: '',
          }
        }
        const skill = await readOwned(store.skillsDir, locator?.name)
        if (skill === undefined) return undefined
        return {
          name: skill.name,
          description: skill.description,
          ...skill.whenToUse === undefined ? {} : { whenToUse: skill.whenToUse },
          invocation: { modelInvocable: skill.modelInvocable, userInvocable: skill.userInvocable },
          source: OWNED_SOURCE,
          provider: OWNED_PROVIDER,
          resourceBase: { kind: 'directory', path: skill.directory },
          path: skill.path,
          content: skill.body,
        }
      },
    }
  }

  /**
   * The same disable shadows as a standalone provider.
   *
   * It is registered into each agent's own scope in addition to the global
   * registration above: the registry lets the nearest layer take a duplicate
   * name outright, so a skill supplied by a session preset's composition is
   * only hidden from a layer at or inside that agent's scope.
   */
  shadowProvider() {
    const store = this
    return {
      name: SHADOW_PROVIDER,
      async list(options) {
        return store.shadowCandidates(await store.store.load(), options, SHADOW_PROVIDER)
      },
      async get(candidate) {
        return {
          name: candidate.name,
          description: DISABLED_DESCRIPTION,
          invocation: { modelInvocable: false, userInvocable: false },
          source: 'runtime',
          provider: SHADOW_PROVIDER,
          content: '',
        }
      },
    }
  }

  /**
   * Closed, lowest-rank candidates for every name the user disabled.
   *
   * `provider` must be the name of the provider this list answers for: the
   * registry rejects any candidate whose `provider` differs from the provider
   * that returned it, so the shared generator is told which name to stamp. It
   * fails fast rather than stamping a candidate the registry would refuse —
   * a throwing provider is skipped with a warning, while an invalid candidate
   * fails `skills.list()` for every session.
   * @param state - the loaded state document.
   * @param options - lookup options; its signal aborts discovery.
   * @param provider - the registered name of the calling provider.
   * @returns closed candidates, every one stamped with `provider`.
   */
  async shadowCandidates(state, options, provider) {
    if (typeof provider !== 'string' || provider === '') {
      throw new Error('skill-mcp: shadowCandidates() requires the calling provider\'s own registered name')
    }
    const out = []
    for (const [name, override] of Object.entries(state.skills)) {
      if (override?.enabled !== false) continue
      if (!isSkillName(name)) continue
      options?.signal?.throwIfAborted()
      out.push({
        name,
        description: DISABLED_DESCRIPTION,
        invocation: { modelInvocable: false, userInvocable: false },
        source: 'runtime',
        provider,
        rank: SHADOW_RANK,
        locator: { kind: 'shadow', name },
      })
    }
    return out
  }

  /** Read one owned skill for the panel. */
  async read(name) {
    if (!isSkillName(name)) return undefined
    return readOwned(this.skillsDir, name)
  }

  /** Create or replace one owned skill file. */
  async write(input) {
    if (!isSkillName(input.name)) throw new HttpError(400, 'invalid', 'skill name must be kebab-case')
    if (typeof input.description !== 'string' || input.description.trim() === '') {
      throw new HttpError(400, 'invalid', 'description is required')
    }
    const dir = join(this.skillsDir, input.name)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'SKILL.md'), renderSkillFile({
      name: input.name,
      description: input.description,
      whenToUse: input.whenToUse,
      modelInvocable: input.modelInvocable !== false,
      userInvocable: input.userInvocable !== false,
      body: typeof input.body === 'string' ? input.body : '',
    }), 'utf8')
    await this.store.update(state => {
      delete state.skills[input.name]
      return state
    })
    this.invalidate()
    return this.read(input.name)
  }

  /** Delete one owned skill directory. */
  async delete(name) {
    if (!isSkillName(name)) throw new HttpError(400, 'invalid', 'skill name must be kebab-case')
    const dir = join(this.skillsDir, name)
    await rm(dir, { recursive: true, force: true })
    await this.store.update(state => {
      delete state.skills[name]
      return state
    })
    this.invalidate()
  }

  /** Enable or disable a name on both surfaces without touching external files. */
  async setEnabled(name, enabled) {
    if (!isSkillName(name)) throw new HttpError(400, 'invalid', 'skill name must be kebab-case')
    await this.store.update(state => {
      if (enabled) delete state.skills[name]
      else state.skills[name] = { ...state.skills[name], enabled: false }
      return state
    })
    this.invalidate()
  }

  /** Ask every live registration to rediscover. */
  invalidate() {
    for (const control of this.controls) {
      try {
        control.invalidate()
      } catch {
        // A disposed registration is removed on its own teardown.
      }
    }
    try {
      this.onChange?.()
    } catch {
      // Observers must never break a mutation.
    }
  }
}

/** A failure carrying an HTTP-relevant code. */
export class HttpError extends Error {
  /**
   * @param status - HTTP status to answer with.
   * @param code - stable machine code.
   * @param message - human-readable reason.
   */
  constructor(status, code, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
  }
}
