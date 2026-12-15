(function () {
  'use strict';

  const kinds = { episode: '회차', character: '캐릭터', technique: '기술', background: '배경', art: '작화' };
  const dimensions = {
    episode: ['전체 재미', '스토리 완성도', '세계관 몰입도', '작화 퀄리티', '캐릭터 매력', '대사의 자연스러움', '전투 연출', '배경 디자인', '다음 회차 기대감'],
    character: ['외형', '얼굴', '복장', '성격', '말투', '설정', '과거사', '인간관계', '전투 스타일', '게임 등장 매력도'],
    technique: ['기술 이름', '기술 콘셉트', '독창성', '발동 동작', '이펙트', '타격감이 느껴지는 연출', '화려함', '가독성', '캐릭터와의 어울림', '실제 게임 적용 희망 여부'],
    background: ['전체적인 분위기', '색감', '건축물', '자연환경', '지역별 개성', '세계관과의 어울림', '실제 게임 맵 적용 희망 여부'],
    art: ['작화 퀄리티', '캐릭터 일관성', '얼굴과 표정', '신체 비율', '동작의 자연스러움', '구도와 원근감', '색감과 명암', '의상과 소품', '장면 연출']
  };
  const statuses = ['최종 채택', '마음에 듦', '보류', '수정 필요', '전면 재제작', '게임 적용 희망', '폐기'];
  const assets = ['캐릭터 디자인', '복장', '전투 동작', '평타 연출', '스킬', '필살기', '이펙트', '배경', '스토리', '인물 관계'];
  const changes = ['수정 필요', '전면 재제작'];
  const revisionGroup = '수정이 필요한 자료';
  const categories = [...assets, revisionGroup, '게임 참고 자료', '작화'];
  const format = 'rpg-review-v1';
  const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const str = x => typeof x === 'string' ? x : '';
  const unique = xs => [...new Set(xs.filter(Boolean))];
  const join = (...xs) => xs.filter(Boolean).join(' · ');
  const list = () => window.Book.state.reviews;
  const makeId = () => 'rv-' + Date.now().toString(36) + '-' + Array.from(
    crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('-');

  const paths = {
    add: 'M12 5v14M5 12h14',
    close: 'm6 6 12 12M6 18 18 6',
    edit: 'm15 5 4 4M4 20l4.5-1L21 6.5 17.5 3 5 15.5 4 20Z',
    next: 'm9 5 7 7-7 7',
    down: 'm6 9 6 6 6-6',
    save: 'm4 12 5 5L20 6',
    remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    note: 'M6 3h12a2 2 0 0 1 2 2v10l-6 6H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm8 18v-6h6M8 8h8m-8 4h4',
    out: 'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
    in: 'M4 10V4h16v6m-8 11V9m-5 5 5-5 5 5'
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = 'rv-' + cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'rv-icon');
    path.setAttribute('d', paths[key]);
    svg.append(path);
    return svg;
  }

  function button(cls, label, action, symbol, compact) {
    const b = el('button', cls);
    b.type = 'button';
    if (symbol) b.append(icon(symbol));
    if (compact) b.setAttribute('aria-label', label);
    else b.append(label);
    b.addEventListener('click', action);
    return b;
  }

  function field(label, control) {
    const wrap = el('label', 'field');
    wrap.append(el('span', 'label', label), control);
    return wrap;
  }

  function select(label, options, value) {
    const s = el('select', 'select');
    s.setAttribute('aria-label', label);
    for (const option of options) {
      const [id, name] = Array.isArray(option) ? option : [option, option];
      const item = el('option', '', name);
      item.value = id;
      s.append(item);
    }
    s.value = value || '';
    return s;
  }

  function input(value, hint) {
    const node = el('input', 'input');
    node.type = 'text';
    node.value = value || '';
    node.placeholder = hint;
    return node;
  }

  function sheet(title, subtitle) {
    const host = window.Book.modal('<div class="rv-sheet"></div>');
    const shell = host.querySelector('.rv-sheet');
    const header = el('div', 'header');
    const heading = el('div', 'heading');
    heading.append(el('h2', 'title', title));
    if (subtitle) heading.append(el('p', 'subtitle', subtitle));
    header.append(heading, button('square', '닫기', () => window.Book.closeModal(), 'close', true));
    const body = el('div', 'body');
    const foot = el('div', 'foot');
    shell.append(header, body, foot);
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    shell.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const stops = Array.from(shell.querySelectorAll('button:enabled,input,select,textarea,summary'))
        .filter(n => n.getClientRects().length);
      const first = stops[0], last = stops[stops.length - 1];
      if (event.shiftKey ? event.target === first || event.target === heading : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    });
    return { body, foot, heading };
  }

  const personName = id => (id && window.Book.person(id)?.name) || id;
  const epName = (episode, record) => join(
    (episode?.no ?? record.no) != null ? (episode?.no ?? record.no) + '화' : record.episodeId,
    episode?.title
  );

  // A crop can share its source file with other cuts. Resolve identity before position.
  function resolve(record) {
    const ep = record.episodeId && window.Book.episode(record.episodeId);
    const panels = ep?.panels || [];
    let i = record.index ?? -1;
    if (record.panelId) {
      i = panels.findIndex(p => p.id === record.panelId);
    } else if (record.src) {
      const matches = panels.filter(p => p.src === record.src);
      i = matches.length === 1 ? panels.indexOf(matches[0]) : -1;
    }
    const cut = !!record.panelId || !!record.src || record.index >= 0;
    const panel = panels[i];
    const number = panel ? i : record.index;
    const label = record.episodeId
      ? join(epName(ep, record), cut ? (number >= 0 ? (number + 1) + '컷' : '저장한 컷') : '회차 전체')
      : join(personName(record.characterId), '캐릭터 프로필');
    return { ep, panel, i, cut, label };
  }

  function jump(record) {
    const book = window.Book;
    if (!record.episodeId) {
      if (record.characterId && book.person(record.characterId)) return book.go('profile', record.characterId);
      return book.toast('연결된 캐릭터가 없습니다.');
    }
    const { ep, panel, i, cut } = resolve(record);
    if (!ep?.panels?.length) return book.toast('회차를 등록한 뒤 다시 열어 주세요.');
    if (cut && !panel) return book.toast('이 회차에서 저장한 컷을 찾을 수 없습니다.');
    book.openEpisode(ep.id, cut ? i : 0);
  }

  function personSelect(selected, cast) {
    const people = window.Book.characters;
    const names = new Set(), repeated = new Set();
    for (const p of people) {
      if (names.has(p.name)) repeated.add(p.name);
      names.add(p.name);
    }
    const ordered = unique([selected, ...cast, ...people.filter(p => p.featured).map(p => p.id), ...people.map(p => p.id)]);
    const choices = ordered.map(id => {
      const p = window.Book.person(id);
      return [id, p ? join(p.name, p.job, repeated.has(p.name) && id) : id];
    });
    return select('관련 캐릭터', [['', '캐릭터 선택'], ...choices], selected);
  }

  function average(scores) {
    const values = Object.values(scores || {}).filter(x => Number.isInteger(x) && x >= 1 && x <= 10);
    return values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) : '';
  }

  // Each row opens a ten-button keypad. Empty scores have no entry in the saved object.
  function scoreEditor(kind, scores) {
    const block = el('section', 'scores');
    const summary = el('span', 'mean');
    summary.setAttribute('aria-live', 'polite');
    const heading = el('div', 'line');
    heading.append(el('h3', 'sub', '항목별 점수'), summary);
    block.append(heading);
    const labels = unique([...dimensions[kind], ...Object.keys(scores)]);
    let collapse;
    function refresh() {
      const mean = average(scores);
      summary.textContent = join(Object.keys(scores).length + '/' + labels.length + '개', mean && '평균 ' + mean + '점');
    }
    for (const label of labels) {
      const row = el('div', 'criterion');
      const summaryButton = button('rate', '', toggle);
      const meter = el('span', 'meter');
      meter.setAttribute('aria-hidden', 'true');
      const mark = el('span', 'mark');
      summaryButton.append(el('span', 'term', label), meter, mark, icon('down'));
      row.append(summaryButton);
      block.append(row);
      let keypad;
      function update() {
        const n = scores[label];
        mark.textContent = n ? n + '점' : '미평가';
        meter.style.setProperty('--rv-value', (n || 0) * 10 + '%');
        row.classList.toggle('rv-rated', !!n);
        summaryButton.setAttribute('aria-expanded', String(!!keypad));
      }
      function close() {
        keypad.remove();
        keypad = null;
        collapse = null;
        update();
      }
      function choose(n) {
        if (n) scores[label] = n;
        else delete scores[label];
        close();
        refresh();
        summaryButton.focus({ preventScroll: true });
      }
      function toggle() {
        if (keypad) return close();
        if (collapse) collapse();
        collapse = close;
        keypad = el('div', 'keypad');
        keypad.setAttribute('role', 'group');
        keypad.setAttribute('aria-label', label + ' 점수 선택');
        for (let n = 1; n <= 10; n++) {
          const key = button('key', String(n), () => choose(n));
          key.setAttribute('aria-label', n + '점');
          key.setAttribute('aria-pressed', String(scores[label] === n));
          keypad.append(key);
        }
        if (scores[label]) keypad.append(button('clear', '점수 지우기', () => choose(null)));
        row.append(keypad);
        update();
        row.scrollIntoView({ block: 'nearest' });
      }
      update();
    }
    refresh();
    return block;
  }

  // Keep list position and filters when Book rebuilds settings after a profile or a cut.
  let library, statusFilter = '', categoryFilter = '', kindFilter = '', grouped = false, limit = 12;
  function commit(reviews, message, resetFilters) {
    const book = window.Book;
    const previous = list();
    try {
      // The gallery uses the first matching whole-episode review as its rating.
      book.state.reviews = reviews.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
      if (book.save() === false) throw new Error();
    } catch {
      book.state.reviews = previous;
      book.toast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.');
      return;
    }
    book.closeModal();
    if (library?.node.isConnected) library.refresh(resetFilters);
    book.toast(message);
  }

  function open(args = {}) {
    const book = window.Book;
    const old = args.reviewId && list().find(r => r.id === args.reviewId);
    if (args.reviewId && !old) return book.toast('이미 삭제된 평가입니다.');
    if (!old && !args.episodeId && !args.characterId && !args.kind) return pickTarget();
    const source = old || args;
    const { ep, panel, i, cut, label } = resolve(source);
    if (!old && source.episodeId && (!ep || (cut && !panel))) return book.toast('평가할 장면을 찾을 수 없습니다.');
    const people = Array.isArray(panel?.cast) && panel.cast.length ? panel.cast : ep?.cast;
    const target = old || {
      episodeId: ep?.id || '', no: ep?.no, index: panel ? i : -1,
      panelId: panel?.id || '', src: panel?.src || '',
      cast: Array.isArray(people) ? unique(people.map(str)) : [],
      technique: str(panel?.technique), location: str(panel?.location) || str(ep?.region)
    };
    const cast = target.cast || [];
    let kind = has(kinds, source.kind) ? source.kind :
      source.characterId || !source.episodeId ? 'character' : panel ? 'art' : 'episode';
    const { body, foot, heading } = sheet(old ? '평가 수정' : '평가 남기기', label);
    const drafts = new Map([[kind, { ...old?.scores }]]);
    const kindPicker = el('div', 'kinds');
    const subject = el('div', 'subject');
    const related = el('details', 'related');
    const meta = el('div', 'meta');
    const person = personSelect(source.characterId || (!old && cast.length === 1 ? cast[0] : ''), cast);
    if (!source.episodeId) person.addEventListener('change', () => {
      heading.querySelector('.rv-subtitle').textContent = join(personName(person.value), '캐릭터 프로필');
    });
    const character = field('관련 캐릭터', person);
    const technique = input(target.technique, '기술 이름');
    const location = input(target.location, '장소 이름');
    const skill = field('관련 기술', technique);
    const place = field('관련 장소', location);
    const ratings = el('div', 'ratings');
    const notes = el('section', 'notes');
    const memo = el('textarea', 'input');
    memo.rows = 3;
    memo.placeholder = '기억할 점이나 수정할 내용을 남겨 주세요.';
    memo.value = source.memo || '';
    const status = select('처리 상태', [['', '미지정'], ...unique([...statuses, source.status])], source.status);
    const category = select('자료 분류', [['', '미분류'], ...unique([...categories, source.category])], source.category);
    const fields = el('div', 'fields');
    fields.append(field('처리 상태', status), field('자료 분류', category));
    notes.append(fields, field('자유 메모', memo));
    related.append(el('summary', '', '장면 정보'), meta);
    if (cast.length) meta.append(el('p', 'muted', '등장인물  ' + cast.map(personName).join(', ')));
    if (target.src) meta.append(el('p', 'muted', '원본  ' + target.src));
    if (!old && ep) {
      kindPicker.setAttribute('role', 'group');
      kindPicker.setAttribute('aria-label', '평가 대상');
      for (const k of Object.keys(kinds)) {
        kindPicker.append(button('kind', kinds[k], () => setKind(k)));
      }
      body.append(kindPicker);
    } else {
      body.append(el('p', 'eyebrow', kinds[kind] + ' 평가'));
    }
    body.append(subject);
    const noteFirst = !!(source.memo || source.status || source.category);
    if (noteFirst) body.append(notes, ratings);
    else body.append(ratings, notes);
    if (source.episodeId) body.append(related);
    function setKind(key) {
      if (kind === key && ratings.childElementCount) return;
      kind = key;
      if (!drafts.has(key)) drafts.set(key, {});
      Array.from(kindPicker.children).forEach((b, idx) => {
        b.setAttribute('aria-pressed', String(Object.keys(kinds)[idx] === kind));
      });
      subject.replaceChildren();
      (kind === 'character' ? subject : meta).append(character);
      (kind === 'technique' ? subject : meta).append(skill);
      (kind === 'background' ? subject : meta).append(place);
      ratings.replaceChildren(scoreEditor(kind, drafts.get(kind)));
    }
    setKind(kind);

    function save() {
      if (kind === 'character' && !person.value) {
        person.focus();
        return book.toast('평가할 캐릭터를 선택해 주세요.');
      }
      const scores = drafts.get(kind);
      if (!Object.keys(scores).length && !memo.value.trim() && !status.value && !category.value) {
        return book.toast('점수, 메모, 상태, 분류 중 하나를 남겨 주세요.');
      }
      const record = {
        ...target, id: old?.id || makeId(), kind, characterId: person.value,
        technique: technique.value.trim(), location: location.value.trim(),
        scores, status: status.value, memo: memo.value,
        category: category.value || (changes.includes(status.value) ? revisionGroup : ''),
        at: Date.now()
      };
      commit(old ? list().map(r => r.id === old.id ? record : r) : [record, ...list()],
        old ? '평가를 수정했습니다.' : '평가를 저장했습니다.', !old);
    }
    function confirmRemoval() {
      body.hidden = true;
      const warning = el('div', 'warning', '이 평가를 삭제할까요? 삭제한 메모와 점수는 복구할 수 없습니다.');
      const cancel = button('secondary', '취소', () => {
        warning.remove();
        body.hidden = false;
        actions();
      });
      foot.before(warning);
      foot.replaceChildren(cancel, button('danger', '평가 삭제', () => {
        commit(list().filter(r => r.id !== old.id), '평가를 삭제했습니다.');
      }, 'remove'));
      cancel.focus();
    }
    function actions() {
      foot.replaceChildren();
      if (old) foot.append(button('square', '평가 삭제', confirmRemoval, 'remove', true));
      const shortcut = button('secondary', noteFirst ? '점수' : '메모 · 상태', () => {
        (noteFirst ? ratings : notes).scrollIntoView({ block: 'start' });
        (noteFirst ? ratings.querySelector('button') : memo).focus({ preventScroll: true });
      });
      foot.append(shortcut, button('primary', old ? '수정 저장' : '평가 저장', save, 'save'));
    }
    actions();
  }

  function pickTarget() {
    const episodes = window.Book.episodes;
    if (!episodes.length) return open({ kind: 'character' });
    const { body, foot } = sheet('평가 대상 선택');
    const episode = select('평가할 회차', [['', '캐릭터 프로필'], ...episodes.map(e => [e.id, epName(e)])]);
    const cuts = el('div', 'choose');
    let panel;
    episode.addEventListener('change', () => {
      cuts.replaceChildren();
      panel = null;
      if (!episode.value) return;
      const ep = window.Book.episode(episode.value);
      panel = select('평가할 컷', [['-1', '회차 전체'], ...ep.panels.map((p, i) =>
        [String(i), join((i + 1) + '컷', p.technique, p.location)])], '-1');
      cuts.append(field('장면', panel));
    });
    body.append(field('평가 대상', episode), cuts);
    foot.append(button('primary', '다음', () => {
      const index = Number(panel?.value ?? -1);
      open({ episodeId: episode.value, index, kind: !episode.value ? 'character' : index < 0 ? 'episode' : 'art' });
    }, 'next'));
  }

  function exportReviews() {
    const { reviews, bookmarks, progress, favorites } = window.Book.state;
    const json = JSON.stringify({ format, exportedAt: Date.now(), reviews, bookmarks, progress, favorites });
    try {
      if (typeof window.Android?.exportJson === 'function') {
        window.Android.exportJson(json);
        return;
      }
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
      const a = el('a');
      a.href = url;
      a.download = '막차서재-평가-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      window.Book.toast('파일을 내보내지 못했습니다.');
    }
  }

  // Copy only review fields. Never install foreign settings, bookmarks or progress.
  function validate(value, pos) {
    const invalid = () => { throw new Error((pos + 1) + '번째 평가의 형식이 올바르지 않습니다.'); };
    if (!isObject(value) || typeof value.kind !== 'string' || !has(kinds, value.kind)) invalid();
    const r = { kind: value.kind };
    for (const key of ['id', 'episodeId', 'panelId', 'src', 'characterId', 'technique', 'location', 'memo', 'category', 'status']) {
      if (value[key] != null && typeof value[key] !== 'string') invalid();
      r[key] = str(value[key]);
    }
    if (!r.id.trim() || (!r.episodeId && !r.characterId)) invalid();
    if (value.no != null) {
      if (!Number.isSafeInteger(value.no) || value.no < 0) invalid();
      r.no = value.no;
    }
    r.index = value.index ?? -1;
    r.at = value.at ?? 0;
    if (!Number.isSafeInteger(r.index) || r.index < -1 || !Number.isSafeInteger(r.at) ||
        r.at < 0 || r.at > 8640000000000000) invalid();
    r.cast = value.cast ?? [];
    if (!Array.isArray(r.cast) || r.cast.some(id => typeof id !== 'string')) invalid();
    const scores = value.scores ?? {};
    if (!isObject(scores)) invalid();
    r.scores = {};
    for (const [label, n] of Object.entries(scores)) {
      if (!label.trim() || has(Object.prototype, label) || !Number.isInteger(n) || n < 1 || n > 10) invalid();
      r.scores[label] = n;
    }
    return r;
  }

  function mergePlan(raw) {
    let obj;
    try {
      obj = JSON.parse(raw.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('JSON 형식을 확인해 주세요.');
    }
    const items = Array.isArray(obj) ? obj : obj?.format === format && obj.reviews;
    if (!Array.isArray(items)) throw new Error('막차서재 평가 파일이 아닙니다.');
    const incoming = new Map();
    items.forEach((v, i) => {
      const r = validate(v, i);
      if (!incoming.has(r.id) || incoming.get(r.id).at < r.at) incoming.set(r.id, r);
    });
    const merged = new Map(list().map(r => [r.id, r]));
    let added = 0, updated = 0;
    for (const r of incoming.values()) {
      if (!merged.has(r.id)) added++;
      else if ((merged.get(r.id).at || 0) < r.at) updated++;
      else continue;
      merged.set(r.id, r);
    }
    return { reviews: Array.from(merged.values()), added, updated, skipped: items.length - added - updated };
  }

  function importReviews() {
    const { body, foot } = sheet('평가 가져오기', '같은 ID는 더 최근 평가로 갱신합니다. 감상 기록, 즐겨찾기와 북마크는 유지됩니다.');
    const file = el('input', 'file');
    file.type = 'file';
    file.accept = '.json,application/json,text/plain';
    const paste = el('details', 'related');
    const area = el('textarea', 'input');
    area.rows = 5;
    area.spellcheck = false;
    area.placeholder = '평가 파일의 내용을 여기에 붙여 넣으세요.';
    paste.append(el('summary', '', 'JSON 직접 붙여넣기'), field('평가 데이터', area));
    const preview = el('p', 'preview');
    preview.setAttribute('role', 'status');
    let plan, version = 0;
    const accept = button('primary', '가져오기', () => {
      if (plan) commit(plan.reviews, '평가 ' + (plan.added + plan.updated) + '건을 가져왔습니다.', true);
    }, 'in');
    function clear() {
      accept.disabled = true;
      plan = null;
      preview.textContent = '';
      return ++version;
    }
    function check(raw) {
      try {
        plan = mergePlan(raw);
        preview.textContent = join('추가 ' + plan.added + '건', '갱신 ' + plan.updated + '건', '건너뜀 ' + plan.skipped + '건');
        accept.disabled = !(plan.added + plan.updated);
      } catch (error) {
        preview.textContent = error.message;
      }
    }
    clear();
    file.addEventListener('change', async () => {
      const v = clear();
      area.value = '';
      const f = file.files[0];
      if (!f) return;
      preview.textContent = '평가 파일을 읽고 있습니다.';
      try {
        const raw = await f.text();
        if (version === v) check(raw);
      } catch {
        if (version === v) preview.textContent = '파일을 읽지 못했습니다. JSON을 직접 붙여 넣어 주세요.';
      }
    });
    area.addEventListener('input', () => {
      clear();
      file.value = '';
      if (area.value.trim()) check(area.value);
    });
    body.append(field('평가 JSON 파일', file), paste, preview);
    foot.append(accept);
  }

  function recordCard(r) {
    const card = el('article', 'card');
    const { label, cut } = resolve(r);
    const mean = average(r.scores);
    const action = button('jump', '', () => jump(r));
    const line = el('span', 'line');
    const tag = el('span', 'tag', r.status || '미지정');
    if (r.status === '최종 채택') tag.classList.add('rv-gold');
    if (changes.includes(r.status)) tag.classList.add('rv-coral');
    line.append(el('span', 'type', kinds[r.kind]), tag);
    if (mean) line.append(el('span', 'score', mean + '점'));
    const detail = join(personName(r.characterId), r.technique, r.location);
    action.append(line, el('strong', 'where', label));
    if (r.episodeId && detail) action.append(el('span', 'detail', detail));
    if (r.memo) action.append(el('span', 'memo', r.memo));
    const hint = el('span', 'hint', !r.episodeId ? '프로필 보기' : cut ? '이 컷 보기' : '회차 보기');
    hint.append(icon('next'));
    action.append(hint);
    const bottom = el('div', 'bottom');
    const date = r.at ? new Date(r.at).toLocaleDateString('ko-KR') : '';
    const edit = button('edit', '수정', () => open({ reviewId: r.id }), 'edit');
    edit.setAttribute('aria-label', label + ' 평가 수정');
    bottom.append(el('span', 'detail', join(r.category || '미분류', date)), edit);
    card.append(action, bottom);
    return card;
  }

  function render(root) {
    const node = el('section', 'library');
    const current = Array.from(root.children).find(n => n.classList.contains('rv-library'));
    if (current) current.replaceWith(node);
    else root.append(node);
    const count = el('small', 'count');
    const header = el('div', 'line');
    const title = el('h2', 'title', '내 평가');
    title.append(count);
    header.append(title, button('new', '평가 쓰기', () => open(), 'add'));
    const transfer = el('div', 'transfer');
    transfer.append(button('secondary', 'JSON 내보내기', exportReviews, 'out'),
      button('secondary', '가져오기', importReviews, 'in'));
    const filters = el('div', 'filters');
    const results = el('div', 'results');
    node.append(header, transfer, filters, results);
    const matches = (filter, value) => !filter || (filter === '*' ? !value : filter === '=' + value);
    function filter(label, key, values, active, change) {
      const choices = unique([...values, ...list().map(r => r[key])]);
      const options = [['', label + ' 전체'], ...choices.map(v => ['=' + v, v])];
      if (list().some(r => !r[key])) options.push(['*', key === 'status' ? '미지정' : '미분류']);
      const s = select(label, options, active);
      if (s.selectedIndex === -1) {
        s.value = '';
        change('');
      }
      s.addEventListener('change', () => {
        change(s.value);
        limit = 12;
        draw();
      });
      return s;
    }
    function refresh(reset) {
      if (reset) {
        kindFilter = statusFilter = categoryFilter = '';
        limit = 12;
      }
      filters.replaceChildren();
      filters.hidden = !list().length;
      if (list().length) {
        const choices = el('div', 'choices');
        const options = [['', '전체'], ...Object.entries(kinds)];
        for (const [k, label] of options) {
          const b = button('choice', label, () => {
            kindFilter = k;
            limit = 12;
            for (const c of choices.children) c.setAttribute('aria-pressed', String(c === b));
            draw();
          });
          b.setAttribute('aria-pressed', String(k === kindFilter));
          choices.append(b);
        }
        const pair = el('div', 'fields');
        pair.append(filter('상태', 'status', statuses, statusFilter, v => { statusFilter = v; }),
          filter('분류', 'category', categories, categoryFilter, v => { categoryFilter = v; }));
        filters.append(choices, pair);
      }
      draw();
    }
    function draw() {
      results.replaceChildren();
      const visible = list().filter(r => (!kindFilter || r.kind === kindFilter) &&
        matches(statusFilter, r.status) && (matches(categoryFilter, r.category) ||
          (categoryFilter === '=' + revisionGroup && changes.includes(r.status))))
        .sort((a, b) => (b.at || 0) - (a.at || 0));
      count.textContent = list().length === visible.length ? visible.length + '건' : visible.length + ' / ' + list().length + '건';
      if (!visible.length) {
        const empty = el('div', 'empty');
        empty.append(icon('note'), el('strong', '', list().length ? '조건에 맞는 평가가 없습니다.' : '아직 남긴 평가가 없습니다.'));
        if (list().length) empty.append(button('reset', '필터 초기화', () => refresh(true)));
        else empty.append(el('span', '', '캐릭터 프로필이나 웹툰의 컷에서 첫 평가를 남겨 보세요.'));
        results.append(empty);
        return;
      }
      const mode = el('div', 'mode');
      const total = el('span', 'detail', '평가 ' + visible.length + '건');
      total.setAttribute('role', 'status');
      mode.append(total);
      for (const [key, label] of [[false, '최신순'], [true, '분류별']]) {
        const b = button('order', label, () => {
          grouped = key;
          limit = 12;
          draw();
          results.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        });
        b.setAttribute('aria-pressed', String(grouped === key));
        mode.append(b);
      }
      results.append(mode);
      const groups = new Map();
      for (const r of visible) {
        const group = grouped ? r.category || '미분류' : '';
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(r);
      }
      let remaining = limit;
      for (const [name, items] of groups) {
        if (remaining <= 0) break;
        const adopted = statusFilter === '=최종 채택' && assets.includes(name);
        if (name) results.append(el('h3', 'group', join(adopted ? '채택된 ' + name : name, items.length + '건')));
        const grid = el('div', 'grid');
        for (const r of items.slice(0, remaining)) grid.append(recordCard(r));
        results.append(grid);
        remaining -= items.length;
      }
      if (limit < visible.length) {
        results.append(button('more', '평가 더 보기  (' + (visible.length - limit) + '건 남음)', () => {
          limit += 12;
          draw();
        }, 'down'));
      }
    }
    library = { node, refresh };
    refresh();
  }

  window.Review = { open, render };
})();
