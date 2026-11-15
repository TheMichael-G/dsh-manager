/**
 * Prove the disable gate against the harness's REAL skill registry.
 *
 * `verify-fix.mjs` proves each candidate satisfies the registry contract. This
 * proves the mechanism the gate depends on: within one layer the lowest rank
 * wins a duplicate name, so a `rank: 1` closed shadow outranks the `rank: 500`
 * provider that supplies the real skill — and an owned skill both becomes
 * visible and can be closed the same way.
 *
 * It imports the installed harness packages rather than re-implementing them,
 * so a change in rank or merge semantics fails here instead of silently
 * turning the disable toggle into a no-op.
 */
import { existsSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store, stateDirectory } from './lib/store.js'
import { SkillStore } from './lib/skills.js'

const HARNESS = process.env.DSH_HARNESS_CHECKOUT

const ok = (label, cond, extra) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra === undefined ? '' : ' :: ' + extra))
  if (!cond) process.exitCode = 1
}

/**
 * Locate the installed registry and Cordis runtime, preferring an explicit
 * source checkout and falling back to the installed Harness, so the guard runs
 * on a machine that only has the npm install.
 * @returns the two module paths, or undefined when neither root has them.
 */
function locateRuntime() {
  const roots = [
    HARNESS === undefined ? undefined : join(HARNESS, 'packages/skill/skill'),
    process.env.DSH_INSTALL_DIR === undefined
      ? undefined
      : join(process.env.DSH_INSTALL_DIR, 'node_modules/@deepseek-ai/dsh-skill'),
    process.env.DSH_PROFILE_DIR === undefined
      ? undefined
      : join(process.env.DSH_PROFILE_DIR, 'node_modules/@deepseek-ai/dsh-skill'),
  ].filter(root => root !== undefined)
  for (const root of roots) {
    const skillLib = join(root, 'lib/index.js')
    if (!existsSync(skillLib)) continue
    for (const cordisLib of [
      join(root, 'node_modules/@deepseek-ai/cordis/lib/index.js'),
      join(root, '../cordis/lib/index.js'),
    ]) {
      if (existsSync(cordisLib)) return { skillLib, cordisLib }
    }
  }
  return undefined
}

const runtime = locateRuntime()

if (runtime === undefined) {
  console.log('SKIP scope-merge check: no built Harness found')
  console.log('     set DSH_HARNESS_CHECKOUT to a source checkout, or run inside a DSH install')
  console.log('\nverify-scope-merge: skipped')
  process.exit(0)
}

const { skillLib, cordisLib } = runtime

const { SkillRegistry, isModelInvocable } = await import(pathToFileURL(skillLib).href)
const { Context } = await import(pathToFileURL(cordisLib).href)

const settle = () => new Promise(resolve => setTimeout(resolve, 20))

/** A stand-in for dsh-skill-filesystem supplying one real skill. */
function filesystemProvider(name) {
  return {
    name: 'filesystem',
    async list() {
      return [{
        name,
        description: 'From another provider.',
        invocation: { modelInvocable: true, userInvocable: true },
        source: 'user-agents',
        provider: 'filesystem',
        rank: 500,
        locator: { kind: 'fs' },
      }]
    },
    async get(candidate) {
      return {
        name: candidate.name,
        description: candidate.description,
        invocation: candidate.invocation,
        source: candidate.source,
        provider: 'filesystem',
        rank: candidate.rank,
        content: 'real body',
      }
    },
  }
}

const ctx = new Context()
ctx.plugin(SkillRegistry)
await settle()
ok('real SkillRegistry mounted', ctx.get('skills') !== undefined)

const home = await mkdtemp(join(tmpdir(), 'smm-merge-'))
const store = new Store(stateDirectory(home))
const skillStore = new SkillStore({ skillsDir: store.skillsDir, store })

// The plugin's own provider, plus a foreign provider offering a real skill.
// The factory must take the registration control and hand it to the store:
// `control.invalidate()` is the only thing that clears the registry's catalog
// cache, so a mutation without it is invisible until an unrelated change.
ctx.get('skills').registerProvider(control => {
  skillStore.attach(control)
  return skillStore.provider()
})
ctx.get('skills').registerProvider(() => filesystemProvider('docx'))

// ── an owned skill reaches the catalog ─────────────────────────────────────
await skillStore.write({ name: 'mine-skill', description: 'Owned here.', body: 'Body.\n' })
const listed = await ctx.skills.list()
const owned = listed.find(skill => skill.name === 'mine-skill')
ok('an owned skill is published to the catalog', owned !== undefined && owned.provider === 'skill-mcp', owned?.provider)
ok('an owned skill loads through the registry',
  (await ctx.skills.get('mine-skill'))?.content?.trim() === 'Body.')

// ── a same-layer shadow outranks the provider that supplies the skill ──────
const before = listed.find(skill => skill.name === 'docx')
ok('the foreign skill is open before the gate', before !== undefined && isModelInvocable(before) === true, before?.provider)

await skillStore.setEnabled('docx', false)
const after = (await ctx.skills.list()).find(skill => skill.name === 'docx')
ok('the disabled name is still listed rather than vanishing', after !== undefined)
ok('the shadow wins the name within the layer', after?.provider === 'skill-mcp', after?.provider)
ok('the shadow closes BOTH surfaces', after !== undefined && !isModelInvocable(after) && after.invocation.userInvocable === false,
  JSON.stringify(after?.invocation))

// ── re-enabling restores the original provider ─────────────────────────────
await skillStore.setEnabled('docx', true)
const restored = (await ctx.skills.list()).find(skill => skill.name === 'docx')
ok('re-enabling restores the real skill', restored?.provider === 'filesystem' && isModelInvocable(restored) === true, restored?.provider)

// ── disabling an owned skill closes it too, without touching its file ─────
await skillStore.setEnabled('mine-skill', false)
const closed = (await ctx.skills.list()).find(skill => skill.name === 'mine-skill')
ok('an owned skill can be closed the same way', closed !== undefined && !isModelInvocable(closed), JSON.stringify(closed?.invocation))
ok('the owned file still exists after being disabled', (await skillStore.read('mine-skill')) !== undefined)

console.log('\nverify-scope-merge: done')