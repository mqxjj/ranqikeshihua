/* ==========================================================================
   城镇燃气企业可视化检查图册 —— 交互脚本
   ========================================================================== */
(function () {
  var A = window.ATLAS;
  var view = document.getElementById('view');
  var drawer = document.getElementById('drawer');
  var mask = document.getElementById('mask');
  var lb = document.getElementById('lb');

  /* ---------------- 工具 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function qs(s, r) { return (r || document).querySelector(s); }
  function qsa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  var NUM = ['①', '②', '③', '④', '⑤', '⑥'];
  /* 图片基址：本地相对路径，部署时可由 window.ATLAS_ASSET_BASE 覆盖 */
  var IMG = window.ATLAS_ASSET_BASE || 'assets/atlas/photos/';

  /* 扁平化单元索引 */
  var FLAT = [], BY_CODE = {};
  A.chapters.forEach(function (ch) {
    ch.units.forEach(function (u) {
      u.ch = ch; u.img = IMG + u.code + '/main.jpg';
      FLAT.push(u); BY_CODE[u.code] = u;
    });
  });

  /* ---------------- 判定结果存储 ---------------- */
  var KEY = 'atlas.judge.v1';
  var store = (function () {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  })();
  function saveStore() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { } }
  function judgeOf(code) { return store[code] || []; }
  function judgedCount(code) {
    var a = judgeOf(code);
    return a.filter(function (x) { return x; }).length;
  }
  function doneTotal() {
    var n = 0;
    FLAT.forEach(function (u) { if (judgedCount(u.code) >= 6) n++; });
    return n;
  }

  /* ---------------- 顶部搜索 ---------------- */
  var q = qs('#q');
  q.addEventListener('input', function () {
    var v = q.value.trim();
    if (!v) { closeDrawer(); renderToc(); return; }
    search(v);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== q && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault(); q.focus();
    }
    if (e.key === 'Escape') { closeDrawer(); closeLb(); }
    if (location.hash.indexOf('#/u/') === 0 && document.activeElement.tagName !== 'INPUT') {
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    }
  });
  qs('#printBtn').onclick = function () { window.print(); };

  function search(v) {
    var k = v.toLowerCase();
    var hits = [];
    FLAT.forEach(function (u) {
      var fields = [u.code, u.name, u.place].join(' ').toLowerCase();
      var ms = [];
      u.items.forEach(function (it) {
        var text = (it.t + ' ' + it.b.join(' ')).toLowerCase();
        if (text.indexOf(k) >= 0) ms.push(it.t);
      });
      if (fields.indexOf(k) >= 0 || ms.length) hits.push({ u: u, ms: ms });
    });
    openDrawer('搜索：' + esc(v), '共匹配 <b>' + hits.length + '</b> 个检查单元',
      hits.length ? hits.map(function (h) {
        return unitCard(h.u, h.ms.length ? '命中部位：' + h.ms.join('、') : '');
      }).join('') : '<div class="toc-empty">没有匹配的单元，试试"阀门井""软管""动火"</div>');
  }

  /* ---------------- 地图 ---------------- */
  var ZONE = {
    GA: [100, 150], GB: [390, 262], GC: [700, 262], GD: [1055, 300], GF: [1055, 96],
    GE: [100, 566], GG: [390, 580], GH: [700, 566], GI: [1055, 540]
  };
  var ICON = {
    GA: 'M3 20V9l5 3.2V9l5 3.2V9l5 3.2V20z M8 20v-3.4h3V20',
    GB: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z M12 12l3.6-2.4',
    GC: 'M3 7h6v6H3z M15 11h6 M15 7v8 M9 10h6',
    GD: 'M3 11l9-6.5L21 11v9H3z M9.5 20v-5h5v5',
    GE: 'M9 3.5h6V7H9z M8 7h8v13.5H8z M8 12h8',
    GF: 'M5.5 4h7v16h-7z M12.5 8h3v6h-3z M7.5 8h3',
    GG: 'M2 12h4.5l2-5.5 3.5 11 2-5.5H22',
    GH: 'M12 3c2.8 3.6 5 6.2 5 9.2a5 5 0 0 1-10 0C7 9.2 9.2 6.6 12 3z',
    GI: 'M12 3l8 3v6c0 5-3.4 8.2-8 9-4.6-.8-8-4-8-9V6z M9 12l2.2 2.2L15.5 10'
  };
  var PIPE = [
    'M0 202H100',
    'M334 202H370V314H390',
    'M624 314H700',
    'M934 314H990V352H1055',
    'M815 262V148H1055',
    'M217 254V566',
    'M507 366V580',
    'M815 366V566',
    'M624 632H660V724H1180V644',
    'M815 670V724',
    'M1289 592H1400'
  ];

  function zoneSvg(ch) {
    var p = ZONE[ch.id], x = p[0], y = p[1], w = 234, h = 104;
    var n = ch.units.length;
    var pages = ch.units[0].page + '–' + ch.units[n - 1].page;
    return '<g class="zone" data-ch="' + ch.id + '">' +
      '<rect class="zhit" x="' + (x - 4) + '" y="' + (y - 4) + '" width="' + (w + 8) + '" height="' + (h + 8) +
      '" rx="15" fill="none" stroke="' + ch.color + '" stroke-width="2"/>' +
      '<g class="zcard" filter="url(#zsh)">' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="#fff" stroke="#dbe6f5" stroke-width="1.2"/>' +
      '<rect x="' + (x + 15) + '" y="' + (y + 20) + '" width="42" height="42" rx="11" fill="' + ch.color + '" opacity=".10"/>' +
      '<g transform="translate(' + (x + 21) + ',' + (y + 26) + ') scale(.83)" fill="none" stroke="' + ch.color +
      '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICON[ch.id] + '"/></g>' +
      '<text class="zname" x="' + (x + 68) + '" y="' + (y + 42) + '" fill="#12233d">' + esc(ch.name) + '</text>' +
      '<text class="zsub" x="' + (x + 68) + '" y="' + (y + 60) + '" fill="#8296ae">' + ch.idx + ' · ' + n + ' 个单元</text>' +
      '<text x="' + (x + 15) + '" y="' + (y + 88) + '" font-size="10.5" fill="#9aabc2" font-family="var(--mono)">P' + pages + '</text>' +
      '<g transform="translate(' + (x + w - 34) + ',' + (y + h - 34) + ')" fill="none" stroke="' + ch.color + '" stroke-width="1.7" stroke-linecap="round"><path d="M0 6h12M8 2l4 4-4 4"/></g>' +
      '</g></g>';
  }

  function mapSvg() {
    var pipes = PIPE.map(function (d) {
      return '<path class="apipe" d="' + d + '"/><path class="apipe-flow" d="' + d + '"/>';
    }).join('');
    var zones = A.chapters.map(zoneSvg).join('');
    return '<svg class="amap" viewBox="0 0 1400 760" preserveAspectRatio="xMidYMid meet">' +
      '<defs>' +
      '<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">' +
      '<path d="M40 0H0v40" fill="none" stroke="#e9f1fa" stroke-width="1"/></pattern>' +
      '<filter id="zsh" x="-25%" y="-25%" width="150%" height="170%">' +
      '<feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#12325c" flood-opacity=".13"/></filter>' +
      '</defs>' +
      '<rect width="1400" height="760" fill="#f9fbff"/>' +
      '<rect width="1400" height="760" fill="url(#grid)"/>' +
      /* 区域底色 */
      '<ellipse cx="210" cy="230" rx="250" ry="150" fill="#eaf3ff" opacity=".75"/>' +
      '<ellipse cx="820" cy="310" rx="270" ry="150" fill="#eef8f4" opacity=".8"/>' +
      '<ellipse cx="1160" cy="350" rx="230" ry="200" fill="#f2f0ff" opacity=".7"/>' +
      '<ellipse cx="820" cy="640" rx="300" ry="120" fill="#eff6ff" opacity=".8"/>' +
      /* 区域文字 */
      '<text x="300" y="132" font-size="11" fill="#b7c8dd" letter-spacing="4">厂 站 区</text>' +
      '<text x="470" y="432" font-size="11" fill="#b7c8dd" letter-spacing="4">城 区 管 网</text>' +
      '<text x="1160" y="504" font-size="11" fill="#b7c8dd" letter-spacing="4">居 民 区</text>' +
      /* 道路 */
      '<path d="M0 460H1400" stroke="#e6eef8" stroke-width="12" stroke-dasharray="0"/>' +
      '<path d="M660 0V760" stroke="#e6eef8" stroke-width="10"/>' +
      '<path d="M0 700H1400" stroke="#eef4fb" stroke-width="8"/>' +
      pipes +
      /* 气源端点 */
      '<circle class="apipe-node" cx="8" cy="202" r="6"/>' +
      '<text x="2" y="190" font-size="10.5" fill="#6f8299" font-weight="600">长输气源</text>' +
      /* 用户端点 */
      '<circle class="apipe-node" cx="1394" cy="592" r="6"/>' +
      '<text x="1312" y="610" font-size="10.5" fill="#6f8299" font-weight="600">用户端</text>' +
      '<text x="1312" y="624" font-size="9.5" fill="#a5b6c9" font-family="var(--mono)">196.4万户</text>' +
      zones +
      '</svg>';
  }

  /* ---------------- 目录地图页 ---------------- */
  function renderHome() {
    var totalItems = FLAT.reduce(function (s, u) { return s + u.items.length; }, 0);
    var done = doneTotal();
    view.innerHTML =
      '<div class="wrap">' +
      '<section class="hero">' +
      '<div class="hero-main">' +
      '<span class="hero-tag">■ 现场检查可视化 · 一单元一页 · 六部位影像对照</span>' +
      '<h1>城镇燃气企业<em>可视化检查图册</em></h1>' +
      '<p>按设施与作业类型拆分为 <b>' + FLAT.length + '</b> 个检查单元，覆盖门站储配、调压计量、管网阀门井、用户室内、液化石油气、汽车加气、巡检抢修、消防防爆与安全管理九个板块；' +
      '每个单元对应一页检查表与六处关键部位实景影像，点击目录地图任一区域即可进入。</p>' +
      '</div>' +
      '<div class="hero-stats">' +
      '<div><b>9<small>大类</small></b><span>板块划分</span></div>' +
      '<div><b>' + FLAT.length + '<small>单元</small></b><span>一单元一页</span></div>' +
      '<div><b>' + totalItems + '<small>部位</small></b><span>影像对照检查</span></div>' +
      '<div><b>' + done + '<small>/' + FLAT.length + '</small></b><span>本次已检查</span></div>' +
      '</div></section>' +

      '<section class="guide">' +
      guideItem('检查结果留痕', '不得只填"符合／不符合"，应写清具体位置、实际状态与必要参数；影像随单元归档。') +
      guideItem('立即整改与停运', '能现场整改的立即处理；泄漏、超压、超装、防爆失效、接地断开等红线问题直接停运撤离。') +
      guideItem('一个单元一档', '每次停气、动火、带气作业的检查记录与影像按单元建档，检查—整改—复查全程可追溯。') +
      '</section>' +

      '<section class="map-area">' +
      '<div class="map-card">' +
      '<div class="map-hd"><h3><i></i>目录地图 · 按燃气系统流向进入</h3>' +
      '<div class="lg"><span><i style="background:#2f8bf5"></i>燃气流向</span><span>点击区域卡片查看该板块单元</span></div></div>' +
      '<div class="map-scroll">' + mapSvg() + '</div>' +
      '</div>' +
      '<aside class="toc"><div class="toc-hd"><h3><i></i>图册目录</h3>' +
      '<p>共 ' + FLAT.length + ' 个单元 · 点击编号直达检查页</p></div>' +
      '<div class="toc-body" id="tocBody"></div></aside>' +
      '</section></div>';

    qsa('.zone').forEach(function (g) {
      g.addEventListener('click', function () { openChapter(g.dataset.ch); });
    });
    renderToc();
  }

  function guideItem(t, p) {
    return '<div class="g"><span class="gi">' +
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3l8 3v6c0 5-3.4 8.2-8 9-4.6-.8-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>' +
      '</span><div><b>' + t + '</b><p>' + p + '</p></div></div>';
  }

  function renderToc() {
    var body = qs('#tocBody');
    if (!body) return;
    body.innerHTML = A.chapters.map(function (ch) {
      var n = ch.units.length;
      return '<div class="toc-grp"><div class="tg" data-ch="' + ch.id + '">' +
        '<span class="c" style="background:' + ch.color + '"></span>' +
        '<b>' + ch.idx + '、' + esc(ch.name) + '</b><em>共' + n + '个</em></div>' +
        ch.units.map(function (u) {
          var j = judgedCount(u.code), done = j >= 6;
          return '<div class="toc-u" data-code="' + u.code + '">' +
            (done ? '<span class="dot-done"></span>' : '') +
            '<span class="cd">' + u.code + '</span><span class="nm">' + esc(u.name) + '</span>' +
            '<span class="pg">' + u.page + '</span></div>';
        }).join('') + '</div>';
    }).join('');
    qsa('#tocBody .toc-u').forEach(function (el) {
      el.onclick = function () { location.hash = '#/u/' + el.dataset.code; };
    });
    qsa('#tocBody .tg').forEach(function (el) {
      el.onclick = function () { openChapter(el.dataset.ch); };
    });
  }

  /* ---------------- 抽屉 ---------------- */
  function unitCard(u, extra) {
    return '<div class="u-card" data-code="' + u.code + '">' +
      '<img src="' + u.img + '" alt="" loading="lazy">' +
      '<div class="um"><div class="uc"><b>' + u.code + '</b><span>第' + u.page + '页</span>' +
      (judgedCount(u.code) >= 6 ? '<span style="color:#0e8a4d;border-color:#b6e3c9">已检查</span>' : '') +
      '</div><div class="un">' + esc(u.name) + '</div>' +
      '<div class="up">' + esc(u.place) + ' · ' + u.items.length + ' 个部位' + (extra ? ' · ' + esc(extra) : '') + '</div></div></div>';
  }

  function openChapter(id) {
    var ch = A.chapters.filter(function (c) { return c.id === id; })[0];
    if (!ch) return;
    openDrawer(ch.idx + '、' + esc(ch.name), '共 ' + ch.units.length + ' 个检查单元',
      ch.units.map(function (u) { return unitCard(u); }).join(''));
    qsa('.zone').forEach(function (g) { g.classList.toggle('sel', g.dataset.ch === id); });
  }

  function openDrawer(title, sub, html) {
    drawer.innerHTML = '<div class="dr-hd">' +
      '<div><h3>' + title + '</h3><p>' + sub + '</p></div>' +
      '<button class="x" onclick="Atlas.closeDrawer()">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="dr-body">' + html + '</div>';
    drawer.classList.add('on'); mask.classList.add('on');
    qsa('.u-card', drawer).forEach(function (el) {
      el.onclick = function () { closeDrawer(); location.hash = '#/u/' + el.dataset.code; };
    });
  }
  function closeDrawer() {
    drawer.classList.remove('on'); mask.classList.remove('on');
    qsa('.zone').forEach(function (g) { g.classList.remove('sel'); });
  }
  mask.onclick = closeDrawer;

  /* ---------------- 详情页 ---------------- */
  function findCode() {
    var m = location.hash.match(/^#\/u\/([\w-]+)$/);
    return m ? m[1] : null;
  }

  function itemHtml(u, it, i) {
    var j = judgeOf(u.code)[i] || '';
    return '<article class="chk">' +
      '<div class="chk-hd">' +
      '<span class="chk-no">' + (i + 1) + '</span>' +
      '<img class="chk-th" src="' + IMG + u.code + '/' + (i + 1) + '.jpg" alt="' + esc(it.t) + '" ' +
      'onclick="Atlas.lightbox(this.src,\'' + u.code + ' · ' + esc(it.t) + '\')">' +
      '<div class="chk-t"><b>' + esc(it.t) + '</b><span>部位' + (i + 1) + '</span></div>' +
      '</div>' +
      '<ul>' + it.b.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<div class="chk-j' + (j ? ' set' : '') + '" data-code="' + u.code + '" data-i="' + i + '">' +
      '<button data-v="ok" class="' + (j === 'ok' ? 'on-ok' : '') + '">符合</button>' +
      '<button data-v="no" class="' + (j === 'no' ? 'on-no' : '') + '">不符合</button>' +
      '<button data-v="na" class="' + (j === 'na' ? 'on-na' : '') + '">不涉及</button>' +
      '</div>' +
      '</article>';
  }

  function verdict(u) {
    var a = judgeOf(u.code);
    var judged = a.filter(function (x) { return x; });
    var bad = a.filter(function (x) { return x === 'no'; }).length;
    if (!judged.length) return { k: 'none', t: '待检查', d: '逐项点选"符合／不符合"后自动生成结论' };
    if (bad > 0) return { k: 'bad', t: '不合格', d: bad + ' 项不符合，应现场整改并复查' };
    if (judged.length < 6) return { k: 'mid', t: '检查中', d: '已判定 ' + judged.length + '/6 个部位' };
    return { k: 'ok', t: '合格', d: '6 个部位全部符合' };
  }

  function renderUnit(code) {
    var u = BY_CODE[code];
    if (!u) { location.hash = '#/'; return; }
    var idx = FLAT.indexOf(u), prev = FLAT[idx - 1], next = FLAT[idx + 1];
    var v = verdict(u);
    var left = u.items.slice(0, 3), right = u.items.slice(3, 6);
    var today = new Date();
    var ds = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);

    view.innerHTML =
      '<div class="doc">' +
      '<div class="doc-bar">' +
      '<a class="at-btn" href="#/">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 5l-7 7 7 7"/></svg>目录地图</a>' +
      '<span class="bc">' + u.ch.idx + '、' + esc(u.ch.name) + ' <span>/</span> <b>' + u.code + ' ' + esc(u.name) + '</b></span>' +
      '<div class="acts">' +
      '<button class="at-btn" ' + (prev ? 'onclick="location.hash=\'#/u/' + prev.code + '\'"' : 'disabled style="opacity:.45"') + '>上一个</button>' +
      '<button class="at-btn" ' + (next ? 'onclick="location.hash=\'#/u/' + next.code + '\'"' : 'disabled style="opacity:.45"') + '>下一个</button>' +
      '<button class="at-btn" onclick="window.print()">打印本页</button>' +
      '</div></div>' +

      '<div class="sheet">' +
      '<div class="shead">' +
      '<div class="sh-name"><h2>' + esc(u.name) + '</h2>' +
      '<span class="s1">可 视 化 检 查 图 册</span>' +
      '<span class="s2">编号 ' + u.code + ' · 第 ' + u.page + ' 页</span></div>' +
      field('单位名称', '', 'ph') + field('检查场所', u.place) +
      field('检查人', '', 'ph') + field('陪检人', '', 'ph') + field('整改期限', '', 'ph') +
      '<div class="sh-stamp"><div class="stamp"><b>燃气安全</b><span>检 查 专 用 章</span></div></div>' +
      field('检查日期', ds) +
      '<div class="row2"><div class="field"><label>检查结论</label>' +
      '<span class="res-badge ' + v.k + '" id="vBadge">' + v.t + '</span></div></div>' +
      '<div class="row2" style="grid-column:3/7"><div class="field"><label>结论说明</label>' +
      '<span class="val" id="vDesc" style="font-size:11px;border-bottom:none">' + esc(v.d) + '</span></div></div>' +
      '</div>' +

      '<div class="sbody">' +
      '<div class="scol">' + left.map(function (it, i) { return itemHtml(u, it, i); }).join('') + '</div>' +
      '<div class="scol mid">' +
      '<figure><img class="big" src="' + u.img + '" alt="' + esc(u.name) + '" onclick="Atlas.lightbox(this.src,\'' + u.code + ' · ' + esc(u.name) + ' 单元整体示意\')">' +
      '<figcaption>单元整体示意（左右六处已编号，与检查项一一对应）</figcaption></figure>' +
      '<p class="note">图示标注：' + u.items.map(function (it, i) {
        return '<b>' + NUM[i] + '</b>' + esc(it.t);
      }).join('　') + '</p>' +
      '</div>' +
      '<div class="scol">' + right.map(function (it, i) { return itemHtml(u, it, i + 3); }).join('') + '</div>' +
      '</div>' +

      '<div class="sfoot">' +
      '<div class="ban"><h4>' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/></svg>' +
      '关键禁令（红线）</h4><ul>' + u.bans.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="ver"><h4>验收判定</h4><ul>' + u.verdicts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '</div>' +
      '<div class="basis"><b>依据：</b>' + esc(u.basis) + '</div>' +
      '<div class="sheet-foot"><span>城镇燃气企业可视化检查图册 · ' + u.ch.idx + '、' + esc(u.ch.name) + '</span>' +
      '<span class="fr">检查单元 ' + u.code + '<span class="pg-no">' + u.page + '</span></span></div>' +
      '</div></div>';

    qsa('.chk-j', view).forEach(function (g) {
      qsa('button', g).forEach(function (b) {
        b.onclick = function () {
          var code = g.dataset.code, i = +g.dataset.i;
          var arr = store[code] || [];
          arr[i] = (arr[i] === b.dataset.v) ? '' : b.dataset.v;
          store[code] = arr; saveStore();
          qsa('button', g).forEach(function (x) { x.className = ''; });
          if (arr[i]) b.className = 'on-' + arr[i];
          g.classList.toggle('set', !!arr[i]);
          var uu = BY_CODE[code], vv = verdict(uu);
          var bd = qs('#vBadge'), dd = qs('#vDesc');
          if (bd) { bd.className = 'res-badge ' + vv.k; bd.textContent = vv.t; }
          if (dd) dd.textContent = vv.d;
        };
      });
    });
    window.scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
  }

  function field(label, val, cls, row2) {
    var isInput = cls === 'ph';
    var valCls = 'val' + (cls === 'ph' ? ' ph' : '');
    return '<div class="' + (row2 || '') + '"><div class="field"><label>' + label + '</label>' +
      (val
        ? '<span class="' + valCls + '">' + esc(val) + '</span>'
        : '<input class="val" placeholder="填写">') +
      '</div></div>';
  }

  function step(d) {
    var code = findCode(); if (!code) return;
    var u = BY_CODE[code], i = FLAT.indexOf(u) + d;
    if (FLAT[i]) location.hash = '#/u/' + FLAT[i].code;
  }

  /* ---------------- 灯箱 ---------------- */
  function lightbox(src, cap) {
    qs('#lbImg').src = src; qs('#lbCap').textContent = cap || '';
    lb.classList.add('on');
  }
  function closeLb() { lb.classList.remove('on'); qs('#lbImg').src = ''; }
  lb.onclick = function (e) { if (e.target !== qs('#lbImg')) closeLb(); };

  /* ---------------- 路由 ---------------- */
  function route() {
    var code = findCode();
    if (code) { closeDrawer(); renderUnit(code); }
    else { renderHome(); }
  }
  window.addEventListener('hashchange', route);

  window.Atlas = {
    closeDrawer: closeDrawer, closeLb: closeLb, lightbox: lightbox,
    openChapter: openChapter
  };
  route();
})();
