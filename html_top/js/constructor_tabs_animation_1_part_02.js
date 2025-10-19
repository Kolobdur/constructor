// =================== Конструктор создан Kolobdur при использовании СhatGpt / The constructor was created by Kolobdur using ChatGpt ===================

// =================== Том 02: Анимация вкладок ===================

// =================== Рантайм вкладок с PUSH-анимацией ===================
// Поддержка BB/атрибутов:
//   [tabs id="v4" ... data-reveal="bottom" data-delay="100"]
//   [tabcontent id="v4" ... data-reveal="bottom" data-delay="100"]
// Направления: right | left | top | bottom | auto | none
//   fixed: data-reveal="right|left|top|bottom" — всегда из заданной стороны
//   auto:  горизонталь: вперёд -> справа (LTR) / слева (RTL), назад — противоположно
//          вертикаль:   вперёд -> снизу, назад -> сверху
// Ожидания по вёрстке: .bb-tab-panes имеет фиксированную высоту/контейнер, мы клипуем overflow.
// Никакой CSS не нужен: всё делается через inline transform/transition.

(function(){
  function isVertical(wrap){
    const cls = (wrap.className || '').toLowerCase();
    return /\b(vert|vertical)\b/.test(cls);
  }
  function isRTL(el){
    try { return (getComputedStyle(el).direction||'').toLowerCase()==='rtl'; } catch(_){ return false; }
  }
  function getNav(id){ return id ? document.querySelector('.bb-tabs[data-tabs-id="'+id+'"]') : null; }

  function readDirection(nav, wrap){
    const v = (nav && (nav.getAttribute('data-reveal') || nav.getAttribute('data-anim')))
           || (wrap && (wrap.getAttribute('data-reveal') || wrap.getAttribute('data-anim')))
           || 'auto';
    const dir = String(v).trim().toLowerCase();
    if (dir === 'none') return { mode:'none' };
    if (dir === 'right' || dir === 'left' || dir === 'top' || dir === 'bottom') return { mode:'fixed', dir };
    return { mode:'auto' };
  }
  function readDelay(nav, wrap){
    const v = (nav && (nav.getAttribute('data-delay') || nav.getAttribute('data-reveal-delay')))
           || (wrap && (wrap.getAttribute('data-delay') || wrap.getAttribute('data-reveal-delay')))
           || '0';
    const ms = parseInt(v, 10);
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  // Общий пуш-аниматор
  function pushAnimate(wrap, prevPane, nextPane, axis /*'x'|'y'*/, dirSign /*+1|-1*/, delayMs){
    // Если анимация уже идёт — мгновенно завершаем
    if (wrap.__bbAnimCancel) wrap.__bbAnimCancel();

    // Настройки
    const DURATION = 420; // мс
    const EASE = 'cubic-bezier(.22,.61,.36,1)';

    // Контейнер клипуем и делаем позиционирование
    const prevWrapPos = wrap.style.position;
    const prevWrapOv  = wrap.style.overflow;
    wrap.style.position = wrap.style.position || 'relative';
    wrap.style.overflow = 'hidden';

    // Подготовка панелей
    const ensureShown = (p)=>{
      p.style.display = '';
      p.classList.add('is-active');
      p.style.position = 'absolute';
      p.style.top = '0';
      p.style.left = '0';
      p.style.right = '';
      p.style.bottom = '';
      p.style.width = '100%';
      p.style.willChange = 'transform';
      p.style.transition = 'none';
      p.style.transform = 'translate3d(0,0,0)';
    };

    ensureShown(prevPane);
    ensureShown(nextPane);

    // Начальные позиции: next — за краем, prev — на месте
    const startNext = dirSign * 100;      // % (въезжает)
    const endPrev   = -dirSign * 100;     // % (выталкивается)
    const toT = (axis==='x')
      ? (v)=>`translate3d(${v}%,0,0)`
      : (v)=>`translate3d(0,${v}%,0)`;

    nextPane.style.transform = toT(startNext);
    prevPane.style.transform = toT(0);

    // Форсируем reflow
    // eslint-disable-next-line no-unused-expressions
    nextPane.offsetWidth;

    // Запуск
    let ended = false;
    const cleanup = ()=>{
      if (ended) return;
      ended = true;

      // Прячем старую панель
      prevPane.style.transition = 'none';
      prevPane.style.transform = toT(0);
      prevPane.style.display = 'none';
      prevPane.classList.remove('is-active');
      prevPane.style.position = '';
      prevPane.style.top = '';
      prevPane.style.left = '';
      prevPane.style.width = '';
      prevPane.style.willChange = '';

      // Оставляем новую как нормальный блок
      nextPane.style.transition = 'none';
      nextPane.style.transform = toT(0);
      nextPane.style.position = '';
      nextPane.style.top = '';
      nextPane.style.left = '';
      nextPane.style.width = '';
      nextPane.style.willChange = '';

      // Возврат контейнера
      wrap.style.position = prevWrapPos;
      wrap.style.overflow = prevWrapOv;

      wrap.__bbAnimCancel = null;
    };

    const start = ()=>{
      // Назначаем транзишны и целевые transform
      prevPane.style.transition = `transform ${DURATION}ms ${EASE}`;
      nextPane.style.transition = `transform ${DURATION}ms ${EASE}`;

      // Хуки завершения (любая закончилась — ждём обе)
      let doneCount = 0;
      const onEnd = (ev)=>{
        if (ev && ev.target !== ev.currentTarget) return;
        ev.currentTarget.removeEventListener('transitionend', onEnd);
        doneCount++;
        if (doneCount >= 2) cleanup();
      };
      prevPane.addEventListener('transitionend', onEnd);
      nextPane.addEventListener('transitionend', onEnd);

      // Движение
      prevPane.style.transform = toT(endPrev);
      nextPane.style.transform = toT(0);

      // Возможность досрочного завершения при повторном клике
      wrap.__bbAnimCancel = ()=>{
        prevPane.removeEventListener('transitionend', onEnd);
        nextPane.removeEventListener('transitionend', onEnd);
        cleanup();
      };
    };

    if (delayMs > 0) {
      wrap.__bbPushTimer && clearTimeout(wrap.__bbPushTimer);
      wrap.__bbPushTimer = setTimeout(start, delayMs);
    } else {
      start();
    }
  }

  const Bus = {
    state: Object.create(null),
    ensure(id){ if(!this.state[id]) this.state[id]={active:0, prev:null, inited:false}; return this.state[id]; },
    set(id, idx){
      const s = this.ensure(id);
      const n = parseInt(idx, 10);
      if (!Number.isFinite(n) || n<0) return;
      if (s.active === n) return;
      s.prev = s.active;
      s.active = n;
      this.update(id);
    },
    update(id){
      const s=this.ensure(id);

      // Навигация подсветка
      document.querySelectorAll(`.bb-tabs[data-tabs-id="${id}"]`).forEach(nav=>{
        nav.querySelectorAll('.bb-tabs-nav li').forEach(li=>li.classList.remove('is-active'));
        const link=nav.querySelector(`.bb-tabs-nav a[data-tab-index="${s.active}"]`);
        if (link && link.parentElement) link.parentElement.classList.add('is-active');
      });

      // Панели
      document.querySelectorAll(`.bb-tab-panes[data-tabs-id="${id}"]`).forEach(wrap=>{
        const nav = getNav(id);
        const dirMode = readDirection(nav, wrap);
        const delayMs = readDelay(nav, wrap);
        const rtlComputed = isRTL(wrap);
        const vertical = isVertical(wrap);

        const panes = Array.from(wrap.querySelectorAll('.bb-tab-pane'));
        const nextPane = wrap.querySelector(`.bb-tab-pane[data-tab-index="${s.active}"]`);
        const prevPane = (s.prev!=null) ? wrap.querySelector(`.bb-tab-pane[data-tab-index="${s.prev}"]`) : null;

        // Первый показ или нет предыдущей панели — просто показать активную, остальные скрыть
        if (s.prev === null || dirMode.mode === 'none' || !prevPane || prevPane===nextPane){
          panes.forEach(p=>{
            if (p === nextPane){
              p.style.display = '';
              p.classList.add('is-active');
              p.style.transition = 'none';
              p.style.transform = 'translate3d(0,0,0)';
            } else {
              p.style.display = 'none';
              p.classList.remove('is-active');
              p.style.transition = 'none';
              p.style.transform = 'translate3d(0,0,0)';
            }
          });
          return;
        }

        // Скрыть все, кроме двух участников перехода
        panes.forEach(p=>{
          if (p!==prevPane && p!==nextPane){
            p.style.display='none';
            p.classList.remove('is-active');
            p.style.transition='none';
            p.style.transform='translate3d(0,0,0)';
          }
        });

        // Вычисление направления push
        let axis, sign; // axis: 'x'|'y', sign: +1|-1 (куда находится новый относительно видимой области)
        if (dirMode.mode === 'fixed'){
          if (dirMode.dir === 'left')  { axis='x'; sign=-1; }
          if (dirMode.dir === 'right') { axis='x'; sign=+1; }
          if (dirMode.dir === 'top')   { axis='y'; sign=-1; }
          if (dirMode.dir === 'bottom'){ axis='y'; sign=+1; }
        } else {
          const forward = s.active > s.prev;
          if (vertical){
            axis='y'; sign = forward ? +1 : -1; // вперед -> снизу
          } else {
            axis='x';
            const useRtl = rtlComputed;
            if (!useRtl){
              sign = forward ? +1 : -1; // LTR: вперёд -> справа
            } else {
              sign = forward ? -1 : +1; // RTL: вперёд -> слева
            }
          }
        }

        // Поехали
        pushAnimate(wrap, prevPane, nextPane, axis, sign, delayMs);
      });
    }
  };

  function enhance(scope){
    const root = (scope instanceof HTMLElement ? scope : document);

    // Сброс хвостов
    root.querySelectorAll('.bb-tab-panes[data-tabs-id] .bb-tab-pane').forEach(p=>{
      p.style.transition='none';
      p.style.transform='translate3d(0,0,0)';
    });

    const ids = new Set();
    root.querySelectorAll('.bb-tabs[data-tabs-id], .bb-tab-panes[data-tabs-id]').forEach(el=>{
      ids.add(el.getAttribute('data-tabs-id'));
    });

    ids.forEach(id=>{
      const s = Bus.ensure(id);
      if (!s.inited){
        let idx = null;
        const activeLi = document.querySelector(`.bb-tabs[data-tabs-id="${id}"] .bb-tabs-nav li.is-active a[data-tab-index]`);
        if (activeLi) idx = activeLi.getAttribute('data-tab-index');
        if (idx == null){
          const activePane = document.querySelector(`.bb-tab-panes[data-tabs-id="${id}"] .bb-tab-pane.is-active`);
          if (activePane) idx = activePane.getAttribute('data-tab-index');
        }
        s.active = Number.isFinite(parseInt(idx,10)) ? parseInt(idx,10) : 0;
        s.prev = null; // первый показ — без анимации
        s.inited = true;
      }
      Bus.update(id);
    });
  }

  // Делегированный клик
  document.addEventListener('click', function(e){
    const a = e.target && e.target.closest && e.target.closest('.bb-tabs .bb-tabs-nav a[data-tab-index]');
    if (!a) return;
    const nav = a.closest('.bb-tabs[data-tabs-id]');
    if (!nav) return;
    e.preventDefault();
    Bus.set(nav.getAttribute('data-tabs-id'), a.getAttribute('data-tab-index'));
  }, {passive:false});

  // Экспорт
  window.__bbTabs = { enhance, set: Bus.set.bind(Bus), update: Bus.update.bind(Bus) };

  // Автозапуск
  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', ()=> enhance(document));
  } else {
    enhance(document);
  }

  // Появление поздно вставленных блоков
  const mo = new MutationObserver(muts=>{
    let need=false, scope=null;
    for (const m of muts){
      m.addedNodes && m.addedNodes.forEach(n=>{
        if (n.nodeType===1 && (n.matches?.('.bb-tabs[data-tabs-id],.bb-tab-panes[data-tabs-id]') ||
            n.querySelector?.('.bb-tabs[data-tabs-id],.bb-tab-panes[data-tabs-id]'))){
          need=true; scope = n;
        }
      });
    }
    if (need) enhance(scope || document);
  });
  mo.observe(document.documentElement, { childList:true, subtree:true });
})();
