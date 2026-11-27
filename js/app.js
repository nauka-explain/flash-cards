(function(){

/* Авторские колоды лежат в папке decks/ (см. README.md) и подгружаются
   через FlashLib (js/library.js). Здесь их нет. */

/* ============================================================
   СОСТОЯНИЕ
============================================================ */
let decks = {};                 // id -> {id,name,terms,defs,createdAt,updatedAt}
let workingTerms = [];
let workingDefs = [];

let questions = [];
let originalQuestions = [];
let currentIndex = 0;
let red = [], yellow = [], green = [];
let quizMode = '';
let currentDeckLabel = '';
let focusDeckId = null;   // колода, открытая по ссылке ?deck=...
let currentLibRef = null; // откуда запущена викторина (из библиотеки или нет)

const STORAGE_DECKS = 'flashcards_decks_v2';
const STORAGE_DRAFT_TERMS = 'flashcards_draft_terms';
const STORAGE_DRAFT_DEFS = 'flashcards_draft_defs';

/* ============================================================
   DOM
============================================================ */
const $ = id => document.getElementById(id);

const termsArea = $('termsArea'), defsArea = $('defsArea');
const termsCount = $('termsCount'), defsCount = $('defsCount');
const validationMsg = $('validationMsg');
const previewDetails = $('previewDetails'), previewBody = $('previewBody');
const deckNameInput = $('deckNameInput'), saveDeckBtn = $('saveDeckBtn');
const forwardBtn = $('forwardBtn'), reverseBtn = $('reverseBtn'), randomBtn = $('randomBtn');

const screenMenu = $('screen-menu'), screenQuiz = $('screen-quiz'), screenResults = $('screen-results');
const quizDeckNameEl = $('quizDeckName');
const progress = $('progress'), progressFill = $('progressFill');
const flashcard = $('flashcard');
const questionContent = $('questionContent'), answerContent = $('answerContent');
const showAnswerBtn = $('showAnswerBtn'), ratingRow = $('ratingRow');
const redBtn = $('redBtn'), yellowBtn = $('yellowBtn'), greenBtn = $('greenBtn');
const stopBtn = $('stopBtn');

const redNum=$('redNum'),yellowNum=$('yellowNum'),greenNum=$('greenNum');
const redPct=$('redPct'),yellowPct=$('yellowPct'),greenPct=$('greenPct');
const redList=$('redList'),yellowList=$('yellowList'),greenList=$('greenList');
const repeatWeakBtn=$('repeatWeakBtn'), repeatWeakMediumBtn=$('repeatWeakMediumBtn'), repeatAllBtn=$('repeatAllBtn'), menuBtn=$('menuBtn');

const themeToggle = $('theme-toggle');
const deckList = $('deckList');
const libraryGrid = $('libraryGrid');
const cardStage = document.querySelector('.card-stage');
const importBtn = $('importBtn'), importFile = $('importFile');

const rulesModal = $('rulesModal');
$('rulesLinkBtn').addEventListener('click', () => rulesModal.classList.add('open'));
$('rulesModalCloseBtn').addEventListener('click', () => rulesModal.classList.remove('open'));
rulesModal.addEventListener('click', (e) => { if (e.target === rulesModal) rulesModal.classList.remove('open'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') rulesModal.classList.remove('open'); });

/* ============================================================
   УТИЛИТЫ
============================================================ */
function toast(message, type){
  const stack = $('toastStack');
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' error' : '');
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 200);
  }, 2600);
}

function splitLines(text){
  return text.replace(/\r\n/g,'\n').split('\n').map(l => l.trim()).filter(l => l !== '');
}

function escapeHtml(str){
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function renderMathIn(el){
  if (window.renderMathInElement){
    try{
      window.renderMathInElement(el, {
        delimiters:[
          {left:'$$', right:'$$', display:true},
          {left:'$', right:'$', display:false}
        ],
        throwOnError:false
      });
    }catch(e){ /* ignore render errors */ }
  }
}

function fmt(str){
  return escapeHtml(String(str)).replace(/\n/g,'<br>');
}

// Заполняет сторону карточки: картинка (если есть) + текст
function setFace(el, text, img){
  const len = (text || '').length;
  el.classList.toggle('long', len > 150 && len <= 280);
  el.classList.toggle('xlong', len > 280);
  let h = '<div class="cc-inner">';
  if (img) h += `<img class="cc-img" src="${escapeHtml(img)}" alt="" draggable="false">`;
  if (text) h += `<div class="cc-text">${fmt(text)}</div>`;
  el.innerHTML = h + '</div>';
  renderMathIn(el);
}

function uid(){
  return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
}

/* ============================================================
   ХРАНИЛИЩЕ
============================================================ */
function loadDecks(){
  try{
    const raw = localStorage.getItem(STORAGE_DECKS);
    decks = raw ? JSON.parse(raw) : {};
  }catch(e){
    decks = {};
  }
}
function saveDecks(){
  try{
    localStorage.setItem(STORAGE_DECKS, JSON.stringify(decks));
  }catch(e){
    toast('Не удалось сохранить: хранилище браузера переполнено', 'error');
  }
}

function migrateOldKeys(){
  const oldTerms = localStorage.getItem('savedTerms');
  const oldDefs = localStorage.getItem('savedDefs');
  if (oldTerms && !localStorage.getItem(STORAGE_DRAFT_TERMS)){
    localStorage.setItem(STORAGE_DRAFT_TERMS, oldTerms);
  }
  if (oldDefs && !localStorage.getItem(STORAGE_DRAFT_DEFS)){
    localStorage.setItem(STORAGE_DRAFT_DEFS, oldDefs);
  }
  localStorage.removeItem('savedTerms');
  localStorage.removeItem('savedDefs');
}

function saveDraft(){
  localStorage.setItem(STORAGE_DRAFT_TERMS, termsArea.value);
  localStorage.setItem(STORAGE_DRAFT_DEFS, defsArea.value);
}

/* ============================================================
   ВКЛАДКИ / ЭКРАНЫ
============================================================ */
function showScreen(name){
  [screenMenu, screenQuiz, screenResults].forEach(s => s.classList.remove('active'));
  name.classList.add('active');
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    $('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'saved') renderDeckList();
    if (btn.dataset.tab === 'library') renderLibrary();
  });
});

