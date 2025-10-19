// =================== Конструктор создан Kolobdur при использовании СhatGpt / The constructor was created by Kolobdur using ChatGpt ===================

// =================== Том 01: ЧИСТЫЙ ПАРСЕР КОНСТРУКТОРА (только парсинг + стилизация показа) ===================

// ---------- КЭШ РЕГЭКСПОВ ----------
const RE_IMGCONST   = /\[imgconst([^\]]*)\]([\s\S]*?)\[\/imgconst\]/gi;
const RE_IMG        = /\[img\]([\s\S]*?)\[\/img\]/gi;
const RE_LIST_BLOCK = /\[list(?:=([^\]]+))?\]([\s\S]*?)\[\/list\]/gi;
const RE_TABS       = /\[tabs([^\]]*)\]([\s\S]*?)\[\/tabs\]/gi;
const RE_TAB        = /\[tab\]([\s\S]*?)\[\/tab\]/gi;
const RE_TABCONTENT = /\[tabcontent([^\]]*)\]([\s\S]*?)\[\/tabcontent\]/gi;
const RE_PANE       = /\[pane\]([\s\S]*?)\[\/pane\]/gi;
const RE_SIZE       = /\[size=([^\]]+)\]([\s\S]*?)\[\/size\]/gi;
const RE_COLOR      = /\[color=([#\w(),.\s%-]+)\]([\s\S]*?)\[\/color\]/gi;
const RE_SPAN       = /\[span([^\]]*?)\]([\s\S]*?)\[\/span\]/gi;
const RE_BB_MISC    = /\[\/?([a-z]+)([^\]]*)\]/gi;

// ---------- САНИТАЙЗЕРЫ ----------
function _esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function _sanitizeClass(cls){ return String(cls||'').replace(/[^\w\- .:]/g,' ').replace(/\s+/g,' ').trim(); }

const _STYLE_ALLOW = new Set([
  'color','font-family','font-weight','font-style','font-size','text-transform','text-decoration',
  'width','height','max-width','max-height','vertical-align',
  'margin','margin-left','margin-right','margin-top','margin-bottom','padding','padding-left','padding-right','padding-top','padding-bottom',
  'border-radius','line-height','text-align','background-color','background-repeat','background-size','background-position','background-attachment',
  'border-width','border-style','border-color'
]);

function _sanitizeCssValue(name, val){
  val = String(val||'').trim();
  const sizeUnits = v => (/^\d+(?:\.\d+)?(px|em|rem|%)$/i.test(v) ? v : '');
  if (name === 'color' || name === 'background-color' || name === 'border-color'){
    if (/^#([0-9a-f]{3,8})$/i.test(val)) return val;
    if (/^(?:rgb|rgba|hsl|hsla)\(\s*[-\d.%\s,]+\)$/i.test(val)) return val;
    if (/^[a-z]{3,20}$/i.test(val)) return val;
    return 'inherit';
  }
  if (name === 'font-size') return sizeUnits(val);
  if (/^(?:width|height|max-width|max-height|margin(?:-left|-right|-top|-bottom)?|padding(?:-left|-right|-top|-bottom)?|border-width)$/.test(name)) return sizeUnits(val);
  if (name === 'line-height') return (/^\d+(?:\.\d+)?(px|em|rem|%)$|^\d+(\.\d+)?$/i.test(val)) ? val : '';
  if (name === 'font-family') return val.replace(/[^a-z0-9 ,_\-"'"]/gi,'').trim();
  if (name === 'font-weight') return (/^(?:normal|bold|bolder|lighter|[1-9]00)$/i.test(val)) ? val : 'normal';
  if (name === 'font-style')  return (/^(?:normal|italic|oblique)$/i.test(val)) ? val : 'normal';
  if (name === 'text-transform') return (/^(?:none|capitalize|uppercase|lowercase)$/i.test(val)) ? val : 'none';
  if (name === 'text-decoration') return (/^(?:none|underline|line-through|overline)$/i.test(val)) ? val : 'none';
  if (name === 'vertical-align') return (/^(?:baseline|middle|top|bottom|text-top|text-bottom|sub|super|\d+(?:\.\d+)?(px|em|rem|%))$/i.test(val)) ? val : 'baseline';
  if (name === 'background-repeat') return (/^(?:no-repeat|repeat|repeat-x|repeat-y)$/i.test(val)) ? val : '';
  if (name === 'background-size') return (/^(?:auto|cover|contain|\d+(?:\.\d+)?(px|em|rem|%)(?:\s+\d+(?:\.\d+)?(px|em|rem|%))?)$/i.test(val)) ? val : '';
  if (name === 'background-position') return (/^(?:left|center|right|top|bottom|\d+(?:\.\d+)?(px|em|rem|%)(?:\s+\d+(?:\.\d+)?(px|em|rem|%))?)$/i.test(val)) ? val : '';
  if (name === 'background-attachment') return (/^(?:scroll|fixed|local)$/i.test(val)) ? val : '';
  if (name === 'text-align') return (/^(?:left|right|center|justify)$/i.test(val)) ? val : '';
  if (name === 'border-style') return (/^(?:none|solid|dashed|dotted|double|groove|ridge|inset|outset)$/i.test(val)) ? val : '';
  if (name === 'border-radius') return (/^\d+(?:\.\d+)?(px|em|rem|%)(?:\s+\d+(?:\.\d+)?(px|em|rem|%)){0,3}$/i.test(val)) ? val : '';
  return '';
}
function _normalizeCssSpaces(s){ return String(s||'').replace(/&nbsp;|\u00A0/gi, ' '); }
function _sanitizeStyle(style){
  const out=[]; style = _normalizeCssSpaces(style);
  String(style||'').split(';').forEach(rule=>{
    const m = rule.split(':'); if (m.length<2) return;
    const name = m[0].trim().toLowerCase();
    const val  = m.slice(1).join(':').trim();
    if (!_STYLE_ALLOW.has(name)) return;
    const safe = _sanitizeCssValue(name,val);
    if (safe) out.push(`${name}:${safe}`);
  });
  return out.join('; ');
}
function _sanitizeUrlImage(src){ src = String(src||'').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(src) ? src : ''; }
function _sanitizeUrlHref(href){ href = String(href||'').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(href) ? href : ''; }

// ---------- Инференс размеров изображений ----------
function _parseDimsFromUrl(url){
  const u = String(url||'');
  let m = u.match(/(?:^|[^0-9])(\d{2,4})[xX×\-_=hWw]*?(\d{2,4})(?=[^0-9]|$)/);
  if (!m) m = u.match(/[^\d]w(\d{2,4})[^\d]h(\d{2,4})/i);
  if (!m) return null;
  let w = parseInt(m[1],10), h = parseInt(m[2],10);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w<=0 || h<=0) return null;
  if (w>10000 || h>10000) return null;
  return {w, h};
}
function _imgAttrs(url){
  const d = _parseDimsFromUrl(url);
  if (!d) return ' loading="lazy" decoding="async" fetchpriority="low" alt=""';
  return ` width="${d.w}" height="${d.h}" loading="lazy" decoding="async" fetchpriority="low" alt="" style="height:auto;aspect-ratio:${d.w}/${d.h}"`;
}

// ---------- Инлайн-HTML для заголовков вкладок (безопасный подмнож) ----------
function _sanitizeInlineHtml(html){
  const allowed = new Set(['strong','em','u','del','span','code','br','img','a']);
  const dropAll = new Set(['script','style','link','iframe','object','embed']);
  const wrap = document.createElement('div'); wrap.innerHTML = String(html||'');
  const walk = (node)=>{
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue);
    if (node.nodeType === Node.ELEMENT_NODE){
      const tag=node.tagName.toLowerCase();
      if (dropAll.has(tag)) return document.createDocumentFragment();
      if (!allowed.has(tag)){
        const frag=document.createDocumentFragment();
        Array.from(node.childNodes).forEach(ch=>frag.appendChild(walk(ch)));
        return frag;
      }
      if (tag==='img'){
        const src=_sanitizeUrlImage(node.getAttribute('src')||''); if (!src) return document.createDocumentFragment();
        const img=document.createElement('img');
        img.setAttribute('src', src);
        img.setAttribute('loading','lazy'); img.setAttribute('decoding','async'); img.setAttribute('fetchpriority','low');
        const dims=_parseDimsFromUrl(src);
        if (dims){ img.width=dims.w; img.height=dims.h; img.style.aspectRatio=`${dims.w}/${dims.h}`; img.style.height='auto'; }
        const alt=(node.getAttribute('alt')||'').slice(0,200); if (alt) img.setAttribute('alt', alt);
        if (node.hasAttribute('class')){ const cls=_sanitizeClass(node.getAttribute('class')); if (cls) img.setAttribute('class', cls); }
        if (node.hasAttribute('style')){ const st=_sanitizeStyle(node.getAttribute('style')); if (st) img.setAttribute('style', st); }
        if (!img.style.maxHeight) img.style.maxHeight='1.4em';
        if (!img.style.verticalAlign) img.style.verticalAlign='middle';
        return img;
      }
      if (tag==='a'){
        const href=_sanitizeUrlHref(node.getAttribute('href')||'');
        const a=document.createElement('a');
        if (href){ a.setAttribute('href', href); a.setAttribute('target','_blank'); a.setAttribute('rel','noopener'); }
        Array.from(node.childNodes).forEach(ch=>a.appendChild(walk(ch)));
        if (node.hasAttribute('style')){ const st=_sanitizeStyle(node.getAttribute('style')); if (st) a.setAttribute('style', st); }
        return a;
      }
      const out=document.createElement(tag);
      if (node.hasAttribute('style')){ const st=_sanitizeStyle(node.getAttribute('style')); if (st) out.setAttribute('style', st); }
      if (node.hasAttribute('class')){ const cls=_sanitizeClass(node.getAttribute('class')); if (cls) out.setAttribute('class', cls); }
      Array.from(node.childNodes).forEach(ch=>out.appendChild(walk(ch)));
      return out;
    }
    return document.createDocumentFragment();
  };
  const frag=document.createDocumentFragment();
  Array.from(wrap.childNodes).forEach(ch=>frag.appendChild(walk(ch)));
  const tmp=document.createElement('div'); tmp.appendChild(frag);
  return tmp.innerHTML;
}

