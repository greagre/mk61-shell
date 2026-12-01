// mcu.js — перенос MCU.java (greagre/pmk-android, пакет com.cax.pmk.emulator) 1:1
// Ничего не пересчитывал, имена сохранены как в Java (R, M, ST, S, S1, L, T, P, AMK, ASP, AK, MOD).
'use strict';

var ARRAY_SIZE = 42;
var IND_COMMA_SIZE = 14;

// Таблица J — 42 элемента (7 строк по 6), индекс microtick >>> 2
var J = [
	0, 1, 2, 3, 4, 5,
	3, 4, 5, 3, 4, 5,
	3, 4, 5, 3, 4, 5,
	3, 4, 5, 3, 4, 5,
	6, 7, 8, 0, 1, 2,
	3, 4, 5, 6, 7, 8,
	0, 1, 2, 3, 4, 5
];

function MCU() {
	this.R = new Array(ARRAY_SIZE).fill(0);
	this.M = new Array(ARRAY_SIZE).fill(0);
	this.ST = new Array(ARRAY_SIZE).fill(0);
	this.ind_comma = new Array(IND_COMMA_SIZE).fill(false);

	this.S = 0; this.S1 = 0;
	this.L = 0; this.T = 0; this.P = 0;
	this.microtick = 0; this.mcmd = 0;
	this.keyb_x = 0; this.keyb_y = 0; this.comma = 0;
	this.in = 0; this.out = 0;
	this.AMK = 0; this.ASP = 0; this.AK = 0; this.MOD = 0;
	this.redraw_indic = false;

	// в Java поля transient — то есть ПЗУ подключается снаружи
	this.ucmd_rom = null;
	this.cmd_rom = null;
	this.synchro_rom = null;
	this.ik130x = 0;
}

// Аналог transient-полей: ПЗУ микрокоманд подключается отдельно (microcommands.js)
MCU.prototype.loadRom = function (ucmd_rom, cmd_rom, synchro_rom, ik130x) {
	this.ucmd_rom = ucmd_rom;
	this.cmd_rom = cmd_rom;
	this.synchro_rom = synchro_rom;
	this.ik130x = ik130x | 0;
};

MCU.prototype.romReady = function () {
	return !!(this.ucmd_rom && this.cmd_rom && this.synchro_rom);
};

