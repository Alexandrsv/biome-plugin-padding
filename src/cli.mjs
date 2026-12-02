#!/usr/bin/env node
import { writeSync } from 'node:fs'
import { init } from './generate-padding.mjs'

try {
  if (process.argv.length !== 3 || process.argv[2] !== 'init') {
    throw new Error('Usage: biome-padding init')
  }
  await init()
} catch (error) {
  writeSync(2, `biome-padding: ${error.message}\n`)
  process.exitCode = 1
}
