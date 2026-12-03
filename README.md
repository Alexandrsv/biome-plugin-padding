# biome-plugin-padding

[Русский](README.ru.md) · [GitHub repository](https://github.com/Alexandrsv/biome-plugin-padding)

Define formatting rules for blank lines between adjacent JavaScript and TypeScript statements and let Biome add or remove them automatically. This plugin is a Biome alternative to ESLint Stylistic's [`@stylistic/padding-line-between-statements`](https://eslint.style/rules/padding-line-between-statements).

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

The command adds the bundled rule to the top-level `plugins` array in `biome.json` or `biome.jsonc` and creates `biome-padding.jsonc` with the bundled rules if that file is missing. To add it by hand, append the package rule to the existing `plugins` array. The example uses `./existing-plugin.grit` as an entry already in your config.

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

The script needs Yarn. The `&&` runs Biome only after successful preparation, so it uses the current rules. The starter configuration uses the bundled plugin directly. `generate` prepares a local plugin when you change the rules. `init` recognizes direct commands and simple `&&` chains. Read-only scripts and pipelines stay as written. Running `init` again keeps an existing preparation command.

For `lint-staged` configured in `package.json`, `init` replaces direct Biome write commands inside a task string or an array of tasks.

```json
{
  "lint-staged": {
    "*.{ts,tsx}": "biome-padding staged check --write"
  }
}
```

`lint-staged` appends staged file paths to one command. `biome-padding staged` passes those paths and the original flags to the local Biome CLI. For custom rules, it uses a temporary plugin and config so the hook can apply the current rules without writing changes to `biome.json` or adding generated files to the commit. Tasks with their own `--config-path` stay as written.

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

Use `biome-padding.jsonc` to configure adjacent statements. `prev` selects the preceding statement and `next` selects the following one. `*` matches any category. Run the commands below after editing the rules.

<details>
<summary>All selectors for prev and next</summary>

**Base selectors**

`*`, `block`, `block-like`, `break`, `case`, `cjs-export`, `cjs-import`, `class`, `const`, `continue`, `debugger`, `default`, `directive`, `do`, `empty`, `enum`, `export`, `exports`, `expression`, `for`, `function`, `function-overload`, `if`, `iife`, `import`, `interface`, `let`, `require`, `return`, `switch`, `throw`, `try`, `ts-method`, `type`, `using`, `var`, `while`, `with`.

**Single-line selectors**

`singleline-block-like`, `singleline-expression`, `singleline-return`, `singleline-export`, `singleline-var`, `singleline-let`, `singleline-const`, `singleline-using`, `singleline-type`.

**Multiline selectors**

`multiline-block-like`, `multiline-expression`, `multiline-return`, `multiline-export`, `multiline-var`, `multiline-let`, `multiline-const`, `multiline-using`, `multiline-type`.

</details>

```sh
yarn biome-padding generate
yarn biome check --write ./src
```

Run a prepared npm script to regenerate the rules before Biome runs, or call `generate` directly to update the plugin for the editor. It writes `.biome/padding-line-between-statements.grit` and points `plugins` to that file. Keep the generated file with the Biome config so the editor and CI can load it.

<details>
<summary>Blank line before <code>return</code></summary>

This applies when another statement precedes `return` in the same block.

```jsonc
[
  { "prev": "*", "next": "return", "blankLine": "always" }
]
```

Before

```ts
const getValue = () => {
  prepare();
  return 42;
};
```

After

```ts
const getValue = () => {
  prepare();

  return 42;
};
```

</details>

<details>
<summary>Blank line after <code>block-like</code></summary>

`block-like` matches statements such as function declarations, `if` statements with a block, and `const` declarations initialized with an arrow function of the form `() => { … }`. In this example, a `const` initialized with an expression-bodied arrow such as `() => 42` falls outside the category.

```jsonc
[
  { "prev": "block-like", "next": "*", "blankLine": "always" }
]
```

Before

```ts
const run = () => {
  prepare();
};
run();
const answer = () => 42;
log(answer());
if (ready) {
  run();
}
finish();
```

After

```ts
const run = () => {
  prepare();
};

run();
const answer = () => 42;
log(answer());
if (ready) {
  run();
}

finish();
```

</details>

<details>
<summary>Blank line only after a multiline block</summary>

`multiline-block-like` matches a `block-like` statement that spans multiple lines. Use `singleline-block-like` for the one-line form.

```jsonc
[
  { "prev": "multiline-block-like", "next": "*", "blankLine": "always" }
]
```

Before

```ts
const one = () => { prepare(); };
one();
const two = () => {
  prepare();
};
two();
```

After

```ts
const one = () => { prepare(); };
one();
const two = () => {
  prepare();
};

two();
```

</details>

<details>
<summary>Blank line after an import group</summary>

The last matching rule wins for each adjacent pair. Here `any` preserves spacing within the group and `always` requires a blank line after it.

```jsonc
[
  { "prev": "import", "next": "*", "blankLine": "always" },
  { "prev": "import", "next": "import", "blankLine": "any" }
]
```

Before

```ts
import a from "a";
import b from "b";
run(a, b);
```

After

```ts
import a from "a";
import b from "b";

run(a, b);
```

</details>

<details>
<summary>Remove blank lines between <code>const</code> and <code>let</code></summary>

Both `prev` and `next` accept arrays of categories. Here `never` removes blank lines between adjacent declarations drawn from those arrays.

```jsonc
[
  { "prev": ["const", "let"], "next": ["const", "let"], "blankLine": "never" }
]
```

Before

```ts
const start = 1;

let count = 2;

log(start, count);
```

After

```ts
const start = 1;
let count = 2;

log(start, count);
```

</details>

For VS Code, enable `"source.fixAll.biome": "explicit"` in `editor.codeActionsOnSave` to apply safe fixes when saving. Reload the VS Code window if an open Biome session still uses the previous rules after `generate`. [Biome extension settings](https://biomejs.dev/reference/vscode/#fix-on-save)
