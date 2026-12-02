#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { isDeepStrictEqual } from 'node:util'
import { applyEdits, modify, parse, printParseErrorCode } from 'jsonc-parser'
import { compile, defaultRules } from './generate-padding.mjs'
import { preparePackageScripts } from './package-scripts.mjs'

const packagedRule = 'biome-plugin-padding/padding-line-between-statements'
const localRule = './.biome/padding-line-between-statements.grit'
const rulesPath = 'biome-padding.jsonc'
const previousDefaultRules = [defaultRules.at(-1), ...defaultRules.slice(0, -1)]

async function readOptionalFile(path) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

function parseConfig(source, path) {
  const errors = []
  const value = parse(source, errors, { allowTrailingComma: path.endsWith('.jsonc') })
  if (errors.length) throw new Error(`Invalid ${path}: ${printParseErrorCode(errors[0].error)}.`)
  return value
}

function pluginPath(plugin) {
  const path = typeof plugin === 'string' ? plugin : plugin?.path
  return path === localRule.slice(2) ? localRule : path
}

function runBiome(args) {
  const biome = createRequire(import.meta.url).resolve('@biomejs/biome/bin/biome')
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [biome, ...args], { stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', code => resolve(code ?? 1))
  })
}

async function runStaged(args, settings, rule) {
  // Keep the temporary config beside the project config so relative paths resolve the same way.
  const stem = `./.biome-padding-${randomUUID()}`
  const rulePath = `${stem}.grit`
  const configPath = `${stem}.jsonc`
  const plugins = settings.plugins ?? []
  let added = false
  const stagedPlugins = plugins.flatMap(plugin => {
    const path = pluginPath(plugin)
    if (path !== packagedRule && path !== localRule) return [plugin]
    if (added) return []
    added = true
    return [typeof plugin === 'string' ? rulePath : { ...plugin, path: rulePath }]
  })
  if (!added) stagedPlugins.push(rulePath)

  try {
    await writeFile(rulePath, rule, { flag: 'wx' })
    await writeFile(configPath, JSON.stringify({ ...settings, plugins: stagedPlugins }), { flag: 'wx' })
    const [subcommand, ...options] = args
    return await runBiome([subcommand, '--config-path', configPath, ...options])
  } finally {
    await Promise.all([rm(configPath, { force: true }), rm(rulePath, { force: true })])
  }
}

async function configure(command, args) {
  const json = await readOptionalFile('biome.json')
  const configPath = json === undefined ? 'biome.jsonc' : 'biome.json'
  const config = json ?? await readOptionalFile(configPath)
  if (config === undefined) throw new Error('Run from the directory containing biome.json or biome.jsonc.')

  const settings = parseConfig(config, configPath)
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error(`${configPath} must contain an object.`)
  }
  const { plugins } = settings
  if (plugins !== undefined && !Array.isArray(plugins)) throw new Error(`${configPath}: plugins must be an array.`)
  const paths = plugins?.map(pluginPath) ?? []

  let selected = packagedRule
  const source = await readOptionalFile(rulesPath)
  if (command === 'init') {
    if (source !== undefined && paths.includes(localRule)) return
  } else {
    if (source === undefined) {
      if (command === 'staged') return runBiome(args)
      if (!paths.includes(localRule)) return
      throw new Error(`Create ${rulesPath} with an array of padding rules or run init to use the bundled rules.`)
    }
    const rules = parseConfig(source, rulesPath)
    const usePackaged = isDeepStrictEqual(rules, defaultRules) || isDeepStrictEqual(rules, previousDefaultRules)
    if (command === 'staged' && usePackaged && paths.includes(packagedRule) && !paths.includes(localRule)) {
      return runBiome(args)
    }
    if (!usePackaged || command === 'staged') {
      const lineEnding = settings.javascript?.formatter?.lineEnding ?? settings.formatter?.lineEnding
      const rule = await compile(rules, lineEnding, settings.files?.maxSize)
      if (command === 'staged') return runStaged(args, settings, rule)
      selected = localRule
      if (rule !== await readOptionalFile(localRule)) {
        await mkdir('.biome', { recursive: true })
        await writeFile(localRule, rule)
      }
    }
  }

  const replaced = selected === packagedRule ? localRule : packagedRule
  const hasSelected = paths.includes(selected)
  const replacedIndex = paths.indexOf(replaced)
  if (hasSelected && replacedIndex === -1) return

  const eol = config.match(/\r?\n/u)?.[0] ?? '\n'
  const indent = config.match(/\r?\n([\t ]+)"/u)?.[1] ?? '  '
  const options = { formattingOptions: { insertSpaces: !indent.includes('\t'), tabSize: indent.length, eol } }
  let edits
  if (replacedIndex !== -1) {
    const property = ['plugins', replacedIndex]
    if (!hasSelected && typeof plugins[replacedIndex] !== 'string') property.push('path')
    edits = modify(config, property, hasSelected ? undefined : selected, options)
  } else {
    edits = modify(config, plugins ? ['plugins', -1] : ['plugins'], plugins ? selected : [selected], options)
  }
  await writeFile(configPath, applyEdits(config, edits))
}

async function init() {
  const manifestPath = 'package.json'
  const manifest = await readOptionalFile(manifestPath)
  const updated = manifest === undefined ? manifest
    : preparePackageScripts(manifest, parseConfig(manifest, manifestPath))

  await configure('init')
  try {
    const lines = defaultRules.map(({ prev, next, blankLine }) => {
      const prevJson = Array.isArray(prev)
        ? `[${prev.map(value => JSON.stringify(value)).join(', ')}]`
        : JSON.stringify(prev)
      return `  { "prev": ${prevJson}, "next": ${JSON.stringify(next)}, "blankLine": ${JSON.stringify(blankLine)} }`
    })
    await writeFile(rulesPath, `[\n${lines.join(',\n')}\n]\n`, { flag: 'wx' })
    writeSync(1, `Created ${rulesPath}.\n`)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  if (updated !== manifest) await writeFile(manifestPath, updated)
}

try {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'staged' && ['check', 'lint', 'format'].includes(args[0])) {
    if (args.some(arg => arg === '--config-path' || arg.startsWith('--config-path='))) {
      throw new Error('staged uses the project Biome configuration.')
    }
    process.exitCode = await configure(command, args)
  } else if (command === 'init' && args.length === 0) {
    await init()
  } else if (command === 'generate' && args.length === 0) {
    await configure(command)
  } else {
    throw new Error('Usage: biome-padding <init|generate|staged [check|lint|format] ...>')
  }
} catch (error) {
  writeSync(2, `biome-padding: ${error.message}\n`)
  process.exitCode = 1
}
