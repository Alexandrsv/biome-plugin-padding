import { mkdir, readFile, writeFile } from 'node:fs/promises'

export const defaultRules = [
  { prev: ['import', 'directive'], next: '*', blankLine: 'always' },
  { prev: 'import', next: 'import', blankLine: 'any' },
  { prev: 'directive', next: 'directive', blankLine: 'any' },
  { prev: '*', next: 'return', blankLine: 'always' },
]
const templatePath = new URL('./padding.grit.template', import.meta.url)
const chunkSize = 2048
const nestedLists = {
  JsBlockStatement: 'statements',
  JsStaticInitializationBlockClassMember: 'statements',
  JsCaseClause: 'consequent',
  JsDefaultClause: 'consequent',
  JsSwitchStatement: 'cases',
  TsModuleBlock: 'items',
  TsInterfaceDeclaration: 'members',
  TsObjectType: 'members',
}

export async function build() {
  const output = new URL('../dist/', import.meta.url)
  const source = await compile(defaultRules)
  await mkdir(output, { recursive: true })
  await writeFile(new URL('padding-line-between-statements.grit', output), source)
}

const categoryPatterns = new Map([
  ['*', '_'],
  ['block', 'JsBlockStatement()'],
  ['block-like', 'blockLike()'],
  ['break', 'JsBreakStatement()'],
  ['case', 'JsCaseClause()'],
  ['cjs-export', 'commonJsExport()'],
  ['cjs-import', 'commonJsImport()'],
  ['class', 'JsClassDeclaration()'],
  ['const', 'JsVariableStatement() as $match where { $match <: r"(?s)^const\\b.*" }'],
  ['continue', 'JsContinueStatement()'],
  ['debugger', 'JsDebuggerStatement()'],
  ['default', 'JsDefaultClause()'],
  ['directive', 'JsDirective()'],
  ['do', 'JsDoWhileStatement()'],
  ['empty', 'JsEmptyStatement()'],
  ['enum', 'TsEnumDeclaration() as $match where { $match <: r"(?s)^enum\\b.*" }'],
  ['export', 'JsExport()'],
  ['exports', 'commonJsExportMember()'],
  ['expression', 'JsExpressionStatement()'],
  ['for', 'or { JsForStatement(), JsForInStatement(), JsForOfStatement() }'],
  ['function', 'JsFunctionDeclaration()'],
  ['function-overload', 'or { TsDeclareFunctionDeclaration(), TsDeclareStatement(declaration=TsDeclareFunctionDeclaration()) }'],
  ['if', 'JsIfStatement()'],
  ['iife', 'iifeStatement()'],
  ['import', 'JsImport()'],
  ['interface', 'TsInterfaceDeclaration()'],
  ['let', 'JsVariableStatement() as $match where { $match <: r"(?s)^let\\b.*" }'],
  ['require', 'requireDeclaration()'],
  ['return', 'JsReturnStatement()'],
  ['switch', 'JsSwitchStatement()'],
  ['throw', 'JsThrowStatement()'],
  ['try', 'or { JsTryStatement(), JsTryFinallyStatement() }'],
  ['ts-method', 'TsMethodSignatureTypeMember()'],
  ['type', 'TsTypeAliasDeclaration()'],
  ['using', 'JsVariableStatement() as $match where { $match <: r"(?s)^(?:await|using)\\b.*" }'],
  ['var', 'JsVariableStatement() as $match where { $match <: r"(?s)^var\\b.*" }'],
  ['while', 'JsWhileStatement()'],
  ['with', 'JsWithStatement()'],
])

const lineModeCategories = ['block-like', 'expression', 'return', 'export', 'var', 'let', 'const', 'using', 'type']
for (const category of lineModeCategories) {
  const pattern = categoryPatterns.get(category)
  const multiline = 'r"(?s).*[\\r\\n\\x{2028}\\x{2029}].*"'
  categoryPatterns.set(`multiline-${category}`, `and { ${pattern}, $lineMatch where { $lineMatch <: ${multiline} } }`)
  categoryPatterns.set(`singleline-${category}`, `and { ${pattern}, $lineMatch where { $lineMatch <: not ${multiline} } }`)
}

function validateRules(rules) {
  if (!Array.isArray(rules)) throw new Error('Rules must be an array.')

  return rules.map((rule, index) => {
    const label = `Rule ${index + 1}`
    if (rule === null || typeof rule !== 'object' || Array.isArray(rule)) {
      throw new Error(`${label}: expected an object with blankLine, prev, and next.`)
    }
    const { blankLine, prev, next } = rule
    if (Object.keys(rule).some(key => !['blankLine', 'prev', 'next'].includes(key))) {
      throw new Error(`${label}: expected only blankLine, prev, and next.`)
    }
    if (!['always', 'never', 'any'].includes(blankLine)) {
      throw new Error(`${label}.blankLine: expected "always", "never", or "any".`)
    }

    function selectors(value, field) {
      const names = Array.isArray(value) ? value : [value]
      if (!names.length) throw new Error(`${label}.${field}: expected at least one selector.`)
      for (const name of names) {
        if (!categoryPatterns.has(name)) {
          throw new Error(`${label}.${field}: unknown selector ${JSON.stringify(name)}.`)
        }
      }
      return names.includes('*') ? ['*'] : [...new Set(names)]
    }

    return { blankLine, prev: selectors(prev, 'prev'), next: selectors(next, 'next') }
  })
}

