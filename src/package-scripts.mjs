import { applyEdits, findNodeAtLocation, parseTree } from 'jsonc-parser'

const generateCommand = 'yarn biome-padding generate'
const runner = '(?:yarn(?: (?:run|exec))?|npx|npm exec --|pnpm exec|bunx|bun run) '
const biomeCommand = new RegExp(`^(?:${runner})?(?:biome|@biomejs/biome|\\./node_modules/\\.bin/biome) (?:check|lint|format)(?= |$)`, 'u')
const paddingCommand = new RegExp(`^(?:${runner})?biome-padding generate$`, 'u')

function readCommands(script) {
  // Recognize simple commands and && chains without interpreting shell code.
  const tokens = [...script.matchAll(/[ \t]+|&&|(?:[^ \t\r\n"'\\&|;()<>`$#]+|\\[^\r\n]|"[^"$`\\\r\n]*"|'[^'\r\n]*')+/gu)]
  if (tokens.map(token => token[0]).join('') !== script) return []

  const commands = [[]]
  for (const token of tokens) {
    if (token[0] === '&&') commands.push([])
    else if (token[0].trim()) commands.at(-1).push(token)
  }
  return commands.some(command => command.length === 0) ? [] : commands
}

function writesFiles(words) {
  const head = biomeCommand.exec(words.join(' '))
  if (!head) return false
  const args = words.slice(head[0].split(' ').length)
  const separator = args.indexOf('--')
  const options = separator === -1 ? args : args.slice(0, separator)
  if (options.some(arg => arg === '--stdin-file-path' || arg.startsWith('--stdin-file-path='))) return false
  return options.includes('--write') || options.includes('--fix')
}

function prepareScript(script) {
  for (const command of readCommands(script)) {
    const words = command.map(token => token[0])
    if (paddingCommand.test(words.join(' '))) return script
    if (!writesFiles(words)) continue
    const offset = command[0].index
    return `${script.slice(0, offset)}${generateCommand} && ${script.slice(offset)}`
  }
  return script
}

function prepareStagedTask(task) {
  const commands = readCommands(task)
  if (commands.length !== 1) return task
  const words = commands[0].map(token => token[0])
  if (words[0] !== 'biome' || !writesFiles(words)) return task
  if (words.some(word => word === '--config-path' || word.startsWith('--config-path='))) return task
  const offset = commands[0][0].index
  return `${task.slice(0, offset)}biome-padding staged${task.slice(offset + 'biome'.length)}`
}

export function preparePackageScripts(source, manifest) {
  const tree = parseTree(source)
  const edits = []
  function prepare(value, path, transform) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => prepare(item, [...path, index], transform))
    }
    if (typeof value !== 'string') return
    const prepared = transform(value)
    if (prepared === value) return
    const node = findNodeAtLocation(tree, path)
    if (node?.value === value) {
      edits.push({ offset: node.offset, length: node.length, content: JSON.stringify(prepared) })
    }
  }

  for (const [section, transform] of [['scripts', prepareScript], ['lint-staged', prepareStagedTask]]) {
    const entries = manifest?.[section]
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue
    for (const [name, value] of Object.entries(entries)) prepare(value, [section, name], transform)
  }
  return applyEdits(source, edits)
}
