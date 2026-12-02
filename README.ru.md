# biome-plugin-padding

[English](README.md) · [Репозиторий на GitHub](https://github.com/Alexandrsv/biome-plugin-padding)

Пустые строки между соседними инструкциями JavaScript и TypeScript в Biome.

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

В `scripts` файла `package.json` команда `init` ищет `biome check`, `biome lint` и `biome format` с флагом `--write` или `--fix` и вставляет `yarn biome-padding generate` перед первым подходящим вызовом.

```json
{
  "scripts": {
    "check:fix": "yarn biome-padding generate && biome check --write ."
  }
}
```

Для такого скрипта нужен Yarn. Благодаря `&&` Biome запустится только после успешной подготовки и возьмёт актуальные правила. Если `biome-padding.jsonc` ещё нет, действует готовый набор и `generate` сразу завершается. `init` распознаёт прямые вызовы и простые цепочки через `&&`. Скрипты без записи и команды с пайпами остаются как есть. Повторный `init` сохраняет уже добавленный вызов `generate`.

В `lint-staged` внутри `package.json` команда `init` заменяет прямые вызовы Biome с записью в строках и массивах задач.

```json
{
  "lint-staged": {
    "*.{ts,tsx}": "biome-padding staged check --write"
  }
}
```

`lint-staged` дописывает пути staged-файлов к одной команде. `biome-padding staged` передаёт эти пути и исходные флаги установленному Biome. Если есть `biome-padding.jsonc`, обёртка применяет актуальные правила через временные файлы, чтобы pre-commit не переписывал `biome.json` и не добавлял сгенерированный плагин в коммит. Задачи со своим `--config-path` остаются как есть.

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

Создайте `biome-padding.jsonc` рядом с `biome.json` или `biome.jsonc`.

```jsonc
[
  // Пустая строка перед return, если перед ним есть инструкция.
  { "prev": "*", "next": "return", "blankLine": "always" }
]
```

```sh
yarn biome-padding generate
yarn biome check --write ./src
```

Подготовленный скрипт сам обновит правила перед запуском Biome. Чтобы обновить плагин для редактора, можно вызвать `generate` отдельно. Команда записывает `.biome/padding-line-between-statements.grit` и указывает его в `plugins`. Храните сгенерированный файл вместе с конфигом Biome, чтобы его могли загрузить редактор и CI.

В VS Code включите `"source.fixAll.biome": "explicit"` в `editor.codeActionsOnSave`, чтобы применять безопасные исправления при сохранении. Если после `generate` Biome продолжает применять прежние правила, перезагрузите окно VS Code. [Настройки расширения Biome](https://biomejs.dev/reference/vscode/#fix-on-save)