// ---------- Рендер имени вкладки (BB -> безопасный inline) ----------
function renderTabNameInline(txt){
  let s = String(txt||'');
  s = s.replace(RE_IMGCONST,(m,attrString,url)=>{
    const src = _sanitizeUrlImage(url); if (!src) return '';
    let cls=''; const mm = attrString && attrString.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
    if (mm) cls=_sanitizeClass(mm[1]||mm[2]||mm[3]||'');
    return `<img src="${src}"${cls?` class="${cls}"`:''}${_imgAttrs(src)}>`;
  });
  s = s.replace(RE_IMG,(m,url)=>{ const src=_sanitizeUrlImage(url); return src?`<img src="${src}"${_imgAttrs(src)}>`:''; });
  s = s.replace(RE_SIZE,(m,val,body)=>{ const fs=_sanitizeCssValue('font-size',val); return fs?`<span style="font-size:${fs}">${body}</span>`:_esc(body); });
  s = s.replace(/\[b\]([\s\S]*?)\[\/b\]/gi,'<strong>$1</strong>')
       .replace(/\[i\]([\s\S]*?)\[\/i\]/gi,'<em>$1</em>')
       .replace(/\[u\]([\s\S]*?)\[\/u\]/gi,'<u>$1</u>')
       .replace(/\[s\]([\s\S]*?)\[\/s\]/gi,'<del>$1</del>')
       .replace(RE_COLOR,(m,val,body)=>{ const color=_sanitizeCssValue('color',val); return color ? `<span style="color:${color}">${body}</span>` : _esc(body); })
       .replace(RE_SPAN,(m,attr,body)=>{
          const mm = attr && attr.match(/style=(?:"([^"]*)"|'([^']*)')/i);
          const st = _sanitizeStyle(mm ? (mm[1]||mm[2]||'') : '');
          const cm = attr && attr.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
          const cl = _sanitizeClass(cm ? (cm[1]||cm[2]||cm[3]||'') : '');
          return `<span${cl?` class="${cl}"`:''}${st?` style="${st}"`:''}>${body}</span>`;
       });
  return _sanitizeInlineHtml(s);
}

