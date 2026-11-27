# Экспресс-карточки

Статический сайт, без сборки. Публикуется на GitHub Pages как есть (Settings → Pages → Deploy from branch → корень).
Локально открывается двойным кликом по `index.html`.

## Структура
```
index.html            разметка
css/style.css         стили
js/app.js             интерфейс, викторина, редактор, «Мои колоды»
js/library.js         реестр и загрузка авторских колод (FlashLib)
decks/manifest.js     список колод: id + путь к файлу
decks/<колода>.js     данные одной колоды
img/<колода>/         картинки колоды
```

## Ссылки на колоды
Базовый адрес: `https://<user>.github.io/<repo>/`

| Ссылка | Что откроется |
|---|---|
| `?deck=uchenye` | колода «Ученые и открытия» со списком подколод |
| `?deck=uchenye&sub=otkrytie-uchenyj` | сразу карточки этой подколоды |
| `...&sub=otkrytie-uchenyj&mode=random` | то же вперемешку (`forward` / `reverse` / `random`) |
| `?deck=uchenye&sub=mix` | все подколоды вместе (только у колод с подколодами) |

Id колод и подколод: `uchenye` (`uchenyj-otkrytiya`, `otkrytie-uchenyj`),
`pribory-oge` (`pribor-naznachenie`, `pribor-princip`, `naznachenie-pribor`, `princip-pribor`),
`math-formulas`, `english-irregular` (у плоских колод подколода всегда `all`).
Кнопка 🔗 в библиотеке копирует нужную ссылку.

## Как добавить колоду
1. Создайте `decks/my-deck.js`:
```js
FlashLib.register({
  id: 'my-deck', name: 'Название', description: 'Описание',
  subdecks: [                       // или вместо subdecks: cards: [...]
    { id: 'a-b', name: 'A → B', cards: [
      { q: 'Вопрос', a: 'Ответ' },                       // LaTeX: $...$
      { q: 'С картинкой', qImg: 'img/my-deck/01.webp', a: 'Ответ\nвторая строка' }
    ]}
  ]
});
```
`q` — лицевая сторона, `a` — оборотная; `qImg` / `aImg` — картинка на соответствующей стороне; `\n` — перенос строки.
2. Добавьте строку `{id:'my-deck', file:'decks/my-deck.js'}` в `decks/manifest.js`.
