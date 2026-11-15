/**
 * Host half of the skill & MCP manager.
 *
 * Owns one state document, one skill provider, one MCP reconciler, two agent
 * tools, and the same-origin JSON routes the browser panel talks to. Every
 * capability is optional: a profile without `skills`, `mcpManager`, `tools`,
 * or `webServer` still loads, and each surface reports the missing service
 * instead of throwing.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Store, stateDirectory } from './lib/store.js'
import { SkillStore } from './lib/skills.js'
import { McpFleet } from './lib/mcp.js'
import { Manager } from './lib/manager.js'
import { createTools } from './lib/tools.js'
import { registerRoutes } from './lib/http.js'

export const name = 'skill-mcp-manager'

/** Resolve the harness home without assuming an environment variable. */
function resolveHome(ctx) {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv !== '') return fromEnv
  let configured
  try {
    configured = ctx.get('homePaths')?.dshHome
  } catch {
    configured = undefined
  }
  if (typeof configured === 'string' && configured !== '') return configured
  return join(homedir(), '.dsh')
}

/**
 * Mount the manager.
 * @param ctx - Host context.
 */
export function apply(ctx) {
  const dir = stateDirectory(resolveHome(ctx))
  const store = new Store(dir)
  const skillStore = new SkillStore({
    skillsDir: store.skillsDir,
    store,
    logger: ctx.logger,
    onChange: () => {},
  })
  const fleet = new McpFleet({
    getStore: () => store.cache ?? { servers: {} },
    getManager: () => ctx.get('mcpManager'),
    logger: ctx.logger,
  })
  const manager = new Manager({
    store,
    skillStore,
    fleet,
    getSkills: () => ctx.get('skills'),
    getMcpManager: () => ctx.get('mcpManager'),
    getWorkingDirectory: () => ctx.get('workingDirectory'),
    getAgentPresets: () => ctx.get('agentPresets'),
    logger: ctx.logger,
  })

  // State readiness is shared: the first read also imports legacy state, and
  // the reconciler starts only after it settles.
  const ready = (async () => {
    try {
      await store.load()
    } catch (error) {
      ctx.logger?.warn(`skill-mcp: state could not be read: ${String(error?.message ?? error)}`)
    }
    try {
      await fleet.reconcile()
    } catch (error) {
      ctx.logger?.warn(`skill-mcp: MCP reconciliation failed: ${String(error?.message ?? error)}`)
    }
  })()
  void ready

  ctx.effect(() => () => fleet.dispose(), 'skill-mcp-manager: MCP registrations')

  // The owned-skills provider is global: every agent must see the skills this
  // plugin owns.
  ctx.inject(['skills'], (scope) => {
    const dispose = scope.skills.registerProvider(control => {
      skillStore.attach(control)
      return skillStore.provider()
    })
    return () => {
      dispose()
    }
  })

  // The disable shadows are ALSO registered into each agent's own scope.
  //
  // Verified live: with the global registration alone, a skill supplied by a
  // session preset's composition (for example a `user-agents` skill from
  // dsh-skill-filesystem) keeps winning, because the registry lets a nearer
  // layer take a duplicate name outright regardless of rank. Registering the
  // same shadows from the agent's context puts them at or inside that layer,
  // which is what makes the toggle take effect for preset-provided skills.
  const perAgent = new Map()
  const installed = new Set()
  // Which preset each live agent is bound to. This is the fact that explains a
  // skill the panel lists but a session does not (or the reverse): presets
  // contribute their own skill providers.
  const agentPresets = new Map()
  const presetOf = agent => {
    try {
      const presets = ctx.get('agentPresets')
      return typeof presets?.composedPreset === 'function' ? presets.composedPreset(agent.ctx) : undefined
    } catch {
      return undefined
    }
  }
  const installFor = (agent) => {
    if (perAgent.has(agent.id)) return
    const fiber = agent.ctx.inject(['skills'], (agentScope) => {
      let dispose
      try {
        dispose = agentScope.skills.registerProvider(control => {
          skillStore.attach(control)
          return skillStore.shadowProvider()
        })
      } catch (error) {
        ctx.logger?.warn(`skill-mcp: shadow provider not registered for "${agent.id}": ${String(error?.message ?? error)}`)
        return undefined
      }
      installed.add(agent.id)
      agentPresets.set(agent.id, presetOf(agent))
      return () => {
        installed.delete(agent.id)
        dispose()
      }
    })
    perAgent.set(agent.id, fiber)
  }

  ctx.on('agent/created', ({ agent }) => {
    installFor(agent)
  })
  ctx.on('agent/disposed', ({ agent }) => {
    perAgent.delete(agent.id)
    installed.delete(agent.id)
    agentPresets.delete(agent.id)
  })
  // Agents that already exist when this plugin activates (a mid-session
  // enable) get the same registration as ones created afterwards.
  ctx.inject(['agents', 'skills'], (scope) => {
    for (const agent of scope.agents.list()) installFor(agent)
    return undefined
  })
  // `agent.ctx` registrations belong to the agent's fiber, so unloading this
  // plugin would not remove them: keep the disposers here as well.
  ctx.effect(() => () => {
    const pending = [...perAgent.values()]
    perAgent.clear()
    installed.clear()
    agentPresets.clear()
    for (const fiber of pending) {
      void Promise.resolve(fiber.dispose?.()).catch(() => undefined)
    }
  }, 'skill-mcp-manager: per-agent skill providers')

  manager.diagnostics = () => ({
    provider: 'skill-mcp',
    registrations: skillStore.controls.size,
    perAgentRequested: perAgent.size,
    perAgentInstalled: installed.size,
    // Bounded: a diagnostics payload, not an inventory.
    agents: [...agentPresets.entries()].slice(0, 8).map(([id, preset]) => ({ id, preset: preset ?? null })),
  })

  // Tools appear only when the registry is live; a late registry still gets them.
  ctx.inject(['tools'], (scope) => {
    const disposers = createTools(manager).map(definition => {
      try {
        return scope.tools.register(definition)
      } catch (error) {
        ctx.logger?.warn(`skill-mcp: tool ${definition.name} not registered: ${String(error?.message ?? error)}`)
        return undefined
      }
    })
    return () => {
      for (const dispose of disposers) {
        try {
          dispose?.()
        } catch {
          // Already removed.
        }
      }
    }
  })

  // Routes are owned by the web server's lifetime.
  ctx.inject(['webServer'], (scope) => {
    const disposers = registerRoutes(scope, manager)
    return () => {
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {
          // Already removed with the server.
        }
      }
    }
  })
}
