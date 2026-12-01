// memory.js
// Перенос Memory.java из greagre/pmk-android
// (pmk/app/src/main/java/com/cax/pmk/emulator/Memory.java)
//
// Логика 1:1 с исходником. Ничего не пересчитывал и не "улучшал":
// память МК-61 — это регистр сдвига на 252 ячейки, и tick() в ней —
// не чтение по адресу, а шаг сдвига. Это важно: обращения к памяти
// идут не как M[addr], а последовательными тактами.

var MEM_SIZE = 252;

function Memory() {
	this.M = new Array(MEM_SIZE);
	for (var i = 0; i < MEM_SIZE; i++) this.M[i] = 0;

	this.in = 0;        // что подаётся на вход сдвига
	this.out = 0;       // что снято с выхода в текущем такте
	this.microtick = 0; // положение сдвига
}

// Один такт: снять текущую ячейку на выход, записать вход в неё же,
// сдвинуть указатель. Ровно как в Java.
Memory.prototype.tick = function () {
	if (this.microtick === MEM_SIZE) this.microtick = 0;
	this.out = this.M[this.microtick];
	this.M[(this.microtick + MEM_SIZE) % MEM_SIZE] = this.in;
	this.microtick++;
};

// Сброс — в Java это конструктор. Отдельный метод нужен для перезапуска.
Memory.prototype.clear = function () {
	for (var i = 0; i < MEM_SIZE; i++) this.M[i] = 0;
	this.in = 0;
	this.out = 0;
	this.microtick = 0;
};

// Прямой доступ к ячейке по адресу. В самой Java такого метода нет:
// там работают только через tick(). Эти две функции нужны нашей оболочке,
// чтобы показать содержимое памяти на панели, — они ничего не сдвигают
// и на работу микрокода не влияют.
Memory.prototype.readAddr = function (addr) {
	if (addr < 0 || addr >= MEM_SIZE) return 0;
	return this.M[addr];
};

Memory.prototype.writeAddr = function (addr, value) {
	if (addr < 0 || addr >= MEM_SIZE) return;
	this.M[addr] = value;
};

// Копия всей памяти — для листинга и карты программы.
Memory.prototype.dump = function () {
	return this.M.slice(0);
};

// Сохранение/загрузка состояния — аналог readExternal/writeExternal.
Memory.prototype.toJSON = function () {
	return { in: this.in, out: this.out, microtick: this.microtick, M: this.M.slice(0) };
};

Memory.prototype.fromJSON = function (o) {
	if (!o || !o.M) return false;
	this.in = o.in || 0;
	this.out = o.out || 0;
	this.microtick = o.microtick || 0;
	for (var i = 0; i < MEM_SIZE; i++) this.M[i] = o.M[i] || 0;
	return true;
};

// Если файл подключён к странице — даём глобальный экземпляр.
if (typeof window !== 'undefined') {
	window.MEM_SIZE = MEM_SIZE;
	window.Memory = Memory;
	window.memory = new Memory();
}
