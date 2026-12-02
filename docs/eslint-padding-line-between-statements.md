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