// =================== LIST helper ===================
function _bbListToHtml(inner, param){
  const t = String(param||'').trim();
  const isOrdered = /^(1|a|A|i|I)$/.test(t);
  const tag = isOrdered ? 'ol' : 'ul';
  const typeAttr = (isOrdered && t && t !== '1') ? ` type="${t}"` : '';
  let src = String(inner||'')
    .replace(/\r/g,'')
    .replace(/<br\s*\/?>(?=\n)?/gi, '\n')
    .replace(/<\/div>\s*<div[^>]*>/gi, '\n')
    .replace(/<div[^>]*>/gi, '')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<p[^>]*>/gi, '')
    .replace(/<\/p>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  const items = [];
  src.replace(/\[\*\]\s*([\s\S]*?)(?=(?:\s*\[\*\])|$)/g, (_, body)=>{ const item = String(body).trim(); if (item) items.push(item); return ''; });
  if (!items.length) return `<${tag}${typeAttr}></${tag}>`;
  return `<${tag}${typeAttr}>${items.map(it=>`<li>${it}</li>`).join('')}</${tag}>`;
}

// =================== НОРМАЛИЗАЦИЯ ТЕКСТА ВНУТРИ [pane] ===================
function _normalizePaneBody(body){
  let s = String(body || '');
  s = s.replace(/\r/g, '').replace(/<br\s*\/?>(?=\n)?/gi, '');
  const TOK = /(\[\/?n\]|\[z\])/gi;
  const parts = s.split(TOK);
  let out = '', open = false;
  for (let i = 0; i < parts.length; i++){
    const chunk = parts[i]; if (!chunk) continue;
    if (/^\[n\]$/i.test(chunk)){ if (open) out += '[/n]'; out += '[n]'; open = true; continue; }
    if (/^\[\/n\]$/i.test(chunk)){ if (open){ out += '[/n]'; open = false; } continue; }
    if (/^\[z\]$/i.test(chunk)){ if (open){ out += '[/n]'; open = false; } out += '[z]'; continue; }
    const text = chunk.replace(/\n+/g, ' ').trim(); if (!text) continue;
    if (!open){ out += '[n]'; open = true; }
    out += text;
  }
  if (open) out += '[/n]';
  return out;
}

