/* rom-java.js — таблицы ПЗУ МК-61 прямо из Java-исходников greagre/pmk-android.
 *
 * v2 (исправление 404): ветка репозитория называется master, а не main.
 * Пробуем несколько источников по очереди, чтобы одна недоступная ветка
 * или один заблокированный CDN не валили всю страницу.
 *
 *  1) jsDelivr  https://cdn.jsdelivr.net/gh/OWNER/REPO@BRANCH/PATH
 *  2) raw       https://raw.githubusercontent.com/OWNER/REPO/master/PATH
 *  3) raw       .../main/PATH  (на случай, если ветку переименуют)
 *
 * Разбор: вырезаем тело массива по имени, убираем //комментарии,
 * затем собираем числа. Комментарии убирать обязательно: в MCommands.java
 * у ik1306_mrom подписи вида "// 00." — без чистки они попадут в массив
 * как лишние значения.
 */
(function (global) {
  "use strict";

  var REPO = "greagre/pmk-android";
  var BASE = "pmk/app/src/main/java/com/cax/pmk/emulator/";

  /* имя файла -> [имена массивов] */
  var FILES = [
    { file: "UCommands.java", arrays: ["ik1302_urom", "ik1303_urom", "ik1306_urom"] },
    { file: "MCommands.java", arrays: ["ik1302_mrom", "ik1303_mrom", "ik1306_mrom"] },
    { file: "Synchro.java",   arrays: ["ik1302_srom", "ik1303_srom", "ik1306_srom"] }
  ];

  var CHIPS = [
    { key: "ИК1302", u: "ik1302_urom", m: "ik1302_mrom", s: "ik1302_srom", uLen: 68, mLen: 256, sLen: 1152 },
    { key: "ИК1303", u: "ik1303_urom", m: "ik1303_mrom", s: "ik1303_srom", uLen: 68, mLen: 256, sLen: 1152 },
    { key: "ИК1306", u: "ik1306_urom", m: "ik1306_mrom", s: "ik1306_srom", uLen: 68, mLen: 256, sLen: 1152 }
  ];

  function candidates(file) {
    return [
      "https://cdn.jsdelivr.net/gh/" + REPO + "@master/" + BASE + file,
      "https://raw.githubusercontent.com/" + REPO + "/master/" + BASE + file,
      "https://raw.githubusercontent.com/" + REPO + "/main/" + BASE + file
    ];
  }

  async function fetchText(file) {
    var tried = [];
    var list = candidates(file);
    for (var i = 0; i < list.length; i++) {
      var url = list[i];
      try {
        var r = await fetch(url, { cache: "no-store" });
        if (r.ok) {
          var t = await r.text();
          if (t && t.length > 50) return { text: t, url: url };
          tried.push(url.split("/")[2] + ": пусто");
        } else {
          tried.push(url.split("/")[2] + ": HTTP " + r.status);
        }
      } catch (e) {
        tried.push(url.split("/")[2] + ": " + (e && e.message ? e.message : "ошибка сети"));
      }
    }
    throw new Error(file + " — " + tried.join("; "));
  }

  /* Вырезать массив по имени и вернуть числа. */
  function cutArray(text, name) {
    var at = text.indexOf(name);
    if (at < 0) return null;
    var open = text.indexOf("{", at);
    if (open < 0) return null;
    var close = text.indexOf("}", open);
    if (close < 0) return null;

    var body = text.slice(open + 1, close);
    /* убрать строчные комментарии: иначе "// 00." станет числом 0 */
    body = body.replace(/\/\/[^\n]*/g, "");

    var out = [];
    var re = /0[xX][0-9a-fA-F]+|\d+/g;
    var m;
    while ((m = re.exec(body)) !== null) {
      var s = m[0];
      var v = (s.charAt(0) === "0" && (s.charAt(1) === "x" || s.charAt(1) === "X"))
        ? parseInt(s.slice(2), 16)
        : parseInt(s, 10);
      if (!isNaN(v)) out.push(v >>> 0);
    }
    return out;
  }

  /* Главная точка входа, её ждёт страница. */
  async function ПЗУ_ИЗ_JAVA_ЗАГРУЗИТЬ() {
    var rom = {};
    var sources = [];

    for (var f = 0; f < FILES.length; f++) {
      var item = FILES[f];
      var got = await fetchText(item.file);
      sources.push(item.file + " ← " + got.url.split("/")[2]);
      for (var a = 0; a < item.arrays.length; a++) {
        var arr = cutArray(got.text, item.arrays[a]);
        if (arr && arr.length) rom[item.arrays[a]] = arr;
      }
    }

    var result = { _sources: sources };
    for (var c = 0; c < CHIPS.length; c++) {
      var ch = CHIPS[c];
      result[ch.key] = {
        микрокоманды: rom[ch.u] || [],
        команды: rom[ch.m] || [],
        синхропрограммы: rom[ch.s] || [],
        _ждали: { микрокоманды: ch.uLen, команды: mLenSafe(ch), синхропрограммы: ch.sLen }
      };
    }
    return result;

    function mLenSafe(x) { return x.mLen; }
  }

  function ПЗУ_ИЗ_JAVA_СВОДКА(rom) {
    var out = [];
    out.push("загрузчик v2 (jsDelivr → raw master → raw main)");
    if (rom._sources) out.push(rom._sources.join(", "));
    CHIPS.forEach(function (ch) {
      var r = rom[ch.key] || {};
      out.push(ch.key + " :: микрокоманды " + (r.микрокоманды ? r.микрокоманды.length : 0) +
        ", команды " + (r.команды ? r.команды.length : 0) +
        ", синхропрограммы " + (r.синхропрограммы ? r.синхропрограммы.length : 0) +
        " (ждали " + ch.uLen + "/" + ch.mLen + "/" + ch.sLen + ")");
    });
    return out;
  }

  function ПЗУ_ИЗ_JAVA_РАЗРЯДНОСТЬ(rom) {
    var out = [];
    CHIPS.forEach(function (ch) {
      var r = rom[ch.key] || {};
      var uMax = maxOf(r.микрокоманды), mMax = maxOf(r.команды), sMax = maxOf(r.синхропрограммы);
      var где = ch.key + " :: макс. микрокоманда " + hex(uMax) + ", команда " + hex(mMax) + ", синхро " + hex(sMax);
      if (uMax <= 0xffff && (r.микрокоманды || []).length) {
        out.push("ВНИМАНИЕ, " + где + " — микрокоманды урезаны до 16 бит, так нельзя");
      } else {
        out.push(где);
      }
    });
    return out;

    function maxOf(a) {
      if (!a || !a.length) return 0;
      var m = 0;
      for (var i = 0; i < a.length; i++) if (a[i] > m) m = a[i];
      return m;
    }
  }

  function hex(n) {
    if (!n) return "0x0";
    return "0x" + (n >>> 0).toString(16).toUpperCase();
  }

  global.ПЗУ_ИЗ_JAVA_ЗАГРУЗИТЬ = ПЗУ_ИЗ_JAVA_ЗАГРУЗИТЬ;
  global.ПЗУ_ИЗ_JAVA_СВОДКА = ПЗУ_ИЗ_JAVA_СВОДКА;
  global.ПЗУ_ИЗ_JAVA_РАЗРЯДНОСТЬ = ПЗУ_ИЗ_JAVA_РАЗРЯДНОСТЬ;

})(typeof window !== "undefined" ? window : this);
