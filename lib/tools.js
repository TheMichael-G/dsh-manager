/**
 * Model-facing tools.
 *
 * Each tool is a hand-authored `ToolDefinition`: plain JS has no compiled
 * schema spec, and the registry only requires `{name, description, parameters,
 * output}`. Arguments are validated here so a malformed call gets the same
 * refusal the panel receives.
 */
import { HttpError } from './skills.js'

const SKILL_ACTIONS = ['list', 'get', 'create', 'update', 'delete', 'enable', 'disable']
const MCP_ACTIONS = ['list', 'get', 'add', 'update', 'remove', 'enable', 'disable', 'probe', 'restart']

/** Build both tools over one manager. */
export function createTools(manager) {
  return [skillTool(manager), mcpTool(manager)]
}

/** Property descriptions stay on their parameters; no duplication in prose. */
function text(description) {
  return { type: 'string', description }
}

function skillTool(manager) {
  return {
    name: 'skill_manager',
    description: 'Inspect and manage agent skills. Lists every discovered skill with its source and invocation policy, reads a body, creates or edits skills owned by this plugin, and enables or disables any skill for the model and user surfaces. Deleting is limited to skills this plugin owns; external skill files are never modified.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: SKILL_ACTIONS, description: 'Operation to perform.' },
        name: text('Exact kebab-case skill name. Required by every action except list.'),
        description: text('Routing description shown to the model. Required by create and update.'),
        when_to_use: text('Optional extra routing guidance.'),
        body: text('Markdown instruction body. Defaults to empty on create.'),
        model_invocable: { type: 'boolean', description: 'Whether model-facing catalogs include the skill. Defaults to true.' },
        user_invocable: { type: 'boolean', description: 'Whether human-facing commands include the skill. Defaults to true.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          skills: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
                source: { type: 'string' },
                provider: { type: 'string' },
                owned: { type: 'boolean' },
                enabled: { type: 'boolean' },
                gate: { type: 'string' },
                gatePending: { type: 'boolean' },
                modelInvocable: { type: 'boolean' },
                userInvocable: { type: 'boolean' },
                path: { type: 'string' },
              },
              required: ['name', 'description', 'source', 'provider', 'owned', 'modelInvocable', 'userInvocable'],
              additionalProperties: false,
            },
          },
          skill: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              description: { type: 'string' },
              body: { type: 'string' },
              owned: { type: 'boolean' },
              enabled: { type: 'boolean' },
              modelInvocable: { type: 'boolean' },
              userInvocable: { type: 'boolean' },
              path: { type: 'string' },
              hint: { type: 'string' },
            },
            required: ['name', 'description', 'owned', 'enabled', 'modelInvocable', 'userInvocable'],
            additionalProperties: false,
          },
          name: { type: 'string' },
          enabled: { type: 'boolean' },
        },
        required: ['ok', 'action'],
        additionalProperties: false,
      },
      render(_args, value) {
        if (Array.isArray(value.skills)) {
          const lines = value.skills.map(row =>
            `- \`${row.name}\` [${row.source}]${row.owned ? ' (managed)' : ''} model=${yes(row.modelInvocable)} user=${yes(row.userInvocable)}${row.gate === 'disabled' ? (row.gatePending === true ? ' disabling-pending' : ' disabled') : ''}: ${row.description}`)
          return [{ type: 'text', text: lines.length === 0 ? 'No skills discovered.' : lines.join('\n') }]
        }
        if (value.skill !== undefined) {
          const skill = value.skill
          const head = `Skill \`${skill.name}\` (${skill.owned ? 'managed here' : 'external'}, ${skill.enabled === false ? 'disabled' : 'enabled'}, model=${yes(skill.modelInvocable)}, user=${yes(skill.userInvocable)})`
          const tail = skill.body === undefined || skill.body === ''
            ? skill.hint ?? 'No body available.'
            : skill.body
          return [{ type: 'text', text: `${head}\n\n${tail}` }]
        }
        return [{ type: 'text', text: `${value.action}: ok${value.name === undefined ? '' : ` (${value.name})`}` }]
      },
    },
    async execute(args, exec) {
      requireObject(args)
      const action = args.action
      const cwd = await manager.cwdFor(exec?.agent)
      const scope = exec?.agent
      switch (action) {
        case 'list':
          return { ok: true, action, skills: await manager.listSkills(cwd, scope, { authoritative: true }) }
        case 'get':
          return { ok: true, action, skill: await manager.getSkill(requireName(args), cwd, scope) }
        case 'create':
        case 'update': {
          const result = await manager.writeSkill({
            name: requireName(args),
            description: args.description,
            whenToUse: args.when_to_use,
            body: args.body,
            modelInvocable: args.model_invocable,
            userInvocable: args.user_invocable,
          })
          return { ok: true, action: result.action, name: result.skill.name }
        }
        case 'delete': {
          const name = requireName(args)
          await manager.deleteSkill(name)
          return { ok: true, action, name }
        }
        case 'enable':
        case 'disable': {
          const name = requireName(args)
          const enabled = action === 'enable'
          await manager.setSkillEnabled(name, enabled)
          return { ok: true, action, name, enabled }
        }
        default:
          throw new HttpError(400, 'bad-op', `action must be one of ${SKILL_ACTIONS.join(', ')}`)
      }
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `skill_manager ${stringOr(args?.action, '?')}${stringOr(args?.name) === undefined ? '' : ` ${args.name}`}`,
        kind: 'read',
        rawInput: args?.name ?? args?.action,
      }
    },
  }
}

