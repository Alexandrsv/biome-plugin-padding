import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { applyEdits, modify, parse, printParseErrorCode, visit } from 'jsonc-parser'

const ruleName = 'padding-line-between-statements'
const packagedRule = `biome-plugin-padding/${ruleName}`
const pluginPath = `./.biome/${ruleName}.grit`
const rulesPath = 'biome-padding.json'
const defaultRules = [{ blankLine: 'always', prev: '*', next: 'return' }]
const defaultMaxSize = 1024 * 1024
const templatePath = new URL('./padding.grit.template', import.meta.url)

export async function build() {
  const template = await readFile(templatePath, 'utf8')
  const source = compileTemplate(template, validateRules(defaultRules, rulesPath), 'lf', defaultMaxSize)
  const output = new URL('../dist/', import.meta.url)
  await mkdir(output, { recursive: true })
  await writeFile(new URL(`${ruleName}.grit`, output), source)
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

function parseJsonc(source, label) {
  const errors = []
  const value = parse(source, errors, { allowTrailingComma: true })
  if (errors.length) {
    throw new Error(`Invalid ${label}: ${printParseErrorCode(errors[0].error)}.`)
  }
  return value
}

function readRuleComment(source) {
  const marker = /^\/\*\s*biome-padding(?=\s|\[|\*\/)/u
  const blocks = []
  visit(source, {
    onComment(offset, length) {
      const comment = source.slice(offset, offset + length)
      if (marker.test(comment)) blocks.push(comment.replace(marker, '').slice(0, -2))
    },
  })
  if (blocks.length > 1) {
    throw new Error('Expected at most one /* biome-padding … */ comment in biome.jsonc.')
  }
  return blocks[0]
}

function validateRules(rules, sourceLabel) {
  if (!Array.isArray(rules)) throw new Error(`${sourceLabel} must contain an array.`)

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
  return `or { ${[...branches, '$policy = "any"'].join(',\n          ')} },`
}

function compileTemplate(template, rules, lineEnding, maxSize) {
  const candidates = new Set(rules.filter(rule => rule.blankLine !== 'any').flatMap(rule => rule.next))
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
    ASCII_CHUNKS: 'x'.repeat(Math.ceil(maxSize / 100000)),
    UNICODE_CHUNKS: 'x'.repeat(Math.ceil(maxSize / 4000)),
    CANDIDATE: candidates.has('*') ? '$candidate'
      : `or { ${[...candidates].map((name, index) => compileSelector(name, `candidate${index}`)).join(', ')} }`,
    FALLBACK_NEWLINE: lineEnding === 'crlf' ? '\r\\n' : '\\n',
    TRIVIA: String.raw`(?:${trivia}|\r)`,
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

async function readOptionalFile(path) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

export async function init() {
  const json = await readOptionalFile('biome.json')
  const configPath = json === undefined ? 'biome.jsonc' : 'biome.json'
  const config = json ?? await readOptionalFile(configPath)
  if (config === undefined) throw new Error('Run init from the directory containing biome.json or biome.jsonc.')

  const settings = parseJsonc(config, configPath)
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error(`${configPath} must contain an object.`)
  }
  const { javascript, formatter, files, plugins } = settings
  if (plugins !== undefined && !Array.isArray(plugins)) {
    throw new Error(`${configPath}: plugins must be an array.`)
  }

  const ruleComment = configPath === 'biome.jsonc' ? readRuleComment(config) : undefined
  const rulesSource = ruleComment ?? await readOptionalFile(rulesPath)
  const rulesLabel = ruleComment === undefined ? rulesPath : 'biome-padding comment in biome.jsonc'
  const rules = validateRules(rulesSource === undefined ? defaultRules : parseJsonc(rulesSource, rulesLabel), rulesLabel)
  const template = await readFile(templatePath, 'utf8')
  const maxSize = files?.maxSize ?? defaultMaxSize
  if (!Number.isSafeInteger(maxSize) || maxSize < 1 || maxSize > 0xFFFFFFFF) {
    throw new Error('files.maxSize must be a positive 32-bit integer.')
  }
  const lineEnding = javascript?.formatter?.lineEnding ?? formatter?.lineEnding
  const source = `// Generated by biome-padding. Edit ${ruleComment === undefined ? rulesPath : 'the biome-padding comment in biome.jsonc'}.\n`
    + (rules.some(rule => rule.blankLine !== 'any')
      ? compileTemplate(template, rules, lineEnding, maxSize)
      : 'file(body=$root) where { false }\n')
  const paths = plugins?.map(plugin => typeof plugin === 'string' ? plugin : plugin?.path) ?? []
  const hasPlugin = paths.includes(pluginPath) || paths.includes(pluginPath.slice(2))
  const packagedIndex = paths.indexOf(packagedRule)
  let updatedConfig = config
  if (!hasPlugin || packagedIndex !== -1) {
    const eol = config.match(/\r?\n/u)?.[0] ?? '\n'
    const indent = config.match(/\r?\n([\t ]+)"/u)?.[1] ?? '  '
    const options = { formattingOptions: { insertSpaces: !indent.includes('\t'), tabSize: indent.length, eol } }
    let edits
    if (packagedIndex !== -1) {
      const entry = plugins[packagedIndex]
      const property = ['plugins', packagedIndex]
      if (!hasPlugin && typeof entry !== 'string') property.push('path')
      edits = modify(config, property, hasPlugin ? undefined : pluginPath, options)
    } else {
      edits = modify(config, plugins ? ['plugins', -1] : ['plugins'], plugins ? pluginPath : [pluginPath], options)
    }
    updatedConfig = applyEdits(config, edits)
  }

  if (rulesSource === undefined) {
    await writeFile(rulesPath, `${JSON.stringify(defaultRules, null, 2)}\n`, { flag: 'wx' })
  }
  await mkdir('.biome', { recursive: true })
  await writeFile(pluginPath, source)
  if (updatedConfig !== config) await writeFile(configPath, updatedConfig)
}
