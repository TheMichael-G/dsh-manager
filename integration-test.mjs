import { Store, stateDirectory } from './lib/store.js'
import { SkillStore, HttpError } from './lib/skills.js'
import { McpFleet } from './lib/mcp.js'
import { Manager } from './lib/manager.js'
import { createTools } from './lib/tools.js'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = await mkdtemp(join(tmpdir(), 'smm-int-'))
const store = new Store(stateDirectory(home))
const skillStore = new SkillStore({ skillsDir: store.skillsDir, store })

// ── fake mcpManager ───────────────────────────────────────────────────────
const live = new Map()   // name -> {configured, entry}
let nextStatus = { state: 'connecting', attempt: 1 }
live.set('profile-row', { configured: true, entry: {} })
const manager_ = {
  list() {
    return [...live.entries()].map(([name, rec]) => ({
      name, configured: rec.configured,
      status: rec.status ?? nextStatus,
    }))
  },
  register(name, entry) {
    if (live.has(name)) throw new Error(`mcp-manager: server "${name}" is already configured or registered`)
    live.set(name, { configured: false, entry })
    return () => { live.delete(name) }
  },
  async probe(name) {
    if (!live.has(name)) throw new Error(`mcp-manager: unknown server "${name}"`)
    return { ok: true, serverInfo: { name, version: '1.0' }, toolNames: Array.from({length: 60}, (_, i) => 't' + i), truncated: true, durationMs: 12, closeConfirmed: true }
  },
  async restart(name) {
    if (!live.has(name)) throw new Error(`mcp-manager: unknown server "${name}"`)
    live.get(name).status = { state: 'connected', toolCount: 3, connectedAt: Date.now() }
  },
}
const fleet = new McpFleet({ getStore: () => store.cache ?? { servers: {} }, getManager: () => manager_, logger: console })
const manager = new Manager({ store, skillStore, fleet, getSkills: () => undefined, getMcpManager: () => manager_ })
const tools = createTools(manager)
const mcp = tools[1]

let failures = 0
const ok = (label, cond, extra) => {
  if (!cond) failures += 1
  console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra === undefined ? '' : ' :: ' + extra))
}
const refuse = async (label, fn, code) => {
  try { await fn(); ok(label, false, 'no refusal') }
  catch (e) { ok(label, e.code === code, e.code + ' / ' + e.message) }
}

// collision with a profile-provided name: the fresh-name path reports
// `name-taken` (no stored entry exists yet to call `external`)
await refuse('collision with profile row refused', () => mcp.execute({ action: 'add', name: 'profile-row', transport: 'stdio', command: 'node' }, {}), 'name-taken')

// add a managed server
const added = await mcp.execute({ action: 'add', name: 'mine', transport: 'stdio', command: 'node', args: ['-e', 'x'], env: { A: '${credential:X}' }, notes: 'hi' }, {})
ok('add registers', added.action === 'added' && live.has('mine'))
ok('template preserved verbatim', live.get('mine').entry.env.A === '${credential:X}')

// list shows both, with origin
const listed = await mcp.execute({ action: 'list' }, {})
const byName = Object.fromEntries(listed.servers.map(r => [r.name, r]))
ok('list marks ours as manager origin', byName.mine.origin === 'manager')
ok('list marks profile row as profile origin', byName['profile-row'].origin === 'profile')
ok('list is compact', byName.mine.entry === undefined && byName.mine.description === undefined)
console.log('  render: ' + mcp.output.render({action:'list'}, listed)[0].text.split('\n').join(' | '))

// probe: bounded tool names, origin-agnostic
const probed = await mcp.execute({ action: 'probe', name: 'profile-row' }, {})
ok('probe works on profile row', probed.probe.ok === true)
ok('probe caps tool names at 50', probed.probe.toolNames.length === 50)
ok('probe keeps truncation flag', probed.probe.truncated === true)

// restart
await mcp.execute({ action: 'restart', name: 'mine' }, {})
ok('restart delegated', live.get('mine').status.state === 'connected')

// update replaces
await mcp.execute({ action: 'update', name: 'mine', transport: 'streamable-http', url: 'https://x/mcp', headers: { Authorization: 'Bearer ${credential:Y}' } }, {})
ok('update switches transport', live.get('mine').entry.transport === 'streamable-http')
ok('update keeps credential template', live.get('mine').entry.headers.Authorization === 'Bearer ${credential:Y}')

// transport cross-field validation
await refuse('stdio with url refused', () => mcp.execute({ action: 'add', name: 'bad1', transport: 'stdio', command: 'node', url: 'https://x' }, {}), 'invalid')
await refuse('http without url refused', () => mcp.execute({ action: 'add', name: 'bad2', transport: 'streamable-http' }, {}), 'invalid')

// disable keeps entry but unmounts
await mcp.execute({ action: 'disable', name: 'mine' }, {})
ok('disable unmounts instance', !live.has('mine'))
const disabledState = await store.load()
ok('disable keeps stored entry', disabledState.servers.mine !== undefined && disabledState.servers.mine.enabled === false)
const afterDisable = await mcp.execute({ action: 'list' }, {})
ok('disabled row still listed', afterDisable.servers.some(r => r.name === 'mine' && r.enabled === false && r.state === 'disabled'))

