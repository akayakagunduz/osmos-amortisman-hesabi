// Osmos yatırımı, şebeke suyu gelene kadar kendini çıkarır mı?
// Zaman birimi aydır. n: karar ayından şebekenin geldiği aya kadar geçen ay sayısı.
(function () {
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const LIMIT = 600; // 50 yılda çıkmayan yatırım "hiçbir zaman" sayılır

  // t: yıl * 12 + ay (Ocak = 0)
  const label = t => `${MONTHS[t % 12]} ${Math.floor(t / 12)}`;

  // Yılın okunuşuna uyan ek: 2027'de, 2026'da, 2033'te. from ise 2027'den, 2033'ten
  const UNITS = [null, 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'];
  const TENS = [null, 'da', 'de', 'da', 'ta', 'de', 'ta', 'te', 'de', 'da'];
  const suffix = (year, from) => "'" + (UNITS[year % 10] || TENS[Math.floor(year / 10) % 10] || 'de') + (from ? 'n' : '');

  // Su fiyatları karar ayından itibaren her 12 ayda bir zamlanır
  const priceFactor = (i, c) => Math.pow(1 + c.growth, Math.floor(i / 12));

  // i. ayda osmosun taşıma suya göre kazandırdığı para. Kurulum bitene kadar sıfırdır.
  const monthlySaving = (i, c) => i < c.setup ? 0 : Math.max(0, c.hauled - c.osmos) * priceFactor(i, c);

  // Şebeke n. ayda gelir ve sistem o gün ikinci elde satılırsa bir dairenin durumu
  function outcome(c, n, resale = c.resale) {
    let saving = 0;
    for (let i = 0; i < n; i++) saving += monthlySaving(i, c);
    const sale = c.cost * resale, net = saving + sale - c.cost;
    return { months: Math.max(0, n - c.setup), saving, sale, net };
  }

  // Zararın bittiği ilk ay. Şebeke bundan önce gelirse yatırım kendini çıkarmaz.
  function breakEven(c, resale = c.resale) {
    let saving = 0;
    for (let n = 0; n <= LIMIT; n++) {
      if (saving + c.cost * resale - c.cost >= -1e-6) return n;
      saving += monthlySaving(n, c);
    }
    return null;
  }

  // Osmos şebekeden ucuzsa şebeke gelince de çalışır. Satılmadan yatırımın çıktığı ay.
  function payoffIfKept(c, n) {
    let saving = 0;
    for (let i = 0; i <= LIMIT; i++) {
      if (saving - c.cost >= -1e-6) return i;
      saving += i < n ? monthlySaving(i, c) : i < c.setup ? 0 : Math.max(0, c.mains - c.osmos) * priceFactor(i, c);
    }
    return null;
  }

  globalThis.Model = { MONTHS, label, suffix, monthlySaving, outcome, breakEven, payoffIfKept };
})();
