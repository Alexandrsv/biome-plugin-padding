# biome-plugin-padding

[English](README.md) · [Репозиторий на GitHub](https://github.com/Alexandrsv/biome-plugin-padding)

Настраиваемые пустые строки между соседними инструкциями JavaScript и TypeScript. Biome загружает сгенерированный GritQL-плагин, показывает нарушения и применяет безопасные исправления в `biome check --write` и `biome lint --write`.

Для подключения готового правила по имени нужен Biome 2.6.2 или новее. Для CLI нужен Node.js 20 или новее.

## Установка

```sh
npm install --save-dev biome-plugin-padding
```

```sh
yarn add --dev biome-plugin-padding
```

```sh
bun add --dev biome-plugin-padding
```

Если Yarn сообщает, что `latest` в карантине, дождитесь, пока версия достигнет минимального возраста из настройки [`npmMinimalAgeGate`](https://yarnpkg.com/configuration/yarnrc#npmMinimalAgeGate). Чтобы установить пакет сразу, в Yarn 4.12 и новее можно передать `--no-time-gate` для этой команды.

```sh
yarn add --dev --no-time-gate biome-plugin-padding
```

Подключите готовое правило в `biome.json` или `biome.jsonc`. Оно добавляет пустую строку перед `return`, если перед ним есть другая инструкция.

```json
{
  "plugins": ["biome-plugin-padding/padding-line-between-statements"]
}
```

## Свои правила

Чтобы задать свои правила, запустите `init` из каталога с конфигом Biome.

```sh
npx biome-padding init
```

```sh
yarn biome-padding init
```

```sh
bun run biome-padding init
```

Команда создаёт `biome-padding.json` со стартовым правилом, генерирует `.biome/padding-line-between-statements.grit` и записывает путь в `plugins` вместо готового правила. Если в выбранном `biome.jsonc` уже есть комментарий `/* biome-padding … */`, команда берёт правила из него. Если есть оба конфига Biome, используется `biome.json`.

После изменения правил снова запустите `init`. Например, эти правила также отделяют группу импортов от следующей инструкции и убирают пустые строки между соседними `const` или `let`.

```json
[
  { "blankLine": "always", "prev": "import", "next": "*" },
  { "blankLine": "any", "prev": "import", "next": "import" },
  { "blankLine": "always", "prev": "*", "next": "return" },
  { "blankLine": "never", "prev": ["const", "let"], "next": ["const", "let"] }
]
```

Примените исправления через Biome. Замените `./src` на нужный путь.

```sh
npx biome check --write ./src
```

Добавьте правила и `.biome/padding-line-between-statements.grit` в Git вместе с конфигом Biome. Тогда Biome сможет загрузить плагин в IDE и CI.

## Правила

`prev` и `next` принимают категорию, массив категорий или `"*"`. Для каждой пары действует последнее совпавшее правило. `always` требует одну или больше пустых строк, `never` удаляет пустые строки, а `any` отменяет требования предыдущих правил для этой пары.

- Для инструкций доступны `block`, `block-like`, `break`, `case`, `class`, `const`, `continue`, `debugger`, `default`, `directive`, `do`, `empty`, `enum`, `export`, `expression`, `for`, `function`, `function-overload`, `if`, `iife`, `import`, `interface`, `let`, `return`, `switch`, `throw`, `try`, `ts-method`, `type`, `using`, `var`, `while`, `with`.
- Для CommonJS доступны `cjs-import`, `cjs-export`, `require` и `exports`.
- Префиксы `singleline-` и `multiline-` доступны для `block-like`, `expression`, `return`, `export`, `var`, `let`, `const`, `using` и `type`.

Селекторы работают с соседями в одной области. Поддерживаются файлы JS, JSX, TS и TSX, блоки, списки веток `switch` и их тела, пространства имён TS и сигнатуры методов в типах. Комментарии сохраняются, а JSDoc остаётся рядом со своей декларацией. Селекторы в виде объектов `{ selector, lineMode }` оставлены за рамками этой версии. [Справочник ESLint Stylistic](https://eslint.style/rules/padding-line-between-statements)

`biome lint --write` меняет только интервалы, выбранные плагином. Для вставки между инструкциями в одной строке плагин использует первый видимый перенос файла. Если его нет, он использует `formatter.lineEnding` или `javascript.formatter.lineEnding` из конфига Biome, прочитанного при генерации. По умолчанию используется LF.

При использовании `singleline-*` и `multiline-*` форматтер может сначала изменить категорию инструкции. Если исходный код ещё не отформатирован, запустите форматирование и затем примените правило.

```sh
npx biome format --write ./src
npx biome check --write ./src
```
