(() => {
  'use strict';
  function localPreview(url) {
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      && !url.username && !url.password;
  }

  // Optional second mount on the local preview page only. Book.start() can
  // still be fetching its catalog. The first render signals that it is ready.
  function jumpToScene() {
    if (!localPreview(location)) return;
    const query = new URLSearchParams(location.search);
    const id = query.get('episode');
    if (!id || !window.Book) return;
    const book = window.Book;
    function jump() {
      const panels = book.episode(id)?.panels;
      if (!Array.isArray(panels) || !panels.length) {
        book.toast('PC 미리보기에 등록된 회차가 아닙니다.');
        return;
      }
      const panelId = query.get('panelId');
      const src = new URLSearchParams(location.hash.slice(1)).get('feedbackSrc');
      let index = 0;
      if (panelId || src) {
        // A re-ordered panel must be resolved by its stable ID. An old path
        // can stand in only when no ID exists and exactly one cut uses it.
        const matches = [];
        panels.forEach((panel, i) => {
          if (panelId ? panel.id === panelId : panel.src === src) matches.push(i);
        });
        index = matches.length === 1 ? matches[0] : -1;
      } else if (query.has('index')) {
        const value = query.get('index');
        index = /^\d+$/.test(value) ? Number(value) : -1;
      }
      if (index < 0 || index >= panels.length) {
        book.toast('평가한 컷을 정확히 찾을 수 없습니다. 컷 ID를 확인해 주세요.');
        return;
      }
      book.openEpisode(id, index);
    }
    const main = document.getElementById('main');
    if (!main || main.childElementCount || book.characters?.length) return jump();
    const ready = new MutationObserver(() => { ready.disconnect(); jump(); });
    ready.observe(main, {childList:true});
  }

  if (document.currentScript?.hasAttribute('data-book-preview')) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', jumpToScene, {once:true});
    } else jumpToScene();
    return;
  }
  if (window.Feedback) return;

  const previewBase = document.currentScript?.dataset.preview;
  const kinds = new Map([
    ['episode', '회차'], ['character', '캐릭터'], ['technique', '기술'],
    ['background', '배경'], ['art', '작화']
  ]);
  const repairs = new Set(['수정 필요', '전면 재제작', '수정 요청', '재제작 요청']);
  const collate = new Intl.Collator('ko', {numeric: true});
  const pageSize = 60;
  let dialog, ui, pending, busy = false, loaded = false;
  let items = [], people = new Map(), selected, quick = 'all', limit = pageSize;

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function button(cls, label, action) {
    const el = node('button', cls, label);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  }

  // The host's S is a global lexical binding. Never call scan() to resolve names.
  function roster() {
    const refs = new Map();
    const chars = typeof S !== 'undefined' ? S?.chars : null;
    for (const c of Array.isArray(chars) ? chars : []) {
      if (/^[0-9a-f]{12}$/i.test(c.id)) refs.set(c.id, refs.has(c.id) ? null : c);
    }
    return refs;
  }

  function formatTime(ms, short = false) {
    if (ms == null) return '날짜 미상';
    const d = new Date(ms);
    const two = n => String(n).padStart(2, '0');
    const date = [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('.');
    return short ? date : date + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds());
  }

  function scene(r) {
    const ep = r.no != null ? r.no + '화' : r.episodeId;
    const panel = r.index != null ? (r.index + 1) + '컷' : r.panelId;
    return [ep, panel].filter(Boolean).join(' · ');
  }

  function describe(r) {
    const ids = [...new Set([r.characterId, ...(r.cast || [])].filter(Boolean))];
    const names = ids.map(id => people.get(id)?.name || id);
    const kind = kinds.get(r.kind) || '기타';
    const category = r.category || '미분류';
    const status = r.status || '상태 없음';
    const scores = Object.values(r.scores || {});
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    const subject = (r.kind === 'technique' && r.technique) ||
      (r.kind === 'background' && r.location) || (r.kind === 'episode' && scene(r)) ||
      names[0] || r.technique || r.location || scene(r) || category;
    const title = subject === kind ? kind : subject + ' · ' + kind;
    return {ids, names, kind, category, status, avg, title};
  }

  function setItems(data) {
    people = roster();
    items = data.map(item => {
      const r = item.versions[0].review;
      const info = describe(r);
      const search = [info.title, info.kind, info.status, info.category, ...info.names, ...info.ids,
        r.id, r.episodeId, scene(r), r.panelId, r.src, r.technique, r.location, r.memo,
        ...Object.keys(r.scores || {})].join(' ').toLowerCase();
      return {...item, ...info, r, search};
    });
    for (const [key, label] of [['category','모든 게임 분류'], ['status','모든 상태'], ['kind','모든 유형']]) {
      const select = ui[key];
      const previous = select.value;
      const counts = new Map();
      items.forEach(a => counts.set(a[key], (counts.get(a[key]) || 0) + 1));
      select.replaceChildren(new Option(label, ''));
      for (const [name, n] of [...counts].sort((a, b) => collate.compare(a[0], b[0]))) {
        select.add(new Option(name + ' (' + n + ')', name));
      }
      if (counts.has(previous)) select.value = previous;
    }
    for (const b of ui.quick.children) {
      b.lastElementChild.textContent = items.filter(a => matches(a, b.dataset.key)).length;
    }
    loaded = true;
    render();
  }

  function matches(item, key) {
    if (key === 'all') return true;
    if (key === 'repair') return repairs.has(item.status) || item.category === '수정이 필요한 자료';
    return item.status === key;
  }

  function sortRows(a, b) {
    const sort = ui.sort.value;
    if (sort === 'high' || sort === 'low') {
      const diff = sort === 'high' ? (b.avg ?? -1) - (a.avg ?? -1) : (a.avg ?? 11) - (b.avg ?? 11);
      if (diff) return diff;
    } else if (sort === 'scene') {
      const diff = (a.r.no ?? Infinity) - (b.r.no ?? Infinity) ||
        collate.compare(a.r.episodeId || '', b.r.episodeId || '') ||
        (a.r.index ?? Infinity) - (b.r.index ?? Infinity);
      if (diff) return diff;
    }
    if (sort === 'old') return (a.r.at ?? Infinity) - (b.r.at ?? Infinity) || 0;
    return (b.r.at ?? -1) - (a.r.at ?? -1);
  }

  function reset() {
    quick = 'all';
    ui.search.value = ui.category.value = ui.kind.value = ui.status.value = '';
    render();
  }

  function badge(status) {
    const tone = repairs.has(status) ? ' fix' : status === '최종 채택' ? ' keep' : '';
    return node('span', 'fb-badge' + tone, status);
  }

  function listRow(item) {
    const {r, title, avg, category, status} = item;
    const b = button('fb-row', '', () => {
      ui.list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', 'true');
      selected = item.key;
      details(item);
      if (matchMedia('(max-width: 760px)').matches) {
        dialog.classList.add('fb-reading');
        ui.back.focus();
      }
    });
    b.setAttribute('aria-pressed', String(item.key === selected));
    const line = node('span', 'fb-line');
    line.append(badge(status), node('span', 'fb-clip', category),
      node('time', '', formatTime(r.at, true)));
    const head = node('span', 'fb-line');
    head.append(node('strong', 'fb-clip', title),
      node('span', 'fb-rating', avg == null ? '미채점' : avg.toFixed(1) + '점'));
    const meta = [r.kind !== 'episode' && scene(r), r.memo || r.technique || r.location,
      !r.memo && !r.technique && !r.location && r.panelId].filter(Boolean);
    b.append(line, head, node('span', 'fb-clip', meta.join('  ·  ') || '메모 없음'));
    return b;
  }

  function render(more = false) {
    if (!more) limit = pageSize;
    const prior = more ? ui.list.scrollTop : 0;
    const term = ui.search.value.trim().toLowerCase();
    const rows = items.filter(a => matches(a, quick) && a.search.includes(term) &&
      (!ui.category.value || a.category === ui.category.value) &&
      (!ui.status.value || a.status === ui.status.value) && (!ui.kind.value || a.kind === ui.kind.value));
    rows.sort(sortRows);
    const by = ui.group.value;
    const groups = new Map();
    for (const row of rows) {
      const key = by ? row[by] : '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    const visible = [...groups.values()].flat().slice(0, limit);
    const active = visible.find(a => a.key === selected) || visible[0];
    selected = active?.key;
    ui.total.textContent = rows.length + ' / ' + items.length + '건';
    for (const b of ui.quick.children) b.setAttribute('aria-pressed', String(b.dataset.key === quick));
    ui.list.replaceChildren();
    ui.detail.replaceChildren();
    dialog.classList.remove('fb-reading');
    ui.main.hidden = !rows.length;
    ui.blank.hidden = Boolean(rows.length);
    if (!rows.length) {
      const empty = !items.length;
      ui.blank.replaceChildren(node('h3', '', !loaded ? '평가함을 불러오는 중입니다' :
        empty ? '아직 가져온 평가가 없습니다' : '조건에 맞는 평가가 없습니다'));
      if (loaded && empty) ui.blank.append(node('p', '',
        '모바일 앱에서 내보낸 평가 JSON을 선택하세요. 감상 기록과 즐겨찾기는 가져오지 않습니다.'));
      if (loaded && !empty) ui.blank.append(button('fb-btn', '필터 해제', reset));
      return;
    }
    let shown = 0;
    for (const [key, group] of groups) {
      if (shown >= limit) break;
      if (key) {
        const heading = node('h3', 'fb-group');
        heading.append(node('span', 'fb-clip', key), node('span', '', group.length + '건'));
        ui.list.append(heading);
      }
      for (const row of group) {
        if (shown >= limit) break;
        ui.list.append(listRow(row));
        shown++;
      }
    }
    if (shown < rows.length) ui.list.append(button('fb-btn fb-more', '더 보기 (' + (rows.length - shown) + ')',
      () => { limit += pageSize; render(true); }));
    ui.list.scrollTop = prior;
    details(active);
  }

  function field(dl, label, value) {
    if (value == null || value === '') return;
    dl.append(node('dt', '', label), node('dd', '', value));
  }

  function character(id, primary) {
    const c = people.get(id);
    const line = node('div', 'fb-person');
    const text = node('div');
    const name = c ? [c.name, c.cls, c.job].filter(Boolean).join(' · ') : '도감에 없는 ID';
    text.append(node('strong', '', (primary ? '평가 대상  ·  ' : '') + name), node('code', '', id));
    line.append(text);
    if (c && typeof window.showStudioCharacter === 'function') {
      const link = button('fb-btn', '캐릭터 열기', async () => {
        link.disabled = true;
        try {
          if (await window.showStudioCharacter(c.id)) dialog.close();
          else notice('캐릭터를 열지 못했습니다. 도감의 ID를 확인해 주세요.', true);
        } catch {
          notice('도감에 연결하지 못했습니다.', true);
        } finally {
          link.disabled = false;
        }
      });
      line.append(link);
    }
    return line;
  }

  // The preview endpoint is deployment configuration. Never navigate to r.src.
  function preview(r) {
    if (!previewBase || !r.episodeId) return null;
    try {
      const url = new URL(previewBase, location.href);
      if (!localPreview(url)) return null;
      url.searchParams.delete('panelId');
      url.searchParams.delete('index');
      url.hash = '';
      url.searchParams.set('episode', r.episodeId);
      if (r.index != null) url.searchParams.set('index', r.index);
      if (r.panelId) url.searchParams.set('panelId', r.panelId);
      else if (r.src) url.hash = new URLSearchParams({feedbackSrc:r.src}).toString();
      const link = node('a', 'fb-btn', '웹툰 미리보기 ↗');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.href = url.href;
      return link;
    } catch {
      return null;
    }
  }

  function details(item, which = 0) {
    const {review: r, importedAt} = item.versions[which];
    const info = describe(r);
    const panel = ui.detail;
    panel.replaceChildren();
    const header = node('div', 'fb-line fb-info');
    header.append(badge(info.status), node('span', '', info.category));
    if (item.versions.length > 1) {
      const history = node('select', 'fb-history');
      history.setAttribute('aria-label', '버전 이력');
      item.versions.forEach((v, i) => history.add(new Option(
        (i === 0 ? '현재' : '이력 ' + i) + '  ·  ' + formatTime(v.review.at), i)));
      history.selectedIndex = which;
      history.onchange = () => {
        details(item, history.selectedIndex);
        panel.querySelector('.fb-history').focus({preventScroll:true});
      };
      header.append(history);
    }
    panel.append(header);
    if (item.versions.length > 1 && item.versions[0].review.at === item.versions[1].review.at) {
      panel.append(node('p', 'fb-advisory', '작성 시각을 구분할 수 없어 먼저 가져온 버전을 현재 평가로 표시합니다.'));
    }
    const lead = node('div', 'fb-lead');
    const heading = node('div');
    heading.append(node('h3', '', info.title), node('span', '', '작성  ' + formatTime(r.at)));
    const rating = node('div', 'fb-score');
    rating.append(node('b', '', info.avg == null ? '미채점' : info.avg.toFixed(1)));
    if (info.avg != null) rating.append(node('span', '', ' / 10'));
    lead.append(heading, rating);
    panel.append(lead);
    if (which) panel.append(node('p', 'fb-advisory', '이전 버전을 열람하고 있습니다.'));
    panel.append(node('h4', '', '평가 메모'), node('p', 'fb-note', r.memo || '작성한 메모가 없습니다.'));

    if (info.avg != null) {
      panel.append(node('h4', '', '항목별 점수'));
      const scores = node('div', 'fb-scores');
      for (const [label, value] of Object.entries(r.scores)) {
        const cell = node('div', 'fb-cell');
        const meter = node('progress');
        meter.max = 10;
        meter.value = value;
        meter.setAttribute('aria-label', label);
        cell.append(node('span', '', label), node('b', '', value + '점'), meter);
        scores.append(cell);
      }
      panel.append(scores);
    }

    if (info.ids.length) {
      panel.append(node('h4', '', '관련 캐릭터'));
      for (const id of info.ids) panel.append(character(id, id === r.characterId));
    }
    const meta = node('dl', 'fb-fields');
    field(meta, '회차', [r.no != null ? r.no + '화' : '', r.episodeId].filter(Boolean).join(' · '));
    field(meta, '컷 번호', r.index != null ? (r.index + 1) + '컷' : '');
    field(meta, '컷 ID', r.panelId);
    field(meta, '원본 경로', r.src);
    field(meta, '기술', r.technique);
    field(meta, '장소', r.location);
    field(meta, '평가 ID', r.id || '없음 · 내용이 같은 평가만 중복 처리');
    field(meta, '가져온 시각', formatTime(importedAt));
    panel.append(node('h4', '', '장면과 기록'), meta);
    const links = node('div', 'fb-links');
    const link = preview(r);
    if (link) links.append(link);
    if (r.episodeId || r.panelId) links.append(button('fb-btn', '장면 정보 복사', async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify({
          episodeId:r.episodeId, no:r.no, index:r.index, panelId:r.panelId, src:r.src
        }));
        notice('장면 정보를 복사했습니다.');
      } catch {
        notice('복사할 수 없습니다. 화면에서 컷 ID를 선택해 주세요.', true);
      }
    }));
    panel.append(links);
    panel.scrollTop = 0;
  }

  function notice(message, error = false) {
    ui.message.textContent = message;
    ui.message.classList.toggle('fb-error', error);
    ui.message.hidden = !message;
  }

  function choose(file) {
    pending = null;
    ui.confirm.hidden = true;
    ui.file.value = '';
    if (!file) return;
    if (!/\.json$/i.test(file.name) || !file.size || file.size > 8 * 1024 * 1024) {
      notice('8MB 이하의 비어 있지 않은 JSON 파일을 선택하세요.', true);
      return;
    }
    pending = file;
    ui.filename.textContent = file.name + '  ·  평가만 가져오며 기존 이력은 유지합니다.';
    notice('');
    ui.confirm.hidden = false;
    ui.submit.focus();
  }

  async function request(file) {
    if (busy) return;
    busy = true;
    ui.pick.disabled = ui.refresh.disabled = true;
    choose(null);
    notice(file ? '평가를 확인하고 있습니다…' : '');
    try {
      const response = await fetch(file ? '/api/feedback/import' : '/api/feedback', {
        method:file ? 'POST' : 'GET', cache:'no-store', mode:'same-origin', redirect:'error',
        ...(file ? {headers:{'Content-Type':'application/json'}, body:file} : {})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
      if (!Array.isArray(data.items)) throw new Error('평가 목록 형식이 잘못됐습니다.');
      if (file) {
        selected = null;
        quick = 'all';
        ui.search.value = ui.category.value = ui.status.value = ui.kind.value = '';
      }
      setItems(data.items);
      if (file) {
        const s = data.stats;
        const msg = '신규 ' + s.added + '건  ·  버전 추가 ' + s.revision + '건  ·  중복 제외 ' + s.duplicate + '건';
        notice(msg + (data.backupError ? '  /  저장됐지만 자동 백업에 실패했습니다.' : ''), Boolean(data.backupError));
      }
    } catch (e) {
      notice(e.message || 'PC 서버 연결을 확인하고 다시 시도하세요.', true);
      if (!loaded) ui.blank.replaceChildren(node('h3', '', '평가함을 불러오지 못했습니다.'));
    } finally {
      busy = false;
      ui.pick.disabled = ui.refresh.disabled = false;
    }
  }

  function setup() {
    dialog = node('dialog');
    dialog.id = 'feedbackBook';
    dialog.setAttribute('aria-labelledby', 'fb-title');
    // Static shell only. All file and character data is bound through text nodes.
    dialog.innerHTML = `
      <div class="fb-top">
        <div><h2 id="fb-title">웹툰 평가함</h2>
          <p>모바일 평가를 보관합니다. 채택 표시가 있어도 게임 설정은 변경되지 않습니다.</p></div>
        <button class="fb-btn" id="fb-refresh">새로고침</button>
        <button class="fb-btn fb-primary" id="fb-pick">JSON 가져오기</button>
        <input type="file" id="fb-file" accept=".json,application/json" hidden>
        <button class="fb-btn fb-x" id="fb-close" aria-label="닫기">×</button>
      </div>
      <div class="fb-confirm" id="fb-confirm" hidden>
        <span id="fb-filename"></span><button class="fb-btn" id="fb-cancel">취소</button>
        <button class="fb-btn fb-primary" id="fb-submit">가져오기</button>
      </div>
      <div id="fb-message" role="status" hidden></div>
      <div class="fb-controls">
        <div id="fb-quick" role="group" aria-label="주요 상태"></div>
        <div class="fb-search">
          <input id="fb-search" type="search" placeholder="캐릭터, 컷 ID, 기술, 장소, 메모 검색" aria-label="평가 검색" autocomplete="off">
          <select id="fb-category" aria-label="게임 분류"><option>모든 게임 분류</option></select>
          <select id="fb-status" aria-label="평가 상태"><option>모든 상태</option></select>
          <select id="fb-kind" aria-label="평가 유형"><option>모든 유형</option></select>
          <button class="fb-btn" id="fb-reset">초기화</button>
        </div>
      </div>
      <div id="fb-blank"></div>
      <div id="fb-main" hidden>
        <div class="fb-results">
          <div class="fb-order">
            <span id="fb-total" aria-live="polite"></span>
            <select id="fb-group" aria-label="묶어 보기">
              <option value="category">게임 분류별</option><option value="status">상태별</option><option value="">묶지 않기</option>
            </select>
            <select id="fb-sort" aria-label="정렬">
              <option value="new">최신순</option><option value="old">오래된순</option>
              <option value="high">높은 점수순</option><option value="low">낮은 점수순</option><option value="scene">회차·컷순</option>
            </select>
          </div>
          <div id="fb-list" aria-label="평가 목록" role="region"></div>
        </div>
        <div class="fb-pane">
          <button class="fb-btn" id="fb-back">‹ 평가 목록</button>
          <section id="fb-detail" tabindex="0" aria-label="평가 상세"></section>
        </div>
      </div>`;
    document.body.append(dialog);
    ui = Object.fromEntries([...dialog.querySelectorAll('[id]')].map(el => [el.id.slice(3), el]));
    for (const [key, name] of [['all','전체'], ['repair','수정·재제작'], ['최종 채택','최종 채택'], ['게임 적용 희망','게임 적용 희망']]) {
      const tab = button('fb-tab', name, () => {
        quick = key;
        ui.status.value = '';
        render();
      });
      tab.dataset.key = key;
      tab.append(node('span', '', '0'));
      ui.quick.append(tab);
    }
    ui.pick.onclick = () => ui.file.click();
    ui.file.onchange = () => choose(ui.file.files[0]);
    ui.cancel.onclick = () => choose(null);
    ui.submit.onclick = () => pending && request(pending);
    ui.refresh.onclick = () => request();
    ui.close.onclick = () => dialog.close();
    ui.back.onclick = () => {
      dialog.classList.remove('fb-reading');
      ui.list.querySelector('[aria-pressed="true"]')?.focus();
    };
    ui.reset.onclick = reset;
    for (const el of [ui.category, ui.kind, ui.status, ui.group, ui.sort]) {
      el.onchange = () => {
        if (el === ui.status) quick = 'all';
        render();
      };
    }
    ui.search.oninput = () => render();
    dialog.addEventListener('close', () => choose(null));
    for (const type of ['dragenter', 'dragleave', 'dragover', 'drop']) {
      dialog.addEventListener(type, e => { e.preventDefault(); e.stopPropagation(); });
    }
    render();
  }

  function open() {
    if (!dialog) setup();
    if (!dialog.open) {
      dialog.showModal();
      ui.search.focus();
      return request();
    }
  }

  function mount() {
    if (document.getElementById('feedbackLaunch')) return;
    const launch = button('', '', open);
    launch.id = 'feedbackLaunch';
    launch.setAttribute('aria-haspopup', 'dialog');
    launch.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 3h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/>
      <path d="m8 10 3 3 5-6"/></svg>웹툰 평가함<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
    (document.querySelector('aside .brand') || document.querySelector('aside') || document.body).append(launch);
    if(previewBase && localPreview(new URL(previewBase, location.href))){
      const reader = document.createElement('a');
      reader.id='bookLaunch';reader.href=previewBase;reader.target='_blank';reader.rel='noopener noreferrer';
      reader.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14"/></svg>막차서재 열기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 18 6M7 6h11v11"/></svg>';
      launch.after(reader);
    }

  }

  window.Feedback = Object.freeze({open});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
})();

