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
let passRating = {};      // оценки текущего подхода: id -> red|yellow|green
let quizMeta = {deckId:null, sections:[]};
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
const progress = $('progress');
const pfG = $('pfG'), pfY = $('pfY'), pfR = $('pfR');
const flashcard = $('flashcard'), cardMotion = $('cardMotion');
const questionContent = $('questionContent'), answerContent = $('answerContent');
const showAnswerBtn = $('showAnswerBtn'), ratingRow = $('ratingRow');
const redBtn = $('redBtn'), yellowBtn = $('yellowBtn'), greenBtn = $('greenBtn');
const stopBtn = $('stopBtn');

const redNum=$('redNum'),yellowNum=$('yellowNum'),greenNum=$('greenNum'),grayNum=$('grayNum');
const redPct=$('redPct'),yellowPct=$('yellowPct'),greenPct=$('greenPct'),grayPct=$('grayPct');
const redList=$('redList'),yellowList=$('yellowList'),greenList=$('greenList'),grayList=$('grayList');
const repeatWeakBtn=$('repeatWeakBtn'), repeatWeakMediumBtn=$('repeatWeakMediumBtn'), repeatAllBtn=$('repeatAllBtn'), repeatSkippedBtn=$('repeatSkippedBtn'), menuBtn=$('menuBtn');

const themeBtn = $('themeBtn'), fsBtn = $('fsBtn'), fsPop = $('fsPop'), fsVal = $('fsVal'), fsMinus = $('fsMinus'), fsPlus = $('fsPlus');
const deckList = $('deckList');
const libraryGrid = $('libraryGrid');
const cardStage = document.querySelector('.card-stage');
const importBtn = $('importBtn'), importFile = $('importFile');

/* ============================================================
   ОКНА: приветствие, правила, подтверждение
============================================================ */
const welcomeModal = $('welcomeModal'), rulesModal = $('rulesModal'), confirmModal = $('confirmModal');
const modals = [welcomeModal, rulesModal, confirmModal];
const WELCOME_KEY = 'flashcards_welcomed_v1';
let confirmResolve = null;

const isTouch = () => !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
const anyModalOpen = () => modals.some(m => m.classList.contains('open'));
function openModal(m){ m.classList.add('open'); }
function markWelcomed(){ try{ localStorage.setItem(WELCOME_KEY, '1'); }catch(e){} }
function finishConfirm(v){
  const r = confirmResolve;
  confirmResolve = null;
  confirmModal.classList.remove('open');
  if (r) r(v);
}
function closeModal(m){
  if (m === confirmModal){ finishConfirm(false); return; }
  m.classList.remove('open');
  if (m === welcomeModal) markWelcomed();
}
function confirmDialog({title, html, ok = 'Да', cancel = 'Отмена'}){
  return new Promise(resolve => {
    $('confirmTitle').textContent = title;
    $('confirmBody').innerHTML = html;
    $('confirmOk').textContent = ok;
    $('confirmCancel').textContent = cancel;
    confirmResolve = resolve;
    openModal(confirmModal);
    $('confirmCancel').focus();
  });
}
$('confirmOk').addEventListener('click', () => finishConfirm(true));
$('confirmCancel').addEventListener('click', () => finishConfirm(false));
$('rulesLinkBtn').addEventListener('click', () => openModal(rulesModal));
$('rulesModalCloseBtn').addEventListener('click', () => closeModal(rulesModal));
$('welcomeCloseBtn').addEventListener('click', () => closeModal(welcomeModal));
$('helpBtn').addEventListener('click', () => openModal(welcomeModal));
modals.forEach(m => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m); }));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = modals.find(m => m.classList.contains('open'));
  if (open){ e.preventDefault(); closeModal(open); }
  else if (!fsPop.hidden){ e.preventDefault(); fsPop.hidden = true; fsBtn.setAttribute('aria-expanded','false'); }
});

