# biome-plugin-padding

[Русский](README.ru.md) · [GitHub repository](https://github.com/Alexandrsv/biome-plugin-padding)

Add blank lines between adjacent JavaScript and TypeScript statements with Biome.

Loading the bundled rule by name requires Biome 2.6.2 or later. The optional CLI requires Node.js 20 or later.

## Installation and setup

```sh
npm install --save-dev biome-plugin-padding
```

```sh
yarn add --dev biome-plugin-padding
```

```sh
bun add --dev biome-plugin-padding
```

If Yarn reports that `latest` is quarantined, wait until the release meets your project's [`npmMinimalAgeGate`](https://yarnpkg.com/configuration/yarnrc#npmMinimalAgeGate). To install immediately with Yarn 4.12 or later, pass `--no-time-gate` for this command.

```sh
yarn add --dev --no-time-gate biome-plugin-padding
```

Run `init` from the directory containing `biome.json` or `biome.jsonc`.

```sh
npx biome-padding init
```

```sh
yarn biome-padding init
```

```sh
bun run biome-padding init
```

The command adds the bundled rule to the top-level `plugins` array in `biome.json` or `biome.jsonc`. To add it by hand, append the package rule to the existing `plugins` array. The example uses `./existing-plugin.grit` as an entry already in your config.

```json
{
  "formatter": { "enabled": true },
  "plugins": [
    "biome-plugin-padding/padding-line-between-statements"
  ]
}
```

In `package.json` scripts that run `biome check`, `biome lint`, or `biome format` with `--write` or `--fix`, `init` inserts `yarn biome-padding generate` before the first matching command.

```json
{
  "scripts": {
    "check:fix": "yarn biome-padding generate && biome check --write ."
  }
}
```

The script needs Yarn. The `&&` runs Biome only after successful preparation, so it uses the current rules. Without `biome-padding.jsonc`, the bundled rule is ready to use and `generate` has no work to do. `init` recognizes direct commands and simple `&&` chains. Read-only scripts and pipelines stay as written. Running `init` again keeps an existing preparation command.

For `lint-staged` configured in `package.json`, `init` replaces direct Biome write commands inside a task string or an array of tasks.

```json
{
  "lint-staged": {
    "*.{ts,tsx}": "biome-padding staged check --write"
  }
}
```

`lint-staged` appends staged file paths to one command. `biome-padding staged` passes those paths and the original flags to the local Biome CLI. If `biome-padding.jsonc` exists, it uses a temporary plugin and config so the hook can apply the current rules without writing changes to `biome.json` or adding generated files to the commit. Tasks with their own `--config-path` stay as written.

## Bundled rules

The package defines the `blankLine`, `prev`, and `next` settings internally. The bundled rule requires a blank line in these places.

- Before `return` when it follows another statement in the same block.
- After the last import in a run of consecutive imports.
- After the last directive in a prologue, such as `"use strict"` or `"use client"`.

Existing spacing within import and directive groups is preserved.

```sh
npx biome check --write ./src
```

Use `biome lint --write` to apply lint fixes without running the formatter.

## Custom rules

Create `biome-padding.jsonc` next to `biome.json` or `biome.jsonc`.

```jsonc
[
  // Require a blank line before return when it follows a statement.
  { "prev": "*", "next": "return", "blankLine": "always" }
]
```

```sh
yarn biome-padding generate
yarn biome check --write ./src
```

Run a prepared npm script to regenerate the rules before Biome runs, or call `generate` directly to update the plugin for the editor. It writes `.biome/padding-line-between-statements.grit` and points `plugins` to that file. Keep the generated file with the Biome config so the editor and CI can load it.

For VS Code, enable `"source.fixAll.biome": "explicit"` in `editor.codeActionsOnSave` to apply safe fixes when saving. Reload the VS Code window if an open Biome session still uses the previous rules after `generate`. [Biome extension settings](https://biomejs.dev/reference/vscode/#fix-on-save)