// Один такт. Перенос тела MCU.tick() без изменений логики.
MCU.prototype.tick = function () {
	if (!this.romReady()) {
		throw new Error('mcu: ПЗУ микрокоманд не подключено (нужен microcommands.js)');
	}

	var R = this.R, M = this.M, ST = this.ST;
	var microtick = this.microtick;

	var tick_0123 = microtick & 3;
	var chetv_1248 = 1 << tick_0123;
	var signal_I = microtick >>> 2;
	var signal_D = (microtick / 12) | 0;
	var keyb_processed = false;

	if (microtick === 0) {
		this.AK = R[36] + 16 * R[39];
		if ((this.cmd_rom[this.AK] & 0xfc0000) === 0) this.T = 0;
	}

	if (chetv_1248 === 1) {
		var k = (microtick / 36) | 0;
		if (k < 3) this.ASP = 0xff & this.cmd_rom[this.AK];
		else if (k === 3) this.ASP = 0xff & (this.cmd_rom[this.AK] >>> 8);
		else if (k === 4) {
			this.ASP = 0xff & (this.cmd_rom[this.AK] >>> 16);
			if (this.ASP > 0x1f) {
				if (microtick === 144) {
					R[37] = this.ASP & 0xf;
					R[40] = this.ASP >>> 4;
				}
				this.ASP = 0x5f;
			}
		}
		this.MOD = 0xff & (this.cmd_rom[this.AK] >>> 24);
		this.AMK = this.synchro_rom[this.ASP * 9 + J[microtick >>> 2]];
		this.AMK = this.AMK & 0x3f;
		if (this.AMK > 59) {
			this.AMK = (this.AMK - 60) * 2;
			if (this.L === 0) this.AMK++;
			this.AMK += 60;
		}
		this.mcmd = this.ucmd_rom[this.AMK];
	}

	var mcmd = this.mcmd;
	var alpha = 0, beta = 0, gamma = 0;

	switch ((mcmd >>> 24) & 3) {
		case 2:
		case 3:
			if (((microtick / 12) | 0) !== this.keyb_x - 1)
				if (this.keyb_y > 0) {
					if (chetv_1248 === 1) this.S1 |= this.keyb_y;
					keyb_processed = true;
				}
			break;
	}

	if ((mcmd & 1) > 0) alpha |= R[signal_I];
	if ((mcmd & 2) > 0) alpha |= M[signal_I];
	if ((mcmd & 4) > 0) alpha |= ST[signal_I];
	if ((mcmd & 8) > 0) alpha |= ~R[signal_I] & 0xf;
	if ((mcmd & 16) > 0) if (this.L === 0) alpha |= 0xa;
	if ((mcmd & 32) > 0) alpha |= this.S;
	if ((mcmd & 64) > 0) alpha |= 4;
	if (((mcmd >>> 7) & 16) > 0) beta |= 1;
	if (((mcmd >>> 7) & 8) > 0) beta |= 6;
	if (((mcmd >>> 7) & 4) > 0) beta |= this.S1;
	if (((mcmd >>> 7) & 2) > 0) beta |= ~this.S & 0xf;
	if (((mcmd >>> 7) & 1) > 0) beta |= this.S;
	if ((this.cmd_rom[this.AK] & 0xfc0000) > 0) {
		if (this.keyb_y === 0) this.T = 0;
	}
	else {
		this.redraw_indic = true;
		if (((microtick / 12) | 0) === this.keyb_x - 1)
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
	if (((mcmd >>> 12) & 4) > 0) gamma = ~this.T & 1;
	if (((mcmd >>> 12) & 2) > 0) gamma |= ~this.L & 1;
	if (((mcmd >>> 12) & 1) > 0) gamma |= this.L & 1;

	var sum = alpha + beta + gamma;
	var sigma = sum & 0xf;
	this.P = sum >>> 4;

	if (this.MOD === 0 || (microtick >>> 2) >= 36) {
		switch ((mcmd >>> 15) & 7) {
			case 1: R[signal_I] = R[(signal_I + 3) % ARRAY_SIZE]; break;
			case 2: R[signal_I] = sigma; break;
			case 3: R[signal_I] = this.S; break;
			case 4: R[signal_I] = R[signal_I] | this.S | sigma; break;
			case 5: R[signal_I] = this.S | sigma; break;
			case 6: R[signal_I] = R[signal_I] | this.S; break;
			case 7: R[signal_I] = R[signal_I] | sigma; break;
		}
		if (((mcmd >>> 18) & 1) > 0) R[(signal_I + 41) % ARRAY_SIZE] = sigma;
		if (((mcmd >>> 19) & 1) > 0) R[(signal_I + 40) % ARRAY_SIZE] = sigma;
	}
	if (((mcmd >>> 21) & 1) > 0) this.L = 1 & this.P;
	if (((mcmd >>> 20) & 1) > 0) M[signal_I] = this.S;

	switch ((mcmd >>> 22) & 3) {
		case 1: this.S = this.S1; break;
		case 2: this.S = sigma; break;
		case 3: this.S = this.S1 | sigma; break;
	}

	switch ((mcmd >>> 24) & 3) {
		case 1: this.S1 = sigma; break;
		// case 2: S1 = S1; break;  — в Java закомментировано, оставлено как есть
		case 3: this.S1 = this.S1 | sigma; break;
	}

	var x, y, z;
	switch ((mcmd >>> 26) & 3) {
		case 1:
			ST[(signal_I + 2) % ARRAY_SIZE] = ST[(signal_I + 1) % ARRAY_SIZE];
			ST[(signal_I + 1) % ARRAY_SIZE] = ST[signal_I];
			ST[signal_I] = sigma;
			break;
		case 2:
			x = ST[signal_I];
			ST[signal_I] = ST[(signal_I + 1) % ARRAY_SIZE];
			ST[(signal_I + 1) % ARRAY_SIZE] = ST[(signal_I + 2) % ARRAY_SIZE];
			ST[(signal_I + 2) % ARRAY_SIZE] = x;
			break;
		case 3:
			x = ST[signal_I];
			y = ST[(signal_I + 1) % ARRAY_SIZE];
			z = ST[(signal_I + 2) % ARRAY_SIZE];
			ST[(signal_I + 0) % ARRAY_SIZE] = sigma | y;
			ST[(signal_I + 1) % ARRAY_SIZE] = x | z;
			ST[(signal_I + 2) % ARRAY_SIZE] = y | x;
			break;
	}

	this.out = 0xf & M[signal_I];
	M[signal_I] = this.in;
	microtick += 4;
	if (microtick > 167) microtick = 0;
	this.microtick = microtick;

	if (keyb_processed && this.ik130x !== 3) this.keyb_x = this.keyb_y = 0;
};

// Сброс в состояние конструктора
MCU.prototype.reset = function () {
	var i;
	for (i = 0; i < ARRAY_SIZE; i++) { this.R[i] = 0; this.M[i] = 0; this.ST[i] = 0; }
	for (i = 0; i < IND_COMMA_SIZE; i++) this.ind_comma[i] = false;
	this.S = 0; this.S1 = 0; this.L = 0; this.T = 0; this.P = 0;
	this.microtick = 0; this.mcmd = 0;
	this.keyb_x = 0; this.keyb_y = 0; this.comma = 0;
	this.in = 0; this.out = 0;
	this.AMK = 0; this.ASP = 0; this.AK = 0; this.MOD = 0;
	this.redraw_indic = false;
};

// Аналог writeExternal: всё состояние одним объектом (для сохранения/загрузки)
MCU.prototype.toObject = function () {
	return {
		R: this.R.slice(), M: this.M.slice(), ST: this.ST.slice(),
		ind_comma: this.ind_comma.slice(), redraw_indic: this.redraw_indic,
		S: this.S, S1: this.S1, L: this.L, T: this.T, P: this.P,
		microtick: this.microtick, mcmd: this.mcmd,
		keyb_x: this.keyb_x, keyb_y: this.keyb_y, comma: this.comma,
		in: this.in, out: this.out,
		AMK: this.AMK, ASP: this.ASP, AK: this.AK, MOD: this.MOD
	};
};

// Аналог readExternal
MCU.prototype.fromObject = function (o) {
	var i;
	for (i = 0; i < ARRAY_SIZE; i++) { this.R[i] = o.R[i]; this.M[i] = o.M[i]; this.ST[i] = o.ST[i]; }
	for (i = 0; i < IND_COMMA_SIZE; i++) this.ind_comma[i] = o.ind_comma[i];
	this.redraw_indic = o.redraw_indic;
	this.S = o.S; this.S1 = o.S1; this.L = o.L; this.T = o.T; this.P = o.P;
	this.microtick = o.microtick; this.mcmd = o.mcmd;
	this.keyb_x = o.keyb_x; this.keyb_y = o.keyb_y; this.comma = o.comma;
	this.in = o.in; this.out = o.out;
	this.AMK = o.AMK; this.ASP = o.ASP; this.AK = o.AK; this.MOD = o.MOD;
};

if (typeof window !== 'undefined') { window.MCU = MCU; }