function mcpTool(manager) {
  return {
    name: 'mcp_manager',
    description: 'Inspect and manage MCP servers. Lists profile-configured, plugin-registered, and panel-managed servers with live status; adds, edits, enables, disables, or removes servers this panel owns; and probes or restarts any listed server. Servers owned by the profile or another plugin are probe/restart only.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: MCP_ACTIONS, description: 'Operation to perform.' },
        name: text('Server key matching [A-Za-z0-9_-]{1,32}. Required by every action except list.'),
        transport: { type: 'string', enum: ['stdio', 'streamable-http'], description: 'Transport. Required by add and update.' },
        command: text('Executable for stdio transport.'),
        args: { type: 'array', items: { type: 'string' }, description: 'Arguments for stdio; no shell interpolation.' },
        env: { type: 'object', additionalProperties: true, description: 'Extra environment variables for stdio. Values may use ${credential:REF}.' },
        cwd: text('Working directory for stdio.'),
        url: text('Endpoint URL for streamable-http.'),
        headers: { type: 'object', additionalProperties: true, description: 'Extra request headers for streamable-http. Values may use ${credential:REF}.' },
        notes: text('Free-form note kept with the entry.'),
        startup_timeout_ms: { type: 'integer', description: 'Budget for template resolution, negotiation, connection, and first tool sync.' },
        tool_call_timeout_ms: { type: 'integer', description: 'Per-call timeout for this server.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          servers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                origin: { type: 'string' },
                state: { type: 'string' },
                enabled: { type: 'boolean' },
                configured: { type: 'boolean' },
                toolCount: { type: 'integer' },
                lastError: { type: 'string' },
              },
              required: ['name', 'origin', 'state', 'enabled', 'configured'],
              additionalProperties: false,
            },
          },
          server: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              origin: { type: 'string' },
              state: { type: 'string' },
              enabled: { type: 'boolean' },
              configured: { type: 'boolean' },
              notes: { type: 'string' },
              entry: { type: 'object', additionalProperties: true },
              lastError: { type: 'string' },
            },
            required: ['name', 'origin', 'state', 'enabled', 'configured'],
            additionalProperties: false,
          },
          name: { type: 'string' },
          enabled: { type: 'boolean' },
          probe: {
            type: 'object',
            properties: {
              ok: { type: 'boolean' },
              stage: { type: 'string' },
              message: { type: 'string' },
              durationMs: { type: 'number' },
              serverInfo: { type: 'object', additionalProperties: true },
              toolNames: { type: 'array', items: { type: 'string' } },
              truncated: { type: 'boolean' },
              closeConfirmed: { type: 'boolean' },
              cleanupError: { type: 'string' },
            },
            required: ['ok'],
            additionalProperties: true,
          },
        },
        required: ['ok', 'action'],
        additionalProperties: false,
      },
      render(_args, value) {
        if (Array.isArray(value.servers)) {
          const lines = value.servers.map(row =>
            `- \`${row.name}\` [${row.origin}] ${row.state}${row.toolCount === undefined ? '' : `, ${row.toolCount} tools`}${row.enabled === false ? ', disabled' : ''}${row.lastError === undefined ? '' : ` — ${row.lastError}`}`)
          return [{ type: 'text', text: lines.length === 0 ? 'No MCP servers configured.' : lines.join('\n') }]
        }
        if (value.probe !== undefined) {
          const probe = value.probe
          if (probe.ok === true) {
            const names = probe.toolNames ?? []
            return [{
              type: 'text',
              text: `Probe ok in ${Math.round(probe.durationMs ?? 0)} ms${probe.serverInfo === undefined ? '' : ` (server ${probe.serverInfo.name} ${probe.serverInfo.version})`}; ${names.length} tools${probe.truncated === true ? ' (truncated)' : ''}${probe.closeConfirmed === false ? '; closure unconfirmed' : ''}${probe.cleanupError === undefined ? '' : `; cleanup error: ${probe.cleanupError}`}: ${names.join(', ')}`,
            }]
          }
          return [{ type: 'text', text: `Probe failed at ${probe.stage ?? 'connect'}: ${probe.message ?? 'unknown error'}` }]
        }
        if (value.server !== undefined) {
          const server = value.server
          const entry = server.entry === undefined ? '' : `\n\nEntry: ${JSON.stringify(server.entry)}`
          return [{ type: 'text', text: `\`${server.name}\` [${server.origin}] ${server.state}${server.notes === undefined || server.notes === '' ? '' : `\n\n${server.notes}`}${entry}` }]
        }
        return [{ type: 'text', text: `${value.action}: ok${value.name === undefined ? '' : ` (${value.name})`}` }]
      },
    },
    async execute(args) {
      requireObject(args)
      const action = args.action
      switch (action) {
        case 'list':
          return { ok: true, action, servers: manager.listServers().map(compactServer) }
        case 'get': {
          const name = requireName(args)
          const server = manager.listServers().find(row => row.name === name)
          if (server === undefined) throw new HttpError(404, 'unknown', `server "${name}" is unknown`)
          return { ok: true, action, server }
        }
        case 'add':
        case 'update': {
          const result = await manager.saveServer({
            name: requireName(args),
            transport: args.transport,
            command: args.command,
            args: args.args,
            env: args.env,
            cwd: args.cwd,
            url: args.url,
            headers: args.headers,
            notes: args.notes,
            startupTimeoutMs: args.startup_timeout_ms,
            toolCallTimeoutMs: args.tool_call_timeout_ms,
          })
          return { ok: true, action: result.action, name: result.server.name }
        }
        case 'remove': {
          const name = requireName(args)
          await manager.removeServer(name)
          return { ok: true, action, name }
        }
        case 'enable':
        case 'disable': {
          const name = requireName(args)
          const enabled = action === 'enable'
          await manager.setServerEnabled(name, enabled)
          return { ok: true, action, name, enabled }
        }
        case 'probe': {
          const name = requireName(args)
          const result = await manager.probeServer(name)
          return { ok: true, action, name, probe: boundedProbe(result) }
        }
        case 'restart': {
          const name = requireName(args)
          await manager.restartServer(name)
          return { ok: true, action, name }
        }
        default:
          throw new HttpError(400, 'bad-op', `action must be one of ${MCP_ACTIONS.join(', ')}`)
      }
    },
    presentCall(args) {
      return {
        card: 'generic',
        title: `mcp_manager ${stringOr(args?.action, '?')}${stringOr(args?.name) === undefined ? '' : ` ${args.name}`}`,
        kind: 'read',
        rawInput: args?.name ?? args?.action,
      }
    },
  }
}

