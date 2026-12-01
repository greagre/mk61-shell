/* emulator.js — полная машина МК-61, перенос с Java (greagre/pmk-android,
 * пакет com.cax.pmk.emulator: Emulator.java, MCU.java, Memory.java).
 *
 * Что здесь есть, в отличие от прошлых стендов:
 *   три кристалла (ИК1302 диспетчер, ИК1303 математика, ИК1306 доп. функции)
 *   два регистра сдвига (IR2_1, IR2_2) по 252 ячейки
 *   цепь из шести звеньев в tick() — данные идут по кругу
 *   запись программы в правильные ячейки с разбиением кода на полубайты
 *   клавиатура через keypad(keycode)
 *   чтение индикатора из R[] диспетчера
 *
 * Чего здесь НЕТ и быть не может: таблиц ПЗУ. Их передают снаружи:
 *
 *   var em = new Emulator({
 *     "ИК1302": { микрокоманды: [...68], команды: [...256], синхропрограммы: [...1152] },
 *     "ИК1303": { ... }, "ИК1306": { ... }
 *   });
 *
 * Микрокоманды и команды — 32-битные числа (как в UCommands.java и
 * MCommands.java). Урезанные до 16 бит таблицы не годятся: MCU читает
 * поля до 27-го бита, и на коротких числах машина считает мусор.
 */
