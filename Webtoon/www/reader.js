(function () {
  'use strict';

  const paths = {
    back: 'M20 12H4m7-7-7 7 7 7',
    prev: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7',
    heart: 'M12 21C10 19 2 14 2 8.5A5.5 5.5 0 0 1 12 5.3 5.5 5.5 0 0 1 22 8.5C22 14 14 19 12 21Z',
    expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    reduce: 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
    top: 'M5 4h14m-7 16V8m-6 6 6-6 6 6',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1',
    play: 'M6 4.5a1 1 0 0 1 1.5-.9l13 7.5a1 1 0 0 1 0 1.8l-13 7.5A1 1 0 0 1 6 19.5Z',
    pause: 'M6 5h3v14H6zM15 5h3v14h-3z',
    cut: 'M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4m4-3h.2m3.8 0h.2m3.8 0h.2',
    sliders: 'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm6 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    speed: 'M4 18a10 10 0 1 1 16 0H4Zm8-4 5-6m-9 2-.5-.5M12 7v.5',
    bookmark: 'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z',
    star: 'm12 2 3 6.3 7 1-5.1 4.9 1.3 7-6.2-3.4-6.2 3.4 1.3-7L2 9.3l7-1Z',
    person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-12 12a8 6 0 0 1 16 0',
    photo: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 14 5-5 4 4 4-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
    skill: 'm14 2-11 12h8l-1 8 11-13h-8Z',
    hills: 'M2 20 9 8l4 6 3-5 6 11H2ZM8 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
    pen: 'm4 16 13-13 4 4-13 13-5 1Zm10-10 4 4M13 21h8',
    note: 'M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M8 16l1-4L19 2l3 3-10 10Z',
    redo: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
    folder: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM12 10v7m-3-3 3 3 3-3',
    plus: 'M5 12h14M12 5v14', minus: 'M5 12h14', close: 'M5 5l14 14M5 19 19 5'
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  const num = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
  const book = () => window.Book;
  const state = () => book().state;
  let current = null;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = 'rr-' + cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  const div = (cls, text) => el('div', cls, text);
  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const p = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'rr-icon');
    p.setAttribute('d', paths[key]);
    svg.append(p);
    return svg;
  }
  function label(node, text) {
    node.setAttribute('aria-label', text);
    node.title = text;
  }
  function button(key, text, fn, cls = 'iconbtn') {
    const btn = el('button', 'btn');
    btn.type = 'button';
    btn.classList.add('rr-' + cls);
    label(btn, text);
    if (key) btn.append(icon(key));
    if (cls !== 'iconbtn') btn.append(el('span', '', text));
    btn.addEventListener('click', fn);
    return btn;
  }
  function pressed(btn, on) {
    btn.setAttribute('aria-pressed', String(!!on));
  }
  function range(text, min, max, step, value, change) {
    const r = el('input', 'range');
    Object.assign(r, { type: 'range', min, max, step, value });
    label(r, text);
    paint(r, value);
    r.addEventListener('input', () => {
      paint(r, +r.value);
      change(+r.value);
    });
    return r;
  }
  function paint(r, value) {
    r.value = value;
    r.style.setProperty('--rr-fill', (r.value - r.min) * 100 / (r.max - r.min) + '%');
  }

  // Resolve against the actual WebView/preview document. Never use a package URL as HTML or CSS.
  function localURL(src) {
    if (typeof src !== 'string' || !src || /[\\:?#\x00-\x1f]/.test(src)) return '';
    try {
      const path = decodeURIComponent(src.replace(/^\.\//, ''));
      if (/[%\\:?#\x00-\x1f]/.test(path) || path.split('/').some(s => !s || s === '..' || s === '.')) return '';
      const url = new URL(src, location.href);
      if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin) return '';
      return url.href;
    } catch (_) { return ''; }
  }
  function rectangle(panel, full) {
    const w = Math.max(1, num(panel.w)), h = Math.max(1, num(panel.h));
    const c = panel.crop;
    if (!full && Array.isArray(c) && c.length === 4 && c.every(Number.isFinite)) {
      const [x, y, cw, ch] = c;
      if (x >= 0 && y >= 0 && cw > 0 && ch > 0 && x + cw <= w && y + ch <= h)
        return { w, h, x, y, cw, ch, cropped: true };
    }
    return { w, h, x: 0, y: 0, cw: w, ch: h, cropped: false };
  }

  // Each frame clips a full-resolution image. Equal URLs share the browser's image cache.
  function frame(panel, index, full = false) {
    const rect = rectangle(panel, full);
    const box = div('frame');
    const media = div('media');
    box.style.aspectRatio = rect.cw + ' / ' + rect.ch;
    box.append(media);
    const url = localURL(panel.src);
    let live = false;
    function fail() {
      const msg = div('error', '이미지를 불러올 수 없습니다');
      if (url) msg.append(button('redo', '다시 시도', load, 'retry'));
      media.replaceChildren(msg);
    }
    function load() {
      live = true;
      if (!url) return fail();
      const img = el('img', 'img');
      img.alt = (index + 1) + '컷';
      img.draggable = false;
      img.decoding = 'async';
      const { w, h, x, y, cw, ch } = rect;
      Object.assign(img.style, {
        width: w / cw * 100 + '%', height: h / ch * 100 + '%',
        left: -x / cw * 100 + '%', top: -y / ch * 100 + '%'
      });
      img.onerror = () => { if (img.parentNode === media) fail(); };
      media.replaceChildren(img);
      img.src = url;
    }
    function show(enabled) {
      if (enabled === live) return;
      if (enabled) load();
      else {
        live = false;
        media.replaceChildren();
      }
    }
    return { rect, box, show };
  }

  function dialogue(line, side) {
    const type = ['caption', 'thought', 'sfx'].includes(line.type) ? line.type : 'speech';
    const align = ['left', 'right'].includes(line.align) ? line.align : 'center';
    const x = clamp(num(line.x, 50), 0, 100);
    const bubble = el('div', 'bubble');
    bubble.classList.add('rr-' + type);
    bubble.style.fontSize = clamp(num(line.size, 1), 0.6, 2.8) + 'em';
    bubble.style.textAlign = align;
    bubble.append(el('span', 'words', line.text));
    if (type === 'speech' || type === 'thought') {
      // The stem is a separate layer so it can point back up from a lower gutter.
      const stem = el('i', 'stem');
      stem.setAttribute('aria-hidden', 'true');
      bubble.append(stem);
      if (side === 'below' || (!side && num(line.y) > 75)) bubble.classList.add('rr-up');
      if (x > 50) bubble.classList.add('rr-flip');
    }
    if (line.speaker) {
      const who = book().person(line.speaker);
      if (who) bubble.setAttribute('aria-label', who.name + ' ' + line.text);
    }
    const node = div(side ? 'gutter' : 'inset');
    node.append(bubble);
    return { node, bubble, x, y: num(line.y, 50), align, side, type };
  }

  function buildCut(panel, index) {
    const cut = div('cut');
    cut.dataset.rrIndex = index;
    const art = frame(panel, index);
    const before = div('above'), after = div('below');
    const lines = (Array.isArray(panel.lines) ? panel.lines : [])
      .filter(l => l && typeof l.text === 'string' && l.text.trim())
      .map(l => dialogue(l, l.y < 0 ? 'above' : l.y > 100 ? 'below' : ''))
      .sort((a, b) => a.y - b.y);
    for (const l of lines) {
      (l.side === 'above' ? before : l.side ? after : art.box).append(l.node);
    }
    const mark = div('mark');
    mark.append(icon('bookmark'));
    art.box.append(mark);
    const extra = div('below');
    cut.append(before, art.box, extra, after);
    cut.style.paddingBottom = Math.max(0, num(panel.gap)) / 4 + '%';
    return { panel, cut, art, lines, mark, extra };
  }

  // Measure after Korean line wrapping. Batch reads before writes, including on rotation.
  function placeLines(cuts, width) {
    const placements = [];
    const pad = width * .026;
    for (const c of cuts) {
      if (!c.lines.length) continue;
      const height = c.art.box.offsetHeight;
      const occupied = [];
      let spill = false;
      for (const l of c.lines) {
        const w = l.bubble.offsetWidth, h = l.bubble.offsetHeight;
        const anchor = l.align === 'left' ? 0 : l.align === 'right' ? 1 : .5;
        const left = clamp(width * l.x / 100 - w * anchor, pad, width - w - pad);
        let top = 0;
        if (!l.side && !spill) {
          const stem = l.bubble.querySelector('.rr-stem');
          const tail = stem ? stem.offsetHeight : 0;
          const tilt = l.type === 'sfx' ? w * .065 : 0;
          const above = tilt + (l.y > 75 ? tail : 0);
          const below = tilt + (l.y > 75 ? 0 : tail);
          const limit = height - h - pad - below;
          top = clamp(height * l.y / 100 - h / 2, pad + above, limit);
          for (const prev of occupied) {
            if (prev.right > left && prev.left < left + w && top - above < prev.bottom && top + h + below > prev.top)
              top = prev.bottom + above;
          }
          // On unusually shallow cuts, preserve reading order instead of clipping text.
          spill = top > limit;
          occupied.push({ left, right: left + w, top: top - above, bottom: top + h + below + pad });
        }
        placements.push({ c, l, left, top, spill: !l.side && spill });
      }
    }
    for (const { c, l, left, top, spill } of placements) {
      l.bubble.style.left = left + 'px';
      if (l.side) continue;
      if (spill) {
        l.node.className = 'rr-gutter';
        l.node.style.top = '';
        l.bubble.classList.add('rr-up');
        c.extra.append(l.node);
      } else {
        if (l.node.parentNode !== c.art.box) {
          l.node.className = 'rr-inset';
          l.bubble.classList.toggle('rr-up', l.y > 75);
          c.art.box.insertBefore(l.node, c.mark);
        }
        l.node.style.top = top + 'px';
      }
    }
  }

  function native(method, value) {
    try {
      if (window.Android && typeof window.Android[method] === 'function') {
        window.Android[method](value);
        return true;
      }
    } catch (_) { /* Local preview fallback */ }
    return false;
  }

  function open(id, index) {
    const ep = book().episode(id);
    if (!ep || !Array.isArray(ep.panels) || !ep.panels.length) {
      book().toast('아직 감상할 수 있는 컷이 없습니다.');
      return;
    }
    if (current && current.ep === ep) {
      current.jump(index);
      return;
    }
    const keepFull = current && current.full();
    if (current) current.destroy(true);
    const root = document.getElementById('reader');
    root.hidden = false;
    root.replaceChildren();
    document.body.classList.add('rr-reading');
    const lifetime = new AbortController();
    const listen = (obj, event, fn, opts = {}) =>
      obj.addEventListener(event, fn, { ...opts, signal: lifetime.signal });
    const cuts = ep.panels.map(buildCut);
    const no = String(ep.no) + '화';
    const view = div('view');
    view.tabIndex = -1;
    view.setAttribute('role', 'region');
    label(view, no + ' ' + ep.title);
    const strip = div('strip');
    strip.append(...cuts.map(c => c.cut));
    const dim = div('dim');
    const topBar = div('top'), bottomBar = div('bottom');
    const top = div('head'), bottom = div('foot');
    topBar.append(top);
    bottomBar.append(bottom);
    const prev = neighbour(-1), next = neighbour(1);
    let zoom = 1, fullscreen = !!keepFull, raw = null, popup = null;
    let bars = true, position = 0, baseWidth = 0;
    let height = 0, readingLength = 0, offsets = [], savedTimer = 0;
    const mounted = new Set();
    let ticking = 0, autoFrame = 0, resizeFrame = 0, closed = false;
    const leave = () => book().go('episodes');
    const heading = div('heading');
    heading.append(el('span', 'number', no), el('strong', 'title', ep.title));
    const heart = button('heart', '즐겨찾기 추가', favorite);
    const expand = button('expand', '전체 화면', toggleFull);
    top.append(button('back', '회차 목록으로 돌아가기', leave), heading, heart, expand);

    const seek = div('seek');
    const count = el('span', 'count');
    const percent = el('span', 'percent');
    const slider = range('감상 위치', 0, 1000, 1, 0, value => {
      stop();
      view.scrollTop = value === 1000 ? height : value / 1000 * readingLength;
      update();
    });
    seek.append(button('top', '처음으로', () => jump(0)), count, slider, percent);
    const tools = div('tools');
    const auto = button('play', '자동', toggleAuto, 'tool');
    const actions = button('cut', '컷 메뉴', () => menu(position), 'tool');
    tools.append(nav(prev, -1), button('list', '목록', leave, 'tool'), auto, actions,
      button('sliders', '보기 설정', settings, 'tool'), nav(next, 1));
    bottom.append(seek, tools);
    const end = div('end');
    const endContent = div('end-content');
    const endHeart = button('heart', '즐겨찾기 추가', favorite, 'secondary');
    const endNav = div('end-nav');
    endNav.append(nav(prev, -1, true), button('list', '회차 목록', leave, 'end-link'), nav(next, 1, true));
    endContent.append(div('ornament'), div('end-number', no + ' 끝'), el('h2', 'end-title', ep.title));
    if (!next) endContent.append(div('last', '현재 등록된 마지막 회차입니다.'));
    endContent.append(button('star', '이번 화 평가하기', () => review(-1, 'episode'), 'primary'), endHeart, endNav);
    end.append(endContent);
    view.append(div('spacer'), strip, end);
    root.append(view, topBar, bottomBar, dim);

    function neighbour(direction) {
      const list = book().episodes.filter(item => item.panels && item.panels.length)
        .sort((a, b) => num(a.no) - num(b.no));
      return list[list.findIndex(item => item.id === ep.id) + direction];
    }
    function nav(item, direction, atEnd) {
      const forward = direction === 1;
      const b = button(forward ? 'next' : 'prev', forward ? '다음 화' : '이전 화',
        () => { if (item) book().openEpisode(item.id); }, atEnd ? 'end-link' : 'tool');
      b.disabled = !item;
      return b;
    }
    function favorite() {
      book().toggleFavorite(id);
      refresh();
    }
    function marked(i) {
      return state().bookmarks.some(m => m.episodeId === id && m.index === i);
    }
    function refresh() {
      const liked = book().isFavorite(id);
      const text = liked ? '즐겨찾기 해제' : '즐겨찾기 추가';
      for (const btn of [heart, endHeart]) {
        pressed(btn, liked);
        label(btn, text);
      }
      endHeart.lastChild.textContent = text;
      cuts.forEach((c, i) => { c.mark.hidden = !marked(i); });
      actions.classList.toggle('rr-saved', marked(position));
    }
    function toggleBookmark(i) {
      const list = state().bookmarks;
      const k = list.findIndex(m => m.episodeId === id && m.index === i);
      const old = list[k];
      if (k < 0) list.push({ episodeId: id, index: i, at: Date.now() });
      else list.splice(k, 1);
      if (book().save() === false) {
        if (k < 0) list.pop();
        else list.splice(k, 0, old);
        return;
      }
      refresh();
      dismiss();
      book().toast((i + 1) + (k < 0 ? '컷을 북마크했습니다.' : '컷의 북마크를 해제했습니다.'));
    }

    function setBars(show) {
      bars = show;
      root.classList.toggle('rr-quiet', !show);
      topBar.inert = bottomBar.inert = !show;
    }
    function fullIcon() {
      expand.replaceChildren(icon(fullscreen ? 'reduce' : 'expand'));
      label(expand, fullscreen ? '전체 화면 종료' : '전체 화면');
      pressed(expand, fullscreen);
    }
    function toggleFull() {
      fullscreen = !fullscreen;
      fullIcon();
      setBars(!fullscreen);
      if (native('immersive', fullscreen)) return;
      if (fullscreen && document.fullscreenEnabled) {
        document.documentElement.requestFullscreen().catch(() => {
          if (!closed) { fullscreen = false; fullIcon(); }
        });
      } else if (!fullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
    listen(document, 'fullscreenchange', () => {
      if (!document.fullscreenElement) {
        fullscreen = false;
        fullIcon();
        setBars(true);
      }
    });
    function brightness() {
      const b = clamp(num(state().settings.brightness, 1), .1, 1);
      dim.style.opacity = native('setBrightness', b) ? 0 : 1 - b;
    }

    // The spacer puts the reading anchor immediately below the toolbar, even when hidden.
    // A viewport-sized end section lets a very short last cut align to the same anchor.
    function layout() {
      baseWidth = Math.min(view.clientWidth, 800);
      const visibleHeight = view.clientHeight - topBar.offsetHeight;
      const width = baseWidth * zoom;
      strip.style.width = width + 'px';
      strip.style.fontSize = (clamp(baseWidth * .039, 14, 26) * zoom) + 'px';
      placeLines(cuts, width);
      offsets = cuts.map(c => c.cut.offsetTop);
      height = strip.offsetHeight;
      readingLength = Math.max(0, height - Math.max(0, visibleHeight - bottomBar.offsetHeight));
      offsets.push(height);
    }
    function indexAt(y) {
      let lo = 0, hi = cuts.length;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        // offsetTop is integral CSS pixels. Scrolling snaps to device pixels (e.g. DPR 2.625).
        if (offsets[mid] <= y + .5) lo = mid;
        else hi = mid;
      }
      return lo;
    }
    function locate(y = view.scrollTop) {
      const index = indexAt(y);
      const dy = y - offsets[index];
      const offset = dy < .5 ? 0 : clamp(dy / Math.max(1, offsets[index + 1] - offsets[index]), 0, 1);
      return { index, offset };
    }
    function target(p) {
      const i = clamp(Math.trunc(num(p.index)), 0, cuts.length - 1);
      return offsets[i] + clamp(num(p.offset), 0, 1) * (offsets[i + 1] - offsets[i]);
    }
    function loadWindow() {
      const y = view.scrollTop;
      const size = view.clientHeight;
      const start = indexAt(y - size * 1.25);
      const finish = indexAt(y + size * 2.25);
      for (const i of mounted) {
        if (i < start - 1 || i > finish + 1) {
          cuts[i].art.show(false);
          mounted.delete(i);
        }
      }
      for (let i = start; i <= finish; i++) {
        if (!mounted.has(i)) {
          cuts[i].art.show(true);
          mounted.add(i);
        }
      }
    }
    function progress() {
      const point = locate();
      const old = state().progress[id];
      const finished = view.scrollTop >= readingLength - 1;
      const pct = finished ? 100 : clamp(Math.round(100 * view.scrollTop / Math.max(1, readingLength)), 0, 99);
      return { ...point, percent: pct, done: !!(old && old.done) || finished, at: Date.now() };
    }
    function flush() {
      clearTimeout(savedTimer);
      savedTimer = 0;
      if (closed || !height) return;
      // Define an own key even for an untrusted package id such as "__proto__".
      Object.defineProperty(state().progress, id, {
        value: progress(), writable: true, enumerable: true, configurable: true
      });
      book().save();
    }
    function update() {
      if (closed || !height) return;
      loadWindow();
      const p = progress();
      if (position !== p.index || !count.textContent) {
        position = p.index;
        count.textContent = (position + 1) + ' / ' + cuts.length + '컷';
        actions.classList.toggle('rr-saved', marked(position));
        label(actions, (position + 1) + '컷 메뉴');
      }
      if (percent.textContent !== p.percent + '%') percent.textContent = p.percent + '%';
      paint(slider, p.percent === 100 ? 1000 : 1000 * view.scrollTop / Math.max(1, readingLength));
      slider.setAttribute('aria-valuetext', count.textContent + ', ' + percent.textContent);
      if (!savedTimer) savedTimer = setTimeout(flush, 800);
    }
    function jump(i) {
      stop();
      dismiss();
      if (raw) raw.close();
      const resume = i == null || num(i, -1) < 0;
      const point = resume ? state().progress[id] || {} : { index: i, offset: 0 };
      view.scrollLeft = (strip.offsetWidth - view.clientWidth) / 2;
      view.scrollTop = target(point);
      setBars(true);
      update();
      flush();
    }
    function resize() {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        const point = locate();
        const cx = (view.scrollLeft + view.clientWidth / 2 - strip.offsetLeft) / strip.offsetWidth;
        layout();
        view.scrollTop = target(point);
        view.scrollLeft = strip.offsetLeft + cx * strip.offsetWidth - view.clientWidth / 2;
        if (raw) raw.resize();
        update();
      });
    }
    function zoomAt(value, x = view.clientWidth / 2, y = view.clientHeight / 2) {
      const nextZoom = clamp(value, 1, 4);
      if (Math.abs(nextZoom - zoom) < .001) return;
      const fx = (view.scrollLeft + x - strip.offsetLeft) / strip.offsetWidth;
      const dy = y - strip.offsetTop;
      const point = locate(view.scrollTop + dy);
      zoom = nextZoom;
      layout();
      view.scrollLeft = strip.offsetLeft + fx * strip.offsetWidth - x;
      view.scrollTop = target(point) - dy;
      update();
    }
    function stop() {
      if (!autoFrame) return;
      cancelAnimationFrame(autoFrame);
      autoFrame = 0;
      auto.replaceChildren(icon('play'), el('span', '', '자동'));
      label(auto, '자동 스크롤 시작');
      pressed(auto, false);
    }
    function toggleAuto() {
      if (autoFrame) return stop();
      if (view.scrollTop >= height - 1) return book().toast('회차의 끝입니다.');
      auto.replaceChildren(icon('pause'), el('span', '', '정지'));
      label(auto, '자동 스크롤 정지');
      pressed(auto, true);
      setBars(false);
      let last = performance.now(), y = view.scrollTop;
      function step(now) {
        const speed = clamp(num(state().settings.speed, 36), 6, 160);
        y += speed * clamp(now - last, 0, 80) / 1000;
        last = now;
        view.scrollTop = y;
        if (y >= height - 1) {
          stop();
          setBars(true);
          flush();
        } else autoFrame = requestAnimationFrame(step);
      }
      autoFrame = requestAnimationFrame(step);
    }

    function hasSheet() {
      const shade = document.getElementById('shade');
      return shade ? !shade.hidden : !!(popup && popup.isConnected && !popup.closest('[hidden]'));
    }
    function dismiss() {
      if (hasSheet()) book().closeModal();
      popup = null;
    }
    function sheet(title, sub) {
      stop();
      flush();
      const body = book().modal('');
      body.scrollTop = 0;
      popup = div('modal');
      const head = div('sheet-heading');
      const info = div('sheet-info');
      info.append(el('strong', 'sheet-title', title));
      if (sub) info.append(div('sheet-sub', sub));
      head.append(info, button('close', '닫기', dismiss));
      popup.append(head);
      body.append(popup);
      return popup;
    }
    function zoomTools(get, set, max) {
      const group = div('zoom-tools');
      const minus = button('minus', '축소', () => set(Math.max(1, get() - .25)));
      const plus = button('plus', '확대', () => set(Math.min(max, get() + .25)));
      const reset = button(null, '100%', () => set(1), 'reset');
      label(reset, '기본 배율로 보기');
      group.append(minus, reset, plus);
      function sync() {
        reset.firstChild.textContent = Math.round(get() * 100) + '%';
        minus.disabled = get() <= 1;
        plus.disabled = get() >= max;
      }
      sync();
      return { group, sync };
    }
    function settings() {
      const body = sheet('보기 설정');
      const prefs = state().settings;
      function setting(key, title, min, max, initial, unit, change) {
        const row = div('setting');
        const value = el('span', 'readout', initial + unit);
        const r = range(title, min, max, 1, initial, v => {
          value.textContent = v + unit;
          change(v);
          if (!savedTimer) savedTimer = setTimeout(flush, 500);
        });
        r.addEventListener('change', flush);
        row.append(icon(key), el('strong', '', title), value, r);
        body.append(row);
      }
      setting('sun', '화면 밝기', 10, 100, Math.round(clamp(num(prefs.brightness, 1), .1, 1) * 100), '%', v => {
        prefs.brightness = v / 100;
        brightness();
      });
      setting('speed', '자동 스크롤 속도', 6, 160, clamp(num(prefs.speed, 36), 6, 160), ' px/초', v => {
        prefs.speed = v;
      });
      const scale = zoomTools(() => zoom, z => { zoomAt(z); scale.sync(); }, 4);
      const row = div('setting');
      row.append(icon('expand'), el('strong', '', '화면 배율'), scale.group);
      body.append(row, div('hint', '두 손가락으로 확대하거나 두 번 탭해 배율을 바꿀 수 있습니다. 컷을 길게 누르면 평가와 메모를 남길 수 있습니다.'),
        button('play', '자동 스크롤 시작', () => { dismiss(); toggleAuto(); }, 'primary'));
    }

    function review(i, kind, args = {}) {
      stop();
      flush();
      dismiss();
      book().openReview({ episodeId: id, index: i, kind, ...args });
    }
    function reviewPerson(i) {
      const p = cuts[i].panel;
      const ids = p.cast && p.cast.length ? p.cast : ep.cast;
      const people = Array.from(new Set(Array.isArray(ids) ? ids : [ep.hero]))
        .map(k => book().person(k)).filter(Boolean);
      if (people.length <= 1)
        return review(i, 'character', { characterId: people.length ? people[0].id : ep.hero });
      const body = sheet('캐릭터 평가', no + ' · ' + (i + 1) + '컷');
      for (const who of people) {
        const btn = button('person', who.name, () => review(i, 'character', { characterId: who.id }), 'row');
        btn.append(icon('next'));
        body.append(btn);
      }
    }
    function menu(i) {
      const p = cuts[i].panel;
      const detail = [p.location, p.technique].filter(Boolean).join(' · ');
      const body = sheet(no + ' · ' + (i + 1) + '컷', detail);
      const quick = div('quick');
      const save = button('bookmark', marked(i) ? '북마크 해제' : '북마크', () => toggleBookmark(i), 'secondary');
      pressed(save, marked(i));
      quick.append(button('photo', '원본 이미지 보기', () => original(i), 'secondary'), save);
      const kinds = div('kinds');
      kinds.append(button('person', '캐릭터 평가', () => reviewPerson(i), 'kind'),
        button('skill', '기술 평가', () => review(i, 'technique'), 'kind'),
        button('hills', '배경 평가', () => review(i, 'background'), 'kind'),
        button('pen', '작화 평가', () => review(i, 'art'), 'kind'));
      body.append(quick, kinds);
      for (const [key, text, category, status] of [
        ['note', '수정 요청 작성', '수정이 필요한 자료', '수정 필요'],
        ['redo', '재제작 요청', '수정이 필요한 자료', '전면 재제작'],
        ['folder', '게임 참고 자료로 저장', '게임 참고 자료', '게임 적용 희망']
      ]) {
        const btn = button(key, text, () => review(i, 'art', { category, status }), 'row');
        btn.append(icon('next'));
        body.append(btn);
      }
      const history = div('history');
      const types = { character: '캐릭터', background: '배경', technique: '기술', art: '작화', episode: '회차' };
      for (const r of state().reviews) {
        if (r.episodeId !== id || !r.id || (r.panelId ? r.panelId !== p.id : r.index !== i)) continue;
        const title = (types[r.kind] || '컷') + ' 평가 수정';
        const detail = r.memo || r.status || r.category;
        const edit = button('pen', detail ? title + ' · ' + detail : title,
          () => review(i, r.kind, { reviewId: r.id }), 'row');
        edit.append(icon('next'));
        history.append(edit);
      }
      if (history.childElementCount) body.append(history);
    }

    function original(i) {
      dismiss();
      const panel = cuts[i].panel;
      const layer = div('original'), canvas = div('canvas'), area = div('area');
      layer.setAttribute('role', 'dialog');
      layer.setAttribute('aria-modal', 'true');
      label(layer, '원본 이미지 보기');
      const header = div('head'), name = div('heading'), size = div('title');
      const toolbar = div('raw-tools');
      const exit = button('close', '원본 닫기', closeRaw);
      name.append(el('span', 'number', (i + 1) + '컷'), size);
      header.append(exit, name);
      const swap = button(null, '전체 원본', () => { full = !full; load(); }, 'swap');
      if (cuts[i].art.rect.cropped) header.append(swap);
      let image, full = false, scale = 1, width, h;
      const controls = zoomTools(() => scale, setScale, 8);
      toolbar.append(controls.group);
      area.append(canvas);
      layer.append(header, area, toolbar);
      root.insertBefore(layer, dim);
      function setScale(next, x = area.clientWidth / 2, y = area.clientHeight / 2) {
        const fx = (area.scrollLeft + x - canvas.offsetLeft) / Math.max(1, canvas.offsetWidth);
        const fy = (area.scrollTop + y - canvas.offsetTop) / Math.max(1, canvas.offsetHeight);
        scale = clamp(next, 1, 8);
        canvas.style.width = width * scale + 'px';
        canvas.style.marginTop = Math.max(0, (area.clientHeight - h * scale) / 2) + 'px';
        area.scrollLeft = fx * canvas.offsetWidth + canvas.offsetLeft - x;
        area.scrollTop = fy * canvas.offsetHeight + canvas.offsetTop - y;
        controls.sync();
      }
      function fit() {
        const { cw, ch } = image.rect;
        const ratio = Math.min(area.clientWidth / cw, area.clientHeight / ch);
        width = cw * ratio;
        h = ch * ratio;
        setScale(1);
      }
      function load() {
        image = frame(panel, i, full);
        canvas.replaceChildren(image.box);
        size.textContent = image.rect.cw + ' × ' + image.rect.ch;
        swap.firstChild.textContent = full ? '선택한 컷' : '전체 원본';
        label(swap, swap.firstChild.textContent);
        fit();
        image.show(true);
      }
      function closeRaw() {
        clean();
        layer.remove();
        raw = null;
        view.inert = false;
        setBars(bars);
        view.focus({ preventScroll: true });
      }
      const clean = gestures(area, () => scale, setScale);
      view.inert = topBar.inert = bottomBar.inert = true;
      raw = { close: closeRaw, resize: fit };
      load();
      exit.focus({ preventScroll: true });
    }

    // Keep ordinary one-finger scrolling native. Only pinch, double tap and hold are custom.
    function gestures(surface, getZoom, applyZoom, onHold) {
      let heldTouch = false;
      let down = null, holdTimer = 0, tapTimer = 0, tap = null, pinch = null;
      let nextFrame = 0;
      const cancel = () => {
        clearTimeout(holdTimer);
        down = null;
      };
      function clearTap() {
        clearTimeout(tapTimer);
        tap = null;
      }
      function clean() {
        cancel();
        clearTap();
        cancelAnimationFrame(nextFrame);
      }
      function point(e) {
        const b = surface.getBoundingClientRect();
        return { x: e.clientX - b.left, y: e.clientY - b.top };
      }
      const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      surface.addEventListener('contextmenu', e => e.preventDefault());
      surface.addEventListener('pointerdown', e => {
        if (e.target.closest('button,input') || e.button !== 0) return;
        if (!e.isPrimary || pinch) { clean(); return; }
        const running = !!autoFrame;
        if (running) { stop(); setBars(true); }
        down = { ...point(e), running, time: performance.now() };
        const cut = e.target.closest('.rr-cut');
        if (onHold && cut) {
          holdTimer = setTimeout(() => {
            clean();
            heldTouch = e.pointerType === 'touch';
            onHold(+cut.dataset.rrIndex);
          }, 500);
        }
      });
      surface.addEventListener('pointermove', e => {
        if (down && distance(down, point(e)) > 10) cancel();
      });
      // The release of a long press must not tap the new sheet behind the finger.
      surface.addEventListener('touchend', e => {
        if (heldTouch && e.cancelable) e.preventDefault();
        heldTouch = false;
      }, { passive: false });
      surface.addEventListener('touchcancel', () => { heldTouch = false; });
      surface.addEventListener('pointercancel', cancel);
      surface.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') cancel(); });
      surface.addEventListener('pointerup', e => {
        if (!down) return;
        const start = down, endPoint = point(e);
        cancel();
        if (pinch || start.running || distance(start, endPoint) > 10 || performance.now() - start.time > 480) return;
        if (tap && distance(tap, endPoint) < 36) {
          clearTap();
          applyZoom(getZoom() > 1.01 ? 1 : 2, start.x, start.y);
        } else {
          clearTap();
          tap = endPoint;
          tapTimer = setTimeout(() => {
            tap = null;
            if (onHold && !raw && !hasSheet()) setBars(!bars);
          }, 240);
        }
      });
      surface.addEventListener('touchstart', e => {
        if (e.touches.length !== 2) return;
        clean();
        const a = point(e.touches[0]), b = point(e.touches[1]);
        pinch = { d: Math.max(1, distance(a, b)), zoom: getZoom(), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }, { passive: true });
      surface.addEventListener('touchmove', e => {
        if (!pinch || e.touches.length !== 2) return;
        if (e.cancelable) e.preventDefault();
        const d = distance(point(e.touches[0]), point(e.touches[1]));
        const { x, y, zoom: start, d: initial } = pinch;
        cancelAnimationFrame(nextFrame);
        nextFrame = requestAnimationFrame(() => applyZoom(start * d / initial, x, y));
      }, { passive: false });
      const finishPinch = e => { if (e.touches.length < 2) pinch = null; };
      surface.addEventListener('touchend', finishPinch);
      surface.addEventListener('touchcancel', finishPinch);
      surface.addEventListener('wheel', e => {
        if (autoFrame) { stop(); setBars(true); }
        if (!e.ctrlKey) return;
        e.preventDefault();
        const p = point(e);
        applyZoom(getZoom() * Math.exp(-e.deltaY / 500), p.x, p.y);
      }, { passive: false });
      return clean;
    }

    function back() {
      if (hasSheet()) dismiss();
      else if (raw) raw.close();
      else if (fullscreen) toggleFull();
      else leave();
      return true;
    }
    function pause() {
      if (autoFrame) setBars(true);
      stop();
      flush();
    }
    function destroy(switching) {
      pause();
      dismiss();
      if (raw) raw.close();
      closed = true;
      cleanGestures();
      lifetime.abort();
      observer.disconnect();
      cancelAnimationFrame(ticking);
      cancelAnimationFrame(resizeFrame);
      if (!switching) {
        if (fullscreen) toggleFull();
        if (state().settings.brightness < 1) native('setBrightness', 1);
      }
      root.classList.remove('rr-quiet');
      document.body.classList.remove('rr-reading');
      root.hidden = true;
      root.replaceChildren();
      current = null;
    }

    const cleanGestures = gestures(view, () => zoom, zoomAt, menu);
    listen(view, 'scroll', () => {
      if (!ticking) ticking = requestAnimationFrame(() => { ticking = 0; update(); });
    }, { passive: true });
    listen(window, 'pagehide', pause);
    listen(document, 'visibilitychange', () => { if (document.hidden) pause(); });
    listen(document, 'keydown', e => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') { e.preventDefault(); back(); return; }
      if (hasSheet() || raw || e.target.closest('input,button,textarea,select')) return;
      if (e.key === ' ') { e.preventDefault(); toggleAuto(); }
      if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(e.key)) stop();
    });
    const observer = new ResizeObserver(resize);
    observer.observe(view);
    if (document.fonts) listen(document.fonts, 'loadingdone', resize);
    current = { ep, destroy, back, refresh, jump, full: () => fullscreen };
    layout();
    fullIcon();
    brightness();
    refresh();
    label(auto, '자동 스크롤 시작');
    jump(index);
    view.focus({ preventScroll: true });
  }

  window.Reader = {
    open,
    close() { if (current) current.destroy(false); },
    active() { return !!current; },
    back() { return current ? current.back() : false; },
    refresh() { if (current) current.refresh(); }
  };
})();
