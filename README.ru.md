# biome-plugin-padding

[English](README.md) · [Репозиторий на GitHub](https://github.com/Alexandrsv/biome-plugin-padding)

Плагин позволяет задавать правила для форматирования пустых строк между соседними инструкциями JavaScript и TypeScript и автоматически добавлять или удалять их. Это альтернатива правилу ESLint Stylistic [`@stylistic/padding-line-between-statements`](https://eslint.style/rules/padding-line-between-statements) для проектов на Biome.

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

Запустите `init` из каталога с `biome.json` или `biome.jsonc`.

```sh
npx biome-padding init
```

```sh
yarn biome-padding init
```

```sh
bun run biome-padding init
```

Команда добавит готовое правило в массив `plugins` на верхнем уровне `biome.json` или `biome.jsonc`. При ручном подключении допишите имя правила в существующий массив `plugins`. В примере `./existing-plugin.grit` обозначает плагин, который уже есть в вашем конфиге.

```json
{
  "formatter": { "enabled": true },
  "plugins": [
    "./existing-plugin.grit",
    "biome-plugin-padding/padding-line-between-statements"
  ]
}
```

`init` также создаёт `biome-padding.jsonc` с готовым набором правил, если файла ещё нет.

В `scripts` файла `package.json` команда `init` ищет `biome check`, `biome lint` и `biome format` с флагом `--write` или `--fix` и вставляет `yarn biome-padding generate` перед первым подходящим вызовом.

```json
{
  "scripts": {
    "check:fix": "yarn biome-padding generate && biome check --write ."
  }
}
```

Для такого скрипта нужен Yarn. Благодаря `&&` Biome запустится только после успешной подготовки и возьмёт актуальные правила. Стартовый конфиг использует готовый плагин из пакета. `generate` подготавливает локальный плагин после изменения правил. `init` распознаёт прямые вызовы и простые цепочки через `&&`. Скрипты без записи и команды с пайпами остаются как есть. Повторный `init` сохраняет уже добавленный вызов `generate`.

В `lint-staged` внутри `package.json` команда `init` заменяет прямые вызовы Biome с записью в строках и массивах задач.

```json
{
  "lint-staged": {
    "*.{ts,tsx}": "biome-padding staged check --write"
  }
}
```

`lint-staged` дописывает пути staged-файлов к одной команде. `biome-padding staged` передаёт эти пути и исходные флаги установленному Biome. При настроенных своих правилах обёртка применяет актуальные правила через временные файлы, чтобы pre-commit не переписывал `biome.json` и не добавлял сгенерированный плагин в коммит. Задачи со своим `--config-path` остаются как есть.

## Готовые правила

Параметры `blankLine`, `prev` и `next` заданы внутри пакета. Готовое правило требует пустую строку в трёх случаях.

- Перед `return`, если в том же блоке перед ним есть инструкция.
- После последнего импорта в группе соседних импортов.
- После последней директивы в группе, например `"use strict"` или `"use client"`.

Внутри групп импортов и директив сохраняются существующие отступы.

```sh
npx biome check --write ./src
```

Чтобы применить только исправления линтера, используйте `biome lint --write`.

## Свои правила

В `biome-padding.jsonc` укажите пары соседних инструкций. `prev` — категория предыдущей, `next` — следующей. `*` подходит для любой категории. После изменения правил запустите команды ниже.

<details>
<summary>Все значения prev и next</summary>

**Основные селекторы**

`*`, `block`, `block-like`, `break`, `case`, `cjs-export`, `cjs-import`, `class`, `const`, `continue`, `debugger`, `default`, `directive`, `do`, `empty`, `enum`, `export`, `exports`, `expression`, `for`, `function`, `function-overload`, `if`, `iife`, `import`, `interface`, `let`, `require`, `return`, `switch`, `throw`, `try`, `ts-method`, `type`, `using`, `var`, `while`, `with`.

**Однострочные**

`singleline-block-like`, `singleline-expression`, `singleline-return`, `singleline-export`, `singleline-var`, `singleline-let`, `singleline-const`, `singleline-using`, `singleline-type`.

**Многострочные**

`multiline-block-like`, `multiline-expression`, `multiline-return`, `multiline-export`, `multiline-var`, `multiline-let`, `multiline-const`, `multiline-using`, `multiline-type`.

</details>

```sh
yarn biome-padding generate
yarn biome check --write ./src
```

Подготовленный скрипт сам обновит правила перед запуском Biome. Чтобы обновить плагин для редактора, можно вызвать `generate` отдельно. Команда записывает `.biome/padding-line-between-statements.grit` и указывает его в `plugins`. Храните сгенерированный файл вместе с конфигом Biome, чтобы его могли загрузить редактор и CI.

<details>
<summary>Пустая строка перед <code>return</code></summary>

Правило срабатывает, если перед `return` в том же блоке есть инструкция.

```jsonc
[
  { "prev": "*", "next": "return", "blankLine": "always" }
]
```

До

```ts
const getValue = () => {
  prepare();
  return 42;
};
```

После

```ts
const getValue = () => {
  prepare();

  return 42;
};
```

</details>

<details>
<summary>Пустая строка после <code>block-like</code></summary>

`block-like` распознаёт инструкции с блоком в фигурных скобках. Сюда входят объявление функции, `if` с блоком или `const` со стрелочной функцией вида `() => { … }`. Стрелка с телом-выражением вроде `() => 42` в этом примере остаётся обычным объявлением `const`.

```jsonc
[
  { "prev": "block-like", "next": "*", "blankLine": "always" }
]
```

До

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

После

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
<summary>Пустая строка только после многострочного блока</summary>

`multiline-block-like` срабатывает, когда инструкция категории `block-like` занимает несколько строк. Для однострочных есть `singleline-block-like`.

```jsonc
[
  { "prev": "multiline-block-like", "next": "*", "blankLine": "always" }
]
```

До

```ts
const one = () => { prepare(); };
one();
const two = () => {
  prepare();
};
two();
```

После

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
<summary>Пустая строка после группы импортов</summary>

Для каждой пары соседних инструкций действует последнее совпавшее правило. Поэтому `any` сохраняет отступы внутри группы, а `always` требует пустую строку после неё.

```jsonc
[
  { "prev": "import", "next": "*", "blankLine": "always" },
  { "prev": "import", "next": "import", "blankLine": "any" }
]
```

До

```ts
import a from "a";
import b from "b";
run(a, b);
```

После

```ts
import a from "a";
import b from "b";

run(a, b);
```

</details>

<details>
<summary>Убрать пустые строки между <code>const</code> и <code>let</code></summary>

В `prev` и `next` можно перечислить несколько категорий. Здесь `never` убирает пустые строки между соседними объявлениями из обоих списков.

```jsonc
[
  { "prev": ["const", "let"], "next": ["const", "let"], "blankLine": "never" }
]
```

До

```ts
const start = 1;

let count = 2;

log(start, count);
```

После

```ts
const start = 1;
let count = 2;

log(start, count);
```

</details>

В VS Code включите `"source.fixAll.biome": "explicit"` в `editor.codeActionsOnSave`, чтобы применять безопасные исправления при сохранении. Если после `generate` Biome продолжает применять прежние правила, перезагрузите окно VS Code. [Настройки расширения Biome](https://biomejs.dev/reference/vscode/#fix-on-save)