/* ============================================================
   РЕДАКТОР НОВОЙ КОЛОДЫ
============================================================ */
function currentLines(){
  workingTerms = splitLines(termsArea.value);
  workingDefs = splitLines(defsArea.value);
  return {terms: workingTerms, defs: workingDefs};
}

function updateEditor(){
  const {terms, defs} = currentLines();
  termsCount.textContent = `Строк: ${terms.length}`;
  defsCount.textContent = `Строк: ${defs.length}`;

  const valid = terms.length > 0 && defs.length > 0 && terms.length === defs.length;
  forwardBtn.disabled = !valid;
  reverseBtn.disabled = !valid;
  randomBtn.disabled = !valid;
  saveDeckBtn.disabled = !valid;

  if (terms.length === 0 && defs.length === 0){
    validationMsg.textContent = 'Вставьте или впишите строки в оба поля — их число должно совпадать.';
    validationMsg.classList.remove('warn');
  } else if (terms.length !== defs.length){
    validationMsg.textContent = `Число строк не совпадает: слева ${terms.length}, справа ${defs.length}.`;
    validationMsg.classList.add('warn');
  } else {
    validationMsg.textContent = `Готово: ${terms.length} карточек.`;
    validationMsg.classList.remove('warn');
  }

  renderPreview(terms, defs);
  saveDraft();
}

