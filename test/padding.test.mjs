import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const musl = process.platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime
const cliPackage = `@biomejs/cli-${process.platform}-${process.arch}${musl ? '-musl' : ''}`
const biome = process.env.BIOME_BINARY ?? require.resolve(`${cliPackage}/biome${process.platform === 'win32' ? '.exe' : ''}`)
const projects = []
after(() => Promise.all(projects.map(cwd => rm(cwd, { recursive: true, force: true }))))
const generator = fileURLToPath(new URL('../src/generate-padding.mjs', import.meta.url))
const fixture = name => readFile(new URL(`fixtures/${name}`, import.meta.url), 'utf8')

const rule = (blankLine, prev, next) => ({ blankLine, prev, next })

test('Biome fixes padding before return and between repeated, nested and switch statements', async () => {
  const project = await createProject([
    rule('always', '*', 'return'),
    rule('always', 'expression', 'expression'),
    rule('never', '*', 'break'),
  ])
  for (const name of ['before-return', 'pairs']) {
    await assertFix(project, `${name}.ts`, await fixture(`${name}.input.ts`), await fixture(`${name}.expected.ts`))
  }
  await assertFix(project, 'leading-semicolon.ts', 'call()\n;[1].map(f)\n', 'call()\n\n;[1].map(f)\n')
})

test('generator applies the last matching policy, including any and selector arrays', async () => {
  const project = await createProject([
    rule('always', ['import', 'const'], '*'),
    rule('any', 'import', 'import'),
    rule('never', 'const', ['let', 'var']),
  ])
  const input = 'import a from "a";\nimport b from "b";\nconst x = 1;\n\nlet y = 2;\n'
  const expected = 'import a from "a";\nimport b from "b";\n\nconst x = 1;\nlet y = 2;\n'
  await assertFix(project, 'example.ts', input, expected, 'check')
})

test('padding preserves CRLF, JSDoc, inline comments and comment bodies', async () => {
  const project = await createProject([
    rule('always', '*', ['const', 'return']),
    rule('never', '*', 'break'),
  ], { lineEnding: 'crlf' })
  const input = [
    'start(); // trailing',
    '/** docs */',
    'const café = 1;',
    'function foo() { first(); return café; }',
    'switch (café) {',
    '  case 0:',
    '    start();',
    '',
    '    /* internal',
    '',
    '       newline */',
    '',
    '    break;',
    '}',
    '',
  ].join('\r\n')
  const expected = input
    .replace('// trailing\r\n', '// trailing\r\n\r\n')
    .replace('first(); return', 'first();\r\n\r\n return')
    .replace('start();\r\n\r\n    /*', 'start();\r\n    /*')
    .replace('newline */\r\n\r\n', 'newline */\r\n')
  await assertFix(project, 'example.ts', input, expected)
  await assertFix(project, 'inline.ts', 'function f() { call();return 1; }\r\n',
    'function f() { call();\r\n\r\nreturn 1; }\r\n')
})

test('padding fixes a pair following a long Unicode statement', async () => {
  const project = await createProject([rule('always', '*', 'return')])
  const input = `function example() { const text = "${'💡'.repeat(12_000)}";\n  return text;\n}\n`
  await assertFix(project, 'example.ts', input, input.replace('";\n', '";\n\n'))
})

test('named selectors work across JS, JSX, TS and TSX', async () => {
  const project = await createProject([
    rule('always', 'directive', 'cjs-import'),
    rule('always', 'require', ['cjs-export', 'exports']),
    rule('always', ['function-overload', 'ts-method'], ['function', 'ts-method']),
    rule('always', ['interface', 'type'], ['const', 'using']),
    rule('always', 'singleline-expression', 'multiline-return'),
    rule('always', 'case', 'default'),
    rule('always', ['iife', 'multiline-block-like'], 'expression'),
    rule('always', 'export', 'export'),
  ])
  const samples = [
    ['example.js',
      '"use strict";\nconst x = require("x").foo;\nmodule.exports = x;\n',
      '"use strict";\n\nconst x = require("x").foo;\n\nmodule.exports = x;\n'],
    ['example.jsx',
      '(() => {})();\nrender(<main />);\nif (ready) {\n  render(<aside />);\n}\nrender(<footer />);\n',
      '(() => {})();\n\nrender(<main />);\nif (ready) {\n  render(<aside />);\n}\n\nrender(<footer />);\n'],
    ['example.ts',
      'interface X {\n  first(): number;\n  second(): string;\n}\nconst a = 1;\nfunction f(x: string): string;\nfunction f(x: string) { return x; }\ntype File = unknown;\nusing file = open();\n',
      'interface X {\n  first(): number;\n\n  second(): string;\n}\n\nconst a = 1;\nfunction f(x: string): string;\n\nfunction f(x: string) { return x; }\ntype File = unknown;\n\nusing file = open();\n'],
    ['example.tsx',
      'export const a = 1;\nexport function render() {\n  tick();\n  return (\n    <div />\n  );\n}\nswitch (a) {\n  case 1:\n  default:\n    break;\n}\n',
      'export const a = 1;\n\nexport function render() {\n  tick();\n\n  return (\n    <div />\n  );\n}\nswitch (a) {\n  case 1:\n\n  default:\n    break;\n}\n'],
  ]
  for (const [file, input, expected] of samples) await assertFix(project, file, input, expected)
})

