(function () {
  const { MONTHS, label, suffix, outcome, breakEven, payoffIfKept } = Model;
  const $ = id => document.getElementById(id);
  const MAX = 120; // şebeke tarihi karar ayından en çok bu kadar ay sonraya seçilebilir
  const NS = 'http://www.w3.org/2000/svg';
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmt = n => Math.round(Math.abs(n)).toLocaleString('tr-TR');
  const tl = n => fmt(n) + ' TL';
  const signed = n => (Math.round(n) < 0 ? '−' : Math.round(n) > 0 ? '+' : '') + tl(n);
  const word = n => n < 0 ? 'zarar' : 'kâr';
  const yearOf = t => Math.floor(t / 12);
  const el = (tag, attrs, parent, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  };

  // Alanlar: [kimlik, adres çubuğundaki adı, varsayılan değer]
  const MONEY = [['cost', 'maliyet', 70000], ['hauled', 'tasima', 2000], ['osmos', 'osmos', 500], ['upkeep', 'bakim', 100], ['mains', 'sebeke', 500]];
  const SLIDERS = [['growth', 'zam', 30], ['setup', 'kurulum', 2], ['resale', 'ikinciel', 10]];
  const NEVER = 'hic';
  const num = id => Math.min(1e9, parseInt($(id).value.replace(/\D/g, ''), 10) || 0);
  const toYm = t => `${yearOf(t)}-${String(t % 12 + 1).padStart(2, '0')}`;
  const parseYm = s => {
    const m = /^(20\d\d)-(\d\d?)$/.exec(s || '');
    return m && m[2] >= 1 && m[2] <= 12 ? m[1] * 12 + (m[2] - 1) : null;
  };

  // Başlangıç değerleri: varsa adresteki senaryo, yoksa varsayılanlar
  const saved = new URLSearchParams(location.hash.slice(1));
  const savedInt = (key, def) => { const v = parseInt(saved.get(key), 10); return v >= 0 ? v : def; };
  for (const [id, key, def] of MONEY) $(id).value = fmt(savedInt(key, def));
  for (const [id, key, def] of SLIDERS) $(id).value = savedInt(key, def);

  const today = new Date(), thisMonth = today.getFullYear() * 12 + today.getMonth();
  const DEC27 = 2027 * 12 + 11; // belediyenin söz verdiği yılın son ayı
  let start = parseYm(saved.get('karar')) ?? 2027 * 12; // varsayılan karar ayı Ocak 2027
  let arrival = parseYm(saved.get('gelis')) ?? (start < DEC27 ? DEC27 : start + 12);
  $('never').checked = saved.get('gelis') === NEVER;

  for (const id of ['startM', 'arriveM']) MONTHS.forEach((m, i) => $(id).add(new Option(m, i)));
  for (let y = yearOf(Math.min(start, thisMonth)); y <= yearOf(Math.max(start, thisMonth)) + 4; y++) $('startY').add(new Option(y, y));
  $('startM').value = start % 12; $('startY').value = yearOf(start);

  // Şebeke tarihi karar ayına göre sınırlanır; kaydırıcı ile ay ve yıl kutuları aynı tarihi gösterir
  function placeArrival() {
    arrival = clamp(arrival, start, start + MAX);
    $('arrive').value = arrival - start;
    $('arriveY').replaceChildren();
    for (let y = yearOf(start); y <= yearOf(start + MAX); y++) $('arriveY').add(new Option(y, y));
    $('arriveM').value = arrival % 12; $('arriveY').value = yearOf(arrival);
  }

  function save() {
    const q = new URLSearchParams();
    for (const [id, key] of MONEY) q.set(key, num(id));
    for (const [id, key] of SLIDERS) q.set(key, $(id).value);
    q.set('karar', toYm(start)); q.set('gelis', $('never').checked ? NEVER : toYm(arrival));
    history.replaceState(null, '', '#' + q);
  }

  // n: seçili şebeke ayı, span: grafiğin gösterdiği ay sayısı
  let cfg, n, never, series, even, mark, span = 60, hover = null, drag = null, geo = { l: 0, w: 1 };

  function render() {
    // Modelde osmosun aylık gideri su gideri ile bakım masrafının toplamıdır
    cfg = { cost: num('cost'), hauled: num('hauled'), osmos: num('osmos') + num('upkeep'), mains: num('mains'), growth: $('growth').value / 100, setup: +$('setup').value, resale: $('resale').value / 100 };
    n = arrival - start; never = $('never').checked;
    // Şebeke gelmezse sistem satılmaz; grafik ve tablo o zaman satışsız durumu gösterir
    series = Array.from({ length: MAX + 1 }, (_, i) => outcome(cfg, i, never ? 0 : cfg.resale));
    even = breakEven(cfg);
    const evenBare = breakEven(cfg, 0), sale = cfg.cost * cfg.resale;
    mark = never ? evenBare : even; // grafikte işaretlenen başa baş ayı
    // Grafik 5 yılla başlar, seçili ay ya da başa baş noktası dışarıda kalacaksa uzar. Sürüklerken ölçek değişmez.
    if (!drag) span = Math.min(MAX, Math.ceil(Math.max(60, never ? 0 : n + 6, mark !== null && mark <= MAX ? mark + 12 : 0) / 12) * 12);
    $('chartTitle').textContent = never ? 'Şebeke gelmezse zamanla daire başına durum' : 'Şebekenin geliş tarihine göre daire başına sonuç';
    $('thMonth').textContent = never ? 'Ay' : 'Şebekenin geldiği ay';
    $('chart').setAttribute('aria-label', (never ? 'Şebeke suyu hiç gelmezse aylara göre daire başına kâr ya da zarar.' : 'Şebeke suyunun geldiği aya göre daire başına kâr ya da zarar.') + ' Değerler aşağıdaki tabloda.');

    $('when').classList.toggle('off', never);
    $('oArrive').value = never ? 'Hiç gelmez' : label(arrival);
    $('aMin').textContent = label(start); $('aMax').textContent = label(start + MAX);
    $('oGrowth').value = '%' + $('growth').value;
    $('oSetup').value = cfg.setup ? cfg.setup + ' ay' : 'Hemen';
    $('oResale').value = `%${$('resale').value} · ${tl(sale)}`;
    $('dMonthly').textContent = tl(Math.max(0, cfg.hauled - cfg.osmos));
    $('dCost').textContent = signed(-cfg.cost);

    if (never) renderNever(evenBare); else renderArrival(evenBare);

    $('rows').replaceChildren(...series.slice(0, span + 1).map((s, i) => {
      const tr = document.createElement('tr');
      if (!never && i === n) tr.className = 'on';
      for (const v of [label(start + i), s.months + ' ay', tl(s.saving), signed(s.net)]) tr.appendChild(document.createElement('td')).textContent = v;
      return tr;
    }));
    draw();
  }

  // Şebeke seçili ayda gelir, sistem o gün ikinci elde satılır
  function renderArrival(evenBare) {
    const r = series[n], net = Math.round(r.net), bare = Math.round(outcome(cfg, n, 0).net);
    const when = `<b>${label(arrival)}${suffix(yearOf(arrival))}</b>`;
    $('verdict').innerHTML = net < 0 ? `Şebeke suyu ${when} gelirse daire başına zarar <b class="loss">${tl(net)}</b>.`
      : net > 0 ? `Şebeke suyu ${when} gelirse osmos kendini amorti eder, daire başına kâr <b class="gain">${tl(net)}</b>.`
      : `Şebeke suyu ${when} gelirse osmos tam başa baş çıkar.`;

    const sub = [cfg.hauled <= cfg.osmos ? 'Osmoslu su bakımıyla birlikte taşıma sudan ucuz olmadığı için tasarruf yok.'
      : !r.months ? 'Kurulum bitmeden şebeke gelmiş olur, osmos hiç çalışmaz.'
      : `Osmos <b>${r.months} ay</b> çalışır ve <b>${tl(r.saving)}</b> tasarruf ettirir.`];
    if (r.sale > 0) sub.push(`Bu hesap sistemin ikinci elde <b>${tl(r.sale)}</b> karşılığında satıldığını varsayar. Satılamazsa ${bare ? `daire başına ${word(bare)} <b>${tl(bare)}</b>` : 'osmos başa baş çıkar'}.`);
    $('sub').innerHTML = sub.join(' ');

    $('even').hidden = false;
    $('even').innerHTML = even === null ? 'Bu değerlerle osmos kendini hiçbir zaman amorti etmez.'
      : even === 0 ? 'Bu değerlerle şebeke ne zaman gelirse gelsin zarar yok.'
      : `Osmosun kendini amorti etmesi için şebekenin <b>${label(start + even)}${suffix(yearOf(start + even), true)}</b> önce gelmemesi gerekir.`
        + (!cfg.resale || evenBare === even ? '' : evenBare === null ? ' İkinci el satış olmazsa hiçbir zaman amorti etmez.' : ` İkinci el satış olmazsa bu tarih <b>${label(start + evenBare)}</b>.`);

    const kept = cfg.osmos < cfg.mains ? payoffIfKept(cfg, n) : null;
    $('note').hidden = kept === null || kept <= n;
    if (!$('note').hidden) $('note').innerHTML = `Osmos bakımıyla birlikte şebeke suyundan ucuz olduğu için sistem satılmayıp çalıştırılabilir. O zaman <b>${label(start + kept)}</b> itibarıyla kendini amorti eder.`;

    $('dMonths').textContent = r.months + ' ay';
    $('tSaving').textContent = 'Bu sürede su tasarrufu'; $('dSaving').textContent = signed(r.saving);
    $('dSale').textContent = signed(r.sale);
    $('tNet').textContent = 'Daire başına sonuç'; $('dNet').textContent = net ? `${tl(net)} ${word(net)}` : 'Başa baş';
  }

  // Şebeke hiç gelmez: sistem satılmaz, süresiz çalışır. Döküm 10 yıllık durumu gösterir.
  function renderNever(evenBare) {
    const r = outcome(cfg, MAX, 0), net = Math.round(r.net), end = start + evenBare;
    $('verdict').innerHTML = evenBare === null ? 'Şebeke suyu <b>hiç gelmese bile</b> osmos kendini amorti etmez.'
      : `Şebeke suyu <b>hiç gelmezse</b> osmos <b class="gain">${label(end)}${suffix(yearOf(end))}</b> kendini amorti eder.`;
    $('sub').innerHTML = (evenBare === null ? (cfg.hauled <= cfg.osmos ? 'Osmoslu su bakımıyla birlikte taşıma sudan ucuz olmadığı için tasarruf yok.' : 'Tasarruf 50 yılda bile maliyeti karşılamıyor.')
      : `Yatırımın çıkması <b>${evenBare} ay</b> sürer, sonrası kârdır.`)
      + ` 10 yıl sonunda daire başına ${word(net)} <b>${tl(net)}</b>.` + (cfg.resale ? ' Sistem satılmadığı için ikinci el değeri hesapta yok.' : '');
    $('even').hidden = $('note').hidden = true;

    $('dMonths').textContent = 'Süresiz';
    $('tSaving').textContent = '10 yılda su tasarrufu'; $('dSaving').textContent = signed(r.saving);
    $('dSale').textContent = 'Satılmaz';
    $('tNet').textContent = '10 yıl sonunda daire başına sonuç'; $('dNet').textContent = net ? `${tl(net)} ${word(net)}` : 'Başa baş';
  }

  // Eksen için yuvarlak adım ve kısa para yazımı
  const niceStep = raw => { const p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  const short = v => {
    const a = Math.abs(v), s = v < 0 ? '−' : '', f = x => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
    return a >= 1e6 ? `${s}${f(a / 1e6)} mn` : a >= 1e3 ? `${s}${f(a / 1e3)} bin` : s + f(a);
  };

  function draw() {
    const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !series) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.textContent = '';
    const pad = { t: 14, r: 18, b: 26, l: 62 }, w = W - pad.l - pad.r, h = H - pad.t - pad.b;
    geo = { l: pad.l, w };
    const vals = series.slice(0, span + 1).map(s => s.net), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    const step = niceStep((hi - lo || 1) / 5), y0 = Math.floor(lo / step) * step, y1 = Math.max(Math.ceil(hi / step) * step, y0 + step);
    const X = i => pad.l + w * i / span, Y = v => pad.t + h * (y1 - v) / (y1 - y0), zy = Y(0);

    for (let v = y0; v <= y1 + step / 2; v += step) {
      el('line', { x1: pad.l, x2: W - pad.r, y1: Y(v), y2: Y(v), class: Math.abs(v) < step / 2 ? 'zero' : 'grid' }, svg);
      el('text', { x: pad.l - 8, y: Y(v) + 4.5, 'text-anchor': 'end', class: 'axt' }, svg, short(Math.abs(v) < step / 2 ? 0 : v));
    }
    const every = w / (span / 12) < 42 ? 2 : 1; // dar ekranda yıllar birer atlanarak yazılır
    for (let i = 0; i <= span; i++) if ((start + i) % 12 === 0) {
      el('line', { x1: X(i), x2: X(i), y1: H - pad.b, y2: H - pad.b + 5, class: 'zero' }, svg);
      if (yearOf(start + i) % every === 0) el('text', { x: X(i), y: H - 5, 'text-anchor': 'middle', class: 'axt' }, svg, yearOf(start + i));
    }

    // Sıfırın altı zarar, üstü kâr
    const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const area = `${line}L${X(span)} ${zy}L${X(0)} ${zy}Z`, defs = el('defs', {}, svg);
    el('rect', { x: 0, y: 0, width: W, height: zy }, el('clipPath', { id: 'above' }, defs));
    el('rect', { x: 0, y: zy, width: W, height: H - zy }, el('clipPath', { id: 'below' }, defs));
    el('path', { d: area, class: 'a-gain', 'clip-path': 'url(#above)' }, svg);
    el('path', { d: area, class: 'a-loss', 'clip-path': 'url(#below)' }, svg);
    el('path', { d: line, class: 'ln' }, svg);

    const sx = never ? -1e4 : X(n), sLeft = sx > pad.l + 100; // "hiç gelmez" seçiliyken işaretli ay yoktur
    if (mark > 0 && mark <= span) {
      const ex = X(mark), t = el('text', { class: 'lab even' }, svg, 'Başa baş: ' + label(start + mark)), tw = t.getComputedTextLength() + 9;
      el('circle', { cx: ex, cy: Y(vals[mark]), r: 4.5, class: 'dot even' }, svg);
      // Etiket sağ alta, sığmazsa sol üste yazılır. Seçili ayın çizgisi üstünden geçecekse hiç yazılmaz; tarih zaten cümlede var.
      const right = ex + tw <= W - 2 && !(sx > ex + 3 && sx < ex + tw + 6);
      const left = ex - tw >= pad.l && !(sx < ex - 3 && sx > ex - tw - 6) && (zy > pad.t + 30 || Math.abs(sx - ex) > 200);
      if (right || left) for (const [k, v] of [['x', right ? ex + 9 : ex - 9], ['y', right ? zy + 18 : zy - 9], ['text-anchor', right ? 'start' : 'end']]) t.setAttribute(k, v);
      else t.remove();
    }
    const hovering = hover !== null && (never || hover !== n);
    if (hovering) {
      el('line', { x1: X(hover), x2: X(hover), y1: pad.t, y2: H - pad.b, class: 'hov' }, svg);
      el('circle', { cx: X(hover), cy: Y(vals[hover]), r: 4, class: 'dot' }, svg);
    }
    if (!never) {
      el('line', { x1: sx, x2: sx, y1: pad.t, y2: H - pad.b, class: 'pick' }, svg);
      el('circle', { cx: sx, cy: Y(vals[n]), r: 5.5, class: 'dot' }, svg);
      // Değer çizginin tepesine yazılır; yükselen eğri oraya yalnızca en sağda ulaşır, o zaman da etiket solda kalır
      el('text', { x: sLeft ? sx - 8 : sx + 8, y: pad.t + 13, 'text-anchor': sLeft ? 'end' : 'start', class: 'lab' }, svg, signed(vals[n]));
    }

    const tip = $('tip');
    tip.hidden = !hovering;
    if (hovering) {
      $('tipV').textContent = signed(vals[hover]); $('tipD').textContent = label(start + hover);
      const tx = X(hover) > W - 150 ? X(hover) - tip.offsetWidth - 10 : X(hover) + 10;
      tip.style.transform = `translate(${tx}px,${clamp(Y(vals[hover]) - tip.offsetHeight - 8, 0, H)}px)`;
    }
  }

  // Grafikte gezinince ay okunur, tıklayınca ya da sürükleyince şebeke tarihi seçilir
  const chart = $('chart');
  const monthAt = e => clamp(Math.round((e.clientX - chart.getBoundingClientRect().left - geo.l) / geo.w * span), 0, span);
  const pick = i => { hover = null; $('never').checked = false; arrival = start + i; placeArrival(); save(); render(); };
  chart.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, live: e.pointerType === 'mouse' }; // dokunmatikte sayfa kaydırmayı bozmamak için yatay hareket beklenir
    chart.setPointerCapture(e.pointerId);
    if (drag.live) pick(monthAt(e));
  });
  chart.addEventListener('pointermove', e => {
    if (drag) {
      if (Math.abs(e.clientX - drag.x) > 6) drag.live = true;
      if (drag.live) pick(monthAt(e));
    } else if (e.pointerType === 'mouse') { hover = monthAt(e); draw(); }
  });
  const drop = e => { const tap = drag && !drag.live && e.type === 'pointerup'; drag = null; if (tap) pick(monthAt(e)); else render(); };
  chart.addEventListener('pointerup', drop);
  chart.addEventListener('pointercancel', drop);
  chart.addEventListener('pointerleave', () => { if (hover !== null) { hover = null; draw(); } });
  new ResizeObserver(draw).observe(chart);

  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'arrive') arrival = start + +e.target.value;
    else if (id === 'arriveM' || id === 'arriveY') arrival = $('arriveY').value * 12 + +$('arriveM').value;
    else if (id === 'startM' || id === 'startY') start = $('startY').value * 12 + +$('startM').value;
    if (id.startsWith('arrive')) $('never').checked = false; // tarih seçmek "hiç gelmez"i kaldırır
    if (id.startsWith('arrive') || id.startsWith('start')) placeArrival();
    save(); render();
  });
  for (const [id] of MONEY) $(id).addEventListener('change', () => { $(id).value = fmt(num(id)); });

  placeArrival();
  render();
})();
