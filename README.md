# biome-plugin-padding

[Русский](README.ru.md) · [GitHub repository](https://github.com/Alexandrsv/biome-plugin-padding)

Configure blank lines between adjacent JavaScript and TypeScript statements, for example before a `return` or after a group of imports. Biome uses the generated GritQL plugin to report and fix spacing.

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

Enable the bundled rule in `biome.json` or `biome.jsonc`. It requires a blank line before a `return` that follows another statement.

```json
{
  "plugins": ["biome-plugin-padding/padding-line-between-statements"]
}
```

## Custom rules

To configure your own rules, run `init` from the directory containing the Biome config.

```sh
npx biome-padding init
```

```sh
yarn biome-padding init
```

```sh
bun run biome-padding init
```

The command creates `biome-padding.json` with a starter rule, generates `.biome/padding-line-between-statements.grit`, and sets its path in `plugins` in place of the bundled rule. If the selected `biome.jsonc` already has a `/* biome-padding … */` comment, `init` uses those rules. When both Biome configs exist, `biome.json` takes precedence.

Edit the rules and rerun `init` to update the plugin. For example, these rules also separate a group of imports from the following statement and remove blank lines between adjacent `const` or `let` declarations.

```json
[
  { "blankLine": "always", "prev": "import", "next": "*" },
  { "blankLine": "any", "prev": "import", "next": "import" },
  { "blankLine": "always", "prev": "*", "next": "return" },
  { "blankLine": "never", "prev": ["const", "let"], "next": ["const", "let"] }
]
```

Apply fixes with Biome. Replace `./src` with the path you want to check.

```sh
npx biome check --write ./src
```

Commit the rules and `.biome/padding-line-between-statements.grit` alongside the Biome config so your IDE and CI can load the plugin. Use `npx biome check ./src` to check without writing changes, or `npx biome lint --write ./src` to apply lint fixes without running the formatter.

## Rule syntax

Each rule specifies two adjacent statements in the same scope. The last matching rule wins. In the example, the second rule overrides the first for consecutive imports.

- `prev` and `next` accept a category, an array of categories, or `"*"` to match any statement.
- `blankLine: "always"` requires at least one blank line. `"never"` removes blank lines. `"any"` cancels an earlier requirement for the pair.
- Categories include `import`, `return`, `const`, `let`, `if`, `function`, `interface`, `type`, `cjs-import`, and `cjs-export`. See the [full selector list](README.ru.md#правила).
- For supported categories, `singleline-` and `multiline-` narrow the match. For example, `multiline-return` matches only returns that span multiple lines. Format the code first if formatting may change which statements match.

The plugin supports JS, JSX, TS, and TSX. It preserves comments and keeps JSDoc with its declaration.