test('Biome matches control flow, declarations and CommonJS categories', async () => {
  const cases = [
    ['block', '{}'],
    ['class', 'class Example {}'],
    ['continue', 'continue;'],
    ['debugger', 'debugger;'],
    ['do', 'do {} while (flag);'],
    ['empty', ';'],
    ['enum', 'enum Example { A }'],
    ['for', 'for (const item of items) {}'],
    ['if', 'if (flag) {}'],
    ['switch', 'switch (flag) {}'],
    ['throw', 'throw error;'],
    ['try', 'try {} finally {}'],
    ['while', 'while (flag) {}'],
    ['var', 'var value = 1;'],
    ['cjs-export', 'module.exports = value;'],
    ['exports', 'exports.name = value;'],
  ]
  for (const [selector, statement] of cases) {
    const project = await createProject([rule('always', 'expression', selector)])
    const source = selector === 'continue'
      ? `while (flag) {\n  work();\n  ${statement}\n}\n`
      : `work();\n${statement}\n`
    await assertFix(project, `${selector}.ts`, source, source.replace('work();\n', 'work();\n\n'))
  }
})

test('Biome reports on disk before fixing namespaces, static blocks and function directives', async () => {
  const cwd = await createProject([rule('always', ['directive', 'expression'], ['const', 'return'])])
  const file = 'scopes.ts'
  const input = [
    'namespace Example {',
    '  work();',
    '  const value = 1;',
    '}',
    'class ExampleClass {',
    '  static {',
    '    work();',
    '    const value = 1;',
    '  }',
    '}',
    'function example() {',
    '  "use strict";',
    '  return true;',
    '}',
    '',
  ].join('\n')
  const expected = input.replaceAll('work();\n', 'work();\n\n').replace('"use strict";\n', '"use strict";\n\n')
  await writeFile(join(cwd, file), input)
  const lint = await run(biome, ['lint', file], { cwd })
  assert.equal(lint.status, 1)
  assert.equal((lint.stdout + lint.stderr).match(/Expected blank line before this statement/g)?.length, 3)
  for (let pass = 0; pass < 2; pass++) {
    const fix = await run(biome, ['check', '--write', file], { cwd })
    assert.equal(fix.status, 0, fix.stderr)
    assert.equal(await readFile(join(cwd, file), 'utf8'), expected)
  }
  assert.equal((await run(biome, ['lint', file], { cwd })).status, 0)
})

test('generator accepts an empty policy and rejects invalid rule shapes', async () => {
  const empty = await createProject([])
  const input = 'work();\nwork();\n'
  await assertFix(empty, 'empty.ts', input, input)
  for (const [invalid, message] of [
    [rule('sometimes', '*', '*'), /blankLine/],
    [rule('always', [], '*'), /prev.*at least one/],
    [rule('never', '*', { selector: 'ReturnStatement' }), /next.*unknown selector/],
  ]) {
    const cwd = await createProject([invalid], { generate: false })
    const result = await run(process.execPath, [generator, 'generate'], { cwd })
    assert.equal(result.status, 1)
    assert.match(result.stderr, message)
  }
})

test('generator rejects unknown selectors', async () => {
  const project = await createProject([rule('always', '*', 'returns')], { generate: false })
  const result = await run(process.execPath, [generator, 'generate'], { cwd: project })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /next.*returns/, JSON.stringify(result))
})

async function createProject(rules, { generate = true, lineEnding = 'lf' } = {}) {
  const cwd = await mkdtemp(join(tmpdir(), 'biome-padding-test-'))
  projects.push(cwd)
  await writeFile(join(cwd, 'biome.jsonc'), `{
  /* biome-padding
  ${JSON.stringify(rules)}
  */
  "plugins": ["./.biome/padding-line-between-statements.grit"],
  "linter": { "rules": { "preset": "none" } },
  "formatter": { "indentStyle": "space", "lineEnding": "${lineEnding}" },
  "assist": { "enabled": false }
}
`)
  if (generate) {
    const result = await run(process.execPath, [generator, 'generate'], { cwd })
    assert.equal(result.status, 0, result.stderr)
  }
  return cwd
}

async function assertFix(cwd, name, input, expected, command = 'lint') {
  for (const source of [input, expected]) {
    const result = await run(biome, [command, '--write', `--stdin-file-path=${name}`], { cwd, input: source })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, expected)
  }
}

function run(executable, args, { cwd, input }) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd, signal: AbortSignal.timeout(10000) })
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk })
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk })
    child.stdin.on('error', error => { if (error.code !== 'EPIPE') reject(error) })
    child.on('error', reject)
    child.on('close', status => resolve({ status, stdout, stderr }))
    child.stdin.end(input)
  })
}
