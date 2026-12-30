// node test.js
const assert = require('assert'); require('./model.js');
const { label, suffix, outcome, breakEven, payoffIfKept } = globalThis.Model;
const START = 2026 * 12 + 11; // Aralık 2026
const base = { cost: 70000, hauled: 2000, osmos: 500, mains: 500, growth: 0.3, setup: 2, resale: 0.5 };
const date = n => label(START + n);

// Şebeke 12 ay sonra gelirse: 10 ay çalışır, 15.000 TL kazandırır
const r = outcome(base, 12);
assert.deepStrictEqual(r, { months: 10, saving: 15000, sale: 35000, net: -20000 });
assert.strictEqual(outcome(base, 12, 0).net, -55000);
assert.strictEqual(outcome(base, 1).saving, 0); // kurulum bitmeden tasarruf yok
assert.strictEqual(outcome(base, 14).saving, 15000 + 2 * 1950); // 13. aydan sonra zamlı fiyat

// Zamsız: 70.000 / 1.500 = 46,7 ay, kurulumla 49 ay
const flat = { ...base, growth: 0 };
assert.strictEqual(breakEven(flat, 0), 49); assert.strictEqual(date(49), 'Ocak 2031');
assert.strictEqual(breakEven(flat), 26); // 35.000 / 1.500 = 23,3 ay, kurulumla 26 ay

// Yıllık %30 zamla
assert.strictEqual(date(breakEven(base)), 'Kasım 2028');
assert.strictEqual(date(breakEven(base, 0)), 'Ocak 2030');
for (const c of [base, flat]) for (const s of [0, 0.5]) {
  const n = breakEven(c, s);
  assert(outcome(c, n, s).net >= 0 && outcome(c, n - 1, s).net < 0); // tam sınır ayı
}

// Sınır durumları
assert.strictEqual(breakEven({ ...base, osmos: 2000 }), null); // tasarruf yoksa hiç çıkmaz
assert.strictEqual(breakEven({ ...base, resale: 1 }), 0);
assert.strictEqual(outcome({ ...base, osmos: 3000 }, 24).saving, 0);
assert.strictEqual(payoffIfKept(flat, 49), 49);
const cheap = { ...flat, osmos: 500, mains: 1000 }; // şebekeden ucuz osmos çalışmaya devam eder
assert.strictEqual(payoffIfKept(cheap, 12), 12 + (70000 - 15000) / 500);
assert.strictEqual(payoffIfKept({ ...base, osmos: 2000, mains: 2000 }, 12), null);

// Ekler
for (const [y, a, b] of [[2026, "'da", "'dan"], [2027, "'de", "'den"], [2029, "'da", "'dan"], [2030, "'da", "'dan"], [2033, "'te", "'ten"], [2040, "'ta", "'tan"], [2100, "'de", "'den"]]) {
  assert.strictEqual(suffix(y), a); assert.strictEqual(suffix(y, true), b);
}
console.log('tamam');
