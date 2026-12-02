# biome-plugin-padding

[Русский](README.ru.md) · [GitHub repository](https://github.com/Alexandrsv/biome-plugin-padding)

Configure blank lines between adjacent JavaScript and TypeScript statements, for example before a `return` or after a group of imports. The CLI reads rules from `biome.jsonc` and generates a GritQL plugin that Biome uses to report and fix spacing.

The generator requires Node.js 20 or later. The plugin has been tested with Biome 2.5.4 and 2.6.9.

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

Add the `biome-padding` comment and plugin path to the `biome.jsonc` at your project root. If you already have a `plugins` array, append the path to it.

```jsonc
{
  /* biome-padding
  [
    { "blankLine": "always", "prev": "import", "next": "*" },
    { "blankLine": "any", "prev": "import", "next": "import" },
    { "blankLine": "always", "prev": "*", "next": "return" },
    { "blankLine": "never", "prev": ["const", "let"], "next": ["const", "let"] }
  ]
  */
  "plugins": ["./.biome/padding-line-between-statements.grit"]
}
```

From the directory containing `biome.jsonc`, generate the plugin and apply fixes. Replace `./src` with the path you want to check.

```sh
npx biome-padding generate
npx biome check --write ./src
```

The example requires a blank line before a `return` that follows another statement, separates the last import from the next statement, and removes blank lines between adjacent `const` or `let` declarations.

Commit `.biome/padding-line-between-statements.grit` alongside the config so your IDE and CI can load it. Regenerate it after editing the rules. Use `npx biome check ./src` to check without writing changes, or `npx biome lint --write ./src` to apply lint fixes without running the formatter.

## Rule syntax

Each rule specifies two adjacent statements in the same scope. The last matching rule wins. In the example, the second rule overrides the first for consecutive imports.

- `prev` and `next` accept a category, an array of categories, or `"*"` to match any statement.
- `blankLine: "always"` requires at least one blank line. `"never"` removes blank lines. `"any"` cancels an earlier requirement for the pair.
- Categories include `import`, `return`, `const`, `let`, `if`, `function`, `interface`, `type`, `cjs-import`, and `cjs-export`. See the [full selector list](README.ru.md#правила).
- For supported categories, `singleline-` and `multiline-` narrow the match. For example, `multiline-return` matches only returns that span multiple lines. Format the code first if formatting may change which statements match.

The plugin supports JS, JSX, TS, and TSX. It preserves comments and keeps JSDoc with its declaration.
