# Пустые строки между инструкциями в ESLint

Плагин `@stylistic/eslint-plugin` предоставляет правило `@stylistic/padding-line-between-statements`. Оно добавляет или удаляет пустые строки между соседними инструкциями при запуске `eslint --fix`.

## Пример для `eslint.config.mjs`

```js
import stylistic from '@stylistic/eslint-plugin'

export default [
  {
    plugins: { '@stylistic': stylistic },
    rules: {
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: '*', next: 'return' },
      ],
    },
  },
]
```

Эта настройка требует пустую строку перед `return`, если ему предшествует другая инструкция в том же блоке.

## Синтаксис

- `prev` и `next` задают типы предыдущей и следующей инструкции. Можно указать один тип (`'const'`, `'import'`, `'multiline-return'`), массив типов (`['const', 'let']`) или `'*'` для любой инструкции.
- `blankLine: 'always'` требует минимум одну пустую строку, `'never'` запрещает пустые строки, а `'any'` оставляет их на усмотрение автора.
- Если подходят несколько условий, применяется последнее.

[Документация ESLint Stylistic](https://eslint.style/rules/padding-line-between-statements)

## План плагина Biome

Разрабатываем правило на GritQL. Временный прототип на Biome 2.5.4 и 2.6.4 уже показал, что `biome check --write` может вставить и убрать пустую строку перед `return` в теле с двумя инструкциями. Следующая задача — найти точный промежуток между произвольными соседними инструкциями, даже если их текст повторяется. [Гайд Biome по плагинам](https://biomejs.dev/linter/plugins/)

### Репозиторий плагина

```text
biome-plugin/
├── package.json
├── package-lock.json
├── src/
│   ├── padding.grit.template     # поиск пар, диагностика и автофикс
│   └── generate-padding.mjs     # читает конфиг проекта и генерирует .grit
├── test/
│   ├── biome.jsonc
│   ├── padding.test.mjs
│   └── fixtures/
│       ├── before-return.input.ts
│       └── before-return.expected.ts
└── README.md
```

Первый вариант правила пишем вручную в `src/padding.grit`. После проверки поиска пар и автофикса этот файл становится шаблоном для генератора. Для старта достаточно Node.js, npm и закреплённой версии `@biomejs/biome` в `devDependencies`. Начинаем с 2.5.4 и уточняем минимальную версию по мере реализации.

`.mjs` позволяет запускать генератор напрямую без сборки. Если выберем TypeScript, исходник будет `src/generate-padding.mts`, а `bin` будет указывать на скомпилированный `dist/generate-padding.mjs`. Node 24.22.1 запускает `.mts` в исходниках проекта, но при запуске того же файла из `node_modules` выдаёт `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`. [Документация Node.js](https://nodejs.org/api/typescript.html#type-stripping-in-dependencies) · [Расширения файлов TypeScript](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html#new-file-extensions)

### Проект, где применяется плагин

```text
my-app/
├── biome.jsonc
├── .biome/
│   └── padding-line-between-statements.grit
└── src/
```

Правила проекта храним в `biome.jsonc`. Biome пока не принимает `options` для стороннего плагина, поэтому массив читает генератор из помеченного комментария. Сам Biome загружает файл по пути из `plugins`. [Конфигурация `plugins` в Biome](https://biomejs.dev/reference/configuration/#plugins)

```jsonc
{
  /* biome-padding
  [
    { "blankLine": "always", "prev": "import", "next": "*" },
    { "blankLine": "any", "prev": "import", "next": "import" },
    { "blankLine": "always", "prev": "*", "next": "return" }
  ]
  */
  "plugins": ["./.biome/padding-line-between-statements.grit"]
}
```

После изменения массива запускаем `npx biome-padding generate`. Генератор записывает `.grit` в `.biome/`. Готовый файл храним в Git, чтобы IDE и CI могли запускать Biome сразу. В соседнем локальном проекте во время разработки можно вызвать генератор напрямую из исходников, например `node ../biome-plugin/src/generate-padding.mjs generate`.

### Этапы разработки

1. **Инициализация.** Создать npm-пакет, установить Biome и подключить `src/padding.grit` через `test/biome.jsonc`. Добавить `npm test` на встроенном `node:test`.
2. **Первый сценарий.** Добавить пару файлов `before-return.input.ts` и `before-return.expected.ts`. Проверить вставку пустой строки в теле с тремя инструкциями и отсутствие правки, когда `return` стоит первым. Тест передаёт исходник в `biome lint --write --config-path=test/biome.jsonc --stdin-file-path=example.ts` и сравнивает stdout с ожидаемым файлом. Biome оставляет файл с примером на диске нетронутым. [Работа Biome со stdin](https://biomejs.dev/reference/cli/#stdin-file-pathpath-1)
3. **Поиск пары и точный автофикс.** Добавить `never`, несколько нарушений в одном списке, повторяющиеся инструкции и вложенные блоки. Расширить обход на уровень модуля и списки внутри `switch`. Менять только пробельный участок между нужными соседями. Если GritQL не сможет надёжно выделить этот участок, пересмотреть способ автофикса до разработки генератора.
4. **Генератор из `biome.jsonc`.** Проверять входной массив и поддержать категорию, массив категорий или `*` для каждого из `prev` и `next`. Сначала выбираем последнее совпавшее правило, затем проверяем пробелы. Это позволяет `any` отменить более раннее `always` или `never`. Тесты генератора проверяют тот же путь, который будет использовать установленный CLI.
5. **Покрытие категорий.** Начать с `import`, `export`, `const`, `let`, `var`, `return`, `function`, `interface`, `type` и `multiline-return`. Затем реализовать остальные именованные категории Stylistic, включая `directive`, `case` и `default`, CommonJS, перегрузки функций и варианты `singleline-*` и `multiline-*`. Сверить поведение на JS, JSX, TS и TSX, включая CRLF, несколько инструкций на одной строке и комментарии. JSDoc должен остаться рядом со своей декларацией. Первый запуск `biome check --write` исправляет все нужные пары, второй даёт пустой diff. Объектные селекторы Stylistic `{ selector, lineMode }` можно рассмотреть отдельно после именованных категорий. [Семантика ESLint Stylistic](https://eslint.style/rules/padding-line-between-statements)

### Упаковка и публикация

Для первого релиза указываем в `package.json` имя `@<npm-scope>/biome-plugin-padding` и версию `0.1.0`. Поле `bin` связывает команду `biome-padding` с `./src/generate-padding.mjs`, который начинается с `#!/usr/bin/env node`. В `files` включаем генератор и GritQL-шаблон. [Поля `files` и `bin` в npm](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#files)

1. Запустить `npm test`, затем `npm pack` и проверить список файлов в архиве. [Документация `npm pack`](https://docs.npmjs.com/cli/v11/commands/npm-pack/)
2. Установить архив в отдельный проект через `npm install -D /path/to/package.tgz`. Запустить `npx biome-padding generate` и `npx biome check --write ./src` с его собственным `biome.jsonc`.
3. Войти через `npm login` с аккаунтом с 2FA и опубликовать проверенный архив через `npm publish ./package.tgz --access public`. Пользователи установят пакет через `npm install -D @your-scope/biome-plugin-padding`. [Публичные пакеты со scope](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/) · [Документация `npm publish`](https://docs.npmjs.com/cli/v11/commands/npm-publish/)

Готовые правила для прямого подключения через `plugins` можно добавить в тот же пакет позже. Для этого публикуем `biome-manifest.json` и указанные в нём `.grit`, а потребитель подключает, например, `@your-scope/biome-plugin-padding/blank-line-before-return`. Этот способ доступен с Biome 2.6.2. [Публикация плагинов Biome](https://biomejs.dev/guides/publish-packages/#publish-biome-plugins) · [Изменения в Biome 2.6.2](https://biomejs.dev/internals/changelog/version/2-6-2/)
