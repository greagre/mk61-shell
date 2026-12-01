/* rom-loader.js — берёт ПЗУ микросхем из настоящего emulator.html.
 *
 * Почему не таблицей в исходнике: синхро-ПЗУ ИК1302 — это 1161 hex-число.
 * Одна опечатка в разряде, и калькулятор считает неверно молча. Поэтому
 * блок ПЗУ не перепечатывается, а вырезается из оригинала как текст —
 * тем же способом, что tools/extract-rom.py в репозитории greagre/emulator,
 * только сразу в браузере, без сторонних инструментов.
 *
 * Использование:
 *   await ЗАГРУЗИТЬ_ПЗУ();                      // читает emulator.html, кэширует
 *   var rom = ПЗУ_ДЛЯ_MCU();                    // { ucmd_rom, cmd_rom, synchro_rom }
 *   MCU.loadRom(rom.ucmd_rom, rom.cmd_rom, rom.synchro_rom);
 *
 * Проверки намеренно строгие: если блок ПЗУ не нашёлся, скобки не сошлись
 * или синхро-ПЗУ короче нужного — файл падает с понятным текстом, а не
 * отдаёт ядру обрезанную таблицу.
 */
(function (global) {
  "use strict";

  var ПУТЬ = "emulator.html";
  var КЛЮЧ_КЭША = "mk61-shell/rom/v1";

  /* АСП доходит до 0x5F (95), на строку 9 значений: 96 * 9 = 864.
     В Java-источнике (Synchro.java, ik1302_srom) строк 129, то есть 1161 —
     запас есть, но меньше 864 ядро адресовать не сможет. */
  var МИНИМУМ_СИНХРО = 96 * 9;
  var МИКРОСХЕМЫ = ["ИК1302", "ИК1303", "ИК1306"];
  var ТАБЛИЦЫ = ["команды", "синхропрограммы", "микрокоманды"];

  /* Вырезает блок от "{" до парной "}" с учётом строк и экранирования. */
  function вырезать_объект(текст, индекс_скобки) {
    var глубина = 0, кавычка = null, экран = false;
    for (var сч = индекс_скобки; сч < текст.length; сч++) {
      var с = текст[сч];
      if (экран) { экран = false; continue; }
      if (с === "\\") { экран = true; continue; }
      if (кавычка) { if (с === кавычка) кавычка = null; continue; }
      if (с === '"' || с === "'" || с === "`") { кавычка = с; continue; }
      if (с === "{") глубина++;
      else if (с === "}") {
        глубина--;
        if (глубина === 0) return текст.slice(индекс_скобки, сч + 1);
      }
    }
    return null;
  }

  function проверить(ПЗУ) {
    МИКРОСХЕМЫ.forEach(function (имя) {
      if (!ПЗУ[имя]) throw new Error("В ПЗУ нет микросхемы " + имя);
      ТАБЛИЦЫ.forEach(function (таблица) {
        var значение = ПЗУ[имя][таблица];
        if (!Array.isArray(значение) || значение.length === 0)
          throw new Error("В ПЗУ." + имя + " нет таблицы " + таблица);
      });
    });

    var синхро = ПЗУ.ИК1302.синхропрограммы;
    if (синхро.length < МИНИМУМ_СИНХРО)
      throw new Error(
        "Синхро-ПЗУ ИК1302 короче нужного: " + синхро.length +
        " значений вместо минимум " + МИНИМУМ_СИНХРО
      );
  }

  /* Разбирает HTML и возвращает объект ПЗУ. */
  function разобрать(html) {
    if (typeof html !== "string" || html.length === 0)
      throw new Error("Пустой исходник: читать нечего");

    var позиция = html.indexOf("const ПЗУ");
    if (позиция < 0)
      throw new Error("В исходнике нет 'const ПЗУ' — это не тот emulator.html");

    var скобка = html.indexOf("{", позиция);
    if (скобка < 0)
      throw new Error("После 'const ПЗУ' нет открывающей скобки");

    var тело = вырезать_объект(html, скобка);
    if (!тело)
      throw new Error("Скобки блока ПЗУ не сошлись — исходник обрезан");

    var ПЗУ;
    try {
      ПЗУ = new Function("return (" + тело + ");")();
    } catch (ошибка) {
      throw new Error("Блок ПЗУ не разобрался как объект: " + ошибка.message);
    }

    проверить(ПЗУ);
    return ПЗУ;
  }

  /* Сколько чего вырезано — для консоли и для тестовой страницы. */
  function сводка(ПЗУ) {
    var источник = ПЗУ || global.MK61ROM;
    if (!источник) throw new Error("ПЗУ ещё не загружено");
    return МИКРОСХЕМЫ.map(function (имя) {
      var мс = источник[имя];
      return {
        микросхема: имя,
        команды: мс.команды.length,
        микрокоманды: мс.микрокоманды.length,
        значений_синхро: мс.синхропрограммы.length,
        строк_синхро: Math.floor(мс.синхропрограммы.length / 9)
      };
    });
  }

  /* Читает emulator.html (или кэш) и складывает ПЗУ в window.MK61ROM. */
  async function загрузить(путь) {
    if (global.MK61ROM) return global.MK61ROM;

    var кэш = null;
    try { кэш = global.localStorage.getItem(КЛЮЧ_КЭША); } catch (е) { кэш = null; }
    if (кэш) {
      try {
        global.MK61ROM = JSON.parse(кэш);
        проверить(global.MK61ROM);
        return global.MK61ROM;
      } catch (е) {
        global.MK61ROM = null; // кэш битый — читаем файл заново
      }
    }

    var адрес = путь || ПУТЬ;
    var ответ;
    try {
      ответ = await fetch(адрес);
    } catch (ошибка) {
      throw new Error(
        "Не удалось прочитать " + адрес + ": " + ошибка.message +
        " (при открытии через file:// fetch запрещён — нужен http-сервер или GitHub Pages)"
      );
    }
    if (!ответ.ok)
      throw new Error("Не удалось прочитать " + адрес + ": HTTP " + ответ.status);

    global.MK61ROM = разобрать(await ответ.text());
    try {
      global.localStorage.setItem(КЛЮЧ_КЭША, JSON.stringify(global.MK61ROM));
    } catch (е) {
      /* места нет — не беда, прочитаем файл в следующий раз */
    }
    return global.MK61ROM;
  }

  /* Мост к нашему MCU.loadRom(): имена как в mcu.js. */
  function ПЗУ_ДЛЯ_MCU(модель) {
    if (!global.MK61ROM) throw new Error("Сначала дождись ЗАГРУЗИТЬ_ПЗУ()");
    var мс = global.MK61ROM[модель || "ИК1302"];
    if (!мс) throw new Error("Нет микросхемы " + (модель || "ИК1302"));
    return {
      ucmd_rom: мс.микрокоманды,
      cmd_rom: мс.команды,
      synchro_rom: мс.синхропрограммы
    };
  }

  global.ЗАГРУЗИТЬ_ПЗУ = загрузить;
  global.ПЗУ_ДЛЯ_MCU = ПЗУ_ДЛЯ_MCU;
  global.ПЗУ_РАЗОБРАТЬ = разобрать;
  global.ПЗУ_СВОДКА = сводка;
})(typeof window !== "undefined" ? window : globalThis);