// =================== DOM-LOCK + защита «ёлочек» в атрибутах ===================
const __bbGuard = (()=>{
  const IH = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  const OH = Object.getOwnPropertyDescriptor(Element.prototype, 'outerHTML');
  const _insertAdjacentHTML = Element.prototype.insertAdjacentHTML;
  const _setAttribute = Element.prototype.setAttribute;
  let allowDepth = 0;

  function inOrContainsSiteContainer(el){
    if (!(el instanceof Element)) return false;
    try {
      if (el.closest && el.closest('.site-container')) return true;
      if (el.querySelector && el.querySelector('.site-container')) return true;
    } catch(_) {}
    return false;
  }
  function shouldBlock(el){ return allowDepth === 0 && inOrContainsSiteContainer(el); }

  Object.defineProperty(Element.prototype, 'innerHTML', {
    get: IH.get,
    set: function(v){ if (shouldBlock(this)) { try{ console.warn('[BBGuard] blocked innerHTML write on', this); }catch(_){} return; } return IH.set.call(this, v); }
  });
  Object.defineProperty(Element.prototype, 'outerHTML', {
    get: OH.get,
    set: function(v){ if (shouldBlock(this)) { try{ console.warn('[BBGuard] blocked outerHTML write on', this); }catch(_){} return; } return OH.set.call(this, v); }
  });
  Element.prototype.insertAdjacentHTML = function(pos, html){
    if (shouldBlock(this)) { try{ console.warn('[BBGuard] blocked insertAdjacentHTML on', this); }catch(_){} return; }
    return _insertAdjacentHTML.call(this, pos, html);
  };
  Element.prototype.setAttribute = function(name, value){
    const n = String(name||'').toLowerCase();
    if (allowDepth===0 && (n==='class' || n==='style' || n==='id') && inOrContainsSiteContainer(this)){
      if (/[«»]/.test(String(value||''))) { try{ console.warn('[BBGuard] blocked setAttribute', n, 'value:', value, 'on', this); }catch(_){} return; }
    }
    return _setAttribute.call(this, name, value);
  };

  function allowMutations(fn){ allowDepth++; try { return fn && fn(); } finally { allowDepth--; } }
  return { allowMutations };
})();

function _fixChevronAttrsOn(el){
  if (!(el instanceof Element)) return false;
  let changed = false;
  ['class','id','style'].forEach(name=>{
    let v = el.getAttribute(name);
    if (!v || !/[«»]/.test(v)) return;
    const nv = String(v).replace(/[«»]/g,'').trim();
    if (nv !== v){
      __bbGuard.allowMutations(()=>{ if (nv) el.setAttribute(name, nv); else el.removeAttribute(name); });
      changed = true;
    }
  });
  return changed;
}
function _fixChevronAttrsDeep(root){
  if (!(root instanceof Element)) return;
  _fixChevronAttrsOn(root);
  const q = '[class*="«"],[class*="»"],[style*="«"],[style*="»"],[id*="«"],[id*="»"]';
  root.querySelectorAll(q).forEach(_fixChevronAttrsOn);
}
const __chevronObserver = new MutationObserver(muts=>{
  for (const m of muts){
    if (m.type === 'attributes'){
      const t = m.target;
      const val = t.getAttribute(m.attributeName);
      if (/[«»]/.test(String(val||''))) _fixChevronAttrsOn(t);
    } else if (m.type === 'childList'){
      m.addedNodes.forEach(n=>{ if (n instanceof Element) _fixChevronAttrsDeep(n); });
    }
  }
});
function startChevronWatch(scope){
  const root = (scope instanceof Element ? scope : document);
  _fixChevronAttrsDeep(root);
  __chevronObserver.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class','style','id'] });
}

// =================== Риплейсер BB-тегов общего назначения ===================
function _miscBbReplacer(match, tag, attrString) {
  const tagLower = (tag || "").toLowerCase();
  if (tagLower === 'spoiler' || tagLower === 'quote') return match;
  if (tagLower === 'n') return match.startsWith("[/") ? "</div>" : '<div class="bb-n">';
  if (tagLower === 'z') return '<p class="bb-z"></p>';

  const tagMap = { block:"div", span:"span", label:"label", input:"input", b:"strong", i:"em", u:"u", s:"del" };
  const htmlTag = tagMap[tagLower] || tagLower; if (!htmlTag) return "";

  const isClosing = match.startsWith("[/");
  if (htmlTag === 'img') {
    if (isClosing) return '';
    const m = /\bsrc=(?:"([^"]*)"|'([^']*?)'|([^\s\]]+))/i.exec(attrString || '');
    const src = _sanitizeUrlImage((m && (m[1] || m[2] || m[3])) || '');
    return src ? `<img src="${src}"${_imgAttrs(src)}>` : '';
  }
  if (isClosing) return `</${htmlTag}>`;

  let safeAttrs = "";
  const attrRegex = /(\w+)\s*=\s*(?:"([^"]*?)"|'([^']*?)'|([^\s\]]+))/g;
  let a; 
  while ((a = attrRegex.exec(attrString))) {
    const name = (a[1] || "").toLowerCase();
    let value = a[2] ?? a[3] ?? a[4] ?? "";
    if (name === 'style') value = _normalizeCssSpaces(value);
    const val = String(value).replace(/"/g, '&quot;');
    safeAttrs += ` ${name}="${val}"`;
  }
  return htmlTag === "input" ? `<input${safeAttrs}>` : `<${htmlTag}${safeAttrs}>`;
}