// enable remounts
await mcp.execute({ action: 'enable', name: 'mine' }, {})
ok('enable remounts', live.has('mine'))

// remove
await mcp.execute({ action: 'remove', name: 'mine' }, {})
ok('remove unmounts', !live.has('mine'))
ok('remove drops stored entry', (await store.load()).servers.mine === undefined)
await refuse('remove of profile row refused', () => mcp.execute({ action: 'remove', name: 'profile-row' }, {}), 'external')
await refuse('enable of unknown refused', () => mcp.execute({ action: 'enable', name: 'nope' }, {}), 'external')
await refuse('unknown probe refused', () => mcp.execute({ action: 'probe', name: 'ghost' }, {}), 'probe-failed')

// reconcile: enabled stored entries register, disabled do not, collisions skip
await store.update(s => { s.servers = { a: { transport: 'stdio', command: 'node', enabled: true }, b: { transport: 'stdio', command: 'node', enabled: false }, 'profile-row': { transport: 'stdio', command: 'node', enabled: true } }; return s })
await fleet.reconcile()
ok('reconcile registers enabled', live.has('a'))
ok('reconcile skips disabled', !live.has('b'))
ok('reconcile skips collision', live.get('profile-row').configured === true)
const reconciled = fleet.list()
ok('reconcile list has no lastError', reconciled.every(r => r.lastError === undefined))
fleet.dispose()
ok('dispose releases ours', !live.has('a') && live.has('profile-row'))

// corrupt state recovery
const { writeFile, readFile } = await import('node:fs/promises')
await writeFile(join(stateDirectory(home), 'state.json'), '{ not json')
store.cache = undefined
const recovered = await store.load()
ok('corrupt state resets to empty', JSON.stringify(recovered.servers) === '{}')
const dir = await readFile(join(stateDirectory(home), 'state.json.corrupt-' + ''), 'utf8').catch(() => null)
const files = await (await import('node:fs/promises')).readdir(stateDirectory(home))
ok('corrupt file quarantined', files.some(f => f.startsWith('state.json.corrupt-')), files.join(','))

// ── panel preset scope ─────────────────────────────────────────────────────
// The panel lists what a session on the SELECTED preset sees, because a preset
// mounts its own skill providers: the shipped `cordis` preset adds a
// `customSkillDirs` row that `standard` does not have. Getting the selection
// wrong is exactly how a bundled skill appears "missing" from the panel.
const scopeCalls = []
const fakePresets = {
  async acquireScope(id) {
    if (id === 'broken') throw new Error('Unknown preset "broken"')
    scopeCalls.push(id)
    return {
      key: { preset: id ?? 'default' },
      [Symbol.asyncDispose]: async () => { scopeCalls.push('dispose:' + (id ?? 'default')) },
    }
  },
  async list() {
    return [{ id: 'standard', isDefault: true }, { id: 'cordis', name: 'Cordis' }]
  },
  async resolve() {
    return { id: 'standard' }
  },
}
const presetManager = new Manager({
  store, skillStore, fleet,
  getSkills: () => undefined, getMcpManager: () => undefined, getAgentPresets: () => fakePresets,
})

const scoped = await presetManager.acquirePanelScope('cordis')
ok('panel scope reads through the requested preset', scoped.scope.preset === 'cordis' && scoped.preset === 'cordis')
await scoped.release()
ok('panel scope releases its lease', scopeCalls.includes('dispose:cordis'))

const defaulted = await presetManager.acquirePanelScope()
ok('panel scope without a request reads the default', defaulted.scope.preset === 'default')
ok('an unrequested preset is not reported as applied', defaulted.preset === undefined)
await defaulted.release()

// An unknown preset must not blank the panel, and must not claim to be applied:
// labelling a default-scoped list with the id the caller asked for would be a lie.
const fellBack = await presetManager.acquirePanelScope('broken')
ok('unknown preset falls back to the default scope', fellBack.scope.preset === 'default')
ok('unknown preset does not report itself as applied', fellBack.preset === undefined)
await fellBack.release()

const inventory = await presetManager.listPresets()
ok('preset inventory names the default', inventory.defaultId === 'standard')
ok('preset inventory marks the default', inventory.items.find(i => i.id === 'standard')?.isDefault === true)
ok('preset inventory keeps every preset', inventory.items.length === 2)

const withoutPresets = new Manager({ store, skillStore, fleet, getSkills: () => undefined, getMcpManager: () => undefined })
ok('a profile without presets yields no inventory', (await withoutPresets.listPresets()) === undefined)
const bare = await withoutPresets.acquirePanelScope('anything')
ok('a profile without presets falls back to the global layer', bare.scope === undefined && bare.preset === undefined)
ok('the fallback release is safe to await', (await bare.release()) === undefined)

console.log('')
if (failures > 0) {
  console.log(failures + ' assertion(s) failed.')
  process.exit(1)
}
console.log('integration-test: all assertions passed.')