/** Validate the implicit root object before a switch reads fields. */
function requireObject(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new HttpError(400, 'invalid', 'arguments must be an object')
  }
}

function requireName(args) {
  if (typeof args.name !== 'string' || args.name === '') {
    throw new HttpError(400, 'invalid', `action "${String(args.action)}" requires a name`)
  }
  return args.name
}

function compactServer(row) {
  const out = {
    name: row.name,
    origin: row.origin,
    state: row.status?.state ?? 'unknown',
    enabled: row.enabled !== false,
    configured: row.configured === true,
  }
  if (typeof row.status?.toolCount === 'number') out.toolCount = row.status.toolCount
  if (typeof row.lastError === 'string') out.lastError = truncate(row.lastError, 400)
  return out
}

/** Cap probe output; the full tool list is available through the panel. */
function boundedProbe(result) {
  if (result === null || typeof result !== 'object') return { ok: false }
  const out = { ok: result.ok === true, closeConfirmed: result.closeConfirmed !== false }
  if (typeof result.stage === 'string') out.stage = result.stage
  if (typeof result.message === 'string') out.message = truncate(result.message, 600)
  if (typeof result.durationMs === 'number') out.durationMs = result.durationMs
  if (typeof result.truncated === 'boolean') out.truncated = result.truncated
  if (typeof result.cleanupError === 'string') out.cleanupError = truncate(result.cleanupError, 400)
  if (result.serverInfo !== null && typeof result.serverInfo === 'object') out.serverInfo = result.serverInfo
  if (Array.isArray(result.toolNames)) out.toolNames = result.toolNames.slice(0, 50)
  return out
}

function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 3)}...`
}

function stringOr(value, fallback) {
  return typeof value === 'string' && value !== '' ? value : fallback
}

function yes(value) {
  return value === true ? 'yes' : 'no'
}