function compileSelector(category, variable) {
  return categoryPatterns.get(category).replaceAll('$match', `$${variable}Match`).replaceAll('$lineMatch', `$${variable}Line`)
}

function compilePolicy(rules) {
  const branches = rules.toReversed().map(({ blankLine, prev, next }, ruleIndex) => {
    const tests = [[prev, '$previous'], [next, '$current']].flatMap(([names, variable]) => {
      if (names[0] === '*') return []
      return `${variable} <: or { ${names.map((name, index) => compileSelector(name, `${variable.slice(1)}${ruleIndex}_${index}`)).join(', ')} }`
    })
    return `and { ${[...tests, `$policy = "${blankLine}"`].join(', ')} }`
  })
  return `or { ${[...branches, '$policy = "any"'].join(',\n       ')} }`
}

function compileCandidatePairs(rules) {
  const definitions = []
  const pairs = rules.filter(rule => rule.blankLine !== 'any').map(({ prev, next }, index) => {
    const [left, right] = [[prev, 'left'], [next, 'right']].map(([categories, side]) => {
      if (categories[0] === '*') return '`$_`'
      const name = `${side}Candidate${index}`
      const patterns = categories.map((category, offset) => compileSelector(category, `candidate${offset}`))
      const pattern = patterns.length === 1 ? patterns[0] : `or { ${patterns.join(', ')} }`
      definitions.push(`pattern ${name}() { ${pattern} }`)
      return `${name}()`
    })
    return `[..., ${left}, ${right}, ...]`
  })
  return { definitions: definitions.join('\n'), pattern: `or { ${pairs.join(', ')} }` }
}

function compilePrefixSkips() {
  const steps = []
  for (let size = chunkSize / 2; size >= 1; size /= 2) {
    steps.push(`$bit = $size % ${size},
  if ($bit == $size) { true } else {
    $source <: r"(?s)^.{${size}}(.*)$"($tail${size}),
    $source = $tail${size},
    $size = $bit
  },`)
  }
  return steps.join('\n  ')
}

function compileTemplate(template, rules, lineEnding, maxSize) {
  const candidatePairs = compileCandidatePairs(rules)
  const horizontal = String.raw`(?:[^\S\r\n\x{2028}\x{2029}]|\x{feff})`
  const newline = String.raw`(?:\r?\n|\x{2028}|\x{2029})`
  const space = `(?:${horizontal}|${newline})`
  const lineComment = String.raw`//[^\r\n\x{2028}\x{2029}]*`
  const blockEnd = String.raw`(?:[^*]|\*+[^*/])*\*+/`
  const blockComment = String.raw`/\*` + blockEnd
  const ordinaryBlock = String.raw`/\*(?:\*/|[^*]` + blockEnd + ')'
  const comment = `(?:${lineComment}|${blockComment})`
  const trivia = `(?:${space}|${comment})`
  const trailing = `(?:${horizontal}*(?:${lineComment}|${ordinaryBlock}))*`
  const line = `${horizontal}*${newline}`
  const blankTail = `(?:${line})+`
  const replacements = {
    POLICY: compilePolicy(rules),
    CHUNK_SIZE: chunkSize,
    CHUNKS: 'x'.repeat(Math.ceil(maxSize / chunkSize)),
    SKIP_PREFIX: compilePrefixSkips(),
    CANDIDATE_DEFINITIONS: candidatePairs.definitions,
    CANDIDATE_PAIR: candidatePairs.pattern,
    NESTED_KINDS: ['JsFunctionBody', ...Object.keys(nestedLists)].map(kind => `${kind}()`).join(', '),
    NESTED_LISTS: Object.entries(nestedLists).map(([kind, field]) => `${kind}(${field}=$body)`).join(',\n      '),
    FALLBACK_NEWLINE: lineEnding === 'crlf' ? '\r\\n' : '\\n',
    TRIVIA: String.raw`(?:${trivia}|\r)`,
    NEWLINE: newline,
    BLOCK_START: String.raw`(?s)^\{${trivia}*(.*)\}$`,
    FILE_START: String.raw`(?s)^\x{feff}?(?:#![^\r\n]*${newline})?${trivia}*(.*)$`,
    LEADING_SEMICOLON: `(?s)^.*?((?:${line})+${horizontal}*);$`,
    BLANK: `^(?:${space}*${comment})*${line}${blankTail}${trivia}*$`,
    TRIVIA_PART: `(?s)^(${space}*)(${comment}|$)(.*)$`,
    COLLAPSE_SPACE: `^(${line})${blankTail}(${horizontal}*)$`,
    AFTER_TRAILING_LINE: `^${trailing}(${horizontal}*(${newline}))${trivia}*$`,
    AFTER_TRAILING_INLINE: `^${trailing}(${horizontal}*)${trivia}*$`,
  }
  return template.replace(/__([A-Z_]+)__/gu, (_, name) => replacements[name])
}

export async function compile(rules, lineEnding = 'lf', maxSize = 1024 * 1024) {
  const policy = validateRules(rules)
  if (!Number.isSafeInteger(maxSize) || maxSize < 1 || maxSize > 0xFFFFFFFF) {
    throw new Error('files.maxSize must be a positive 32-bit integer.')
  }
  if (policy.every(rule => rule.blankLine === 'any')) return 'file(body=$root) where { false }\n'
  const template = await readFile(templatePath, 'utf8')
  return compileTemplate(template, policy, lineEnding, maxSize)
}