(function (global) {
  "use strict";

  var MEM_SIZE = 252;      // ячеек в регистре сдвига
  var ARRAY_SIZE = 42;     // регистров R/M/ST в кристалле
  var IND_COMMA_SIZE = 14; // флагов запятой в диспетчере

  /* Порядок выборки битов микрокоманды внутри цикла 0..41.
     Перенесено дословно из MCU.java. */
  var J = [
    0, 1, 2, 3, 4, 5,
    3, 4, 5, 3, 4, 5,
    3, 4, 5, 3, 4, 5,
    3, 4, 5, 3, 4, 5,
    6, 7, 8, 0, 1, 2,
    3, 4, 5, 6, 7, 8,
    0, 1, 2, 3, 4, 5
  ];

  /* ======================= Memory (регистр сдвига) ======================= */
  function Memory() {
    this.in = 0;
    this.out = 0;
    this.microtick = 0;
    this.M = new Array(MEM_SIZE);
    for (var i = 0; i < MEM_SIZE; i++) this.M[i] = 0;
  }

  Memory.prototype.tick = function () {
    if (this.microtick === MEM_SIZE) this.microtick = 0;
    this.out = this.M[this.microtick];
    this.M[(this.microtick + MEM_SIZE) % MEM_SIZE] = this.in;
    this.microtick++;
  };

  Memory.prototype.clear = function () {
    for (var i = 0; i < MEM_SIZE; i++) this.M[i] = 0;
    this.in = 0;
    this.out = 0;
    this.microtick = 0;
  };

  /* ============================== MCU (кристалл) ========================= */
  function MCU() {
    this.R = new Array(ARRAY_SIZE);
    this.M = new Array(ARRAY_SIZE);
    this.ST = new Array(ARRAY_SIZE);
    for (var i = 0; i < ARRAY_SIZE; i++) {
      this.R[i] = 0;
      this.M[i] = 0;
      this.ST[i] = 0;
    }
    this.ind_comma = new Array(IND_COMMA_SIZE);
    for (var c = 0; c < IND_COMMA_SIZE; c++) this.ind_comma[c] = false;

    this.S = 0; this.S1 = 0;
    this.L = 0; this.T = 0; this.P = 0;
    this.microtick = 0; this.mcmd = 0;
    this.keyb_x = 0; this.keyb_y = 0; this.comma = 0;
    this.in = 0; this.out = 0;
    this.AMK = 0; this.ASP = 0; this.AK = 0; this.MOD = 0;
    this.redraw_indic = false;

    this.ucmd_rom = null;
    this.cmd_rom = null;
    this.synchro_rom = null;
    this.ik130x = 0;
  }

  /* Дословный перенос MCU.tick() из Java. */
  MCU.prototype.tick = function () {
    var tick_0123 = this.microtick & 3;
    var chetv_1248 = 1 << tick_0123;
    var signal_I = this.microtick >>> 2;
    var signal_D = (this.microtick / 12) | 0;
    var keyb_processed = false;

    if (this.microtick === 0) {
      this.AK = this.R[36] + 16 * this.R[39];
      if ((this.cmd_rom[this.AK] & 0xfc0000) === 0) this.T = 0;
    }

    if (chetv_1248 === 1) {
      var k = (this.microtick / 36) | 0;
      if (k < 3) this.ASP = 0xff & this.cmd_rom[this.AK];
      else if (k === 3) this.ASP = 0xff & (this.cmd_rom[this.AK] >>> 8);
      else if (k === 4) {
        this.ASP = 0xff & (this.cmd_rom[this.AK] >>> 16);
        if (this.ASP > 0x1f) {
          if (this.microtick === 144) {
            this.R[37] = this.ASP & 0xf;
            this.R[40] = this.ASP >>> 4;
          }
          this.ASP = 0x5f;
        }
      }
      this.MOD = 0xff & (this.cmd_rom[this.AK] >>> 24);
      this.AMK = this.synchro_rom[this.ASP * 9 + J[this.microtick >>> 2]];
      this.AMK = this.AMK & 0x3f;
      if (this.AMK > 59) {
        this.AMK = (this.AMK - 60) * 2;
        if (this.L === 0) this.AMK++;
        this.AMK += 60;
      }
      this.mcmd = this.ucmd_rom[this.AMK];
    }

    var alpha = 0, beta = 0, gamma = 0;

    switch ((this.mcmd >>> 24) & 3) {
      case 2:
      case 3:
        if (((this.microtick / 12) | 0) !== this.keyb_x - 1)
          if (this.keyb_y > 0) {
            if (chetv_1248 === 1) this.S1 |= this.keyb_y;
            keyb_processed = true;
          }
        break;
    }

    if ((this.mcmd & 1) > 0) alpha |= this.R[signal_I];
    if ((this.mcmd & 2) > 0) alpha |= this.M[signal_I];
    if ((this.mcmd & 4) > 0) alpha |= this.ST[signal_I];
    if ((this.mcmd & 8) > 0) alpha |= ~this.R[signal_I] & 0xf;
    if ((this.mcmd & 16) > 0) if (this.L === 0) alpha |= 0xa;
    if ((this.mcmd & 32) > 0) alpha |= this.S;
    if ((this.mcmd & 64) > 0) alpha |= 4;
    if (((this.mcmd >>> 7) & 16) > 0) beta |= 1;
    if (((this.mcmd >>> 7) & 8) > 0) beta |= 6;
    if (((this.mcmd >>> 7) & 4) > 0) beta |= this.S1;
    if (((this.mcmd >>> 7) & 2) > 0) beta |= ~this.S & 0xf;
    if (((this.mcmd >>> 7) & 1) > 0) beta |= this.S;

    if ((this.cmd_rom[this.AK] & 0xfc0000) > 0) {
      if (this.keyb_y === 0) this.T = 0;
    } else {
      this.redraw_indic = true;
      if (((this.microtick / 12) | 0) === this.keyb_x - 1)
        if (this.keyb_y > 0) {
          this.S1 = this.keyb_y;
          this.T = 1;
          keyb_processed = true;
        }
      if (tick_0123 === 0)
        if (signal_D >= 0 && signal_D < 12)
          if (this.L > 0) this.comma = signal_D;
      this.ind_comma[signal_D] = this.L > 0;
    }

    if (((this.mcmd >>> 12) & 4) > 0) gamma = ~this.T & 1;
    if (((this.mcmd >>> 12) & 2) > 0) gamma |= ~this.L & 1;
    if (((this.mcmd >>> 12) & 1) > 0) gamma |= this.L & 1;

    var sum = alpha + beta + gamma;
    var sigma = sum & 0xf;
    this.P = sum >>> 4;

    if (this.MOD === 0 || (this.microtick >>> 2) >= 36) {
      switch ((this.mcmd >>> 15) & 7) {
        case 1: this.R[signal_I] = this.R[(signal_I + 3) % ARRAY_SIZE]; break;
        case 2: this.R[signal_I] = sigma; break;
        case 3: this.R[signal_I] = this.S; break;
        case 4: this.R[signal_I] = this.R[signal_I] | this.S | sigma; break;
        case 5: this.R[signal_I] = this.S | sigma; break;
        case 6: this.R[signal_I] = this.R[signal_I] | this.S; break;
        case 7: this.R[signal_I] = this.R[signal_I] | sigma; break;
      }
      if (((this.mcmd >>> 18) & 1) > 0) this.R[(signal_I + 41) % ARRAY_SIZE] = sigma;
      if (((this.mcmd >>> 19) & 1) > 0) this.R[(signal_I + 40) % ARRAY_SIZE] = sigma;
    }
    if (((this.mcmd >>> 21) & 1) > 0) this.L = 1 & this.P;
    if (((this.mcmd >>> 20) & 1) > 0) this.M[signal_I] = this.S;

    switch ((this.mcmd >>> 22) & 3) {
      case 1: this.S = this.S1; break;
      case 2: this.S = sigma; break;
      case 3: this.S = this.S1 | sigma; break;
    }

    switch ((this.mcmd >>> 24) & 3) {
      case 1: this.S1 = sigma; break;
      case 3: this.S1 = this.S1 | sigma; break;
    }

    var x, y, z;
    switch ((this.mcmd >>> 26) & 3) {
      case 1:
        this.ST[(signal_I + 2) % ARRAY_SIZE] = this.ST[(signal_I + 1) % ARRAY_SIZE];
        this.ST[(signal_I + 1) % ARRAY_SIZE] = this.ST[signal_I];
        this.ST[signal_I] = sigma;
        break;
      case 2:
        x = this.ST[signal_I];
        this.ST[signal_I] = this.ST[(signal_I + 1) % ARRAY_SIZE];
        this.ST[(signal_I + 1) % ARRAY_SIZE] = this.ST[(signal_I + 2) % ARRAY_SIZE];
        this.ST[(signal_I + 2) % ARRAY_SIZE] = x;
        break;
      case 3:
        x = this.ST[signal_I];
        y = this.ST[(signal_I + 1) % ARRAY_SIZE];
        z = this.ST[(signal_I + 2) % ARRAY_SIZE];
        this.ST[(signal_I + 0) % ARRAY_SIZE] = sigma | y;
        this.ST[(signal_I + 1) % ARRAY_SIZE] = x | z;
        this.ST[(signal_I + 2) % ARRAY_SIZE] = y | x;
        break;
    }

    this.out = 0xf & this.M[signal_I];
    this.M[signal_I] = this.in;
    this.microtick += 4;
    if (this.microtick > 167) this.microtick = 0;

    if (keyb_processed && this.ik130x !== 3) this.keyb_x = this.keyb_y = 0;
  };

  /* ============================= Emulator (машина) ======================= */

  var S = { // символы индикатора, как show_symbols в Java
    '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
    '-': 10, 'L': 11, 'C': 12, 'D': 13, 'E': 14, ' ': 15
  };
  var SYMBOLS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '-', 'L', 'C', 'D', 'E', ' '];

  /* Адресация памяти программ: перенесено из Emulator.java */
  var memAddrsSwaps = [
    [1, 2, 3, 4, 5, 14, 13, 12, 6, 7, 8, 9, 10, 11, 0],
    [10, 11, 6, 7, 2, 3, 4, 5, 0, 1, 14, 13, 12, 8, 9],
    [14, 13, 12, 10, 11, 6, 7, 8, 9, 4, 5, 0, 1, 2, 3]
  ];
  var memAddrsPages = [
    [1, 41], [1, 83], [1, 125], [1, 167], [1, 209], [1, 251], [2, 41], [2, 83], [2, 125],
    [2, 167], [2, 209], [2, 251], [3, 41], [4, 41], [5, 41]
  ];
  var stackAddrsSwaps61 = [14, 13, 12, 8, 9];
  var stackAddrs = [
    [1, 34], [1, 76], [1, 118], [1, 160], [1, 202], [1, 244],
    [2, 34], [2, 76], [2, 118], [2, 160], [2, 202], [2, 244],
    [3, 34], [4, 34], [5, 34]
  ];
  var memAddrsSwaps61 = [10, 11, 6, 7, 2, 3, 4, 5, 0, 1, 14, 13, 12, 8, 9];

  function Emulator(rom) {
    this.IK1302 = new MCU();
    this.IK1303 = new MCU();
    this.IK1306 = new MCU();
    this.IR2_1 = new Memory();
    this.IR2_2 = new Memory();

    this.IK1302.ik130x = 2;
    this.IK1303.ik130x = 3;
    this.IK1306.ik130x = 6;

    this.angle_mode = 10;   // 10 = радианы, 11 = грады, 12 = градусы
    this.syncCounter = 0;
    this.mk_model = 0;      // 0 = МК-61, 1 = МК-54

    this.indicator = new Array(12);
    this.indicator_old = new Array(12);
    this.ind_comma = new Array(12);
    this.ind_comma_old = new Array(12);
    for (var i = 0; i < 12; i++) {
      this.indicator[i] = 15;
      this.indicator_old[i] = 15;
      this.ind_comma[i] = false;
      this.ind_comma_old[i] = false;
    }

    /* Очередь на импорт программы: как mImportCmds/mImportCmdCount в Java.
       Применяется в конце цикла, когда страница памяти уже определена. */
    this.pendingImport = null;
    /* Очередь на экспорт программы. */
    this.wantExport = false;
    this.exportedCmds = null;

    this.romInfo = { "ИК1302": null, "ИК1303": null, "ИК1306": null };
    if (rom) this.setRom(rom);
  }

  /* Приём таблиц. Ровно то, что делает initTransient в Java. */
  Emulator.prototype.setRom = function (rom) {
    var self = this;
    var карты = { "ИК1302": this.IK1302, "ИК1303": this.IK1303, "ИК1306": this.IK1306 };
    Object.keys(карты).forEach(function (имя) {
      var мс = rom && rom[имя];
      var чип = карты[имя];
      if (!мс) { self.romInfo[имя] = "нет таблиц"; return; }
      чип.ucmd_rom = мс.микрокоманды;
      чип.cmd_rom = мс.команды;
      чип.synchro_rom = мс.синхропрограммы;
      self.romInfo[имя] = "микро " + (мс.микрокоманды ? мс.микрокоманды.length : 0) +
        ", команд " + (мс.команды ? мс.команды.length : 0) +
        ", синхро " + (мс.синхропрограммы ? мс.синхропрограммы.length : 0);
    });
    return this;
  };

  Emulator.prototype.gotAllChips = function () {
    var ч = [this.IK1302, this.IK1303, this.IK1306];
    for (var i = 0; i < ч.length; i++) {
      if (!ч[i].ucmd_rom || !ч[i].cmd_rom || !ч[i].synchro_rom) return false;
    }
    return true;
  };

  /* Цепь из шести звеньев — дословно из Emulator.java. */
  Emulator.prototype.tick = function () {
    this.IK1302.in = this.IR2_2.out; this.IK1302.tick();
    this.IK1303.in = this.IK1302.out; this.IK1303.tick();

    if (this.mk_model === 1) {          // МК-54: без ИК1306
      this.IR2_1.in = this.IK1303.out; this.IR2_1.tick();
    } else {                            // МК-61: через ИК1306
      this.IK1306.in = this.IK1303.out; this.IK1306.tick();
      this.IR2_1.in = this.IK1306.out; this.IR2_1.tick();
    }

    this.IR2_2.in = this.IR2_1.out; this.IR2_2.tick();
    this.IK1302.M[((this.IK1302.microtick >>> 2) + 41) % 42] = this.IR2_2.out;
  };

  Emulator.prototype.tick42 = function () {
    for (var j = 0; j < 42; j++) this.tick();

    if (this.IR2_1.microtick === 84) {
      this.syncCounter = (this.syncCounter + 1) % (this.mk_model === 1 ? 7 : 5);
      if (this.IK1302.redraw_indic && this.syncCounter === (this.mk_model === 1 ? 6 : 4)) {
        this.regsDump();
        this.importIfNeeded();
        this.exportIfNeeded();
        return true;
      }
    }
    return false;
  };

  /* Обновление индикатора — как в Emulator.step(). */
  Emulator.prototype.refreshIndicator = function () {
    var i;
    if (this.IK1302.redraw_indic) {
      for (i = 0; i <= 8; i++) this.indicator[i] = this.IK1302.R[(8 - i) * 3];
      for (i = 0; i <= 2; i++) this.indicator[i + 9] = this.IK1302.R[(11 - i) * 3];
      for (i = 0; i <= 8; i++) this.ind_comma[i] = this.IK1302.ind_comma[9 - i];
      for (i = 0; i <= 2; i++) this.ind_comma[i + 9] = this.IK1302.ind_comma[12 - i];
      this.IK1302.redraw_indic = false;
    } else {
      for (i = 0; i < 12; i++) {
        this.indicator[i] = 15;
        this.ind_comma[i] = false;
      }
    }
    for (i = 0; i < 12; i++) {
      this.indicator_old[i] = this.indicator[i];
      this.ind_comma_old[i] = this.ind_comma[i];
    }
  };

  Emulator.prototype.indicatorString = function () {
    var s = "";
    for (var i = 0; i < 12; i++) {
      s += SYMBOLS[this.indicator[i] & 15];
      if (this.ind_comma[i]) s += ".";
    }
    return s;
  };

  /* Один проход step(): до 560 циклов по 42 такта. */
  Emulator.prototype.step = function () {
    this.IK1303.keyb_y = 1;
    this.IK1303.keyb_x = this.angle_mode;

    var i, idx, renew;
    for (var ix = 0; ix < 560; ix++) {
      this.tick42();

      if (this.IK1302.redraw_indic) {
        for (i = 0; i <= 8; i++) this.indicator[i] = this.IK1302.R[(8 - i) * 3];
        for (i = 0; i <= 2; i++) this.indicator[i + 9] = this.IK1302.R[(11 - i) * 3];
        for (i = 0; i <= 8; i++) this.ind_comma[i] = this.IK1302.ind_comma[9 - i];
        for (i = 0; i <= 2; i++) this.ind_comma[i + 9] = this.IK1302.ind_comma[12 - i];
        this.IK1302.redraw_indic = false;
      } else {
        for (i = 0; i < 12; i++) {
          this.indicator[i] = 15;
          this.ind_comma[i] = false;
        }
      }

      renew = false;
      for (idx = 0; idx < 12; idx++) {
        if (this.indicator_old[idx] !== this.indicator[idx]) renew = true;
        this.indicator_old[idx] = this.indicator[idx];
        if (this.ind_comma_old[idx] !== this.ind_comma[idx]) renew = true;
        this.ind_comma_old[idx] = this.ind_comma[idx];
      }
    }
    return this.indicatorString();
  };

  /* Нажатие клавиши. keycode — двузначный код вида "столбец,строка":
     30..39 верхний ряд, 10..19 средний, 20..29 нижний. */
  Emulator.prototype.keypad = function (keycode) {
    this.IK1302.keyb_x = (keycode % 10) + 2;
    keycode = (keycode / 10) | 0;
    this.IK1302.keyb_y = keycode === 2 ? 8 : (keycode === 3 ? 9 : 1);
  };

  /* ---- Программа: адресация и запись/чтение ---- */

  Emulator.prototype.cmdAddress = function (address, page) {
    var addr1 = (address / 7) | 0;
    var addr2 = address % 7;
    if (addr2 === 0) {
      return memAddrsPages[memAddrsSwaps[page][addr1]];
    }
    return [
      memAddrsPages[memAddrsSwaps[page][addr1]][0],
      memAddrsPages[memAddrsSwaps[page][addr1]][1] - 42 + addr2 * 6
    ];
  };

  Emulator.prototype.saveCmd = function (address, cmdCode) {
    var hi = (cmdCode / 16) | 0;
    var lo = cmdCode % 16;
    var addr = this.cmdAddress(address, (this.IR2_1.microtick / 84) | 0);
    var M;
    switch (addr[0]) {
      case 1: M = this.IR2_1.M; break;
      case 2: M = this.IR2_2.M; break;
      case 3: M = this.IK1302.M; break;
      case 4: M = this.IK1303.M; break;
      case 5: M = this.IK1306.M; break;
      default: return false;
    }
    M[addr[1]] = hi;
    M[addr[1] - 3] = lo;
    return true;
  };

  Emulator.prototype.readCmdAt = function (address, page) {
    var addr = this.cmdAddress(address, page);
    var M;
    switch (addr[0]) {
      case 1: M = this.IR2_1.M; break;
      case 2: M = this.IR2_2.M; break;
      case 3: M = this.IK1302.M; break;
      case 4: M = this.IK1303.M; break;
      case 5: M = this.IK1306.M; break;
      default: return 0;
    }
    return M[addr[1]] * 16 + M[addr[1] - 3];
  };

  /* Очередь импорта: применится в tick42, когда страница уже известна. */
  Emulator.prototype.loadProgram = function (codes) {
    this.pendingImport = codes.slice();
    return this.pendingImport.length;
  };

  Emulator.prototype.importIfNeeded = function () {
    if (this.pendingImport && this.pendingImport.length > 0) {
      var c = this.pendingImport;
      this.pendingImport = null;
      for (var a = 0; a < c.length; a++) this.saveCmd(a, c[a]);
    }
  };

  Emulator.prototype.requestExport = function () {
    this.wantExport = true;
    this.exportedCmds = null;
  };

  Emulator.prototype.exportIfNeeded = function () {
    if (!this.wantExport) return;
    var page = (this.IR2_1.microtick / 84) | 0;
    var out = [];
    for (var a = 0; a < 105; a++) out.push(this.readCmdAt(a, page));
    this.exportedCmds = out;
    this.wantExport = false;
  };

  /* Значения регистров X, Y, X1.. для отчёта: как regsDump в Java.
     Берём только те адреса, что нужны для глазами-проверки. */
  Emulator.prototype.readValue = function (chipNum, address) {
    var memory;
    switch (chipNum) {
      case 1: memory = this.IR2_1.M; break;
      case 2: memory = this.IR2_2.M; break;
      case 3: memory = this.IK1302.M; break;
      case 4: memory = this.IK1303.M; break;
      default: memory = this.IK1306.M; break;
    }
    var exp = memory[address - 3] * 10 + memory[address - 6];
    if (memory[address] === 9) exp = -(100 - exp);
    var idx = 0;
    while (memory[address - 33 + idx * 3] === 0) {
      if (exp === 7 - idx || idx === 7) break;
      idx++;
    }
    var digits = [];
    while (idx < 8) { digits.push(memory[address - 33 + idx * 3]); idx++; }
    digits.reverse();

    var mantissa = (memory[address - 9] === 9 ? "-" : " ");
    var comma = false;
    for (var i = 0; i < digits.length; i++) {
      mantissa += SYMBOLS[digits[i] & 15];
      if ((i === 0 && (exp < 0 || exp > 7)) || i === exp) {
        mantissa += ".";
        comma = true;
      }
    }
    if (!comma) mantissa += ".";
    if (exp < 0 || exp > 7) {
      var size = (exp < 0 ? 10 : 11) - mantissa.length;
      for (var k = 0; k < size; k++) mantissa += " ";
      mantissa += exp;
    }
    return mantissa;
  };

  Emulator.prototype.regsDump = function () {
    var out = {};
    var i;
    for (i = 0; i < 5; i++) {
      var cn = stackAddrs[stackAddrsSwaps61[i]][0];
      var ad = stackAddrs[stackAddrsSwaps61[i]][1];
      out["R" + i] = this.readValue(cn, ad);
    }
    for (var j = 0; j < 15; j++, i++) {
      var cn2 = memAddrsPages[memAddrsSwaps61[j]][0];
      var ad2 = memAddrsPages[memAddrsSwaps61[j]][1] - 8;
      out["П" + j] = this.readValue(cn2, ad2);
    }
    return out;
  };

  /* Полный сброс — для повторного прогона той же программы. */
  Emulator.prototype.reset = function () {
    this.IK1302 = new MCU();
    this.IK1303 = new MCU();
    this.IK1306 = new MCU();
    this.IR2_1 = new Memory();
    this.IR2_2 = new Memory();
    this.IK1302.ik130x = 2;
    this.IK1303.ik130x = 3;
    this.IK1306.ik130x = 6;
    this.syncCounter = 0;
    this.pendingImport = null;
    this.wantExport = false;
    this.exportedCmds = null;
    for (var i = 0; i < 12; i++) {
      this.indicator[i] = 15;
      this.indicator_old[i] = 15;
      this.ind_comma[i] = false;
      this.ind_comma_old[i] = false;
    }
    if (this._rom) this.setRom(this._rom);
  };

  /* Сохраняем переданные таблицы, чтобы reset() мог их вернуть. */
  var originalSetRom = Emulator.prototype.setRom;
  Emulator.prototype.setRom = function (rom) {
    this._rom = rom;
    return originalSetRom.call(this, rom);
  };

  global.MK61 = {
    Emulator: Emulator,
    MCU: MCU,
    Memory: Memory,
    SYMBOLS: SYMBOLS,
    проверкаТаблиц: function (rom) {
      var проблемы = [];
      ["ИК1302", "ИК1303", "ИК1306"].forEach(function (имя) {
        var мс = rom && rom[имя];
        if (!мс) { проблемы.push(имя + ": нет таблиц"); return; }
        if (!Array.isArray(мс.микрокоманды) || мс.микрокоманды.length < 60)
          проблемы.push(имя + ": микрокоманд мало или нет");
        if (!Array.isArray(мс.команды) || мс.команды.length !== 256)
          проблемы.push(имя + ": команд не 256");
        if (!Array.isArray(мс.синхропрограммы) || мс.синхропрограммы.length < 864)
          проблемы.push(имя + ": синхро-ПЗУ короче 864");
        var макс = 0;
        (мс.микрокоманды || []).forEach(function (v) { if (v > макс) макс = v; });
        if (макс <= 0xffff && (мс.микрокоманды || []).length)
          проблемы.push(имя + ": микрокоманды урезаны до 16 бит (макс 0x" + макс.toString(16) + ")");
      });
      return проблемы;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