function renderPreview(terms, defs){
  if (terms.length === 0 || defs.length === 0){
    previewBody.innerHTML = '<div class="preview-empty">Пока нечего показать</div>';
    return;
  }
  const n = Math.min(terms.length, defs.length);
  let rows = '';
  for (let i=0;i<n;i++){
    rows += `<tr><td>${escapeHtml(terms[i])}</td><td class="def">${escapeHtml(defs[i])}</td></tr>`;
  }
  previewBody.innerHTML = `<table class="preview-table"><tbody>${rows}</tbody></table>`;
  renderMathIn(previewBody);
}

termsArea.addEventListener('input', updateEditor);
defsArea.addEventListener('input', updateEditor);

async function pasteInto(textarea){
  try{
    const text = await navigator.clipboard.readText();
    textarea.value = text;
    updateEditor();
    toast('Вставлено из буфера обмена');
  }catch(e){
    toast('Нет доступа к буферу — вставьте вручную сочетанием Ctrl+V в поле', 'error');
    textarea.focus();
  }
}
$('pasteTermsBtn').addEventListener('click', () => pasteInto(termsArea));
$('pasteDefsBtn').addEventListener('click', () => pasteInto(defsArea));

/* ============================================================
   СОХРАНЕНИЕ / СПИСОК КОЛОД
============================================================ */
saveDeckBtn.addEventListener('click', () => {
  const {terms, defs} = currentLines();
  if (terms.length === 0 || terms.length !== defs.length) return;
  const name = deckNameInput.value.trim() || `Колода от ${new Date().toLocaleDateString('ru-RU')}`;
  const id = uid();
  decks[id] = {id, name, terms, defs, createdAt: Date.now(), updatedAt: Date.now()};
  saveDecks();
  toast(`Колода «${name}» сохранена`);
  deckNameInput.value = '';
});

function formatDate(ts){
  return new Date(ts).toLocaleDateString('ru-RU', {day:'2-digit', month:'2-digit', year:'2-digit'});
}

function renderDeckList(){
  const ids = Object.keys(decks).sort((a,b) => decks[b].updatedAt - decks[a].updatedAt);
  if (ids.length === 0){
    deckList.innerHTML = '<div class="empty-state">Пока нет сохранённых колод — создайте одну во вкладке «Новая колода»</div>';
    return;
  }
  deckList.innerHTML = '';
  ids.forEach(id => {
    const d = decks[id];
    const row = document.createElement('div');
    row.className = 'deck-row';
    row.innerHTML = `
      <div class="deck-info">
        <div class="name"></div>
        <div class="meta">${d.terms.length} карточек · обновлено ${formatDate(d.updatedAt)}</div>
      </div>
      <div class="deck-actions">
        <button class="btn" data-act="forward">Прямая</button>
        <button class="btn" data-act="reverse">Обратная</button>
        <button class="btn" data-act="random">Случайная</button>
        <button class="btn-icon" data-act="rename" title="Переименовать">✎</button>
        <button class="btn-icon" data-act="export" title="Экспорт в файл">⭳</button>
        <button class="btn-icon" data-act="delete" title="Удалить">🗑</button>
      </div>`;
    row.querySelector('.name').textContent = d.name;
    row.querySelector('[data-act="forward"]').addEventListener('click', () => startQuizFromDeck(d, 'forward'));
    row.querySelector('[data-act="reverse"]').addEventListener('click', () => startQuizFromDeck(d, 'reverse'));
    row.querySelector('[data-act="random"]').addEventListener('click', () => startQuizFromDeck(d, 'random'));
    row.querySelector('[data-act="rename"]').addEventListener('click', () => {
      const newName = prompt('Новое название колоды:', d.name);
      if (newName && newName.trim()){
        d.name = newName.trim();
        d.updatedAt = Date.now();
        saveDecks();
        renderDeckList();
      }
    });
    row.querySelector('[data-act="export"]').addEventListener('click', () => exportDeck(d));
    row.querySelector('[data-act="delete"]').addEventListener('click', () => {
      if (confirm(`Удалить колоду «${d.name}»? Это действие необратимо.`)){
        delete decks[id];
        saveDecks();
        renderDeckList();
        toast('Колода удалена');
      }
    });
    deckList.appendChild(row);
  });
}

