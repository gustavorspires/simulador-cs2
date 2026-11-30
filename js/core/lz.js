// Compressão LZ (mesmo algoritmo do lz-string, saída em UTF-16) para caber a temporada no localStorage.
const CSLZ = (() => {
  function compress(input, bits, charOf) {
    if (input == null) return "";
    const dict = new Map(), toCreate = new Set();
    let w = "", enlargeIn = 2, dictSize = 3, numBits = 2;
    const data = []; let val = 0, pos = 0;
    const put = (v, n) => { for (let i = 0; i < n; i++) { val = (val << 1) | (v & 1); if (pos === bits - 1) { pos = 0; data.push(charOf(val)); val = 0; } else pos++; v >>= 1; } };
    const putRaw0 = n => { for (let i = 0; i < n; i++) { val = val << 1; if (pos === bits - 1) { pos = 0; data.push(charOf(val)); val = 0; } else pos++; } };
    const emit = () => {
      if (toCreate.has(w)) {
        const code = w.charCodeAt(0);
        if (code < 256) { putRaw0(numBits); put(code, 8); }
        else { put(1, numBits); put(code, 16); }
        if (--enlargeIn === 0) { enlargeIn = 2 ** numBits; numBits++; }
        toCreate.delete(w);
      } else put(dict.get(w), numBits);
      if (--enlargeIn === 0) { enlargeIn = 2 ** numBits; numBits++; }
    };
    for (let i = 0; i < input.length; i++) {
      const c = input.charAt(i);
      if (!dict.has(c)) { dict.set(c, dictSize++); toCreate.add(c); }
      const wc = w + c;
      if (dict.has(wc)) { w = wc; continue; }
      emit();
      dict.set(wc, dictSize++);
      w = c;
    }
    if (w !== "") emit();
    put(2, numBits);
    for (;;) { val = val << 1; if (pos === bits - 1) { data.push(charOf(val)); break; } pos++; }
    return data.join("");
  }
  function decompress(length, reset, next) {
    const dict = [0, 1, 2], result = [];
    let enlargeIn = 4, dictSize = 4, numBits = 3, w, c, entry;
    const d = { val: next(0), pos: reset, idx: 1 };
    const read = n => { let bits = 0, power = 1; const max = 2 ** n; while (power !== max) { const b = d.val & d.pos; d.pos >>= 1; if (d.pos === 0) { d.pos = reset; d.val = next(d.idx++); } bits |= (b > 0 ? 1 : 0) * power; power <<= 1; } return bits; };
    switch (read(2)) { case 0: c = String.fromCharCode(read(8)); break; case 1: c = String.fromCharCode(read(16)); break; default: return ""; }
    dict[3] = c; w = c; result.push(c);
    for (;;) {
      if (d.idx > length) return "";
      let k = read(numBits);
      if (k === 0) { dict[dictSize++] = String.fromCharCode(read(8)); k = dictSize - 1; enlargeIn--; }
      else if (k === 1) { dict[dictSize++] = String.fromCharCode(read(16)); k = dictSize - 1; enlargeIn--; }
      else if (k === 2) return result.join("");
      if (enlargeIn === 0) { enlargeIn = 2 ** numBits; numBits++; }
      if (dict[k] !== undefined) entry = dict[k];
      else if (k === dictSize) entry = w + w.charAt(0);
      else return null;
      result.push(entry);
      dict[dictSize++] = w + entry.charAt(0);
      enlargeIn--;
      w = entry;
      if (enlargeIn === 0) { enlargeIn = 2 ** numBits; numBits++; }
    }
  }
  const pack = s => compress(s, 15, a => String.fromCharCode(a + 32)) + " ";
  const unpack = s => s == null ? "" : s === "" ? null : decompress(s.length, 16384, i => s.charCodeAt(i) - 32);
  return { pack, unpack };
})();
if (typeof module !== "undefined") module.exports = CSLZ;
