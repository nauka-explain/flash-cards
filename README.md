# Экспресс-карточки v0.7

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
| `?deck=pribory-oge&sub=pribor-princip&section=optics,quantum` | только выбранные разделы (id разделов — в `sections` файла колоды) |

Полный список ссылок — в `LINKS.md`.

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

## Разделы
В колоде можно описать `sections: [{id, label, color}]`, а у карточки указать `tags: ['id']` (можно несколько).
Тогда в библиотеке появятся чипы разделов, на карточке — цветной бейдж, а в ссылке — параметр `section`.

## Что хранится в браузере
`flashcards_decks_v2`, `flashcards_draft_*` (ваши колоды и черновик), `flashcards_progress_v1` (оценки карточек авторских колод),
`flashcards_theme`, `flashcards_fs` (тема и размер шрифта), `flashcards_welcomed_v1` (приветствие уже показано).
Ключ карточки в прогрессе — хеш её текста: если вы поменяете текст карточки в колоде, прогресс по ней начнётся заново.