function exportDeck(d){
  const payload = {name: d.name, terms: d.terms, defs: d.defs};
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (d.name || 'колода').replace(/[\\/:*?"<>|]/g,'_') + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

importBtn.addEventListener('click', () => importFile.click());
importFile.addEventListener('change', () => {
  const file = importFile.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.terms) || !Array.isArray(data.defs) || data.terms.length !== data.defs.length || data.terms.length === 0){
        throw new Error('bad format');
      }
      const id = uid();
      decks[id] = {id, name: data.name || 'Импортированная колода', terms: data.terms, defs: data.defs, createdAt: Date.now(), updatedAt: Date.now()};
      saveDecks();
      renderDeckList();
      toast(`Колода «${decks[id].name}» импортирована`);
    }catch(e){
      toast('Не удалось прочитать файл — проверьте формат', 'error');
    }
    importFile.value = '';
  };
  reader.readAsText(file);
});

/* ============================================================
   БИБЛИОТЕКА + ССЫЛКИ НА КОЛОДЫ
   ?deck=<id>                  — открыть авторскую колоду (список подколод)
   ?deck=<id>&sub=<id>         — сразу начать подколоду
   ?deck=<id>&sub=<id>&mode=   — forward | reverse | random
============================================================ */
const MODES = ['forward','reverse','random'];
const selectedSub = {};   // выбранная подколода в выпадающем списке: deckId -> subId
const mixSub = deck => ({id:'mix', name:'Все подколоды вместе', cards: deck.subdecks.flatMap(s => s.cards)});