// ---------- Протаскиваем анимационные data-атрибуты из BB в HTML ----------
function _pickTabsAnimAttrs(attrString){
  if (!attrString) return '';
  let reveal = '', delay = '';
  const attrRe = /([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
  let m;
  while ((m = attrRe.exec(attrString))) {
    const name = String(m[1]||'').toLowerCase();
    const raw  = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (name === 'data-reveal' || name === 'data-anim') {
      const v = raw.toLowerCase();
      if (/^(auto|none|left|right|top|bottom)$/.test(v)) reveal = v;
    } else if (name === 'data-delay' || name === 'data-reveal-delay') {
      const n = parseInt(raw, 10);
      if (Number.isFinite(n) && n >= 0 && n <= 60000) delay = String(n);
    }
  }
  return (reveal ? ` data-reveal="${reveal}"` : '') + (delay ? ` data-delay="${delay}"` : '');
}

// =================== СИНХРОННЫЙ ПАРСЕР ===================
function parseSafeBBCodeSync(input) {
  let out = String(input||'');

  out = out.replace(RE_IMGCONST,(match, attrString, url) => {
    let cls=""; const mm=attrString && attrString.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
    if (mm) cls=_sanitizeClass(mm[1]||mm[2]||mm[3]||"");
    const safe=_sanitizeUrlImage((url||"").trim()); if(!safe) return '';
    return `<img src="${safe}"${cls?` class="${cls}"`:''}${_imgAttrs(safe)}>`;
  });
  out = out.replace(RE_IMG,(m,url)=>{ const safe=_sanitizeUrlImage(url); return safe?`<img src="${safe}"${_imgAttrs(safe)}>`:''; });

  (function(){ let prev, guard=60; do{ prev=out; out = out.replace(RE_LIST_BLOCK,(m,param,inner)=>_bbListToHtml(inner,param)); if(--guard<=0) break; }while(out!==prev); })();

  // [tabs ...] -> .bb-tabs
  out = out.replace(RE_TABS,(m,attr,inner)=>{
    let id="", mm=attr && attr.match(/id=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i); if (mm) id=(mm[1]||mm[2]||mm[3]||"").trim();
    id=id.replace(/[^\w\-:.]/g,""); if(!id) id="tabs-"+Math.random().toString(36).slice(2,7);
    let tabsCls="", cm=attr && attr.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i); if (cm) tabsCls=_sanitizeClass(cm[1]||cm[2]||cm[3]||"");
    const extra = _pickTabsAnimAttrs(attr);
    const names=[]; inner.replace(RE_TAB,(_m,txt)=>{ names.push((txt||"").trim()); return _m; });
    const clsAttr = ('bb-tabs' + (tabsCls? (' ' + tabsCls.replace(/\bbb-tabs\b/g,'').trim()) : ''));
    let nav = `<div class="${clsAttr}" data-tabs-id="${id}"${extra}><ul class="bb-tabs-nav">`;
    names.forEach((nm,i)=>{ const label=renderTabNameInline(nm||""); nav+=`<li><a href="#" data-tab-index="${i}">${label}</a></li>`; });
    nav += `</ul></div>`;
    return nav;
  });

  // [tabcontent ...] -> .bb-tab-panes
  out = out.replace(RE_TABCONTENT,(m,attr,inner)=>{
    let id="", mm=attr && attr.match(/id=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i); if (mm) id=(mm[1]||mm[2]||mm[3]||"").trim();
    id=id.replace(/[^\w\-:.]/g,""); if(!id) id="tabs-"+Math.random().toString(36).slice(2,7);
    let panesCls="", cm=attr && attr.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i); if (cm) panesCls=_sanitizeClass(cm[1]||cm[2]||cm[3]||"");
    const extra = _pickTabsAnimAttrs(attr);
    const panes=[]; inner.replace(RE_PANE,(_m,body)=>{ panes.push(_normalizePaneBody(body)); return _m; });
    const clsAttr = ('bb-tab-panes' + (panesCls? (' ' + panesCls.replace(/\bbb-tab-panes\b/g,'').trim()) : ''));
    let html = `<div class="${clsAttr}" data-tabs-id="${id}"${extra}>`;
    panes.forEach((body,i)=>{ html+=`<div class="bb-tab-pane" data-tab-index="${i}">${body}</div>`; });
    html += `</div>`;
    return html;
  });

  out = out.replace(RE_SIZE,(m,val,body)=>{ const fs=_sanitizeCssValue('font-size',val); return fs?`<span style="font-size:${fs}">${body}</span>`:body; });

  const tagMap = { block:"div", span:"span", label:"label", input:"input", b:"strong", i:"em", u:"u", s:"del" };
  out = out.replace(RE_BB_MISC,(match, tag, attrString)=>{
    const tagLower=(tag||"").toLowerCase();
    if (tagLower==='spoiler' || tagLower==='quote') return match;
    if (tagLower==='n') return match.startsWith("[/") ? "</div>" : '<div class="bb-n">';
    if (tagLower==='z') return '<p class="bb-z"></p>';
    const htmlTag = tagMap[tagLower] || tagLower; if (!htmlTag) return "";
    const isClosing = match.startsWith("[/");
    if (htmlTag==='img'){
      if (isClosing) return '';
      const m = /\bsrc=(?:"([^"]*)"|'([^']*?)'|([^\s\]]+))/i.exec(attrString||'');
      const src = _sanitizeUrlImage((m && (m[1]||m[2]||m[3]))||'');
      return src ? `<img src="${src}"${_imgAttrs(src)}>` : '';
    }
    if (isClosing) return `</${htmlTag}>`;
    let safeAttrs="";
    const attrRegex=/(\w+)\s*=\s*(?:"([^"]*?)"|'([^']*?)'|([^\s\]]+))/g;
    let a; while((a=attrRegex.exec(attrString))){
      const name=(a[1]||"").toLowerCase();
      let value = a[2] ?? a[3] ?? a[4] ?? "";
      if (name === 'style') value = _normalizeCssSpaces(value);
      const val = String(value).replace(/"/g, '&quot;');
      safeAttrs += ` ${name}="${val}"`;
    }
    return htmlTag==="input"?`<input${safeAttrs}>`:`<${htmlTag}${safeAttrs}>`;
  });
  return out;
}

