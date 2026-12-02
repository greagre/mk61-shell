/* core-panel-v2.js — панель вкладки «Ядро»
   Три РАВНЫЕ колонки: регистры 0–6 / 7–E / стек+возвраты+СК.
   Все поля (регистры, стек, возвраты, СК) строго одной ширины:
   подпись фиксирована 15px, поле — flex:1 1 0; width:0; box-sizing:border-box.
   Кнопки — под регистрами, прижаты к низу, на линии СК/В0. */
(function () {
  'use strict';
  if (document.getElementById('kpWrap')) return;

  var CSS = [
    '#kpWrap{margin:0 0 8px}',
    '.kp-card{background:var(--panel);border:1px solid var(--frame);border-radius:12px;' +
      'padding:7px;margin-bottom:8px;overflow:hidden;box-sizing:border-box}',
    '.kp-lbl{font-size:10px;letter-spacing:.7px;color:var(--muted);text-transform:uppercase;margin:0 0 5px}',
    '.kp-mini{font-size:8.5px;letter-spacing:.5px;color:var(--muted);text-transform:uppercase;margin:3px 0 3px}',

    /* три равные колонки — ничего фиксированного */
    '.kp-body{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;align-items:stretch;' +
      'min-width:0;position:relative}',
    '.kp-left{grid-column:1/3;display:flex;flex-direction:column;min-width:0}',
    '.kp-cols{display:grid;grid-template-columns:1fr 1fr;gap:3px 6px;min-width:0}',
    '.kp-col{min-width:0}',

    /* строка: подпись 15px + поле, одинаково во всех колонках */
    '.kp-row{display:flex;align-items:center;gap:3px;height:21px;min-width:0;box-sizing:border-box}',
    '.kp-row>b{width:15px;flex:0 0 15px;text-align:right;overflow:hidden;' +
      'font:600 9.5px/1 "Courier New",monospace;color:var(--muted)}',
    '.kp-val{flex:1 1 0;width:0;min-width:0;max-width:100%;box-sizing:border-box;' +
      'white-space:nowrap;overflow:hidden;text-overflow:clip;text-align:right;' +
      'font:700 11px/1.2 "Courier New",monospace;color:var(--lcd-ink);' +
      'background:var(--bg);border:1px solid var(--frame);border-radius:5px;' +
      'padding:2px 3px;letter-spacing:0}',

    /* третий ряд: разделитель нарисован псевдоэлементом, ширину не отнимает */
    '.kp-right{grid-column:3;display:flex;flex-direction:column;min-width:0;position:relative}',
    '.kp-right:before{content:"";position:absolute;left:-3px;top:0;bottom:0;' +
      'border-left:1px dashed var(--frame)}',

    /* кнопки внизу левой зоны */
    '.kp-foot{margin-top:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;' +
      'padding-top:6px;min-width:0}',
    '.kp-btn{min-width:0;min-height:32px;padding:3px 2px;box-sizing:border-box;' +
      'border:1px solid var(--frame);border-radius:7px;background:var(--panel);' +
      'color:var(--text);cursor:pointer;font:500 9.5px/1.15 system-ui,sans-serif;' +
      'text-align:center;white-space:normal;overflow-wrap:break-word;hyphens:none}',
    '.kp-btn:active{transform:translateY(1px)}',

    /* счётчик: та же ширина поля, что и везде */
    '.kp-sk{margin-top:auto;display:flex;align-items:center;gap:3px;padding-top:6px;' +
      'font:600 9.5px/1 "Courier New",monospace;color:var(--muted);min-width:0}',
    '.kp-sk b{width:15px;flex:0 0 15px;text-align:right;overflow:hidden;font-weight:600}',
    '.kp-sk span{flex:1 1 0;width:0;min-width:0;box-sizing:border-box;text-align:right;' +
      'color:var(--lcd-ink);font-weight:700;background:var(--bg);' +
      'border:1px solid var(--frame);border-radius:5px;padding:2px 3px}',

    /* редактор */
    '.kp-code{width:100%;min-height:165px;max-height:320px;overflow:auto;white-space:pre-wrap;' +
      'word-break:break-word;background:var(--bg);color:var(--text);border:1px solid var(--frame);' +
      'border-radius:9px;padding:7px 8px;font-family:"Courier New",monospace;font-size:13px;' +
      'line-height:1.5;outline:none;box-sizing:border-box}',
    '.kp-code:focus{border-color:var(--accent)}',
    '.kp-code:empty:before{content:"Код программы: 02 04 0E 06 12 50";color:var(--muted)}',
    '.kp-code .подсв_ном{color:var(--muted)}',
    '.kp-code .подсв_адр{color:#3B6BE0}',
    '.kp-code .подсв_0{color:var(--text);opacity:.75}',
    '.kp-code .подсв_1{color:#1F6B45}',
    '.kp-code .подсв_2{color:#0E7C86}',
    '.kp-code .подсв_3{color:#B8342A}',
    '.kp-code .подсв_4{color:#7A4FD0}',
    '.kp-code .подсв_5{color:#B26A00}',
    '.kp-opts{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:8px}',
    '.kp-opts label{display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer}',
    '.kp-opts input{width:15px;height:15px;accent-color:var(--accent);margin:0}',
    '.kp-btns{display:flex;gap:6px;margin-top:8px}',
    '.kp-btns .kp-btn{height:auto;min-height:32px;font-size:11.5px;flex:1 1 auto;' +
      'white-space:nowrap;padding:5px 4px}',
    '.kp-status{font-size:11.5px;color:var(--muted);margin-top:6px;min-height:15px}',

    /* диалоги */
    '.kp-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;' +
      'justify-content:center;padding:16px;z-index:200}',
    '.kp-dlg{background:var(--panel);border:1px solid var(--frame);border-radius:14px;' +
      'padding:14px;width:100%;max-width:420px}',
    '.kp-dlg h3{margin:0 0 8px;font-size:14px}',
    '.kp-msg{font-size:12px;color:var(--muted);line-height:1.4;margin-bottom:8px}',
    '.kp-dlg textarea{width:100%;height:110px;border:1px solid var(--frame);border-radius:8px;' +
      'background:var(--bg);color:var(--text);padding:7px;box-sizing:border-box;resize:vertical;' +
      'font-family:"Courier New",monospace;font-size:11px}',

    /* узкие экраны: шрифт мельче, колонки по-прежнему равные */
    '@media (max-width:380px){' +
      '.kp-val{font-size:10.5px}' +
      '.kp-row>b{font-size:9px;width:14px;flex-basis:14px}' +
      '.kp-sk b{width:14px;flex-basis:14px;font-size:9px}' +
      '.kp-btn{font-size:9px}' +
      '.kp-body{gap:5px}' +
      '.kp-cols{gap:3px 5px}' +
      '}'
  ].join('');

  var st = document.createElement('style');
  st.id = 'kpStyle';
  st.textContent = CSS;
  document.head.appendChild(st);

  var TPL = '' +
    '<div class="kp-card">' +
      '<div class="kp-lbl">Регистры</div>' +
      '<div class="kp-body">' +
        '<div class="kp-left">' +
          '<div class="kp-cols"><div class="kp-col" id="kpRA"></div><div class="kp-col" id="kpRB"></div></div>' +
          '<div class="kp-foot">' +
            '<button type="button" class="kp-btn" id="kpSnap">Снимок состояния</button>' +
            '<button type="button" class="kp-btn" id="kpLoad">Загрузить снимок</button>' +
            '<button type="button" class="kp-btn" id="kpPause">Пауза</button>' +
          '</div>' +
        '</div>' +
        '<div class="kp-right">' +
          '<div class="kp-mini">Стек</div><div id="kpStack"></div>' +
          '<div class="kp-mini">Возвраты</div><div id="kpRets"></div>' +
          '<div class="kp-sk"><b>СК</b><span id="kpCK">—</span></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="kp-card">' +
      '<div class="kp-lbl">Код программы</div>' +
      '<div class="kp-code" id="kpCode" contenteditable="true" spellcheck="false"></div>' +
      '<div class="kp-opts">' +
        '<label><input type="checkbox" id="kpPlain"> Простой код</label>' +
        '<label><input type="checkbox" id="kpHl"> Подсветка</label>' +
        '<label><input type="checkbox" id="kpNum"> Числовые значения</label>' +
      '</div>' +
      '<div class="kp-btns">' +
        '<button type="button" class="kp-btn" id="kpRead">Прочитать из памяти</button>' +
        '<button type="button" class="kp-btn" id="kpWrite">Ввести в память</button>' +
        '<button type="button" class="kp-btn" id="kpToLib">В мои программы</button>' +
      '</div>' +
      '<div class="kp-status" id="kpStatus"></div>' +
    '</div>';

  function $(id) { return document.getElementById(id); }
  function st2(msg) { var e = $('kpStatus'); if (e) e.textContent = msg || ''; }

  var W = null, D = null, flagsInited = false, built = false;

  function core() {
    var f = document.getElementById('core');
    if (!f) return false;
    try { W = f.contentWindow; D = f.contentDocument; } catch (e) { return false; }
    return !!(W && D);
  }

  function ready() {
    if (!core()) return false;
    try {
      return !!D.getElementById('Код') && typeof W.Прочитать_код === 'function';
    } catch (e) { return false; }
  }

  function inputs(td) {
    if (!td) return [];
    return [].slice.call(td.querySelectorAll('input[type="text"], input:not([type])'));
  }

  function coreState() {
    if (!D) return null;
    var box = D.getElementById('Таблица_регистров');
    if (!box) return null;
    var tb = box.querySelector('table');
    if (!tb || !tb.tBodies || !tb.tBodies[0]) return null;
    var rows = tb.tBodies[0].rows;
    var r1 = rows[1], r2 = rows[2];
    if (!r1 || !r1.cells || r1.cells.length < 3) return null;
    return {
      regs: inputs(r1.cells[0]),
      stack: inputs(r1.cells[1]),
      rets: inputs(r1.cells[2]),
      cnt: (r2 && r2.cells) ? inputs(r2.cells[0]) : []
    };
  }

  function rowsHtml(group, labels, startIdx) {
    var h = '', base = startIdx || 0;
    for (var i = 0; i < labels.length; i++) {
      h += '<div class="kp-row"><b>' + labels[i] + '</b>' +
        '<span class="kp-val" data-g="' + group + '" data-i="' + (base + i) + '">—</span></div>';
    }
    return h;
  }

  function setVals(group, arr) {
    var list = document.querySelectorAll('#kpWrap [data-g="' + group + '"]');
    for (var i = 0; i < list.length; i++) {
      var idx = +list[i].getAttribute('data-i');
      var v = arr && arr[idx] ? String(arr[idx].value || '') : '';
      if (v === '') v = '—';
      if (list[i].textContent !== v) list[i].textContent = v;
    }
  }

  function renderRegs() {
    if (!ready()) return;
    var s = coreState();
    if (!s) return;
    setVals('reg', s.regs);
    setVals('stk', s.stack);
    setVals('ret', s.rets);
    var ck = s.cnt[0];
    var el = $('kpCK');
    if (el) {
      var t = ck && ck.value ? String(ck.value) : '—';
      if (el.textContent !== t) el.textContent = t;
    }
  }

  function setFlag(id, val) {
    if (!D) return;
    var c = D.getElementById(id);
    if (c && !!c.checked !== !!val) c.checked = !!val;
  }

  function pushFlags() {
    if (!ready()) return;
    setFlag('Простой_код', $('kpPlain').checked);
    setFlag('Подсветка', $('kpHl').checked);
    setFlag('Числовые_значения', $('kpNum').checked);
  }

  function pullFlags() {
    if (!ready()) return;
    var map = [['Простой_код', 'kpPlain'], ['Подсветка', 'kpHl'], ['Числовые_значения', 'kpNum']];
    for (var i = 0; i < map.length; i++) {
      var c = D.getElementById(map[i][0]);
      if (c) $(map[i][1]).checked = !!c.checked;
    }
    flagsInited = true;
  }

  function codeEl() { return D ? D.getElementById('Код') : null; }

  function codeText() {
    var b = $('kpCode');
    return b ? (b.innerText || b.textContent || '').replace(/\u00a0/g, ' ') : '';
  }

  function doRead() {
    if (!ready()) { st2('Ядро ещё не готово'); return; }
    pushFlags();
    try { W.Прочитать_код(); } catch (e) { st2('Чтение не удалось: ' + e.message); return; }
    var src = codeEl();
    var box = $('kpCode');
    if (box && src) box.innerHTML = src.innerHTML || '';
    st2('Прочитано из памяти ядра');
    renderRegs();
  }

  function doWrite() {
    if (!ready()) { st2('Ядро ещё не готово'); return; }
    var txt = codeText().trim();
    if (!txt) { st2('Поле пустое — нечего вводить'); return; }
    var src = codeEl();
    if (!src) { st2('Поле кода в ядре не найдено'); return; }
    src.textContent = txt;
    try { W.Ввести_код(); } catch (e) { st2('Ввод не удался: ' + e.message); return; }
    st2('Введено в память ядра');
    setTimeout(doRead, 350);
  }

  function doToLib() {
    var txt = codeText().trim();
    if (!txt) { st2('Поле пустое — нечего сохранять'); return; }
    var pc = $('progCalc');
    var btn = $('btnToLib');
    if (pc) pc.value = txt;
    if (btn) { btn.click(); st2('Открылся диалог сохранения'); }
    else st2('Кнопка сохранения недоступна');
  }

  function expand(str) {
    var ABC = 'АБВГҐДЕЄЁЖЗИІЇЙКЛМНОПРСТУЎФХЦЧШЩЪЫЬЭЮЯ';
    var out = '', i = 0;
    while (i < str.length) {
      var num = '', zeros = 0;
      while (i < str.length && ABC.indexOf(str[i]) !== -1) { num += str[i]; i++; }
      if (num.length) {
        for (var k = 0; k < num.length; k++) zeros += ABC.indexOf(num[k]) * Math.pow(ABC.length, k);
        for (var z = 0; z < zeros; z++) out += '0';
      } else { out += str[i]; i++; }
    }
    return out;
  }

  function dialog(title, msg, value, okLabel, cb) {
    var ov = document.createElement('div');
    ov.className = 'kp-ov';
    ov.innerHTML =
      '<div class="kp-dlg"><h3></h3><div class="kp-msg"></div>' +
      '<textarea spellcheck="false"></textarea>' +
      '<div class="kp-btns">' +
        '<button type="button" class="kp-btn" data-a="no">Закрыть</button>' +
        '<button type="button" class="kp-btn" data-a="yes"></button>' +
      '</div></div>';
    ov.querySelector('h3').textContent = title;
    ov.querySelector('.kp-msg').textContent = msg || '';
    var ta = ov.querySelector('textarea');
    ta.value = value || '';
    var yes = ov.querySelector('[data-a="yes"]');
    yes.textContent = okLabel || 'Готово';
    document.body.appendChild(ov);
    yes.addEventListener('click', function () {
      var v = ta.value;
      document.body.removeChild(ov);
      cb(v);
    });
    ov.querySelector('[data-a="no"]').addEventListener('click', function () {
      document.body.removeChild(ov);
      cb(null);
    });
    setTimeout(function () { try { ta.focus(); } catch (e) {} }, 60);
  }

  function doSnap() {
    if (!ready()) { st2('Ядро ещё не готово'); return; }
    var out = '';
    var oldOpen = W.open;
    W.open = function () {
      var o = { document: { body: {} } };
      Object.defineProperty(o.document.body, 'innerHTML', {
        configurable: true,
        set: function (v) {
          var m = /<textarea[^>]*>([\s\S]*?)<\/textarea>/i.exec(String(v));
          if (m) out = m[1];
        }
      });
      return o;
    };
    try { W.Прочитать_состояние(); } catch (e) { st2('Снимок не удался: ' + e.message); }
    W.open = oldOpen;
    if (!out) { st2('Ядро не отдало состояние — калькулятор выключен?'); return; }
    dialog('Снимок состояния', 'Скопируйте строку и сохраните её.', out, 'Скопировать', function () {});
    st2('Снимок снят, знаков: ' + out.length);
  }

  function doLoad() {
    if (!ready()) { st2('Ядро ещё не готово'); return; }
    dialog('Загрузить снимок', 'Вставьте строку состояния из снимка.', '', 'Загрузить', function (v) {
      if (v === null) return;
      v = v.trim();
      if (!v) { st2('Пустая строка — ничего не загружено'); return; }
      var full = expand(v);
      if (full.length !== 999) {
        st2('Строка повреждена: развернулось ' + full.length + ' знаков вместо 999');
        return;
      }
      var oldPrompt = W.prompt;
      W.prompt = function () { return v; };
      try { W.Ввести_состояние(); } catch (e) { st2('Загрузка не удалась: ' + e.message); }
      W.prompt = oldPrompt;
      st2('Снимок загружен');
      setTimeout(doRead, 400);
    });
  }

  function doPause() {
    if (!ready()) { st2('Ядро ещё не готово'); return; }
    try { W.Приостановить(); } catch (e) { st2('Пауза не сработала: ' + e.message); return; }
    var pb = D.getElementById('Пауза');
    var v = pb ? String(pb.value || '') : '';
    $('kpPause').textContent = (v === 'Пуск') ? 'Продолжить' : 'Пауза';
    st2(v === 'Пуск' ? 'Выполнение на паузе' : 'Выполнение идёт');
  }

  function build() {
    if (built) return true;
    var tab = document.getElementById('tab-core');
    if (!tab) return false;
    var lcd = tab.querySelector('.lcd');
    if (!lcd) return false;

    var card = tab.querySelector('.card');
    if (card) card.style.display = 'none';
    var pw = document.getElementById('progWrap');
    if (pw) pw.style.display = 'none';
    var olds = ['btnRead', 'btnWrite', 'btnToLib'];
    for (var i = 0; i < olds.length; i++) {
      var b = $(olds[i]);
      if (b && b.parentNode && /btnrow/.test(b.parentNode.className)) b.parentNode.style.display = 'none';
    }

    var wrap = document.createElement('div');
    wrap.id = 'kpWrap';
    wrap.innerHTML = TPL;
    lcd.parentNode.insertBefore(wrap, lcd.nextSibling);

    $('kpRA').innerHTML = rowsHtml('reg', ['0', '1', '2', '3', '4', '5', '6'], 0);
    $('kpRB').innerHTML = rowsHtml('reg', ['7', '8', '9', 'A', 'B', 'C', 'D', 'E'], 7);
    $('kpRets').innerHTML = rowsHtml('ret', ['В4', 'В3', 'В2', 'В1', 'В0']);
    $('kpStack').innerHTML = rowsHtml('stk', ['T', 'Z', 'Y', 'X', 'X1']);

    $('kpRead').addEventListener('click', doRead);
    $('kpWrite').addEventListener('click', doWrite);
    $('kpToLib').addEventListener('click', doToLib);
    $('kpSnap').addEventListener('click', doSnap);
    $('kpLoad').addEventListener('click', doLoad);
    $('kpPause').addEventListener('click', doPause);

    var flags = ['kpPlain', 'kpHl', 'kpNum'];
    for (var f = 0; f < flags.length; f++) {
      $(flags[f]).addEventListener('change', function () {
        pushFlags();
        if (document.getElementById('kpCode').textContent.trim()) doRead();
        else st2('Галочки переданы в ядро');
      });
    }

    built = true;
    return true;
  }

  function tick() {
    if (!built) { if (!build()) return; }
    if (!ready()) { st2('Ядро загружается…'); return; }
    if (!flagsInited) pullFlags();
    renderRegs();
    var pb = D.getElementById('Пауза');
    if (pb) {
      var want = (String(pb.value || '') === 'Пуск') ? 'Продолжить' : 'Пауза';
      var btn = $('kpPause');
      if (btn && btn.textContent !== want) btn.textContent = want;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { build(); });
  } else {
    build();
  }
  setInterval(tick, 300);
})();