function baseUrl(){ return location.href.split(/[?#]/)[0]; }

function buildLink(deckId, subId, mode){
  const p = new URLSearchParams();
  if (deckId) p.set('deck', deckId);
  if (deckId && subId) p.set('sub', subId);
  if (deckId && subId && mode && mode !== 'forward') p.set('mode', mode);
  const q = p.toString();
  return baseUrl() + (q ? '?' + q : '');
}

function setUrl(deckId, subId, mode){
  try{ history.replaceState(null, '', buildLink(deckId, subId, mode)); }catch(e){ /* file:// */ }
}

async function copyLink(url){
  try{
    await navigator.clipboard.writeText(url);
    toast('Ссылка скопирована');
  }catch(e){
    prompt('Скопируйте ссылку:', url);
  }
}

const hasImages = sub => sub.cards.some(c => c.qImg || c.aImg);

function flatLine(s){
  return String(s).replace(/^• /,'').replace(/\n• /g,'; ').replace(/\n/g,' ');
}

function openInEditor(name, cards){
  termsArea.value = cards.map(c => flatLine(c.q)).join('\n');
  defsArea.value = cards.map(c => flatLine(c.a)).join('\n');
  deckNameInput.value = name;
  updateEditor();
  document.querySelector('.tab-btn[data-tab="new"]').click();
  toast('Колода загружена в редактор');
}

function startLibSub(deck, sub, mode){
  currentLibRef = {deck: deck.id, sub: sub.id};
  selectedSub[deck.id] = sub.id;
  setUrl(deck.id, sub.id, mode);
  startQuiz(deck.flat ? deck.name : `${deck.name} · ${sub.name}`, sub.cards, mode);
}

function mkBtn(cls, text, title, fn){
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  if (title) b.title = title;
  b.addEventListener('click', fn);
  return b;
}

function subActions(deck, sub){
  const box = document.createElement('div');
  box.className = 'lib-actions';
  box.appendChild(mkBtn('btn btn-primary', 'Изучать →', '', () => startLibSub(deck, sub, 'forward')));
  box.appendChild(mkBtn('btn', 'Вперемешку', '', () => startLibSub(deck, sub, 'random')));
  if (!hasImages(sub)){
    box.appendChild(mkBtn('btn-icon', '✎', 'Открыть в редакторе', () => openInEditor(sub.name, sub.cards)));
  }
  box.appendChild(mkBtn('btn-icon', '🔗', 'Скопировать ссылку на эту колоду', () => copyLink(buildLink(deck.id, sub.id))));
  return box;
}

function renderGroup(deck){
  const card = document.createElement('div');
  card.className = 'library-card';
  const total = deck.subdecks.reduce((n,s) => n + s.cards.length, 0);
  const meta = deck.flat ? `${total} карточек` : `${deck.subdecks.length} подколод · ${total} карточек всего`;

  const head = document.createElement('div');
  head.className = 'lib-head';
  const h = document.createElement('h3');
  h.textContent = deck.name;
  head.appendChild(h);
  if (!deck.flat){
    head.appendChild(mkBtn('btn-icon', '🔗', 'Скопировать ссылку на колоду', () => copyLink(buildLink(deck.id))));
  }
  card.appendChild(head);

  const p = document.createElement('p');
  p.textContent = deck.description || '';
  card.appendChild(p);

  const m = document.createElement('div');
  m.className = 'meta';
  m.textContent = meta;
  card.appendChild(m);

  if (deck.flat){
    card.appendChild(subActions(deck, deck.subdecks[0]));
  } else {
    const sel = document.createElement('select');
    sel.className = 'sub-select';
    sel.setAttribute('aria-label', 'Подколода');
    deck.subdecks.forEach(sub => {
      const o = document.createElement('option');
      o.value = sub.id;
      o.textContent = `${sub.name} (${sub.cards.length})`;
      sel.appendChild(o);
    });
    if (deck.subdecks.length > 1){
      const o = document.createElement('option');
      o.value = 'mix';
      o.textContent = `Все подколоды вместе (${total})`;
      sel.appendChild(o);
    }
    const want = selectedSub[deck.id];
    sel.value = [...sel.options].some(o => o.value === want) ? want : deck.subdecks[0].id;

    const info = document.createElement('div');
    info.className = 'sub-info';
    const holder = document.createElement('div');

    const refresh = () => {
      selectedSub[deck.id] = sel.value;
      const sub = sel.value === 'mix' ? mixSub(deck) : deck.subdecks.find(s => s.id === sel.value);
      info.textContent = sel.value === 'mix'
        ? `${sub.cards.length} карточек из всех подколод`
        : `${sub.cards.length} карточек` + (sub.description ? ' · ' + sub.description : '');
      holder.innerHTML = '';
      holder.appendChild(subActions(deck, sub));
    };
    sel.addEventListener('change', refresh);
    refresh();
    card.appendChild(sel);
    card.appendChild(info);
    card.appendChild(holder);
  }
  libraryGrid.appendChild(card);
}

async function renderLibrary(){
  libraryGrid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Загрузка колод…</div>';
  let list = [];
  if (focusDeckId){
    const d = await FlashLib.load(focusDeckId);
    if (d) list = [d]; else focusDeckId = null;
  }
  if (!focusDeckId) list = await FlashLib.loadAll();
  libraryGrid.innerHTML = '';
  if (focusDeckId){
    const back = mkBtn('btn btn-ghost lib-back', '← Все авторские колоды', '', () => {
      focusDeckId = null;
      setUrl();
      renderLibrary();
    });
    libraryGrid.appendChild(back);
  }
  if (list.length === 0){
    libraryGrid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Колод пока нет</div>';
    return;
  }
  list.forEach(renderGroup);
}

async function bootRoute(){
  const p = new URLSearchParams(location.search);
  const deckId = p.get('deck'), subId = p.get('sub');
  const mode = MODES.includes(p.get('mode')) ? p.get('mode') : 'forward';
  if (!deckId) return;
  const deck = await FlashLib.load(deckId);
  if (!deck){
    toast(`Колода «${deckId}» не найдена`, 'error');
    setUrl();
    return;
  }
  focusDeckId = deck.id;
  document.querySelector('.tab-btn[data-tab="library"]').click();
  if (subId){
    const sub = (subId === 'mix' && !deck.flat) ? mixSub(deck) : deck.subdecks.find(x => x.id === subId);
    if (sub) startLibSub(deck, sub, mode);
    else { toast(`Подколода «${subId}» не найдена`, 'error'); setUrl(deck.id); }
  }
}

/* ============================================================
   ЗАПУСК ВИКТОРИНЫ
============================================================ */
function startQuiz(label, cards, mode){
  currentDeckLabel = label || 'Колода';
  originalQuestions = cards.map((c,i) => ({id:i, q:c.q, a:c.a, qImg:c.qImg, aImg:c.aImg}));
  runQuiz(mode, 'all');
}

// сохранённые пользователем колоды (terms/defs)
function startQuizFromDeck(deck, mode){
  currentLibRef = null;
  setUrl();
  startQuiz(deck.name, deck.terms.map((t,i) => ({q:t, a:deck.defs[i]})), mode);
}

function startQuizFromEditor(mode){
  const {terms, defs} = currentLines();
  if (terms.length === 0 || terms.length !== defs.length) return;
  currentLibRef = null;
  setUrl();
  startQuiz(deckNameInput.value.trim() || 'Новая колода', terms.map((t,i) => ({q:t, a:defs[i]})), mode);
}

forwardBtn.addEventListener('click', () => startQuizFromEditor('forward'));
reverseBtn.addEventListener('click', () => startQuizFromEditor('reverse'));
randomBtn.addEventListener('click', () => startQuizFromEditor('random'));

function runQuiz(mode, filter){
  quizMode = mode;
  questions = [...originalQuestions];

  if (filter === 'weak'){
    questions = questions.filter(q => red.includes(q.id));
  } else if (filter === 'weakMedium'){
    questions = questions.filter(q => red.includes(q.id) || yellow.includes(q.id));
  } else {
    red = []; yellow = []; green = [];
  }

  if (questions.length === 0){
    toast('Нет карточек для этого режима', 'error');
    return;
  }

  if (mode === 'reverse'){
    questions.reverse();
  } else if (mode === 'random'){
    questions = questions.sort(() => Math.random() - 0.5);
  }

  cardStage.classList.toggle('tall', questions.some(q => q.qImg || q.aImg));
  quizDeckNameEl.textContent = currentDeckLabel;
  currentIndex = 0;
  showScreen(screenQuiz);
  showNextQuestion();
}

/* ============================================================
   ЭКРАН ВИКТОРИНЫ
============================================================ */
let answerRevealed = false;

function showNextQuestion(){
  progress.textContent = `${currentIndex + 1}/${questions.length}`;
  progressFill.style.width = `${((currentIndex) / questions.length) * 100}%`;

  answerRevealed = false;
  // сброс без анимации обратного переворота
  flashcard.style.transition = 'none';
  flashcard.style.transform = '';
  flashcard.classList.remove('flipped','leaving-red','leaving-yellow','leaving-green');
  void flashcard.offsetWidth;
  flashcard.style.transition = '';
  showAnswerBtn.style.display = 'block';
  ratingRow.classList.remove('active');

  const cur = questions[currentIndex];
  setFace(questionContent, cur.q, cur.qImg);
  setFace(answerContent, cur.a, cur.aImg);

  flashcard.classList.add('entering');
  setTimeout(() => flashcard.classList.remove('entering'), 220);
}

// Клик по карточке переворачивает её в любую сторону. Кнопки оценки,
// once открыты, остаются доступны независимо от того, какая сторона
// сейчас видна — можно снова посмотреть вопрос и вернуться к ответу.
function toggleFlip(){
  flashcard.style.transform = '';
  flashcard.classList.toggle('flipped');
  if (!answerRevealed && flashcard.classList.contains('flipped')){
    answerRevealed = true;
    showAnswerBtn.style.display = 'none';
    ratingRow.classList.add('active');
  }
}
function revealAnswer(){
  if (answerRevealed) return;
  toggleFlip();
}
flashcard.addEventListener('click', () => { if (!dragMoved) toggleFlip(); });
showAnswerBtn.addEventListener('click', revealAnswer);

function updateRating(id, color){
  red = red.filter(t => t !== id);
  yellow = yellow.filter(t => t !== id);
  green = green.filter(t => t !== id);
  if (color === 'red') red.push(id);
  else if (color === 'yellow') yellow.push(id);
  else if (color === 'green') green.push(id);
}

function rate(color){
  if (!answerRevealed) return;
  updateRating(questions[currentIndex].id, color);

  flashcard.style.transform = '';
  flashcard.classList.add('leaving-' + color);
  currentIndex++;
  setTimeout(() => {
    if (currentIndex < questions.length){
      showNextQuestion();
    } else {
      progressFill.style.width = '100%';
      showResults();
    }
  }, 200);
}
redBtn.addEventListener('click', () => rate('red'));
yellowBtn.addEventListener('click', () => rate('yellow'));
greenBtn.addEventListener('click', () => rate('green'));

/* ---- Touch: swipe to flip / rate ---- */
let dragging = false, dragMoved = false, dragStartX = 0, dragStartY = 0;
const SWIPE_THRESHOLD = 70;

function cardBaseRotation(){
  return flashcard.classList.contains('flipped') ? 180 : 0;
}

flashcard.addEventListener('touchstart', (e) => {
  if (!screenQuiz.classList.contains('active')) return;
  dragging = true; dragMoved = false;
  dragStartX = e.touches[0].clientX;
  dragStartY = e.touches[0].clientY;
}, {passive:true});

flashcard.addEventListener('touchmove', (e) => {
  if (!dragging) return;
  const dx = e.touches[0].clientX - dragStartX;
  const dy = e.touches[0].clientY - dragStartY;
  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) dragMoved = true;
  if (!answerRevealed) return; // до открытия ответа карточка не тянется, только тап
  flashcard.style.transform = `rotateY(${cardBaseRotation()}deg) translate(${dx}px, ${dy*0.4}px) rotate(${dx/22}deg)`;
}, {passive:true});

flashcard.addEventListener('touchend', (e) => {
  if (!dragging) return;
  dragging = false;
  const dx = (e.changedTouches[0].clientX - dragStartX);
  const dy = (e.changedTouches[0].clientY - dragStartY);

  if (!answerRevealed){
    if (dragMoved) toggleFlip();
    return;
  }

  if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)){
    rate(dx < 0 ? 'red' : 'green');
  } else if (dy < -SWIPE_THRESHOLD && Math.abs(dy) > Math.abs(dx)){
    rate('yellow');
  } else {
    flashcard.style.transform = '';
  }
  setTimeout(() => { dragMoved = false; }, 0);
}, {passive:true});