// =================== АСИНХРОННЫЙ ПАРСЕР (тайм-слайсинг) ===================
function _yieldIdle(cb){ if (window.requestIdleCallback) requestIdleCallback(cb, { timeout: 80 });
  else if (window.requestAnimationFrame) requestAnimationFrame(()=>setTimeout(cb,0));
  else setTimeout(cb,0);
}
function runStepsWithBudget(steps, budgetMs = 6, done) {
  let i = 0;
  (function loop() {
    const t0 = performance.now();
    for (; i < steps.length; i++) {
      steps[i]();
      if (performance.now() - t0 >= budgetMs) { _yieldIdle(loop); return; }
    }
    done && done();
  })();
}
function replaceAsyncBudget(str, regex, replacer, budgetMs = 6) {
  const re = new RegExp(regex.source, regex.flags);
  let out = '', last = 0;
  return new Promise((resolve) => {
    function step() {
      const t0 = performance.now();
      let m;
      while ((m = re.exec(str))) {
        out += str.slice(last, m.index);
        out += replacer(m[0], m[1], m[2], m);
        last = re.lastIndex;
        if (performance.now() - t0 >= budgetMs) { _yieldIdle(step); return; }
      }
      out += str.slice(last);
      resolve(out);
    }
    step();
  });
}
function parseSafeBBCodeAsync(input){
  return new Promise((resolve)=>{
    let out = String(input || '');
    const steps = [
      ()=>{ if(out.indexOf('[imgconst')!==-1) out = out.replace(RE_IMGCONST,(match, attrString, url)=>{
              let cls=""; const mm=attrString && attrString.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
              if (mm) cls=_sanitizeClass(mm[1]||mm[2]||mm[3]||"");
              const safe=_sanitizeUrlImage((url||"").trim()); if(!safe) return '';
              return `<img src="${safe}"${cls?` class=\"${cls}\"`:''}${_imgAttrs(safe)}>`;
            }); },
      ()=>{ if(out.indexOf('[img]')!==-1) out = out.replace(RE_IMG,(m,url)=>{ const safe=_sanitizeUrlImage(url); return safe?`<img src="${safe}"${_imgAttrs(safe)}>`:''; }); },
      ()=>{ if(out.indexOf('[list')!==-1){ let prev,guard=60; do{ prev=out; out=out.replace(RE_LIST_BLOCK,(m,param,inner)=>_bbListToHtml(inner,param)); if(--guard<=0) break; }while(out!==prev); } },
      ()=>{ if(out.indexOf('[tabs')!==-1) out = out.replace(RE_TABS,(m,attr,inner)=>{
              let id="", mm=attr && attr.match(/id=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
              if (mm) id=(mm[1]||mm[2]||mm[3]||"").trim();
              id=id.replace(/[^\w\-:.]/g,""); if(!id) id="tabs-"+Math.random().toString(36).slice(2,7);
              let tabsCls="", cm=attr && attr.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
              if (cm) tabsCls=_sanitizeClass(cm[1]||cm[2]||cm[3]||"");
              const extra = _pickTabsAnimAttrs(attr);
              const names=[]; inner.replace(RE_TAB,(_m,txt)=>{ names.push((txt||"").trim()); return _m; });
              const clsAttr = ('bb-tabs' + (tabsCls? (' ' + tabsCls.replace(/\bbb-tabs\b/g,'').trim()) : ''));
              let nav = `<div class=\"${clsAttr}\" data-tabs-id=\"${id}\"${extra}><ul class=\"bb-tabs-nav\">`;
              names.forEach((nm,i)=>{ const label=renderTabNameInline(nm||""); nav+=`<li><a href=\"#\" data-tab-index=\"${i}\">${label}</a></li>`; });
              nav += `</ul></div>`; return nav;
            }); },
      ()=>{ if(out.indexOf('[tabcontent')!==-1) out = out.replace(RE_TABCONTENT,(m,attr,inner)=>{
              let id="", mm=attr && attr.match(/id=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
              if (mm) id=(mm[1]||mm[2]||mm[3]||"").trim();
              id=id.replace(/[^\w\-:.]/g,""); if(!id) id="tabs-"+Math.random().toString(36).slice(2,7);
              let panesCls="", cm=attr && attr.match(/class=(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/i);
              if (cm) panesCls=_sanitizeClass(cm[1]||cm[2]||cm[3]||"");
              const extra = _pickTabsAnimAttrs(attr);
              const panes=[]; inner.replace(RE_PANE,(_m,body)=>{ panes.push(_normalizePaneBody(body)); return _m; });
              const clsAttr = ('bb-tab-panes' + (panesCls? (' ' + panesCls.replace(/\bbb-tab-panes\b/g,'').trim()) : ''));
              let html = `<div class=\"${clsAttr}\" data-tabs-id=\"${id}\"${extra}>`;
              panes.forEach((body,i)=>{ html+=`<div class=\"bb-tab-pane\" data-tab-index=\"${i}\">${body}</div>`; });
              html += `</div>`; return html;
            }); },
      ()=>{ if(/\[size=/i.test(out)) out = out.replace(RE_SIZE,(m,val,body)=>{ const fs=_sanitizeCssValue('font-size',val); return fs?`<span style=\"font-size:${fs}\">${body}</span>`:body; }); }
    ];
    runStepsWithBudget(steps, 6, () => {
      if (out.indexOf('[') !== -1) replaceAsyncBudget(out, RE_BB_MISC, _miscBbReplacer, 6).then((res) => resolve(res));
      else resolve(out);
    });
  });
}

// =================== Санитайзер контейнера ===================
function parseContainer(container) {
  if (container.dataset.cleaned === "1") return;

  (function removeBRFast(root){
    const list = root.getElementsByTagName('br');
    for (let i = list.length - 1; i >= 0; i--){
      const br = list[i];
      if (br.closest && br.closest('.code-box, pre, code')) continue;
      br.remove();
    }
  })(container);

  const BLOCK_TAGS = new Set(["div","ul","ol","li","blockquote","pre","code"]);
  const ALLOWED = new Set(["div","p","strong","em","u","img","span","del","a","ul","ol","li","blockquote","pre","code"]);
  const PRESERVE_SELECTOR = '.code-box, .js-preserve, [data-preserve], [data-bb-preserve], [data-widget], [data-module]';

  const isWsOnly = (node) =>
    Array.from(node.childNodes).every(ch => {
      if (ch.nodeType === Node.TEXT_NODE) return ch.nodeValue.replace(/\u00A0/g,' ').trim() === '';
      if (ch.nodeType === Node.ELEMENT_NODE) return ch.tagName === 'BR';
      return true;
    });

  const unwrapTargetFromP = (p) => {
    if (p.children.length === 1 && p.textContent.trim() === '') {
      const only = p.children[0];
      if (only.tagName === 'IMG') return only;
      if (only.tagName === 'A' && only.children.length === 1 && only.children[0].tagName === 'IMG') return only;
      if (BLOCK_TAGS.has(only.tagName.toLowerCase())) return only;
    }
    return null;
  };

  function processNode(node) {
    const frag = document.createDocumentFragment();

    if (node.nodeType === Node.TEXT_NODE) { frag.appendChild(document.createTextNode(node.nodeValue)); return frag; }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = node.tagName.toLowerCase();

      if (node.matches && node.matches(PRESERVE_SELECTOR)) { frag.appendChild(node.cloneNode(true)); return frag; }

      if (tag === 'p') {
        if (node.classList && node.classList.contains('bb-z')) { const p = document.createElement('p'); p.className = 'bb-z'; frag.appendChild(p); return frag; }
        if (isWsOnly(node)) return frag;
        const unwrap = unwrapTargetFromP(node); if (unwrap) return processNode(unwrap);
      }

      if (ALLOWED.has(tag)) {
        const clone = node.cloneNode(false);
        const st = clone.getAttribute && clone.getAttribute('style'); if (st) clone.setAttribute('style', _normalizeCssSpaces(st));
        Array.from(node.childNodes).forEach(child => clone.appendChild(processNode(child)));
        frag.appendChild(clone); return frag;
      }
    }

    if (node.childNodes && node.childNodes.length) Array.from(node.childNodes).forEach(child => frag.appendChild(processNode(child)));
    return frag;
  }

  const outFrag = document.createDocumentFragment();
  Array.from(container.childNodes).forEach(child => outFrag.appendChild(processNode(child)));

  __bbGuard.allowMutations(()=>{ container.innerHTML = ""; container.appendChild(outFrag); });
  container.dataset.cleaned = "1";
}

// =================== ТОНКИЙ АДАПТЕР ДЛЯ ТАБОВ (логика вынесена во внешний рантайм) ===================
function enhanceTabs(scope){
  if (window.__bbTabs && typeof window.__bbTabs.enhance === 'function'){
    window.__bbTabs.enhance(scope);
  }
}

// =================== Починка «висячих» [*] ===================
function fixOrphanListItems(scope){
  const root = (scope instanceof HTMLElement ? scope : document);
  if (!/\[\*\]/.test(root.textContent || '')) return;

  const walker=document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node){
      if (node.closest && node.closest('ul,ol,li,.bb-tabs,.bb-tab-panes')) return NodeFilter.FILTER_REJECT;
      const html=(node.innerHTML||'').trim();
      return /^\[\*\]/.test(html)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
    }
  });

  const starts=[];
  while(walker.nextNode()){
    const el=walker.currentNode;
    const prev=el.previousElementSibling;
    if(!prev || !/^\s*\[\*\]/.test((prev.innerHTML||'').trim())) starts.push(el);
  }

  starts.forEach(startEl=>{
    if(!startEl.isConnected) return;
    const group=[]; let cur=startEl;
    while(cur && cur.nodeType===1 && /^\s*\[\*\]/.test((cur.innerHTML||'').trim())){ group.push(cur); cur=cur.nextElementSibling; }
    if(!group.length) return;
    const ul=document.createElement('ul');
    group.forEach(node=>{
      const body=(node.innerHTML||'').replace(/^\s*\[\*\]\s*/,'').trim();
      const li=document.createElement('li'); li.innerHTML=body; ul.appendChild(li);
    });
    startEl.parentNode.insertBefore(ul, group[0]);
    group.forEach(n=>n.remove());
  });
}

