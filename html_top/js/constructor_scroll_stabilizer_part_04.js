// =================== Конструктор создан Kolobdur при использовании СhatGpt / The constructor was created by Kolobdur using ChatGpt ===================

// =================== Том 04: Стабилизатор прокрутки при загрузке страницы до нужного места ===================

(function(){
  'use strict';
  if (!('localStorage' in window)) return;

  /* ========= Настройки ========= */
  const HEADER_OFFSET = 0;                          // высота фикс-шапки, если есть
  const IMPORTANT_HASH = /^#(p\d+|last|new)$/i;     // якоря-посты (#p41, #last, #new)

  /* ========= Навигация: понять, это reload или первый заход ========= */
  function getNavType(){
    try{
      const e = performance.getEntriesByType && performance.getEntriesByType('navigation');
      if (e && e[0] && e[0].type) return e[0].type; // 'navigate' | 'reload' | 'back_forward' | 'prerender'
    }catch(_){}
    const pn = performance && performance.navigation && performance.navigation.type;
    if (pn === 1) return 'reload';
    if (pn === 2) return 'back_forward';
    return 'navigate';
  }
  const NAV_TYPE = getNavType();

  /* ========= Корень/селекторы ========= */
  const ROOT = document.querySelector('#pun-viewtopic') || document.body;
  const POST_SEL = '.post[id^="p"], .post';

  /* ========= Ключ localStorage для этой темы ========= */
  const topicId = (ROOT && ROOT.dataset && ROOT.dataset.topicId) || (location.pathname + location.search);
  const KEY = 'bb:scroll:topic:' + topicId;

  /* ========= Утилиты скролла ========= */
  function stopJQueryScroll(){
    if (window.jQuery) { jQuery([document.documentElement, document.body]).stop(true, true); }
  }
  function nowY(){
    return window.pageYOffset || document.documentElement.scrollTop || 0;
  }
  function yOf(el){
    const r = el.getBoundingClientRect();
    return nowY() + r.top;
  }
  function scrollToY(y){
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch(_){}
    window.scrollTo(0, Math.max(0, y|0));
  }

  /* ========= Поиск постов/состояния ========= */
  function getPosts(){
    const list = Array.from(ROOT.querySelectorAll(POST_SEL));
    return list.map(el => el.closest('.post') || el);
  }

  // NEW: выбираем "главный" пост (линия фокуса + анти-хвостик)
  function firstVisiblePost(){
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const posts = getPosts();
    if (!posts.length) return null;

    // Линия фокуса — область чтения на 35% от верха (с учётом шапки)
    const FOCUS_FRAC = 0.35;
    const focusLineY = HEADER_OFFSET + Math.round(vh * FOCUS_FRAC);

    // Минимум видимой высоты для "основного" поста (отсекаем хвостики)
    // 96px <= MIN_MAIN_PX <= 160px, и примерно 22% вьюпорта
    const MIN_MAIN_PX = Math.min(160, Math.max(96, Math.round(vh * 0.22)));

    let bestByArea = null; // {el, visH}
    let bestByAreaVisH = -1;

    for (let i = 0; i < posts.length; i++){
      const el = posts[i];
      const r = el.getBoundingClientRect();

      // пересечение с вьюпортом
      const top = Math.max(0, r.top);
      const bot = Math.min(vh, r.bottom);
      const visH = Math.max(0, bot - top);
      if (visH <= 0) continue;

      // 1) Если пост пересекает "линию фокуса" — считаем его основным сразу
      if (r.top <= focusLineY && r.bottom >= focusLineY){
        const id = el.id || el.getAttribute('data-post-id') || '';
        const relY = Math.max(0, HEADER_OFFSET - r.top);
        return { index: i, id, relY };
      }

      // 2) Иначе — берём кандидат с максимальной видимой высотой
      if (visH > bestByAreaVisH){
        bestByAreaVisH = visH;
        bestByArea = { el, index: i, rect: r, visH };
      }
    }

    // 3) Если никого не пересекло линию — берём самый "большой" по видимой части,
    //    но только если это не хвостик.
    if (bestByArea && bestByArea.visH >= MIN_MAIN_PX){
      const el = bestByArea.el;
      const r = bestByArea.rect;
      const id = el.id || el.getAttribute('data-post-id') || '';
      const relY = Math.max(0, HEADER_OFFSET - r.top);
      return { index: bestByArea.index, id, relY };
    }

    // 4) Фолбэк: возьмём первый, кто пересекает вьюпорт (как раньше)
    for (let i = 0; i < posts.length; i++){
      const el = posts[i];
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh){
        const id = el.id || el.getAttribute('data-post-id') || '';
        const relY = Math.max(0, HEADER_OFFSET - r.top);
        return { index: i, id, relY };
      }
    }
    return null;
  }

  function saveState(){
    const st = firstVisiblePost();
    if (!st) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), ...st })); } catch(_){}
  }

  /* ========= Стабильный докрут до элемента (с добиванием) ========= */
  function ensureStableTo(el, triesLeft){
    let targetY = yOf(el) - HEADER_OFFSET;
    scrollToY(targetY);
    const stepMs = 50;
    (function tick(){
      const wantY = yOf(el) - HEADER_OFFSET;
      const dy = Math.abs(nowY() - wantY);
      if (dy > 1 && triesLeft > 0){
        scrollToY(wantY);
        triesLeft--;
        setTimeout(tick, stepMs);
      }
    })();
  }

  /* ========= Прокрутка к якорю (#pNN) с ожиданием появления ========= */
  function resolveAnchorEl(){
    const h = (location.hash||'').replace(/^#/,'');
    if (!h) return null;
    return document.getElementById(h)
        || ROOT.querySelector('.post#' + (window.CSS && CSS.escape ? CSS.escape(h) : h))
        || ROOT.querySelector('[name="'+(window.CSS && CSS.escape ? CSS.escape(h) : h)+'"]')
        || null;
  }
  function anchorScrollAssist(){
    const maxWaitTries = 80; // ~4s при 50мс
    const stepMs = 50;
    let tries = 0;
    (function waitForEl(){
      const el = resolveAnchorEl();
      if (el){
        stopJQueryScroll();
        ensureStableTo(el, 6);
      } else if (tries++ < maxWaitTries){
        setTimeout(waitForEl, stepMs);
      }
    })();
  }

  /* ========= Восстановление из сохранённого ========= */
  function restoreFromSaved(){
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    let data; try { data = JSON.parse(raw); } catch(_){ return false; }

    const posts = getPosts();
    let target = null;
    if (data.id){
      target = posts.find(el => el.id === data.id || el.getAttribute('data-post-id') === data.id) || null;
    }
    if (!target) target = posts[data.index] || null;
    if (!target) return false;

    stopJQueryScroll();
    ensureStableTo(target, 6);
    return true;
  }

  /* ========= Правило приоритетов =========
     - Reload/back/forward: если есть сохранённое — оно важнее даже при наличии #pNN.
     - Navigate с #pNN: уважаем якорь.
     - Navigate без #pNN: пытаемся восстановить из сохранённого.
  ======================================= */
  const hasImportantHash = !!(location.hash && IMPORTANT_HASH.test(location.hash));

  function restoreAtStage(){
    if ((NAV_TYPE === 'reload' || NAV_TYPE === 'back_forward')){
      if (restoreFromSaved()) return;
      if (hasImportantHash) anchorScrollAssist();
      return;
    }
    if (hasImportantHash) { anchorScrollAssist(); return; }
    restoreFromSaved();
  }

  /* ========= Планировщик попыток ========= */
  document.addEventListener('DOMContentLoaded', restoreAtStage, { once:true });
  window.addEventListener('load', restoreAtStage, { once:true });
  window.addEventListener('constructor:posts-ready', restoreAtStage, { once:true });
  window.addEventListener('constructor:parsed', restoreAtStage, { once:true });

  // когда .post-content визуально проявится (если стартует с opacity:0)
  const contents = Array.from(document.querySelectorAll('.post-content'));
  if (contents.length){
    const mo = new MutationObserver(() => {
      const anyVisible = contents.some(el => parseFloat(getComputedStyle(el).opacity||'0') > .9);
      if (anyVisible){ restoreAtStage(); mo.disconnect(); }
    });
    contents.forEach(el => mo.observe(el, { attributes:true, attributeFilter:['style','class'] }));
  }

  /* ========= Сохранения ========= */
  let t=0;
  document.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(saveState, 120); }, { passive:true });
  window.addEventListener('beforeunload', saveState);
  window.addEventListener('pagehide', saveState);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(); });

})();