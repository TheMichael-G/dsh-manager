/**
 * Minimal YAML-frontmatter reader/writer for the documented skill subset.
 *
 * Only the fields `dsh-skill-filesystem` documents are produced: `name`,
 * `description`, optional `whenToUse`, `disable-model-invocation`, and
 * `user-invocable`. Values are emitted as JSON strings so the writer's output
 * stays unambiguous; the reader also accepts bare scalars and the strict
 * boolean spellings the provider accepts.
 */

const BOOLEANS = new Map([
  ['true', true], ['yes', true], ['on', true], ['1', true],
  ['false', false], ['no', false], ['off', false], ['0', false],
])

/**
 * Parse one skill file.
 * @param text - raw file contents.
 * @returns `{fields, body}` or `undefined` when there is no frontmatter block.
 */
export function parseSkillFile(text) {
  const normalized = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
  if (!normalized.startsWith('---\n')) return undefined
  const end = normalized.indexOf('\n---', 4)
  if (end === -1) return undefined
  const head = normalized.slice(4, end)
  let body = normalized.slice(end + 4)
  if (body.startsWith('\n')) body = body.slice(1)
  const fields = {}
  for (const line of head.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim()
    const raw = line.slice(colon + 1).trim()
    fields[key] = parseScalar(raw)
  }
  return { fields, body }
}

/** Parse a scalar the way the frontmatter writer emits it. */
function parseScalar(raw) {
  if (raw.startsWith('"')) {
    const endQuote = findClosingQuote(raw)
    const literal = endQuote === -1 ? raw : raw.slice(0, endQuote + 1)
    try {
      return JSON.parse(literal)
    } catch {
      return literal.slice(1, -1)
    }
  }
  if (raw.startsWith("'")) {
    const endQuote = raw.indexOf("'", 1)
    return endQuote === -1 ? raw.slice(1) : raw.slice(1, endQuote)
  }
  if (BOOLEANS.has(raw.toLowerCase())) return BOOLEANS.get(raw.toLowerCase())
  return raw
}

function findClosingQuote(raw) {
  for (let index = 1; index < raw.length; index += 1) {
    if (raw[index] === '\\') {
      index += 1
      continue
    }
    if (raw[index] === '"') return index
  }
  return -1
}

/**
 * Render one skill file.
 * @param skill - `{name, description, whenToUse?, modelInvocable?, userInvocable?, body}`.
 * @returns complete `SKILL.md` text.
 */
export function renderSkillFile(skill) {
  const lines = ['---', `name: ${JSON.stringify(skill.name)}`, `description: ${JSON.stringify(skill.description)}`]
  if (typeof skill.whenToUse === 'string' && skill.whenToUse !== '') {
    lines.push(`whenToUse: ${JSON.stringify(skill.whenToUse)}`)
  }
  if (skill.modelInvocable === false) lines.push('disable-model-invocation: true')
  if (skill.userInvocable === false) lines.push('user-invocable: false')
  lines.push('---', '')
  const body = typeof skill.body === 'string' ? skill.body.replaceAll('\r\n', '\n') : ''
  return `${lines.join('\n')}${body}${body.endsWith('\n') || body === '' ? '' : '\n'}`
}
