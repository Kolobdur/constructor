// =================== Конструктор создан Kolobdur при использовании СhatGpt / The constructor was created by Kolobdur using ChatGpt ===================

// =================== Том 03: Lazy Backgrounds (для больших страниц/фоновых картинок ===================

// Работает с inline style="background-image:url(...)" из разметки форума.
// Делает: переносит URL в data-bg-url, снимает background-image,
// затем через IntersectionObserver подгружает фон заранее (rootMargin),
// сперва прогревая кэш с помощью Image() и только после onload ставит фон — без мерцаний.

(function(){
  const _yieldIdle = (cb) => {
    if (window.requestIdleCallback) requestIdleCallback(cb, { timeout: 120 });
    else if (window.requestAnimationFrame) requestAnimationFrame(() => setTimeout(cb, 0));
    else setTimeout(cb, 0);
  };

  // настройки
  const FADE_MS = 160;
  const ROOT_FADE_SELECTOR = '.post-content';
  const ROOT_FADE_GUARD_MS = 300;
  const OPACITY_ACTIVE = 0.999;      // чуть жёстче порог
  const USE_OVERLAY_FADE = true;

  const ATTR_URL   = 'bgUrl';
  const ATTR_STATE = 'bgState'; // '', 'queued', 'loading', 'done', 'error'
  const DATA = (el, key, val) => (val===undefined ? el.dataset[key] : (el.dataset[key]=val));

  const supportsIO = 'IntersectionObserver' in window;
  const rootMargin = '900px 0px';
  const preloadConcurrency = 2;
  const isSlowNet = (()=> {
    const c = navigator.connection || navigator.webkitConnection || navigator.mozConnection;
    return c && (/^2g$/.test(c.effectiveType) || c.saveData);
  })();

  const preloadQueue = [];
  let inFlight = 0;

  const LAYERS = new WeakMap();

  function closestRoot(el){ return el.closest ? el.closest(ROOT_FADE_SELECTOR) : null; }
  function rootIsFading(el){
    const root = closestRoot(el);
    if (!root) return false;
    try{
      const o = parseFloat(getComputedStyle(root).opacity || '1');
      return o < OPACITY_ACTIVE;
    }catch(_){ return false; }
  }

  function ensureOverlay(el){
    if (!USE_OVERLAY_FADE || el.classList.contains('lazybg-no-fade')) return null;
    let layer = LAYERS.get(el);
    if (layer && layer.isConnected) return layer;

    layer = document.createElement('span');
    layer.className = 'lazybg-layer';
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    layer.style.pointerEvents = 'none';
    layer.style.opacity = '0';
    layer.style.transition = `opacity ${FADE_MS}ms ease`;

    const cs = getComputedStyle(el);
    layer.style.backgroundRepeat     = cs.backgroundRepeat;
    layer.style.backgroundPosition   = cs.backgroundPosition;
    layer.style.backgroundSize       = cs.backgroundSize;
    layer.style.backgroundAttachment = cs.backgroundAttachment;
    layer.style.backgroundOrigin     = cs.backgroundOrigin;
    layer.style.backgroundClip       = cs.backgroundClip;
    layer.style.borderRadius         = cs.borderRadius;

    if (cs.position === 'static') el.style.position = 'relative';
    // ВАЖНО: слой остаётся внутри элемента и не перекрывает клики
    layer.style.zIndex = '-1';

    el.insertBefore(layer, el.firstChild);
    LAYERS.set(el, layer);
    return layer;
  }

  function parseInlineBg(el){
    const bg = el.style && el.style.backgroundImage;
    if (!bg || !/url\(/i.test(bg) || /gradient\(/i.test(bg)) return null;
    const m = bg.match(/url\(\s*(['"]?)(.*?)\1\s*\)/i);
    if (!m) return null;
    const url = m[2];
    if (!/^https?:\/\//i.test(url)) return null;
    DATA(el, ATTR_URL, url);
    el.style.backgroundImage = 'none'; // снимаем ТОЛЬКО для offscreen (см. observeEl)
    ensureOverlay(el);
    return url;
  }

  function ensureDataUrl(el){
    const url = DATA(el, ATTR_URL);
    if (url) return url;
    return parseInlineBg(el);
  }

  function preload(url, cb){
    const img = new Image();
    img.decoding = 'async';
    try { img.fetchPriority = 'low'; } catch(_) {}
    img.onload = ()=>{
      if ('decode' in img) img.decode().catch(()=>{}).finally(()=> cb(null, url));
      else cb(null, url);
    };
    img.onerror = ()=> cb(new Error('bg load error'), url);
    img.src = url;
  }

  function swapToNative(el, url, layer){
    el.style.backgroundImage = `url("${url}")`;
    if (layer && layer.isConnected) {
      layer.style.transition = 'none';
      requestAnimationFrame(()=>{ try{ layer.remove(); }catch(_){ layer.parentNode && layer.parentNode.removeChild(layer); } });
    }
  }

  function applyBg(el, url){
    if (DATA(el, ATTR_STATE) === 'done') return;

    const layer = ensureOverlay(el);
    const isRootFadeNow = rootIsFading(el);

    if (layer) {
      layer.style.backgroundImage = `url("${url}")`;

      if (isRootFadeNow) {
        const prev = layer.style.transition;
        layer.style.transition = 'none';
        layer.style.opacity = '1';

        const root = closestRoot(el);
        let swapped = false;
        const doSwap = ()=>{ if (swapped) return; swapped = true; swapToNative(el, url, layer); };
        if (root) {
          const onEnd = (e)=>{ if (e.propertyName === 'opacity') { root.removeEventListener('transitionend', onEnd); doSwap(); } };
          root.addEventListener('transitionend', onEnd);
          setTimeout(doSwap, ROOT_FADE_GUARD_MS);
        } else {
          setTimeout(doSwap, ROOT_FADE_GUARD_MS);
        }
        requestAnimationFrame(()=>{ layer.style.transition = prev || `opacity ${FADE_MS}ms ease`; });
      } else {
        requestAnimationFrame(()=> requestAnimationFrame(()=>{ layer.style.opacity = '1'; }));
        setTimeout(()=> swapToNative(el, url, layer), FADE_MS + 50);
      }
    } else {
      el.style.backgroundImage = `url("${url}")`;
    }

    DATA(el, ATTR_STATE, 'done');
  }

  function queuePreload(el){
    if (!el.isConnected) return;
    const state = DATA(el, ATTR_STATE);
    if (state === 'queued' || state === 'loading' || state === 'done') return;

    // Здесь ensureDataUrl вызывается ТОЛЬКО для offscreen-элементов (см. observeEl/IO)
    const url = ensureDataUrl(el);
    if (!url) return;

    DATA(el, ATTR_STATE, 'queued');
    preloadQueue.push(el);
    pumpQueue();
  }

  function pumpQueue(){
    while (inFlight < preloadConcurrency) {
      const el = preloadQueue.shift();
      if (!el) break;
      if (!el.isConnected) continue;

      const state = DATA(el, ATTR_STATE);
      const url = DATA(el, ATTR_URL);
      if (state !== 'queued' || !url) continue;

      DATA(el, ATTR_STATE, 'loading');
      inFlight++;
      preload(url, (err)=>{
        inFlight--;
        if (!el.isConnected) { _yieldIdle(pumpQueue); return; }
        if (err) {
          DATA(el, ATTR_STATE, 'error');
        } else {
          applyBg(el, url);
        }
        _yieldIdle(pumpQueue);
      });
    }
  }

  // --- IntersectionObserver ---
  let io = null;
  function getObserver(){
    if (!supportsIO) return null;
    if (io) return io;
    io = new IntersectionObserver((entries)=>{
      for (const e of entries){
        if (e.isIntersecting){
          // к моменту пересечения URL уже перенесён в data-* и фон снят
          queuePreload(e.target);
          io.unobserve(e.target);
        }
      }
    }, { rootMargin, threshold: 0.01 });
    return io;
  }

  function observeEl(el){
    if (!el || !el.isConnected) return;

    // 1) СНАЧАЛА решаем, Above-The-Fold ли элемент
    const r  = el.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const withinViewport = r.top < vh && r.bottom > 0;

    // 2) Если элемент во вьюпорте прямо сейчас — НЕ трогаем его фон.
    //    Пусть браузер грузит как обычно (никакого "сняли-вернули" => нет первого мигания).
    if (withinViewport) return;

    // 3) Offscreen — переводим URL в data-*, снимаем фон и ставим под наблюдение
    const url = parseInlineBg(el);
    if (!url) return;

    const obs = getObserver();
    if (obs) obs.observe(el);
  }

  function scan(root){
    const scope = (root && root.querySelectorAll) ? root : document;
    scope.querySelectorAll('[style*="background-image"]').forEach(observeEl);
    scope.querySelectorAll('[data-bg-url]').forEach(observeEl);
  }

  // API
  window.lazyBG = {
    refresh(root){ scan(root || document); },
    load(el){
      if (!el) return;
      // Принудительная загрузка: если элемент был offscreen — у него уже есть data-bg-url
      if (!DATA(el, ATTR_URL)) parseInlineBg(el);
      queuePreload(el);
    }
  };

  // Инициализация
  const start = ()=> {
    scan(document);

    const mo = new MutationObserver((muts)=>{
      let toScan = null;
      for (const m of muts){
        for (const node of m.addedNodes){
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches && (node.matches('[style*="background-image"],[data-bg-url]'))) {
            (toScan ||= new Set()).add(node);
          }
          if (node.querySelectorAll){
            node.querySelectorAll('[style*="background-image"],[data-bg-url]').forEach(n => {
              (toScan ||= new Set()).add(n);
            });
          }
        }
      }
      if (toScan && toScan.size){
        const arr = Array.from(toScan);
        _yieldIdle(()=> arr.forEach(observeEl));
      }
    });
    mo.observe(document.body, {childList:true, subtree:true});

    if (!isSlowNet) {
      const idleWarmup = ()=>{
        const candidates = Array.from(document.querySelectorAll('[data-bg-url]'))
          .filter(el => DATA(el, ATTR_STATE)!=='done' && DATA(el, ATTR_STATE)!=='loading');
        candidates.sort((a,b)=>{
          const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
          const da = (ra.top>0?ra.top:-ra.bottom);
          const db = (rb.top>0?rb.top:-rb.bottom);
          return da - db;
        }).slice(0,3).forEach(queuePreload);
      };
      _yieldIdle(idleWarmup);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => _yieldIdle(start), {once:true});
  } else {
    _yieldIdle(start);
  }
})();
