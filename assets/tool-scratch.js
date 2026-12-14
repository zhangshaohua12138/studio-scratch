/* 刮刮卡
   奖项按权重 → 先用加密随机定结果（记录种子）→ 再上涂层
   → 鼠标/手指刮开，刮到阈值自动揭晓 → store.push('winners') 留档
   → 可批量生成 1–50 张，翻页逐张查看 */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var store = window.ScratchStore;

  var cardEl = $('#scCard');
  var canvas = $('#scCanvas');
  var ctx = canvas ? canvas.getContext('2d') : null;
  var prizeEl = $('#scPrize');
  var noEl = $('#scNo');
  var resultEl = $('#scResult');
  var pageEl = $('#scPage');
  var stateEl = $('#scState');
  var countEl = $('#scCount2');
  var logEl = $('#scLog');
  var sumEl = $('#scSum');
  var prizesEl = $('#scPrizes');
  var printMeta = $('#printMeta');
  var printBody = $('#printBody');
  var storeFlag = $('#storeStatus');

  var SAMPLE = '一等奖,1\n二等奖,3\n三等奖,8\n谢谢参与,18';
  var THRESHOLD = 0.55;

  var S = {
    prizes: parsePrizes(SAMPLE),
    cards: [],
    winners: [],
    view: 0
  };
  var ready = false;
  var drawing = false;
  var last = null;
  var moves = 0;
  var busyReveal = false;

  /* ---------- 基础工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(ts) {
    var t = new Date(typeof ts === 'number' ? ts : (ts || Date.now()));
    if (isNaN(t.getTime())) t = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + ' ' +
      p(t.getHours()) + ':' + p(t.getMinutes()) + ':' + p(t.getSeconds());
  }
  function seed32() {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0];
    }
    return Math.floor(Math.random() * 4294967296);
  }
  function nextSeq() {
    return S.winners.reduce(function (m, w) { return Math.max(m, Number(w.seq) || 0); }, 0) + 1;
  }

  /* ---------- 奖项与结果 ---------- */
  function parsePrizes(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var parts = line.split(/[,\t，]+/);
      var name = (parts[0] || '').trim();
      var weight = parseFloat(parts[1]);
      if (!name) return;
      out.push({ name: name, weight: isFinite(weight) && weight > 0 ? weight : 1 });
    });
    return out;
  }
  function prizesText(list) {
    return list.map(function (p) { return p.weight === 1 ? p.name : p.name + ',' + p.weight; }).join('\n');
  }
  /* 权重抽签：结果在画涂层之前用种子定好，可复核 */
  function pickPrize(seed) {
    if (!S.prizes.length) return { name: '谢谢参与', weight: 1 };
    var sum = S.prizes.reduce(function (a, p) { return a + p.weight; }, 0) || 1;
    var r = (seed / 4294967296) * sum;
    var acc = 0;
    for (var i = 0; i < S.prizes.length; i++) {
      acc += S.prizes[i].weight;
      if (r < acc) return S.prizes[i];
    }
    return S.prizes[S.prizes.length - 1];
  }

  /* ---------- 卡片状态 ---------- */
  function currentCard() { return S.cards[S.view] || null; }
  function isRevealed(card) {
    if (!card) return false;
    return S.winners.some(function (w) { return String(w.card) === String(card.id); });
  }

  function makeCard(no, batch) {
    var seed = seed32();
    return store.push('cards', {
      no: no,
      batch: batch,
      prize: pickPrize(seed).name,
      seed: seed,
      ts: Date.now()
    });
  }

  function generateBatch(n) {
    if (!S.prizes.length) { window.alert('先填几个奖项。'); return; }
    var batch = Date.now();
    var jobs = [];
    for (var i = 0; i < n; i++) jobs.push(makeCard(i + 1, batch));
    stateEl.textContent = '生成中…';
    Promise.all(jobs).then(function (recs) {
      S.cards = recs.concat(S.cards);
      S.view = 0;
      stateEl.textContent = '已生成 ' + n + ' 张';
      renderAll();
    });
  }

  function addOne() {
    if (!S.prizes.length) { window.alert('先填几个奖项。'); return; }
    var maxNo = S.cards.reduce(function (m, c) { return Math.max(m, Number(c.no) || 0); }, 0);
    makeCard(maxNo + 1, Date.now()).then(function (rec) {
      S.cards.unshift(rec);
      S.view = 0;
      stateEl.textContent = '加了一张';
      renderAll();
    });
  }

  /* ---------- 涂层 ---------- */
  function paint(w, h) {
    ctx.globalCompositeOperation = 'source-over';

    /* 底色：暖银灰渐层，比纯色块自然 */
    var g = ctx.createLinearGradient(0, 0, w * 0.9, h);
    g.addColorStop(0, '#DCD5C8');
    g.addColorStop(0.28, '#C4BBAB');
    g.addColorStop(0.55, '#E4DCCE');
    g.addColorStop(0.78, '#B7AD9C');
    g.addColorStop(1, '#CFC6B6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    /* 斜向高光，模拟金属箔 */
    var sheen = ctx.createLinearGradient(0, 0, w, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.42, 'rgba(255,255,255,.34)');
    sheen.addColorStop(0.56, 'rgba(255,255,255,.06)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    /* 噪点：明暗交错的小点，用固定密度的随机散布 */
    var dots = Math.round(w * h / 42);
    for (var i = 0; i < dots; i++) {
      var x = Math.random() * w;
      var y = Math.random() * h;
      var light = Math.random() > 0.45;
      ctx.fillStyle = light ? 'rgba(255,255,255,.35)' : 'rgba(64,52,40,.18)';
      ctx.fillRect(x, y, 1.4, 1.4);
    }

    /* 细斜纹，避免大面积死板 */
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 1;
    for (var d = -h; d < w; d += 9) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
      ctx.stroke();
    }

    /* 文案 */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(58,45,35,.78)';
    ctx.font = '600 ' + Math.max(17, Math.min(30, w * 0.052)).toFixed(1) + 'px "Songti SC","Noto Serif SC",SimSun,Georgia,serif';
    ctx.fillText('刮开看看', w / 2, h / 2 - h * 0.06);
    ctx.fillStyle = 'rgba(58,45,35,.55)';
    ctx.font = '500 10px "Cascadia Code",Consolas,monospace';
    ctx.fillText('SCRATCH HERE · 鼠标或手指', w / 2, h / 2 + h * 0.12);
  }

  function resizeCoating() {
    var card = currentCard();
    if (!card || isRevealed(card)) return;
    var rect = cardEl.getBoundingClientRect();
    if (!rect.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(rect.width, rect.height);
  }

  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function scratchAt(p) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  function scratchLine(a, b) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 36;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function ratio() {
    try {
      var img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      var step = Math.max(8, Math.round(canvas.width / 90));
      var clear = 0, total = 0;
      for (var y = 0; y < canvas.height; y += step) {
        for (var x = 0; x < canvas.width; x += step) {
          total++;
          if (img[(y * canvas.width + x) * 4 + 3] < 40) clear++;
        }
      }
      return total ? clear / total : 0;
    } catch (e) {
      return 0;
    }
  }

  /* ---------- 揭晓 ---------- */
  function reveal() {
    var card = currentCard();
    if (!card || isRevealed(card) || busyReveal) return;
    busyReveal = true;
    drawing = false;
    cardEl.classList.add('done');
    resultEl.textContent = '🎉 ' + card.prize;
    resultEl.classList.add('hit');
    stateEl.textContent = '已揭晓：' + card.prize;

    store.push('winners', {
      card: card.id,
      no: card.no,
      prize: card.prize,
      seed: card.seed,
      ts: Date.now(),
      seq: nextSeq()
    }).then(function (saved) {
      S.winners.unshift(saved);
      busyReveal = false;
      renderLog();
      renderPrint();
      updateCounts();
    });
  }

  /* ---------- 渲染 ---------- */
  function updateCounts() {
    var total = S.cards.length;
    var done = S.cards.filter(isRevealed).length;
    countEl.innerHTML = '已揭晓 <b>' + done + '</b> / ' + total;
    pageEl.textContent = total ? (S.view + 1) + ' / ' + total : '0 / 0';
    $('#scPrev').disabled = S.view <= 0;
    $('#scNext').disabled = S.view >= total - 1;
  }

  function showCard() {
    var card = currentCard();
    if (!card) {
      cardEl.classList.add('empty');
      cardEl.classList.remove('done');
      prizeEl.textContent = '还没有卡';
      noEl.textContent = '';
      pageEl.textContent = '0 / 0';
      resultEl.textContent = '先点「生成一批」，再用手指或鼠标刮开。';
      resultEl.classList.remove('hit');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      updateCounts();
      return;
    }
    cardEl.classList.remove('empty');
    noEl.textContent = 'NO. ' + String(card.no || 0).padStart(2, '0');
    prizeEl.textContent = card.prize;

    if (isRevealed(card)) {
      cardEl.classList.add('done');
      resultEl.textContent = '已揭晓：' + card.prize;
      resultEl.classList.add('hit');
    } else {
      cardEl.classList.remove('done');
      resultEl.textContent = '用手指或鼠标刮开涂层。';
      resultEl.classList.remove('hit');
      requestAnimationFrame(function () { requestAnimationFrame(resizeCoating); });
    }
    updateCounts();
  }

  function renderLog() {
    var rows = S.winners.slice().sort(function (a, b) { return (Number(b.seq) || 0) - (Number(a.seq) || 0); });
    if (!rows.length) {
      logEl.innerHTML = '<div class="empty">还没有揭晓记录。</div>';
      sumEl.innerHTML = '';
      return;
    }
    logEl.innerHTML = '<table><thead><tr><th>序号</th><th>卡号</th><th>奖项</th><th>时间</th><th>随机种子</th></tr></thead><tbody>' +
      rows.map(function (w, i) {
        return '<tr><td class="n">' + (i + 1) + '</td><td class="n">' + esc(w.no == null ? '—' : w.no) + '</td>' +
          '<td>' + esc(w.prize) + '</td><td class="tm">' + esc(fmt(w.ts)) + '</td><td class="sd">' + esc(w.seed) + '</td></tr>';
      }).join('') + '</tbody></table>';

    var counts = {};
    rows.forEach(function (w) { counts[w.prize] = (counts[w.prize] || 0) + 1; });
    sumEl.innerHTML = Object.keys(counts).map(function (k) {
      return '<span>' + esc(k) + ' × ' + counts[k] + '</span>';
    }).join('');
  }

  function renderPrint() {
    var rows = S.cards.slice().sort(function (a, b) {
      return (Number(a.batch) || 0) - (Number(b.batch) || 0) || (Number(a.no) || 0) - (Number(b.no) || 0);
    });
    printBody.innerHTML = rows.map(function (c) {
      var win = S.winners.filter(function (w) { return String(w.card) === String(c.id); })[0];
      return '<tr><td class="num">' + esc(c.no) + '</td><td>' + esc(c.prize) + '</td><td>' +
        (win ? '已揭晓' : '未揭晓') + '</td><td>' + (win ? esc(fmt(win.ts)) : '—') + '</td><td>' + esc(c.seed) + '</td></tr>';
    }).join('') || '<tr class="empty-row"><td colspan="5"></td></tr>';
    var revealed = rows.filter(function (c) { return isRevealed(c); }).length;
    printMeta.textContent = '共 ' + rows.length + ' 张 · 已揭晓 ' + revealed + ' 张 · 记录 ' + S.winners.length + ' 条 · 生成于 ' + fmt();
  }

  function renderAll() {
    showCard();
    renderLog();
    renderPrint();
  }

  /* ---------- 刮开交互 ---------- */
  canvas.addEventListener('pointerdown', function (e) {
    if (!ready || !currentCard() || isRevealed(currentCard())) return;
    drawing = true;
    last = pos(e);
    moves = 0;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
    scratchAt(last);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    var p = pos(e);
    scratchLine(last, p);
    last = p;
    moves++;
    if (moves % 8 === 0 && ratio() > THRESHOLD) reveal();
  });
  function endDraw() {
    if (!drawing) return;
    drawing = false;
    last = null;
    if (!isRevealed(currentCard()) && ratio() > THRESHOLD) reveal();
  }
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
  canvas.addEventListener('pointerleave', endDraw);

  /* ---------- 按钮 ---------- */
  $('#scGen').addEventListener('click', function () {
    if (!ready) return;
    var n = Math.max(1, Math.min(50, parseInt($('#scCount').value, 10) || 1));
    if (S.cards.length && !window.confirm('已有 ' + S.cards.length + ' 张卡，替换成新的 ' + n + ' 张？中奖记录会保留。')) return;
    if (S.cards.length) {
      store.clear('cards').then(function () {
        S.cards = [];
        S.view = 0;
        generateBatch(n);
      });
    } else {
      generateBatch(n);
    }
  });

  $('#scAdd').addEventListener('click', function () { if (ready) addOne(); });

  $('#scReveal').addEventListener('click', function () {
    if (!ready) return;
    if (!currentCard()) { window.alert('先点「生成一批」。'); return; }
    reveal();
  });

  $('#scPrev').addEventListener('click', function () {
    if (S.view > 0) { S.view--; showCard(); }
  });
  $('#scNext').addEventListener('click', function () {
    if (S.view < S.cards.length - 1) { S.view++; showCard(); }
  });

  $('#scClearCards').addEventListener('click', function () {
    if (!S.cards.length) { window.alert('还没有卡片。'); return; }
    if (!window.confirm('清空本批 ' + S.cards.length + ' 张卡？中奖记录会保留。')) return;
    store.clear('cards').then(function () {
      S.cards = [];
      S.view = 0;
      stateEl.textContent = '本批已清空';
      renderAll();
    });
  });

  $('#scResetPrizes').addEventListener('click', function () {
    S.prizes = parsePrizes(SAMPLE);
    prizesEl.value = SAMPLE;
    store.set('prizes', S.prizes);
    stateEl.textContent = '奖项已恢复示例';
  });

  var prizeTimer = null;
  prizesEl.addEventListener('input', function () {
    if (!ready) return;
    window.clearTimeout(prizeTimer);
    prizeTimer = window.setTimeout(function () {
      S.prizes = parsePrizes(prizesEl.value);
      store.set('prizes', S.prizes);
    }, 250);
  });

  $('#scClearLog').addEventListener('click', function () {
    if (!S.winners.length) { window.alert('还没有记录。'); return; }
    if (!window.confirm('清空全部中奖记录？已揭晓的卡片会变回未揭晓。')) return;
    store.clear('winners').then(function () {
      S.winners = [];
      renderAll();
    });
  });

  $('#scCsv').addEventListener('click', function () {
    var rows = [['序号', '卡号', '奖项', '揭晓时间', '随机种子']];
    S.winners.slice().sort(function (a, b) { return (Number(a.seq) || 0) - (Number(b.seq) || 0); })
      .forEach(function (w, i) {
        rows.push([i + 1, w.no == null ? '' : w.no, w.prize, fmt(w.ts), w.seed == null ? '' : w.seed]);
      });
    if (rows.length === 1) { window.alert('还没有记录。'); return; }
    var csv = rows.map(function (r) {
      return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '刮刮卡记录_' + fmt().replace(/[: ]/g, '-') + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  });

  $('#scPrint').addEventListener('click', function () { renderPrint(); });

  /* ---------- 数据层状态 ---------- */
  if (store && typeof store.onStatus === 'function') {
    store.onStatus(function (st) {
      storeFlag.textContent = st.label;
      storeFlag.setAttribute('data-mode', st.mode);
    });
  }

  /* ---------- 启动 ---------- */
  if (!store) {
    stateEl.textContent = '数据层未加载（store-scratch.js 缺失）';
    return;
  }

  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () {
      window.clearTimeout(ro._t);
      ro._t = window.setTimeout(function () {
        var card = currentCard();
        if (card && !isRevealed(card)) resizeCoating();
      }, 160);
    });
    ro.observe(cardEl);
  }

  Promise.all([
    store.get('prizes'),
    store.list('cards'),
    store.list('winners')
  ]).then(function (r) {
    if (Array.isArray(r[0]) && r[0].length) {
      S.prizes = r[0].filter(function (p) { return p && p.name; }).map(function (p) {
        return { name: String(p.name), weight: Number(p.weight) > 0 ? Number(p.weight) : 1 };
      });
    }
    if (Array.isArray(r[1])) S.cards = r[1];
    if (Array.isArray(r[2])) S.winners = r[2];
    prizesEl.value = prizesText(S.prizes);
    ready = true;
    renderAll();
  }).catch(function () {
    ready = true;
    stateEl.textContent = '数据读取失败，已用示例奖项';
    renderAll();
  });

  /* 多设备：切回页面时拉一次最新记录 */
  var lastRefresh = 0;
  function refresh() {
    if (!ready) return;
    if (Date.now() - lastRefresh < 2000) return;
    lastRefresh = Date.now();
    Promise.all([store.list('winners'), store.list('cards')]).then(function (r) {
      if (Array.isArray(r[0])) S.winners = r[0];
      if (Array.isArray(r[1]) && !S.cards.length) S.cards = r[1];
      renderAll();
    });
  }
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