/* ============================================================
   ИКОНКИ (SVG, цвет берут от текста кнопки)
============================================================ */
const svgIcon = body => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  link: svgIcon('<path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>'),
  edit: svgIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  shuffle: svgIcon('<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'),
  trash: svgIcon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
  download: svgIcon('<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
  upload: svgIcon('<path d="M12 21V9"/><path d="M7 14l5-5 5 5"/><path d="M5 3h14"/>'),
  save: svgIcon('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>'),
  reset: svgIcon('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'),
  flag: svgIcon('<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>'),
  sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>').replace('width="18" height="18"','width="20" height="20"'),
  moon: svgIcon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>').replace('width="18" height="18"','width="20" height="20"')
};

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
const SITE = 'Экспресс-карточки';
// Название вкладки: сначала колода (в вкладке видны первые ~20 символов), затем сайт.
// Если название из одного слова, добавляем пояснение «Колода «…»».
function titleLabel(s){
  s = (s || '').trim();
  return /\s/.test(s) ? s : `Колода «${s}»`;
}
function updateTitle(){
  let t;
  if (screenQuiz.classList.contains('active')) t = `${titleLabel(currentDeckLabel)} — ${SITE}`;
  else if (screenResults.classList.contains('active')) t = `Итоги: ${titleLabel(currentDeckLabel)} — ${SITE}`;
  else if (focusDeckId && FlashLib.get(focusDeckId)) t = `${FlashLib.get(focusDeckId).name} — ${SITE}`;
  else t = `${SITE} — карточки для заучивания`;
  document.title = t;
}

