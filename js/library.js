/* Реестр авторских колод.
   Колода = файл в decks/, который вызывает FlashLib.register({...}).
   Список файлов — в decks/manifest.js. Файлы подгружаются по требованию. */
window.FlashLib = (function(){
  const registry = {};
  const pending = {};
  const manifest = window.FLASH_MANIFEST || [];

  function normalize(d){
    if (!d.subdecks){
      // плоская колода: либо cards:[{q,a}], либо terms/defs
      const cards = d.cards || (d.terms || []).map((t,i) => ({q:t, a:d.defs[i]}));
      d.subdecks = [{id:'all', name:d.name, cards}];
      d.flat = true;
    }
    d.subdecks.forEach(s => {
      if (!s.id) throw new Error('У подколоды в «' + d.id + '» нет id');
      s.cards.forEach(c => {
        if (c.tags === undefined && c.tag !== undefined) c.tags = [c.tag];
        if (typeof c.tags === 'string') c.tags = [c.tags];
      });
    });
    return d;
  }

  function register(deck){
    registry[deck.id] = normalize(deck);
  }

  function loadScript(src){
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = () => reject(new Error('Не загрузился ' + src));
      document.head.appendChild(el);
    });
  }

  function load(id){
    if (registry[id]) return Promise.resolve(registry[id]);
    const entry = manifest.find(e => e.id === id);
    if (!entry) return Promise.resolve(null);
    if (!pending[id]){
      pending[id] = loadScript(entry.file).then(() => registry[id] || null).catch(() => null);
    }
    return pending[id];
  }

  function loadAll(){
    return Promise.all(manifest.map(e => load(e.id))).then(list => list.filter(Boolean));
  }

  const get = id => registry[id] || null;

  return {register, load, loadAll, get};
})();