stopBtn.addEventListener('click', () => {
  for (let i = currentIndex; i < questions.length; i++){
    updateRating(questions[i].id, 'green');
  }
  showResults();
});

/* ============================================================
   ЭКРАН РЕЗУЛЬТАТОВ
============================================================ */
function showResults(){
  showScreen(screenResults);
  const total = originalQuestions.length || 1;
  redNum.textContent = red.length;
  yellowNum.textContent = yellow.length;
  greenNum.textContent = green.length;
  redPct.textContent = Math.round((red.length/total)*100) + '%';
  yellowPct.textContent = Math.round((yellow.length/total)*100) + '%';
  greenPct.textContent = Math.round((green.length/total)*100) + '%';

  redList.innerHTML = red.map(id => `<div>${fmt(originalQuestions[id].q)}</div>`).join('') || '<div class="preview-empty">Пусто</div>';
  yellowList.innerHTML = yellow.map(id => `<div>${fmt(originalQuestions[id].q)}</div>`).join('') || '<div class="preview-empty">Пусто</div>';
  greenList.innerHTML = green.map(id => `<div>${fmt(originalQuestions[id].q)}</div>`).join('') || '<div class="preview-empty">Пусто</div>';
  renderMathIn(redList); renderMathIn(yellowList); renderMathIn(greenList);

  repeatWeakBtn.disabled = red.length === 0;
  repeatWeakMediumBtn.disabled = (red.length === 0 && yellow.length === 0);
}