function showScreen(name){
  [screenMenu, screenQuiz, screenResults].forEach(s => s.classList.remove('active'));
  name.classList.add('active');
  document.body.classList.toggle('quiz-mode', name !== screenMenu);
  updateTitle();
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
        <button class="btn-icon" data-act="rename" data-tip="Переименовать" aria-label="Переименовать">${ICON.edit}</button>
        <button class="btn-icon" data-act="export" data-tip="Экспорт в файл" aria-label="Экспорт в файл">${ICON.download}</button>
        <button class="btn-icon" data-act="delete" data-tip="Удалить" aria-label="Удалить">${ICON.trash}</button>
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
    row.querySelector('[data-act="delete"]').addEventListener('click', async () => {
      const ok = await confirmDialog({title:'Удалить колоду?', html:`<p>Колода «${escapeHtml(d.name)}» будет удалена. Это действие необратимо.</p>`, ok:'Удалить', cancel:'Отмена'});
      if (ok){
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
   ПРОГРЕСС (сохраняется в браузере, только для авторских колод)
   progressDB[deckId][subId][ключ карточки] = 'g' | 'y' | 'r'
============================================================ */
const STORAGE_PROGRESS = 'flashcards_progress_v1';
let progressDB = {};
function loadProgress(){
  try{ progressDB = JSON.parse(localStorage.getItem(STORAGE_PROGRESS) || '{}') || {}; }
  catch(e){ progressDB = {}; }
}
function saveProgress(){
  try{ localStorage.setItem(STORAGE_PROGRESS, JSON.stringify(progressDB)); }catch(e){}
}
loadProgress();   // читаем сразу, не дожидаясь события load

function hashStr(s){
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
const cardKey = c => hashStr(String(c.q) + '\u0001' + String(c.a));
function getRating(deckId, sid, key){
  const d = progressDB[deckId];
  return (d && d[sid] && d[sid][key]) || null;
}
function setRating(deckId, sid, key, v){
  if (!progressDB[deckId]) progressDB[deckId] = {};
  if (!progressDB[deckId][sid]) progressDB[deckId][sid] = {};
  progressDB[deckId][sid][key] = v;
  saveProgress();
}

/* ============================================================
   АВТОРСКИЕ КОЛОДЫ + ССЫЛКИ
   ?deck=<id>                          — страница колоды
   ?deck=<id>&sub=<id>                 — сразу карточки подколоды (sub=mix — все вместе)
   ?deck=<id>&sub=<id>&section=a,b     — только выбранные разделы
   ...&mode=forward|reverse|random     — порядок
============================================================ */
const MODES = ['forward','reverse','random'];
const selTags = {};   // deckId -> [id разделов]; пусто = все разделы
const mixSub = {id:'mix', name:'Все подколоды вместе', description:''};

function baseUrl(){ return location.href.split(/[?#]/)[0]; }

function buildLink(deckId, subId, mode, tags){
  const parts = [];
  if (deckId) parts.push('deck=' + encodeURIComponent(deckId));
  if (deckId && subId) parts.push('sub=' + encodeURIComponent(subId));
  if (deckId && subId && tags && tags.length) parts.push('section=' + tags.map(encodeURIComponent).join(','));
  if (deckId && subId && mode && mode !== 'forward') parts.push('mode=' + mode);
  return baseUrl() + (parts.length ? '?' + parts.join('&') : '');
}

function setUrl(deckId, subId, mode, tags){
  try{ history.replaceState(null, '', buildLink(deckId, subId, mode, tags)); }catch(e){ /* file:// */ }
}

async function copyLink(url){
  try{
    await navigator.clipboard.writeText(url);
    toast('Ссылка скопирована');
  }catch(e){
    prompt('Скопируйте ссылку:', url);
  }
}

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

const secById = (deck, id) => (deck.sections || []).find(s => s.id === id);

// все карточки подколоды (или всех подколод) с ключами для прогресса
function cardsFor(deck, sub){
  const subs = sub.id === 'mix' ? deck.subdecks : [sub];
  const out = [];
  subs.forEach(s => s.cards.forEach(c => out.push({...c, sid:s.id, key:cardKey(c)})));
  return out;
}
// с учётом выбранных разделов
function visibleCards(deck, sub){
  const all = cardsFor(deck, sub);
  const sel = selTags[deck.id] || [];
  return sel.length ? all.filter(c => (c.tags || []).some(t => sel.includes(t))) : all;
}
function statsOf(deck, cards){
  let g = 0, y = 0, r = 0;
  cards.forEach(c => {
    const v = getRating(deck.id, c.sid, c.key);
    if (v === 'g') g++; else if (v === 'y') y++; else if (v === 'r') r++;
  });
  return {g, y, r, n:cards.length, seen:g + y + r};
}
function hasProgress(deck, sub){
  const subs = sub.id === 'mix' ? deck.subdecks : [sub];
  return subs.some(s => progressDB[deck.id] && progressDB[deck.id][s.id] && Object.keys(progressDB[deck.id][s.id]).length);
}

function startLib(deck, sub, mode, opts){
  opts = opts || {};
  let cards = visibleCards(deck, sub);
  if (opts.weak) cards = cards.filter(c => getRating(deck.id, c.sid, c.key) === 'r');
  if (!cards.length){ toast('Нет подходящих карточек', 'error'); return; }
  const tags = selTags[deck.id] || [];
  currentLibRef = {deck: deck.id, sub: sub.id};
  setUrl(deck.id, sub.id, mode, tags);
  const secLabels = tags.map(id => (secById(deck, id) || {}).label).filter(Boolean);
  const label = [deck.name, deck.flat ? null : sub.name, secLabels.length ? secLabels.join(', ') : null, opts.weak ? 'слабые' : null]
    .filter(Boolean).join(' · ');
  startQuiz(label, cards, mode, {deckId: deck.id, sections: deck.sections || []});
}

function mkBtn(cls, html, fn){
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.innerHTML = html;
  b.addEventListener('click', fn);
  return b;
}
function iconBtn(name, tip, fn, act){
  const b = mkBtn('btn-icon', ICON[name], fn);
  b.setAttribute('data-tip', tip);
  b.setAttribute('aria-label', tip);
  if (act) b.dataset.act = act;
  return b;
}

async function resetProgress(deck, sub, onDone){
  const what = (sub.id === 'mix' || deck.flat) ? deck.name : `${deck.name} · ${sub.name}`;
  const ok = await confirmDialog({
    title: 'Сбросить прогресс?',
    html: `<p>Оценки карточек в «${escapeHtml(what)}» будут удалены. Это действие необратимо.</p>`,
    ok: 'Сбросить', cancel: 'Отмена'
  });
  if (!ok) return;
  const subs = sub.id === 'mix' ? deck.subdecks : [sub];
  subs.forEach(s => { if (progressDB[deck.id]) delete progressDB[deck.id][s.id]; });
  saveProgress();
  onDone();
  toast('Прогресс сброшен');
}

function buildRow(deck, sub, onChange){
  const cards = visibleCards(deck, sub);
  const st = statsOf(deck, cards);
  const hasImg = cards.some(c => c.qImg || c.aImg);

  const row = document.createElement('div');
  row.className = 'sub-row' + (sub.id === 'mix' ? ' all' : '');

  const main = document.createElement('div');
  if (!deck.flat){
    const name = document.createElement('div');
    name.className = 'sub-name';
    name.textContent = sub.name;
    main.appendChild(name);
  }
  const meta = document.createElement('div');
  meta.className = 'sub-meta';
  const bits = [cards.length ? `${cards.length} карточек` : 'нет карточек в выбранных разделах'];
  if (st.seen) bits.push(`изучено ${st.seen}`);
  if (sub.description) bits.push(sub.description);
  meta.textContent = bits.join(' · ');
  main.appendChild(meta);
  if (st.seen){
    const bar = document.createElement('div');
    bar.className = 'sub-bar';
    bar.title = `Хорошо: ${st.g} · Средне: ${st.y} · Слабо: ${st.r} · Не изучено: ${st.n - st.seen}`;
    ['g','y','r'].forEach(k => {
      const s = document.createElement('span');
      s.className = k;
      s.style.width = (st[k] / st.n * 100) + '%';
      bar.appendChild(s);
    });
    main.appendChild(bar);
  }
  row.appendChild(main);

  const act = document.createElement('div');
  act.className = 'lib-actions';
  // «Изучать»; если есть слабые карточки, справа к кнопке прирастает красный квадрат с их числом
  const split = document.createElement('div');
  split.className = 'split' + (st.r ? ' has-weak' : '');
  const go = mkBtn('btn btn-primary', 'Изучать', () => startLib(deck, sub, 'forward'));
  go.disabled = !cards.length;
  split.appendChild(go);
  if (st.r){
    const wb = mkBtn('btn-weak', String(st.r), () => startLib(deck, sub, 'random', {weak:true}));
    wb.setAttribute('data-tip', `Слабые карточки: ${st.r}`);
    wb.setAttribute('aria-label', `Учить только слабые карточки (${st.r})`);
    split.appendChild(wb);
  }
  act.appendChild(split);
  const sh = iconBtn('shuffle', 'Вперемешку', () => startLib(deck, sub, 'random'));
  sh.disabled = !cards.length;
  act.appendChild(sh);
  if (!hasImg && cards.length) act.appendChild(iconBtn('edit', 'Открыть в редакторе', () => openInEditor(sub.id === 'mix' || deck.flat ? deck.name : sub.name, cards), 'edit'));
  act.appendChild(iconBtn('link', 'Скопировать ссылку', () => copyLink(buildLink(deck.id, sub.id, null, selTags[deck.id] || []))));
  if (hasProgress(deck, sub)) act.appendChild(iconBtn('reset', 'Сбросить прогресс', () => resetProgress(deck, sub, onChange), 'reset'));
  row.appendChild(act);
  return row;
}

function toggleSection(deck, id){
  const all = (deck.sections || []).map(s => s.id);
  const cur = selTags[deck.id] || [];
  let next;
  if (cur.length === 0) next = [id];
  else if (cur.includes(id)) next = cur.filter(x => x !== id);
  else next = [...cur, id];
  if (next.length === all.length) next = [];
  selTags[deck.id] = next;
}

function renderGroup(deck){
  const card = document.createElement('div');
  card.className = 'library-card' + (deck.flat ? ' flat' : '');

  const head = document.createElement('div');
  head.className = 'lib-head';
  const h = document.createElement('h3');
  h.textContent = deck.name;
  head.appendChild(h);
  head.appendChild(iconBtn('link', 'Скопировать ссылку на колоду', () => copyLink(buildLink(deck.id))));
  card.appendChild(head);

  const p = document.createElement('p');
  p.textContent = deck.description || '';
  card.appendChild(p);

  const meta = document.createElement('div');
  meta.className = 'meta';
  card.appendChild(meta);

  const chips = document.createElement('div');
  chips.className = 'sections';
  card.appendChild(chips);

  const list = document.createElement('div');
  list.className = 'subs';
  card.appendChild(list);

  const refresh = () => {
    const sel = selTags[deck.id] || [];
    const shown = deck.subdecks.reduce((n, s) => n + visibleCards(deck, s).length, 0);
    const total = deck.subdecks.reduce((n, s) => n + s.cards.length, 0);
    const base = deck.flat ? `${shown} карточек` : `${deck.subdecks.length} подколод · ${shown} карточек`;
    meta.textContent = sel.length ? `${base} (выбрано из ${total})` : base;

    chips.innerHTML = '';
    chips.hidden = !(deck.sections && deck.sections.length);
    if (deck.sections && deck.sections.length){
      const lab = document.createElement('span');
      lab.className = 'sec-label';
      lab.textContent = 'Разделы:';
      chips.appendChild(lab);
      const all = mkBtn('chip all' + (sel.length ? '' : ' on'), 'Все', () => { selTags[deck.id] = []; refresh(); });
      chips.appendChild(all);
      deck.sections.forEach(s => {
        const c = mkBtn('chip' + (sel.includes(s.id) ? ' on' : ''), `<i></i>${escapeHtml(s.label)}`, () => { toggleSection(deck, s.id); refresh(); });
        c.style.setProperty('--c', s.color);
        c.setAttribute('aria-pressed', sel.includes(s.id) ? 'true' : 'false');
        chips.appendChild(c);
      });
    }

    list.innerHTML = '';
    deck.subdecks.forEach(sub => list.appendChild(buildRow(deck, sub, refresh)));
    const hasMix = deck.subdecks.length > 1;
    if (hasMix) list.appendChild(buildRow(deck, mixSub, refresh));
    // подколоды делят высоту поровну, строка «все вместе» — по содержимому: карточки разных колод выравниваются
    list.style.gridTemplateRows = deck.flat ? '' : `repeat(${Math.ceil(deck.subdecks.length / 2)}, 1fr)` + (hasMix ? ' auto' : '');
  };
  refresh();
  libraryGrid.appendChild(card);
}

async function renderLibrary(){
  libraryGrid.innerHTML = '<div class="empty-state">Загрузка колод…</div>';
  let list = [];
  if (focusDeckId){
    const d = await FlashLib.load(focusDeckId);
    if (d) list = [d]; else focusDeckId = null;
  }
  if (!focusDeckId) list = await FlashLib.loadAll();
  libraryGrid.innerHTML = '';
  if (focusDeckId){
    libraryGrid.appendChild(mkBtn('btn btn-ghost lib-back', 'Все авторские колоды', () => {
      focusDeckId = null;
      setUrl();
      renderLibrary();
    }));
  }
  if (list.length === 0){
    libraryGrid.innerHTML = '<div class="empty-state">Колод пока нет</div>';
    return;
  }
  list.forEach(renderGroup);
  updateTitle();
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
  const secParam = p.get('section');
  if (secParam){
    selTags[deck.id] = secParam.split(',').map(s => s.trim()).filter(id => secById(deck, id));
  }
  focusDeckId = deck.id;
  document.querySelector('.tab-btn[data-tab="library"]').click();
  if (subId){
    const sub = (subId === 'mix' && !deck.flat) ? mixSub : deck.subdecks.find(x => x.id === subId);
    if (sub) startLib(deck, sub, mode);
    else { toast(`Подколода «${subId}» не найдена`, 'error'); setUrl(deck.id); }
  }
}

/* ============================================================
   ЗАПУСК ВИКТОРИНЫ
============================================================ */
function startQuiz(label, cards, mode, meta){
  currentDeckLabel = label || 'Колода';
  quizMeta = meta || {deckId:null, sections:[]};
  originalQuestions = cards.map((c,i) => ({id:i, q:c.q, a:c.a, qImg:c.qImg, aImg:c.aImg, tags:c.tags || [], sid:c.sid, key:c.key}));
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
  } else if (filter === 'skipped'){
    const rated = new Set([...red, ...yellow, ...green]);
    questions = questions.filter(q => !rated.has(q.id));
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

  passRating = {};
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
  updateBar();

  answerRevealed = false;
  // Сброс карточки без анимации (иначе она на миг «переворачивается» обратно)
  cardMotion.classList.add('no-anim');
  cardMotion.classList.remove('leaving','dragging','snap');
  cardMotion.style.translate = '';
  cardMotion.style.rotate = '';
  cardMotion.style.removeProperty('--tint-c');
  cardMotion.style.removeProperty('--tint-o');
  cardMotion.style.removeProperty('--ex');
  cardMotion.style.removeProperty('--ey');
  flashcard.classList.remove('flipped');
  showAnswerBtn.classList.remove('gone');
  ratingRow.classList.remove('active');

  const cur = questions[currentIndex];
  setFace(questionContent, cur.q, cur.qImg);
  setFace(answerContent, cur.a, cur.aImg);
  renderBadges(cur);

  cardMotion.classList.add('entering');
  requestAnimationFrame(() => requestAnimationFrame(() => cardMotion.classList.remove('no-anim')));
  setTimeout(() => cardMotion.classList.remove('entering'), 230);
}

// Клик по карточке переворачивает её в любую сторону. Кнопки оценки,
// once открыты, остаются доступны независимо от того, какая сторона
// сейчас видна — можно снова посмотреть вопрос и вернуться к ответу.
function toggleFlip(){
  flashcard.classList.toggle('flipped');
  if (!answerRevealed && flashcard.classList.contains('flipped')){
    answerRevealed = true;
    showAnswerBtn.classList.add('gone');
    ratingRow.classList.add('active');
  }
}
function revealAnswer(){
  if (answerRevealed) return;
  toggleFlip();
}
flashcard.addEventListener('click', () => { if (!dragMoved) toggleFlip(); });
showAnswerBtn.addEventListener('click', revealAnswer);

function updateBar(){
  const n = questions.length || 1;
  let g = 0, y = 0, r = 0;
  questions.forEach(q => {
    const c = passRating[q.id];
    if (c === 'green') g++; else if (c === 'yellow') y++; else if (c === 'red') r++;
  });
  pfG.style.width = (g / n * 100) + '%';
  pfY.style.width = (y / n * 100) + '%';
  pfR.style.width = (r / n * 100) + '%';
}

function renderBadges(cur){
  const secs = quizMeta.sections || [];
  const html = (cur.tags || []).slice(0, 2).map(id => {
    const s = secs.find(x => x.id === id);
    return s ? `<span class="sec-badge" style="--c:${s.color}"><i></i>${escapeHtml(s.label)}</span>` : '';
  }).join('');
  $('qBadges').innerHTML = html;
  $('aBadges').innerHTML = html;
}

function updateRating(id, color){
  red = red.filter(t => t !== id);
  yellow = yellow.filter(t => t !== id);
  green = green.filter(t => t !== id);
  if (color === 'red') red.push(id);
  else if (color === 'yellow') yellow.push(id);
  else if (color === 'green') green.push(id);
}

const TINT = {green:'#4a9a63', yellow:'#d3a62f', red:'#cf5446'};
const ratingBtns = {red:redBtn, yellow:yellowBtn, green:greenBtn};
function pressAnim(el){
  el.classList.remove('pressed');
  void el.offsetWidth;
  el.classList.add('pressed');
  setTimeout(() => el.classList.remove('pressed'), 260);
}
let rating = false;

function rate(color, swipe){
  if (!answerRevealed || rating) return;
  rating = true;
  pressAnim(ratingBtns[color]);
  const cur = questions[currentIndex];
  updateRating(cur.id, color);
  passRating[cur.id] = color;
  if (quizMeta.deckId && cur.sid && cur.key) setRating(quizMeta.deckId, cur.sid, cur.key, color[0]);
  updateBar();

  // улёт карточки: после свайпа — дальше по ходу движения, после кнопки — небольшой сдвиг
  const ex = swipe ? swipe.ex : ({red:-44, green:44, yellow:0})[color];
  const ey = swipe ? swipe.ey : (color === 'yellow' ? -32 : 0);
  cardMotion.style.setProperty('--ex', ex + 'px');
  cardMotion.style.setProperty('--ey', ey + 'px');
  cardMotion.style.setProperty('--tint-c', TINT[color]);
  cardMotion.style.setProperty('--tint-o', swipe ? '0.4' : '0.3');
  cardMotion.classList.remove('dragging', 'snap');
  cardMotion.classList.add('leaving');
  currentIndex++;
  setTimeout(() => {
    rating = false;
    if (currentIndex < questions.length) showNextQuestion();
    else showResults();
  }, 200);
}
redBtn.addEventListener('click', () => rate('red'));
yellowBtn.addEventListener('click', () => rate('yellow'));
greenBtn.addEventListener('click', () => rate('green'));

/* ---- Касания: смахивание для оценки (вправо — хорошо, влево — плохо, вверх — средне) ----
   Двигаем обёртку свойствами translate/rotate (а не transform карточки):
   они не конфликтуют с 3D-переворотом, без transition во время движения, а
   touch-action:none не даёт странице прокручиваться под пальцем. */
let dragging = false, dragMoved = false, dragStartX = 0, dragStartY = 0;
let dragDx = 0, dragDy = 0, dragRaf = 0;
const SWIPE_THRESHOLD = 70;

function dragDirection(dx, dy){
  if (Math.abs(dy) > Math.abs(dx) && dy < 0) return 'yellow';
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'green' : 'red';
  return null;
}

function paintDrag(){
  dragRaf = 0;
  cardMotion.style.translate = `${dragDx}px ${dragDy * 0.35}px`;
  cardMotion.style.rotate = `${dragDx / 28}deg`;
  const dir = dragDirection(dragDx, dragDy);
  const dist = dir === 'yellow' ? -dragDy : Math.abs(dragDx);
  cardMotion.style.setProperty('--tint-c', dir ? TINT[dir] : 'transparent');
  cardMotion.style.setProperty('--tint-o', String(Math.min(1, dist / SWIPE_THRESHOLD) * 0.4));
}

function snapBack(){
  if (dragRaf){ cancelAnimationFrame(dragRaf); dragRaf = 0; }
  cardMotion.classList.remove('dragging');
  cardMotion.classList.add('snap');
  cardMotion.style.translate = '';
  cardMotion.style.rotate = '';
  cardMotion.style.setProperty('--tint-o', '0');
  setTimeout(() => cardMotion.classList.remove('snap'), 240);
}

cardMotion.addEventListener('touchstart', (e) => {
  if (!screenQuiz.classList.contains('active') || rating) return;
  dragging = true; dragMoved = false;
  dragDx = 0; dragDy = 0;
  dragStartX = e.touches[0].clientX;
  dragStartY = e.touches[0].clientY;
  cardMotion.classList.remove('snap');
  cardMotion.classList.add('dragging');
}, {passive:true});

cardMotion.addEventListener('touchmove', (e) => {
  if (!dragging) return;
  const dx = e.touches[0].clientX - dragStartX;
  const dy = e.touches[0].clientY - dragStartY;
  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) dragMoved = true;
  if (e.cancelable && dragMoved) e.preventDefault();
  if (!answerRevealed) return; // до открытия ответа карточка не тянется, только тап/смах = переворот
  dragDx = dx; dragDy = dy;
  if (!dragRaf) dragRaf = requestAnimationFrame(paintDrag);
}, {passive:false});

cardMotion.addEventListener('touchend', (e) => {
  if (!dragging) return;
  dragging = false;
  const dx = e.changedTouches[0].clientX - dragStartX;
  const dy = e.changedTouches[0].clientY - dragStartY;
  if (dragRaf){ cancelAnimationFrame(dragRaf); dragRaf = 0; }
  cardMotion.classList.remove('dragging');

  if (!answerRevealed){
    if (dragMoved) toggleFlip();
  } else {
    let dir = null;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) dir = dx > 0 ? 'green' : 'red';
    else if (dy < -SWIPE_THRESHOLD && Math.abs(dy) > Math.abs(dx)) dir = 'yellow';
    if (dir){
      // фиксируем положение, с которого карточка улетит
      cardMotion.style.translate = `${dx}px ${dy * 0.35}px`;
      cardMotion.style.rotate = `${dx / 28}deg`;
      rate(dir, {ex: dx * 1.6, ey: dy * 0.6});
    } else {
      snapBack();
    }
  }
  setTimeout(() => { dragMoved = false; }, 350);
}, {passive:true});

cardMotion.addEventListener('touchcancel', () => {
  if (!dragging) return;
  dragging = false;
  snapBack();
  setTimeout(() => { dragMoved = false; }, 350);
}, {passive:true});

// Досрочное завершение: непросмотренные карточки НЕ засчитываются как «Хорошо»
stopBtn.addEventListener('click', () => showResults());

/* ============================================================
   ЭКРАН РЕЗУЛЬТАТОВ
============================================================ */
function showResults(){
  showScreen(screenResults);
  const total = originalQuestions.length || 1;
  const rated = new Set([...red, ...yellow, ...green]);
  const gray = originalQuestions.filter(q => !rated.has(q.id)).map(q => q.id);
  redNum.textContent = red.length;
  yellowNum.textContent = yellow.length;
  greenNum.textContent = green.length;
  grayNum.textContent = gray.length;
  const pct = n => Math.round((n / total) * 100) + '%';
  redPct.textContent = pct(red.length);
  yellowPct.textContent = pct(yellow.length);
  greenPct.textContent = pct(green.length);
  grayPct.textContent = pct(gray.length);

  const list = ids => ids.map(id => `<div>${fmt(originalQuestions[id].q)}</div>`).join('') || '<div class="preview-empty">Пусто</div>';
  redList.innerHTML = list(red);
  yellowList.innerHTML = list(yellow);
  greenList.innerHTML = list(green);
  grayList.innerHTML = list(gray);
  [redList, yellowList, greenList, grayList].forEach(renderMathIn);
  $('grayPanel').hidden = gray.length === 0;
  repeatSkippedBtn.hidden = gray.length === 0;

  repeatWeakBtn.disabled = red.length === 0;
  repeatWeakMediumBtn.disabled = (red.length === 0 && yellow.length === 0);
}

repeatWeakBtn.addEventListener('click', () => runQuiz(quizMode, 'weak'));
repeatWeakMediumBtn.addEventListener('click', () => runQuiz(quizMode, 'weakMedium'));
repeatAllBtn.addEventListener('click', () => runQuiz(quizMode, 'all'));
repeatSkippedBtn.addEventListener('click', () => runQuiz(quizMode, 'skipped'));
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
async function goHome(){
  const siteTitle = $('siteTitle');
  siteTitle.classList.remove('pulse');
  void siteTitle.offsetWidth;
  siteTitle.classList.add('pulse');

  // идёт подход и уже оценено заметное число карточек — спросим, чтобы не потерять статистику
  if (screenQuiz.classList.contains('active')){
    const rated = Object.keys(passRating).length;
    const need = Math.min(10, Math.ceil(questions.length / 2));
    if (rated >= need){
      const saved = quizMeta.deckId ? '<p>Оценки карточек авторских колод уже сохранены.</p>' : '';
      const ok = await confirmDialog({
        title: 'Выйти на главную?',
        html: `<p>Статистика этого подхода (оценено ${rated} из ${questions.length}) будет потеряна.</p>
               <p>Чтобы увидеть статистику, завершите подход досрочно: ${isTouch() ? 'кнопка «Завершить досрочно» под карточкой' : 'клавиша <span class="k">Esc</span> или кнопка «Завершить досрочно»'}.</p>${saved}`,
        ok: 'На главную', cancel: 'Остаться'
      });
      if (!ok) return;
    }
  }

  const libTab = document.querySelector('.tab-btn[data-tab="library"]');
  const fromLib = currentLibRef !== null || libTab.classList.contains('active');
  showScreen(screenMenu);
  red = []; yellow = []; green = [];
  currentLibRef = null;
  focusDeckId = null;
  setUrl();
  updateTitle();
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
  if (e.defaultPrevented || anyModalOpen()) return;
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
const THEME_KEY = 'flashcards_theme';
function applyTheme(dark){
  document.body.classList.toggle('dark-theme', dark);
  document.body.classList.toggle('light-theme', !dark);
  themeBtn.innerHTML = dark ? ICON.sun : ICON.moon;
  themeBtn.setAttribute('data-tip', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
}
let savedTheme = null;
try{ savedTheme = localStorage.getItem(THEME_KEY); }catch(e){}
applyTheme(savedTheme ? savedTheme === 'dark'
  : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches));
themeBtn.addEventListener('click', () => {
  const dark = !document.body.classList.contains('dark-theme');
  applyTheme(dark);
  try{ localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); }catch(e){}
});

/* ============================================================
   РАЗМЕР ШРИФТА
============================================================ */
const FS_KEY = 'flashcards_fs';
const FS_STEPS = [0.85, 1, 1.15, 1.3, 1.5];
let fsIdx = 1;
try{
  const v = parseInt(localStorage.getItem(FS_KEY), 10);
  if (v >= 0 && v < FS_STEPS.length) fsIdx = v;
}catch(e){}
function applyFs(){
  document.documentElement.style.setProperty('--fs', FS_STEPS[fsIdx]);
  fsVal.textContent = Math.round(FS_STEPS[fsIdx] * 100) + '%';
  fsMinus.disabled = fsIdx === 0;
  fsPlus.disabled = fsIdx === FS_STEPS.length - 1;
  try{ localStorage.setItem(FS_KEY, String(fsIdx)); }catch(e){}
}
fsBtn.addEventListener('click', () => {
  fsPop.hidden = !fsPop.hidden;
  fsBtn.setAttribute('aria-expanded', fsPop.hidden ? 'false' : 'true');
});
fsMinus.addEventListener('click', () => { if (fsIdx > 0){ fsIdx--; applyFs(); } });
fsPlus.addEventListener('click', () => { if (fsIdx < FS_STEPS.length - 1){ fsIdx++; applyFs(); } });
document.addEventListener('click', (e) => {
  if (!fsPop.hidden && !e.target.closest('.fs-wrap')){
    fsPop.hidden = true;
    fsBtn.setAttribute('aria-expanded', 'false');
  }
});
applyFs();

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
============================================================ */
window.addEventListener('load', () => {
  migrateOldKeys();
  loadDecks();
  loadProgress();
  document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ICON[el.dataset.ic] || ''; });
  const draftTerms = localStorage.getItem(STORAGE_DRAFT_TERMS);
  const draftDefs = localStorage.getItem(STORAGE_DRAFT_DEFS);
  if (draftTerms) termsArea.value = draftTerms;
  if (draftDefs) defsArea.value = draftDefs;
  updateEditor();
  renderDeckList();

  if (isTouch()){
    $('frontHint').innerHTML = 'нажмите или смахните карточку,<br>чтобы увидеть ответ';
    $('backHint').innerHTML = 'смахните влево/вправо/вверх, чтобы оценить,<br>или нажмите, чтобы снова увидеть вопрос';
  }
  updateTitle();
  bootRoute();
  try{ if (!localStorage.getItem(WELCOME_KEY)) openModal(welcomeModal); }catch(e){}
});

})();
