# biome-plugin-padding

Настраиваемые пустые строки между соседними инструкциями JavaScript и TypeScript. Генератор читает правила из `biome.jsonc` и создаёт GritQL-плагин. Biome показывает нарушения и применяет безопасные исправления в `biome check --write` и `biome lint --write`.

Для генератора нужен Node.js 20 или новее. Плагин проверен на Biome 2.5.4 и 2.6.9.

## Установка

```sh
npm install --save-dev @biomejs/biome@^2.5.4 @alesk/biome-plugin-padding
```

Добавьте в `biome.jsonc` комментарий `biome-padding` и подключите сгенерированный файл.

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

Запустите из каталога с `biome.jsonc`.

```sh
npx biome-padding generate
npx biome check --write ./src
```

Добавьте `.biome/padding-line-between-statements.grit` в Git вместе с конфигурацией. После изменения правил снова запустите генератор. Biome может читать готовый файл в IDE и CI.

## Правила

`prev` и `next` принимают категорию, массив категорий или `"*"`. Для каждой пары действует последнее совпавшее правило. `always` требует одну или больше пустых строк, `never` удаляет пустые строки, а `any` отменяет требования предыдущих правил для этой пары.

- Для инструкций доступны `block`, `block-like`, `break`, `case`, `class`, `const`, `continue`, `debugger`, `default`, `directive`, `do`, `empty`, `enum`, `export`, `expression`, `for`, `function`, `function-overload`, `if`, `iife`, `import`, `interface`, `let`, `return`, `switch`, `throw`, `try`, `ts-method`, `type`, `using`, `var`, `while`, `with`.
- Для CommonJS доступны `cjs-import`, `cjs-export`, `require` и `exports`.
- Префиксы `singleline-` и `multiline-` доступны для `block-like`, `expression`, `return`, `export`, `var`, `let`, `const`, `using` и `type`.

Селекторы работают с соседями в одной области. Поддерживаются файлы JS, JSX, TS и TSX, блоки, списки веток `switch` и их тела, пространства имён TS и сигнатуры методов в типах. Комментарии сохраняются, а JSDoc остаётся рядом со своей декларацией. Селекторы в виде объектов `{ selector, lineMode }` оставлены за рамками этой версии. [Справочник ESLint Stylistic](https://eslint.style/rules/padding-line-between-statements)

`biome lint --write` меняет только интервалы, выбранные плагином. Для вставки между инструкциями в одной строке плагин использует первый видимый перенос файла. Если его нет, он использует `formatter.lineEnding` или `javascript.formatter.lineEnding` из `biome.jsonc`, прочитанный при генерации. По умолчанию используется LF.

При использовании `singleline-*` и `multiline-*` форматтер может сначала изменить категорию инструкции. Если исходный код ещё не отформатирован, запустите форматирование и затем примените правило.

```sh
npx biome format --write ./src
npx biome check --write ./src
```

## Публикация 0.1.0

Из репозитория пакета.

```sh
npm ci
npm test
npm pack
tar -tzf alesk-biome-plugin-padding-0.1.0.tgz
```

Установите архив в отдельный проект, добавьте приведённый выше `biome.jsonc` и проверьте автофикс.

```sh
npm install --save-dev @biomejs/biome@2.5.4 /absolute/path/to/alesk-biome-plugin-padding-0.1.0.tgz
npx biome-padding generate
npx biome check --write ./src
npx biome check ./src
```

Опубликуйте пакет из аккаунта с доступом к scope `@alesk`. Команда `npm run release` запускает тесты перед упаковкой и публикацией.

```sh
npm login
npm run release
```
