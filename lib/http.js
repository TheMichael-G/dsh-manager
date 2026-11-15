/**
 * The plugin's own same-origin JSON routes.
 *
 * Routes exist because the browser half needs to read and write the Host's
 * skill registry and MCP fleet without a generated Remote artifact: a
 * profile-installed plain-JS bundle cannot compile one, and the web server's
 * exact-path routes are the documented cross-half seam.
 */
import { HttpError } from './skills.js'

const MAX_BODY_BYTES = 256 * 1024

/** Register every route; returns the disposers. */
export function registerRoutes(ctx, manager) {
  const host = ctx.get('webServer')
  if (host === undefined) return []
  const disposers = []
  const register = (kind, path, handler) => {
    try {
      disposers.push(host.register({ kind, path, handler }))
    } catch (error) {
      ctx.logger?.warn(`skill-mcp: route ${path} not registered: ${String(error?.message ?? error)}`)
    }
  }

  register('exact', '/skill-mcp/state', async (request, response) => {
    if (!allow(request, response, 'GET')) return
    await answer(response, async () => {
      // The panel has no agent, so it reads through one preset's layer — the
      // providers a session on that preset actually sees. Which preset is part
      // of the answer, because two presets legitimately list different skills:
      // a `customSkillDirs` row in one preset's composition contributes skills
      // the other preset's composition never mounts.
      const requestedPreset = readPreset(request)
      const [lease, presets] = await Promise.all([
        manager.acquirePanelScope(requestedPreset),
        safe(() => manager.listPresets()),
      ])
      try {
        const [skills, servers] = await Promise.all([
          safe(() => manager.listSkills(undefined, lease.scope, { authoritative: false })),
          safe(() => manager.listServers()),
        ])
        return {
          ok: true,
          skills: skills.value ?? [],
          skillsError: skills.error,
          servers: servers.value ?? [],
          serversError: servers.error,
          skillsAvailable: manager.getSkills() !== undefined,
          mcpAvailable: manager.getMcpManager() !== undefined,
          // Which preset this read went through, so a missing skill is
          // explainable rather than a silent omission.
          preset: {
            requested: requestedPreset ?? null,
            applied: lease.preset ?? presets.value?.defaultId ?? null,
            scoped: lease.scope !== undefined,
          },
          presets: presets.value ?? null,
          // Live registration health: the disable gate only works while the
          // per-agent shadow providers are installed, so a management surface
          // must be able to see whether they are.
          diagnostics: typeof manager.diagnostics === 'function' ? manager.diagnostics() : undefined,
        }
      } finally {
        await lease.release()
      }
    })
  })

  register('exact', '/skill-mcp/skill', async (request, response) => {
    if (!allow(request, response, 'POST')) return
    await answer(response, async () => {
      const body = await readJson(request)
      switch (body.op) {
        case 'create':
        case 'update':
          return await manager.writeSkill(body)
        case 'delete':
          return await manager.deleteSkill(body.name)
        case 'enable':
          return await manager.setSkillEnabled(body.name, true)
        case 'disable':
          return await manager.setSkillEnabled(body.name, false)
        case 'get':
          return { ok: true, skill: await manager.getSkill(body.name) }
        default:
          throw new HttpError(400, 'bad-op', 'unknown skill operation')
      }
    })
  })

  register('exact', '/skill-mcp/server', async (request, response) => {
    if (!allow(request, response, 'POST')) return
    await answer(response, async () => {
      const body = await readJson(request)
      switch (body.op) {
        case 'add':
        case 'update':
          return await manager.saveServer(body)
        case 'remove':
          return await manager.removeServer(body.name)
        case 'enable':
          return await manager.setServerEnabled(body.name, true)
        case 'disable':
          return await manager.setServerEnabled(body.name, false)
        default:
          throw new HttpError(400, 'bad-op', 'unknown server operation')
      }
    })
  })

  register('exact', '/skill-mcp/server/probe', async (request, response) => {
    if (!allow(request, response, 'POST')) return
    await answer(response, async () => {
      const body = await readJson(request)
      return { ok: true, result: await manager.probeServer(body.name) }
    })
  })

  register('exact', '/skill-mcp/server/restart', async (request, response) => {
    if (!allow(request, response, 'POST')) return
    await answer(response, async () => {
      const body = await readJson(request)
      return await manager.restartServer(body.name)
    })
  })

  return disposers
}

/** Read the optional `?preset=` selector; absent or blank means the default. */
function readPreset(request) {
  try {
    const value = new URL(request.url ?? '/', 'http://localhost').searchParams.get('preset')
    if (value === null) return undefined
    const trimmed = value.trim()
    return trimmed === '' ? undefined : trimmed
  } catch {
    return undefined
  }
}

/** Reject a method or a cross-origin browser request. */
function allow(request, response, method) {
  if (request.method !== method) {
    response.writeHead(405, { allow: method })
    response.end()
    return false
  }
  const origin = request.headers.origin
  if (origin === undefined || origin === '') return true
  try {
    if (request.headers.host !== undefined && new URL(origin).host === request.headers.host) return true
  } catch {
    // Fall through to the refusal below.
  }
  sendJson(response, 403, { ok: false, code: 'origin', error: 'Cross-origin request rejected' })
  return false
}

/** Run one handler and answer with its JSON value or its refusal. */
async function answer(response, run) {
  try {
    sendJson(response, 200, await run())
  } catch (error) {
    if (error instanceof HttpError) {
      sendJson(response, error.status, { ok: false, code: error.code, error: error.message })
      return
    }
    sendJson(response, 500, { ok: false, code: 'internal', error: String(error?.message ?? error) })
  }
}

/** Read and parse a bounded JSON body. */
function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let failed = false
    request.on('data', chunk => {
      if (failed) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        failed = true
        reject(new HttpError(413, 'too-large', 'request body is too large'))
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      if (failed) return
      const text = Buffer.concat(chunks).toString('utf8')
      if (text.trim() === '') {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(text)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'bad-request', 'body must be a JSON object'))
          return
        }
        resolve(parsed)
      } catch {
        reject(new HttpError(400, 'bad-request', 'body must be valid JSON'))
      }
    })
    request.on('error', error => {
      if (failed) return
      failed = true
      reject(error)
    })
  })
}

/** One JSON response. */
function sendJson(response, status, value) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(value))
}

/** Collect a value or its message without failing the sibling read. */
async function safe(run) {
  try {
    return { value: await run() }
  } catch (error) {
    return { error: String(error?.message ?? error) }
  }
}