repeatWeakBtn.addEventListener('click', () => runQuiz(quizMode, 'weak'));
repeatWeakMediumBtn.addEventListener('click', () => runQuiz(quizMode, 'weakMedium'));
repeatAllBtn.addEventListener('click', () => runQuiz(quizMode, 'all'));
menuBtn.addEventListener('click', () => {
  showScreen(screenMenu);
  red = []; yellow = []; green = [];
  if (currentLibRef){
    setUrl(focusDeckId);
    document.querySelector('.tab-btn[data-tab="library"]').click();
  } else {
    setUrl();
  }
  currentLibRef = null;
});

/* ============================================================
   ЗАГОЛОВОК = «НА ГЛАВНУЮ» (без экрана статистики)
============================================================ */
function goHome(){
  const siteTitle = $('siteTitle');
  siteTitle.classList.remove('pulse');
  void siteTitle.offsetWidth;
  siteTitle.classList.add('pulse');

  const libTab = document.querySelector('.tab-btn[data-tab="library"]');
  const fromLib = currentLibRef !== null || libTab.classList.contains('active');
  showScreen(screenMenu);
  red = []; yellow = []; green = [];
  currentLibRef = null;
  focusDeckId = null;
  setUrl();
  if (fromLib) libTab.click();
  window.scrollTo({top:0, behavior:'smooth'});
}
$('siteTitle').addEventListener('click', goHome);
$('siteTitle').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); goHome(); }
});