// =================== Очередь парсинга и показ ===================
function djb2(str){ let h = 5381, i = str.length|0; while(i--) h = ((h << 5) + h) ^ str.charCodeAt(i); return (h >>> 0).toString(36); }
function _needSyncParse(bb){
  const s = String(bb||'');
  if (/\[(?:block|tabs|tabcontent|pane)\b/i.test(s)) return true;
  if ((s.match(/\[/g)||[]).length >= 8) return true;
  return false;
}

const _postsQueue = [];
let _parsingNow = false;

function enqueuePost(block){
  const bb = String(block.innerHTML||'');
  const hash = djb2(bb);
  if (block.dataset.bbHash === hash){
    showPostContent(block);
    block.dataset.parsed="1";
    return;
  }
  block.dataset.bbHash = hash;

  _postsQueue.push(block);
  if(!_parsingNow) drainPostsQueue();
}
function drainPostsQueue(){
  if (_parsingNow) return;
  const next = _postsQueue.shift();
  if (!next) return;
  _parsingNow = true;

  const bbcode = next.innerHTML;

  if (bbcode.indexOf('[') === -1) {
    finalizePost(next, bbcode);
    _parsingNow = false; _yieldIdle(drainPostsQueue);
    return;
  }
  if (_needSyncParse(bbcode)) {
    const html = parseSafeBBCodeSync(bbcode);
    finalizePost(next, html);
    _parsingNow = false; _yieldIdle(drainPostsQueue);
    return;
  }
  parseSafeBBCodeAsync(bbcode).then(html=>{
    finalizePost(next, html);
    _parsingNow = false; _yieldIdle(drainPostsQueue);
  });
}

function showPostContent(block){ block.style.opacity="1"; }

function finalizePost(block, html){
  if (block.dataset.parsed==="1") return;
  block.dataset.parsed="1";

  if (html !== block.innerHTML){
    __bbGuard.allowMutations(()=>{ block.innerHTML = html; });
  }

  _fixChevronAttrsDeep(block);
  startChevronWatch(block);

  fixOrphanListItems(block);
  block.querySelectorAll(".site-container").forEach(container=>parseContainer(container));
  if (block.querySelector('.bb-tabs[data-tabs-id], .bb-tab-panes[data-tabs-id]')) enhanceTabs(block);

  // плавный показ
  showPostContent(block);
}

// =================== Автозапуск и наблюдение за новыми постами ===================
function parsePosts(root=document){
  const list = (root instanceof HTMLElement && root.classList && root.classList.contains('post-content'))
    ? [root]
    : Array.from(root.querySelectorAll('.post-content'));
  if (!list.length) return;
  list.forEach(block=>enqueuePost(block));
}

function _onReadyBoot(){
  parsePosts();
  document.querySelectorAll('.post-content').forEach(_fixChevronAttrsDeep);
}
if(document.readyState==="loading"){
  document.addEventListener("readystatechange",function onReady(){
    if(document.readyState==="interactive"){
      document.removeEventListener("readystatechange",onReady);
      _onReadyBoot();
    }
  });
}else {
  _onReadyBoot();
}

// Наблюдаем за добавлениями .post-content
const queueAdds = new Set();
let flushTimer = 0;
function scheduleFlush(){
  if (flushTimer) return;
  const schedule = window.requestIdleCallback
    ? (cb)=>{ flushTimer = requestIdleCallback(cb, { timeout: 120 }); }
    : (cb)=>{ flushTimer = setTimeout(cb, 32); };
  schedule(()=>{ queueAdds.forEach(n=>parsePosts(n)); queueAdds.clear(); flushTimer = 0; });
}
const observer=new MutationObserver(muts=>{
  for(const m of muts){
    for(const node of m.addedNodes){
      if(!(node instanceof HTMLElement)) continue;
      if(node.classList && node.classList.contains("post-content")){
        queueAdds.add(node);
      } else if(node.querySelectorAll){
        node.querySelectorAll(".post-content").forEach(el=>queueAdds.add(el));
      }
      if ((node.matches && (node.matches('.bb-tabs[data-tabs-id]') || node.matches('.bb-tab-panes[data-tabs-id]')))
          || (node.querySelector && (node.querySelector('.bb-tabs[data-tabs-id]') || node.querySelector('.bb-tab-panes[data-tabs-id]')))) {
        enhanceTabs(node);
      }
    }
  }
  scheduleFlush();
});
observer.observe(document.body,{childList:true,subtree:true});
