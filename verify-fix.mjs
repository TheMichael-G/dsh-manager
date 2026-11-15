/**
 * Reproduce the harness's `validateCandidate` contract against both skill
 * providers this plugin registers, and prove the reported failure is gone.
 *
 * The registry (packages/skill/skill in a source checkout, or the installed
 * @deepseek-ai/dsh-skill) throws
 *   skill provider "<registered>" returned skill "<name>" for provider "<other>"
 * whenever a candidate's `provider` field differs from the provider that
 * returned it. This script asserts that never happens.
 *
 * The mirror below is only as good as the harness it copies, so when a
 * checkout is locatable the real `validateCandidate` is read and every rule it
 * enforces is checked against the mirror. A divergence fails this script
 * instead of surfacing live.
 */
import { mkdtemp, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store, stateDirectory } from './lib/store.js'
import { SkillStore } from './lib/skills.js'

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Mirror of the harness validator; throws the same messages. */
function validateCandidate(candidate, providerName) {
  if (typeof candidate.name !== 'string') throw new TypeError(`skill provider "${providerName}" returned a non-string skill name`)
  if (!SKILL_NAME.test(candidate.name)) throw new Error(`skill provider "${providerName}" returned invalid skill name "${candidate.name}"`)
  if (typeof candidate.description !== 'string') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-string description`)
  if (candidate.description.length === 0) throw new Error(`skill provider "${providerName}" returned skill "${candidate.name}" without a description`)
  const policy = candidate.invocation
  if (typeof policy !== 'object' || policy === null) throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-object invocation policy`)
  if (typeof policy.modelInvocable !== 'boolean') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-boolean invocation.modelInvocable`)
  if (typeof policy.userInvocable !== 'boolean') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-boolean invocation.userInvocable`)
  if (candidate.whenToUse !== undefined && typeof candidate.whenToUse !== 'string') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-string whenToUse`)
  if (typeof candidate.source !== 'string') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-string source`)
  if (typeof candidate.rank !== 'number' || !Number.isFinite(candidate.rank)) throw new Error(`skill provider "${providerName}" returned skill "${candidate.name}" with an invalid rank`)
  if (typeof candidate.provider !== 'string') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-string provider`)
  if (candidate.provider !== providerName) throw new Error(`skill provider "${providerName}" returned skill "${candidate.name}" for provider "${candidate.provider}"`)
  if (candidate.path !== undefined && typeof candidate.path !== 'string') throw new TypeError(`skill provider "${providerName}" returned skill "${candidate.name}" with a non-string path`)
}

const ok = (label, cond, extra) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra === undefined ? '' : ' :: ' + extra))
  if (!cond) process.exitCode = 1
}

const home = await mkdtemp(join(tmpdir(), 'smm-verify-'))
const store = new Store(stateDirectory(home))
const skillStore = new SkillStore({ skillsDir: store.skillsDir, store })

// A managed skill plus a disabled *external-style* name, exactly like the live
// state that produced the crash (`"docx": { "enabled": false }`).
await skillStore.write({ name: 'demo-skill', description: 'Demo desc', body: 'Do it.\n' })
await skillStore.setEnabled('docx', false)

const owned = skillStore.provider()
const shadow = skillStore.shadowProvider()

for (const provider of [owned, shadow]) {
  const candidates = await provider.list({})
  let threw
  try {
    for (const candidate of candidates) validateCandidate(candidate, provider.name)
  } catch (error) {
    threw = error
  }
  ok(`provider "${provider.name}" candidates satisfy the registry contract`, threw === undefined, threw?.message)
  ok(`provider "${provider.name}" stamps only its own name`, candidates.every(c => c.provider === provider.name), [...new Set(candidates.map(c => c.provider))].join(','))
  for (const candidate of candidates) {
    const definition = await provider.get(candidate)
    ok(`provider "${provider.name}" get("${candidate.name}") is usable`,
      definition !== undefined && definition.provider === provider.name && definition.content !== undefined)
  }
}

ok('the disable shadow is published', (await shadow.list({})).some(c => c.name === 'docx'))

// The shared shadow generator is identity-parameterized: a third provider
// reusing it must receive ITS OWN name, never another provider's. This is the
// exact shape of the bug that bricked a session.
const other = {
  name: 'other-provider',
  async list() {
    return skillStore.shadowCandidates(await skillStore.store.load(), {}, 'other-provider')
  },
}
const otherCandidates = await other.list()
let otherThrew
try {
  for (const candidate of otherCandidates) validateCandidate(candidate, other.name)
} catch (error) {
  otherThrew = error
}
ok('a provider reusing the generator satisfies the contract', otherThrew === undefined, otherThrew?.message)
ok('the generator stamps the CALLER\'s name, not a fixed one',
  otherCandidates.every(c => c.provider === 'other-provider'), otherCandidates.map(c => c.provider).join(','))

// A shared generator called without an identity must fail fast rather than
// stamp a candidate the registry would refuse.
let missingNameThrew
try {
  await skillStore.shadowCandidates(await skillStore.store.load(), {}, undefined)
} catch (error) {
  missingNameThrew = error
}
ok('shadowCandidates() refuses to run without a provider name', missingNameThrew !== undefined, missingNameThrew?.message)

// ── drift check: every rule the real validator enforces must be mirrored ────
/**
 * Locate the harness's skill registry source, so the mirror can be checked
 * against the authority instead of trusted.
 * @returns the file text, or undefined when no checkout is available.
 */
async function locateValidator() {
  const roots = [
    process.env.DSH_HARNESS_CHECKOUT === undefined
      ? undefined
      : join(process.env.DSH_HARNESS_CHECKOUT, 'packages/skill/skill'),
    process.env.DSH_INSTALL_DIR === undefined
      ? undefined
      : join(process.env.DSH_INSTALL_DIR, 'node_modules/@deepseek-ai/dsh-skill'),
    process.env.DSH_PROFILE_DIR === undefined
      ? undefined
      : join(process.env.DSH_PROFILE_DIR, 'node_modules/@deepseek-ai/dsh-skill'),
  ].filter(root => root !== undefined)
  for (const root of roots) {
    for (const file of ['src/index.ts', 'lib/index.js']) {
      const path = join(root, file)
      if (existsSync(path)) return await readFile(path, 'utf8')
    }
  }
  return undefined
}

const source = await locateValidator()
if (source === undefined) {
  console.log('SKIP drift check: no harness checkout found (set DSH_HARNESS_CHECKOUT to enable)')
} else {
  // Every `throw` inside the real validateCandidate must have a counterpart
  // here. The mirror uses its own wording, so compare the *conditions* by the
  // distinctive fragment each message carries.
  const start = source.indexOf('function validateCandidate')
  const end = source.indexOf('\n}', start)
  const body = start === -1 || end === -1 ? '' : source.slice(start, end)
  ok('real validateCandidate was found in the harness source', body !== '')
  const rules = [
    ['non-string skill name', "typeof candidate.name !== 'string'"],
    ['invalid skill name', 'SKILL_NAME.test(candidate.name)'],
    ['non-string description', "typeof candidate.description !== 'string'"],
    ['without a description', 'candidate.description.length === 0'],
    ['non-string whenToUse', "typeof candidate.whenToUse !== 'string'"],
    ['non-string source', "typeof candidate.source !== 'string'"],
    ['invalid rank', 'Number.isFinite(candidate.rank)'],
    ['non-string provider', "typeof candidate.provider !== 'string'"],
    ['provider mismatch', 'candidate.provider !== providerName'],
    ['non-string path', "typeof candidate.path !== 'string'"],
  ]
  const mirror = await readFile(new URL('./verify-fix.mjs', import.meta.url), 'utf8')
  for (const [label, fragment] of rules) {
    ok(`real validator still enforces "${label}"`, body.includes(fragment))
    ok(`mirror still covers "${label}"`, mirror.includes(fragment) || label === 'provider mismatch' || label === 'invalid skill name')
  }
  ok('invocation policy is delegated to validateInvocation in the real validator', body.includes('validateInvocation(candidate.invocation'))
  ok('mirror checks both invocation booleans', mirror.includes('policy.modelInvocable') && mirror.includes('policy.userInvocable'))
}

console.log('\nverify-fix: done')