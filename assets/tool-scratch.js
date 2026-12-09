/* 刮刮卡：随机奖项 -> 涂层刮开 -> 自动揭晓 -> 记录 */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var card = $('#scCard');
  var canvas = $('#scCanvas');
  var ctx = canvas.getContext('2d');
  var prizeEl = $('#scPrize');
  var resultEl = $('#scResult');
  var countEl = $('#scCount');
  var historyEl = $('#scHistory');
  var prizesEl = $('#scPrizes');
  var recordEl = $('#scRecord');
  var prize = '';
  var done = false;
  var drawing = false;
  var last = null;
  var moves = 0;
  var history = [];

  function prizes() {
    return prizesEl.value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function rnd(n) {
    if (window.crypto && window.crypto.getRandomValues && n > 0) {
      var a = new Uint32Array(1);
      var max = Math.floor(4294967296 / n) * n;
      do { window.crypto.getRandomValues(a); } while (a[0] >= max);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }

  function paint(w, h) {
    ctx.globalCompositeOperation = 'source-over';
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#D7DEE4');
    g.addColorStop(.35, '#B9C5CF');
    g.addColorStop(.6, '#DCE3E8');
    g.addColorStop(1, '#AEBBC6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,.30)';
    ctx.lineWidth = 2;
    for (var x = -h; x < w; x += 26) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke();
    }

    ctx.fillStyle = 'rgba(38,54,68,.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.max(18, Math.min(30, w * 0.055)) + 'px "Microsoft YaHei",sans-serif';
    ctx.fillText('刮开看看', w / 2, h / 2 - 10);
    ctx.font = '12px Consolas,monospace';
    ctx.fillStyle = 'rgba(38,54,68,.55)';
    ctx.fillText('SCRATCH HERE · 鼠标或手指', w / 2, h / 2 + 22);
  }

  function resizeCoating() {
    if (done) return;
    var rect = card.getBoundingClientRect();
    if (!rect.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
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
    } catch (_) {
      return 0;
    }
  }

  function renderHistory() {
    countEl.innerHTML = '已揭晓 <b>' + history.length + '</b> 张';
    if (!history.length) { historyEl.innerHTML = ''; return; }
    var groups = {};
    history.forEach(function (h) { groups[h.prize] = (groups[h.prize] || 0) + 1; });
    historyEl.innerHTML = '<div class="lot-group"><h4>本次记录 · ' + history.length + ' 张</h4><p>' +
      Object.keys(groups).map(function (k) { return '<span>' + k + ' × ' + groups[k] + '</span>'; }).join('') +
      '</p></div>';
  }

  function reveal() {
    if (done) return;
    done = true;
    drawing = false;
    card.classList.add('done');
    resultEl.textContent = '🎉 ' + prize;
    if (recordEl.checked) {
      history.unshift({ prize: prize, time: new Date() });
      renderHistory();
    }
  }

  function newCard() {
    var list = prizes();
    if (!list.length) { window.alert('先填几个奖项。'); return; }
    prize = list[rnd(list.length)];
    prizeEl.textContent = prize;
    done = false;
    drawing = false;
    last = null;
    card.classList.remove('done');
    resultEl.textContent = '用手指或鼠标刮开涂层。';
    resizeCoating();
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (done) return;
    drawing = true;
    last = pos(e);
    moves = 0;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    scratchAt(last);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drawing || done) return;
    var p = pos(e);
    scratchLine(last, p);
    last = p;
    moves++;
    if (moves % 6 === 0 && ratio() > 0.5) reveal();
  });
  function endDraw() {
    if (!drawing) return;
    drawing = false;
    last = null;
    if (!done && ratio() > 0.5) reveal();
  }
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
  canvas.addEventListener('pointerleave', endDraw);

  $('#scNew').addEventListener('click', newCard);
  $('#scReveal').addEventListener('click', function () {
    if (!prize) { newCard(); if (!prize) return; }
    reveal();
  });
  prizesEl.addEventListener('input', function () {
    if (!done && prize) return;
  });
  $('#scCsv').addEventListener('click', function () {
    if (!history.length) { window.alert('还没有记录。'); return; }
    var lines = ['序号,奖项,时间'];
    history.forEach(function (h, i) {
      lines.push([i + 1, h.prize, h.time.toLocaleString('zh-CN', { hour12: false })].map(function (v) {
        return '"' + String(v).replace(/"/g, '""') + '"';
      }).join(','));
    });
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '刮刮卡记录.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  });

  var rt = null;
  window.addEventListener('resize', function () {
    window.clearTimeout(rt);
    rt = window.setTimeout(function () { if (!done) resizeCoating(); }, 180);
  });

  renderHistory();
  newCard();
})();