/* ============================================================
   КЛАВИАТУРА
============================================================ */
document.addEventListener('keydown', (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (tag === 'TEXTAREA' || tag === 'INPUT') return;
  if (!screenQuiz.classList.contains('active')) return;

  if (e.code === 'Space' || e.code === 'Enter'){
    e.preventDefault();
    toggleFlip();
  } else if (e.key === '1'){
    rate('green');
  } else if (e.key === '2'){
    rate('yellow');
  } else if (e.key === '3'){
    rate('red');
  } else if (e.key === 'Escape'){
    stopBtn.click();
  }
});

/* ============================================================
   ТЕМА
============================================================ */
if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches){
  document.body.classList.remove('light-theme');
  document.body.classList.add('dark-theme');
  themeToggle.checked = true;
}
themeToggle.addEventListener('change', () => {
  document.body.classList.toggle('light-theme');
  document.body.classList.toggle('dark-theme');
});

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
============================================================ */
window.addEventListener('load', () => {
  migrateOldKeys();
  loadDecks();
  const draftTerms = localStorage.getItem(STORAGE_DRAFT_TERMS);
  const draftDefs = localStorage.getItem(STORAGE_DRAFT_DEFS);
  if (draftTerms) termsArea.value = draftTerms;
  if (draftDefs) defsArea.value = draftDefs;
  updateEditor();
  renderDeckList();

  if (window.matchMedia && window.matchMedia('(pointer:coarse)').matches){
    $('frontHint').textContent = 'нажмите или смахните карточку, чтобы увидеть ответ';
    $('backHint').textContent = 'смахните влево/вправо/вверх, чтобы оценить, или нажмите, чтобы снова увидеть вопрос';
  }
  bootRoute();
});

})();
