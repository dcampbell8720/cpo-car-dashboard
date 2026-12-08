(function (root) {
  'use strict';

  // ---------- Guidance (verbatim from the user's earlier comparison) ----------
  var GUIDE = {
    'CR-V': {
      title: 'Honda CR-V',
      items: [
        'Best years: 2020-2022 (used), 2023+ (best overall).',
        '2017-2018: 1.5L turbo oil dilution.',
        '2015: first CVT year.'
      ]
    },
    'Sorento': {
      title: 'Kia Sorento',
      items: [
        'Best years: 2022-2023 (used), 2024+ (best overall).',
        '2021: first year of new generation, recalls + turbo DCT problems.',
        '2.4L 4-cyl through 2020: Theta II engine failures/recall.',
        'Older key-start models: theft risk, confirm anti-theft fix.'
      ]
    },
    'Sportage': {
      title: 'Kia Sportage',
      items: [
        'Best years: 2023+ (current generation, roomy as a CR-V); 2024+ avoids first-year issues; 2026 refresh. Avoid 2017-2022: older, much smaller generation with the 2.4L engine family recalled in the Sorento.'
      ]
    }
  };
  var MODELS = ['CR-V', 'Sorento', 'Sportage'];
  var AREA_ALIAS = { 'raleigh-cary-durham': 'triangle' };
  // Both the HondaTrue Certified and the Kia CPO pages put the mileage limit at 80,000.
  var CPO_MAX_MILES = 80000;
  // Certification problems confirmed by opening the listing page (verifier check, 2026-12-07).
  var CERT_NOTES = {
    'https://www.cars.com/vehicledetail/c12e00b5-a54d-4620-82f4-8aeecba237c9/': 'Not Honda certified. The listing page says "Certified by a Third-Party" (Ford Blue Advantage, backed by the dealership), and at 102,995 mi it is over the HondaTrue 80,000-mile limit. Checked on the page on 2026-12-07.'
  };

  function yearNote(model, year) {
    if (model === 'CR-V') {
      if (year >= 2023) return '2023+ (best overall)';
      if (year >= 2020 && year <= 2022) return 'Best years: 2020-2022 (used)';
      if (year === 2017 || year === 2018) return '2017-2018: 1.5L turbo oil dilution';
      if (year === 2015) return '2015: first CVT year';
    } else if (model === 'Sorento') {
      if (year >= 2024) return '2024+ (best overall)';
      if (year === 2022 || year === 2023) return 'Best years: 2022-2023 (used)';
      if (year === 2021) return '2021: first year of new generation, recalls + turbo DCT problems';
      if (year <= 2020) return '2.4L 4-cyl through 2020: Theta II engine failures/recall; older key-start models: theft risk, confirm anti-theft fix';
    } else if (model === 'Sportage') {
      if (year >= 2023) return 'Best years: 2023+ (current generation, roomy as a CR-V)';
      if (year >= 2017 && year <= 2022) return 'Avoid 2017-2022: older, much smaller generation with the 2.4L engine family recalled in the Sorento';
    }
    return null;
  }
  function isBestYear(model, year) {
    return (model === 'CR-V' && year >= 2020) || (model === 'Sorento' && year >= 2022) || (model === 'Sportage' && year >= 2023);
  }

  // ---------- Pure helpers ----------
  function median(a) {
    var v = a.filter(function (x) { return typeof x === 'number'; }).sort(function (x, y) { return x - y; });
    if (!v.length) return null;
    var m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  function fmtMoney(n) { return n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US'); }
  function fmtNum(n) { return n == null ? '—' : Math.round(n).toLocaleString('en-US'); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function dash(v) { return v == null || v === '' ? '—' : esc(v); }
  function photosOf(l) {
    var arr = Array.isArray(l.photos) ? l.photos.filter(function (u) { return safeUrl(u); }) : [];
    if (!arr.length && safeUrl(l.photo_url)) arr = [l.photo_url];
    return arr;
  }
  function safeUrl(u) { return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null; }

  // Derived fields: id, area_labels, years_note, dup_of, value_flag (never mutates scraped values)
  function enrich(raw, meta) {
    var labels = {};
    (meta.search_areas || []).forEach(function (a) { labels[a.key] = a.label; });
    var out = raw.map(function (r, i) {
      var l = Object.assign({}, r);
      l.id = 'L' + String(i + 1).padStart(2, '0');
      var areas = (r.search_areas && r.search_areas.length ? r.search_areas : [r.search_area]).map(function (a) { return AREA_ALIAS[a] || a; });
      l.area_keys = Array.from(new Set(areas));
      l.area_labels = l.area_keys.map(function (k) { return labels[k] || k; });
      l.years_note = yearNote(r.model, r.year);
      l.best_year = isBestYear(r.model, r.year);
      if (r.mileage != null && r.mileage > CPO_MAX_MILES) l.cert_warning = 'Over ' + fmtNum(CPO_MAX_MILES) + ' mi: above the ' + r.make + ' CPO mileage limit, so this is probably not a factory-certified car. Check with the dealer.';
      if (CERT_NOTES[r.listing_url]) l.cert_warning = CERT_NOTES[r.listing_url];
      return l;
    });
    // Duplicates: same listing URL, or the same car on two sites (same model, year, price and mileage).
    // The record with the most filled-in fields is kept as the main one; the others point to it.
    var richness = function (l) { return Object.keys(l).filter(function (k) { return l[k] != null && l[k] !== '' && !/^unknown|^not shown/i.test(String(l[k])); }).length; };
    var groupsByKey = {};
    out.forEach(function (l) {
      var k = l.price != null && l.mileage != null ? 'car|' + l.model + '|' + l.year + '|' + l.price + '|' + l.mileage : 'url|' + l.listing_url;
      var g = groupsByKey['url|' + l.listing_url] || groupsByKey[k];
      if (!g) g = [];
      g.push(l);
      groupsByKey[k] = g; groupsByKey['url|' + l.listing_url] = g;
    });
    Array.from(new Set(Object.keys(groupsByKey).map(function (k) { return groupsByKey[k]; }))).forEach(function (g) {
      if (g.length < 2) return;
      var keep = g.reduce(function (a, b) { return (b.vin ? 100 : 0) + richness(b) > (a.vin ? 100 : 0) + richness(a) ? b : a; });
      g.forEach(function (l) {
        if (l === keep) return;
        l.dup_of = keep.id;
        // Fill fields the main record is missing or marked unknown (e.g. distance, dealer) from its duplicate; never overwrite a real value.
        Object.keys(l).forEach(function (k) { var missing = function (v) { return v == null || (Array.isArray(v) && !v.length) || /^unknown|^not shown/i.test(String(v)); }; if (missing(keep[k]) && !missing(l[k]) && k !== 'id' && k !== 'dup_of') keep[k] = l[k]; });
        // photos / photo_url come from whichever duplicate has them, and stay in step with each other.
        if (!keep.photo_url && keep.photos && keep.photos.length) keep.photo_url = keep.photos[0];
      });
    });
    // value flag vs median price of same model+year (unique listings only, groups of 3+)
    var groups = {};
    out.forEach(function (l) { if (!l.dup_of && l.price != null) (groups[l.model + '|' + l.year] = groups[l.model + '|' + l.year] || []).push(l.price); });
    out.forEach(function (l) {
      var g = groups[l.model + '|' + l.year];
      if (l.price == null || !g || g.length < 3) { l.value_pct = null; l.value_flag = 'n/a'; l.group_median = g && g.length ? median(g) : null; return; }
      var med = median(g);
      l.group_median = med;
      l.value_pct = (l.price - med) / med * 100;
      l.value_flag = l.value_pct <= -5 ? 'Below median' : l.value_pct >= 5 ? 'Above median' : 'Near median';
    });
    return out;
  }

  function haystack(l) {
    return [l.year, l.make, l.model, l.trim, l.vin, l.stock_number, l.dealer_name, l.dealer_city, l.dealer_state, l.evidence, l.source, l.drivetrain, l.powertrain, l.price_rating].join(' ').toLowerCase();
  }
  function applyFilters(list, f) {
    var q = (f.q || '').trim().toLowerCase();
    return list.filter(function (l) {
      if (f.hideDup && l.dup_of) return false;
      if (f.hideSold && l.listing_status) return false;
      if (f.under40 && (l.mileage == null || l.mileage > 40000)) return false;
      if (f.model && l.model !== f.model) return false;
      if (f.years && f.years.length && f.years.indexOf(l.year) < 0) return false;
      if (f.area && l.area_keys.indexOf(f.area) < 0) return false;
      if (f.power && (l.powertrain || '—') !== f.power) return false;
      if (f.drive && (l.drivetrain || '—') !== f.drive) return false;
      if (f.trim && (l.trim || '—') !== f.trim) return false;
      if (f.dealer && l.dealer_name !== f.dealer) return false;
      if (f.pmin != null && (l.price == null || l.price < f.pmin)) return false;
      if (f.pmax != null && (l.price == null || l.price > f.pmax)) return false;
      if (f.miles != null && (l.mileage == null || l.mileage > f.miles)) return false;
      if (f.favOnly && !(f.favs && f.favs[l.id])) return false;
      if (q && haystack(l).indexOf(q) < 0) return false;
      return true;
    });
  }
  function sortList(list, key) {
    var p = key.split('-'), field = p[0], dir = p[1] === 'desc' ? -1 : 1;
    var get = {
      price: function (l) { return l.price; },
      mileage: function (l) { return l.mileage; },
      year: function (l) { return l.year; },
      distance: function (l) { return l.distance_miles; },
      value: function (l) { return l.value_pct; },
      model: function (l) { return l.model; },
      dealer: function (l) { return l.dealer_name; },
      trim: function (l) { return l.trim; }
    }[field] || function () { return null; };
    return list.slice().sort(function (a, b) {
      var x = get(a), y = get(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;   // nulls always last
      if (y == null) return -1;
      if (typeof x === 'string') return dir * x.localeCompare(y);
      return dir * (x - y);
    });
  }
  function modelStats(list, model) {
    var s = list.filter(function (l) { return l.model === model; });
    var priced = s.filter(function (l) { return l.price != null; });
    var mil = s.filter(function (l) { return l.mileage != null; });
    return {
      count: s.length,
      medPrice: median(s.map(function (l) { return l.price; })),
      medMiles: median(s.map(function (l) { return l.mileage; })),
      cheapest: priced.length ? priced.reduce(function (a, b) { return b.price < a.price ? b : a; }) : null,
      lowMiles: mil.length ? mil.reduce(function (a, b) { return b.mileage < a.mileage ? b : a; }) : null
    };
  }

  root.CPO = { photosOf: photosOf, median: median, enrich: enrich, applyFilters: applyFilters, sortList: sortList, modelStats: modelStats, yearNote: yearNote, isBestYear: isBestYear };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined') module.exports = root.CPO; return; }

  // ---------- Browser UI ----------
  var $ = function (id) { return document.getElementById(id); };
  var S = { all: [], meta: null, view: 'cards', sort: 'price-asc', tsort: null, favs: {}, cmp: [], shown: [] };
  var FAVKEY = 'cpo-dashboard-favs-v1';

  function loadFavs() { try { S.favs = JSON.parse(localStorage.getItem(FAVKEY) || '{}') || {}; } catch (e) { S.favs = {}; } }
  function saveFavs() { try { localStorage.setItem(FAVKEY, JSON.stringify(S.favs)); } catch (e) { /* storage unavailable */ } }
  function colorOf(m) { return m === 'CR-V' ? 'var(--crv)' : m === 'Sportage' ? 'var(--spt)' : 'var(--sor)'; }

  function readFilters() {
    var num = function (id) { var v = $(id).value; return v === '' ? null : Number(v); };
    return {
      q: $('fQ').value, model: $('fModel').value, area: $('fArea').value, power: $('fPower').value,
      drive: $('fDrive').value, trim: $('fTrim').value, dealer: $('fDealer').value,
      pmin: num('fPmin'), pmax: num('fPmax'), miles: num('fMiles'),
      years: Array.prototype.filter.call(document.querySelectorAll('#fYears input:checked'), function () { return true; }).map(function (i) { return Number(i.value); }),
      favOnly: $('fFav').checked, hideDup: $('fDup').checked, hideSold: $('fSold').checked, under40: $('fUnder40').checked, favs: S.favs
    };
  }
  function fillSelect(id, label, values) {
    var el = $(id), cur = el.value;
    el.innerHTML = '<option value="">' + esc(label) + '</option>' + values.map(function (v) {
      var val = Array.isArray(v) ? v[0] : v, txt = Array.isArray(v) ? v[1] : v;
      return '<option value="' + esc(val) + '">' + esc(txt) + '</option>';
    }).join('');
    el.value = cur;
  }
  function uniq(list, fn) {
    var set = {}; list.forEach(function (l) { var v = fn(l); set[v] = 1; });
    return Object.keys(set).sort();
  }
  function setupFilters() {
    var u = S.all;
    fillSelect('fModel', 'All models', MODELS);
    fillSelect('fArea', 'All areas', S.meta.search_areas.map(function (a) { return [a.key, a.label]; }));
    fillSelect('fPower', 'Any powertrain', uniq(u, function (l) { return l.powertrain || '—'; }));
    fillSelect('fDrive', 'Any drivetrain', uniq(u, function (l) { return l.drivetrain || '—'; }));
    fillSelect('fTrim', 'Any trim', uniq(u, function (l) { return l.trim || '—'; }));
    fillSelect('fDealer', 'Any dealer', uniq(u, function (l) { return l.dealer_name; }));
    var years = Array.from(new Set(u.map(function (l) { return l.year; }))).sort(function (a, b) { return b - a; });
    $('fYears').innerHTML = years.map(function (y) {
      return '<label><input type="checkbox" value="' + y + '"> ' + y + '</label>';
    }).join('');
  }

  function renderHeader() {
    var uniqList = S.all.filter(function (l) { return !l.dup_of; });
    var pills = ['Data generated: ' + S.meta.generated, S.all.length + ' records (' + uniqList.length + ' unique listings)'];
    MODELS.forEach(function (m) { pills.push(m + ': ' + uniqList.filter(function (l) { return l.model === m; }).length); });
    S.meta.search_areas.forEach(function (a) { pills.push(a.label + ': ' + uniqList.filter(function (l) { return l.area_keys.indexOf(a.key) >= 0; }).length); });
    $('hdrMeta').innerHTML = pills.map(function (p) { return '<span class="pill">' + esc(p) + '</span>'; }).join('');
  }
  function renderStats(list) {
    $('stats').innerHTML = MODELS.map(function (m) {
      var s = modelStats(list, m);
      var link = function (l, txt) { return l ? '<button class="linkbtn" data-open="' + l.id + '">' + esc(txt) + '</button>' : '—'; };
      return '<div class="stat" style="--c:' + colorOf(m) + '"><h2>' + esc(GUIDE[m].title) + '</h2><dl>' +
        '<dt>Listings (filtered)</dt><dd>' + s.count + '</dd>' +
        '<dt>Median price</dt><dd>' + fmtMoney(s.medPrice) + '</dd>' +
        '<dt>Median mileage</dt><dd>' + fmtNum(s.medMiles) + '</dd>' +
        '<dt>Cheapest</dt><dd>' + (s.cheapest ? link(s.cheapest, fmtMoney(s.cheapest.price) + ' (' + s.cheapest.year + ')') : '—') + '</dd>' +
        '<dt>Lowest mileage</dt><dd>' + (s.lowMiles ? link(s.lowMiles, fmtNum(s.lowMiles.mileage) + ' mi (' + s.lowMiles.year + ')') : '—') + '</dd></dl></div>';
    }).join('');
  }

  function badges(l) {
    var b = [];
    b.push('<span class="b">' + dash(l.dealer_city) + (l.dealer_state ? ', ' + esc(l.dealer_state) : '') + '</span>');
    if (l.distance_miles != null) b.push('<span class="b">' + l.distance_miles + ' mi</span>');
    if (l.best_year) b.push('<span class="b good">Best year</span>');
    if (l.value_flag === 'Below median') b.push('<span class="b good">' + Math.abs(Math.round(l.value_pct)) + '% below median</span>');
    if (l.value_flag === 'Above median') b.push('<span class="b warn">' + Math.round(l.value_pct) + '% above median</span>');
    if (l.price_rating) b.push('<span class="b">' + esc(l.price_rating) + '</span>');
    if (l.cert_warning) b.push('<span class="b bad" title="' + esc(l.cert_warning) + '">Check certification</span>');
    if (l.listing_status) b.push('<span class="b bad">Sold / removed</span>');
    if (l.dup_of) b.push('<span class="b warn">Duplicate of ' + l.dup_of + '</span>');
    return '<div class="badges">' + b.join('') + '</div>';
  }
  function cardHtml(l) {
    var title = l.year + ' ' + l.make + ' ' + l.model + (l.trim ? ' ' + l.trim : '');
    var ph = photosOf(l)[0];
    var photo = ph ? '<img loading="lazy" alt="Photo of ' + esc(title) + '" referrerpolicy="no-referrer" src="' + esc(ph) + '">' : 'No photo';
    var fav = !!S.favs[l.id], inCmp = S.cmp.indexOf(l.id) >= 0;
    return '<article class="card" style="--c:' + colorOf(l.model) + '"><div class="ph">' + photo + '</div><div class="bd">' +
      '<h3><button class="linkbtn" data-open="' + l.id + '">' + esc(title) + '</button></h3>' +
      '<div class="price">' + fmtMoney(l.price) + '</div><div>' + fmtNum(l.mileage) + ' mi</div>' +
      '<div class="muted">' + dash(l.dealer_name) + '</div>' + badges(l) + '</div>' +
      '<div class="ft"><label class="chk"><input type="checkbox" data-cmp="' + l.id + '"' + (inCmp ? ' checked' : '') + '> Compare</label>' +
      '<span class="grow"></span><button class="btn" data-fav="' + l.id + '" aria-pressed="' + fav + '">' + (fav ? '★ Saved' : '☆ Save') + '</button></div></article>';
  }
  var COLS = [['year', 'Year', 1], ['model', 'Model'], ['trim', 'Trim'], ['price', 'Price', 1], ['mileage', 'Miles', 1], ['dealer', 'Dealer'], ['distance', 'Dist.', 1], ['value', 'vs median', 1]];
  function tableHtml(list) {
    var head = '<th><span class="muted">Cmp</span></th>' + COLS.map(function (c) {
      var cur = S.sort.split('-')[0] === c[0] ? (S.sort.split('-')[1] === 'asc' ? ' ▲' : ' ▼') : '';
      return '<th class="' + (c[2] ? 'n' : '') + '" scope="col"><button data-sort="' + c[0] + '">' + c[1] + cur + '</button></th>';
    }).join('') + '<th>Area</th><th>Fav</th>';
    var rows = list.map(function (l) {
      return '<tr><td><input type="checkbox" aria-label="Compare ' + l.id + '" data-cmp="' + l.id + '"' + (S.cmp.indexOf(l.id) >= 0 ? ' checked' : '') + '></td>' +
        '<td class="n">' + l.year + '</td><td>' + esc(l.model) + '</td>' +
        '<td><button class="linkbtn" data-open="' + l.id + '">' + dash(l.trim) + '</button></td>' +
        '<td class="n">' + fmtMoney(l.price) + '</td><td class="n">' + fmtNum(l.mileage) + '</td>' +
        '<td>' + dash(l.dealer_name) + ', ' + dash(l.dealer_city) + '</td><td class="n">' + (l.distance_miles == null ? '—' : l.distance_miles) + '</td>' +
        '<td class="n">' + (l.value_pct == null ? '—' : (l.value_pct > 0 ? '+' : '') + Math.round(l.value_pct) + '%') + '</td>' +
        '<td>' + esc(l.area_keys.join(', ')) + '</td>' +
        '<td><button class="btn" data-fav="' + l.id + '" aria-label="Toggle shortlist">' + (S.favs[l.id] ? '★' : '☆') + '</button></td></tr>';
    }).join('');
    return '<div class="tw"><table><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function chartHtml(list) {
    var pts = list.filter(function (l) { return l.price != null && l.mileage != null; });
    if (!pts.length) return '<p class="muted">No points to plot.</p>';
    var W = 760, H = 380, m = { l: 62, r: 14, t: 12, b: 42 };
    var xs = pts.map(function (l) { return l.mileage; }), ys = pts.map(function (l) { return l.price; });
    var xmax = Math.ceil(Math.max.apply(null, xs) / 10000) * 10000 || 10000;
    var ymin = Math.floor(Math.min.apply(null, ys) / 5000) * 5000, ymax = Math.ceil(Math.max.apply(null, ys) / 5000) * 5000;
    if (ymax === ymin) ymax = ymin + 5000;
    var X = function (v) { return m.l + v / xmax * (W - m.l - m.r); };
    var Y = function (v) { return H - m.b - (v - ymin) / (ymax - ymin) * (H - m.t - m.b); };
    var g = '';
    for (var i = 0; i <= 5; i++) {
      var xv = xmax * i / 5, yv = ymin + (ymax - ymin) * i / 5;
      g += '<line x1="' + X(xv) + '" x2="' + X(xv) + '" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="var(--line)"/>' +
        '<text x="' + X(xv) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + Math.round(xv / 1000) + 'k</text>' +
        '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(yv) + '" y2="' + Y(yv) + '" stroke="var(--line)"/>' +
        '<text x="' + (m.l - 6) + '" y="' + (Y(yv) + 4) + '" text-anchor="end">$' + Math.round(yv / 1000) + 'k</text>';
    }
    var dots = pts.map(function (l) {
      return '<circle class="dot" tabindex="0" role="button" data-open="' + l.id + '" cx="' + X(l.mileage).toFixed(1) + '" cy="' + Y(l.price).toFixed(1) + '" r="6" fill="' + colorOf(l.model) + '" fill-opacity=".8">' +
        '<title>' + esc(l.year + ' ' + l.model + ' ' + (l.trim || '') + ' - ' + fmtMoney(l.price) + ', ' + fmtNum(l.mileage) + ' mi') + '</title></circle>';
    }).join('');
    return '<div class="legend"><span><i class="sw" style="background:var(--crv)"></i>CR-V</span><span><i class="sw" style="background:var(--sor)"></i>Sorento</span><span><i class="sw" style="background:var(--spt)"></i>Sportage</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Scatter chart of price versus mileage">' + g +
      '<text x="' + (W / 2) + '" y="' + (H - 4) + '" text-anchor="middle">Mileage</text>' +
      '<text transform="translate(12 ' + (H / 2) + ') rotate(-90)" text-anchor="middle">Price</text>' + dots + '</svg>';
  }

  function render() {
    var f = readFilters();
    var list = sortList(applyFilters(S.all, f), S.sort);
    S.shown = list;
    var total = S.all.filter(function (l) { return !f.hideDup || !l.dup_of; }).length;
    $('count').textContent = list.length + ' of ' + total + ' listings';
    $('empty').hidden = list.length > 0;
    $('list').innerHTML = !list.length ? '' : S.view === 'cards' ? '<div class="cards">' + list.map(cardHtml).join('') + '</div>' : tableHtml(list);
    renderStats(list);
    $('chart').innerHTML = chartHtml(list);
    $('btnCompare').textContent = 'Compare (' + S.cmp.length + ')';
    $('btnCompare').disabled = S.cmp.length < 2;
  }

  function kvRows(l) {
    var skip = { photos: 1, id: 1, area_keys: 1, best_year: 1, value_pct: 1, group_median: 1 };
    var keys = Object.keys(l).filter(function (k) { return !skip[k]; });
    return keys.map(function (k) {
      var v = l[k], out;
      if (Array.isArray(v)) out = v.length ? (k === 'features' ? '<ul>' + v.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : esc(v.join(', '))) : '—';
      else if (k === 'listing_url' || k === 'photo_url') out = safeUrl(v) ? '<a href="' + esc(v) + '" target="_blank" rel="noopener">' + esc(v) + '</a>' : '—';
      else if (k === 'price') out = fmtMoney(v);
      else if (k === 'mileage') out = v == null ? '—' : fmtNum(v) + ' mi';
      else out = dash(v);
      return '<dt>' + esc(k.replace(/_/g, ' ')) + '</dt><dd>' + out + '</dd>';
    }).join('');
  }
  function openDetail(id) {
    var l = S.all.filter(function (x) { return x.id === id; })[0];
    if (!l) return;
    var progs = (S.meta.cpo_programs.programs || []).filter(function (p) { return p.make === l.make; });
    var g = GUIDE[l.model];
    var title = l.year + ' ' + l.make + ' ' + l.model + (l.trim ? ' ' + l.trim : '');
    var html = '<h2 id="dlgTitle">' + esc(title) + '</h2><div class="price" style="font-size:1.4rem;font-weight:700">' + fmtMoney(l.price) + ' &middot; ' + fmtNum(l.mileage) + ' mi</div>' + badges(l) + galleryHtml(l, title) +
      (safeUrl(l.listing_url) ? '<div><a class="view-link" href="' + esc(l.listing_url) + '" target="_blank" rel="noopener">View listing &#8599;</a></div>' : '') +
      '<button class="btn" data-fav="' + l.id + '">' + (S.favs[l.id] ? '★ Saved' : '☆ Save to shortlist') + '</button>' +
      '<h3>Model-year note</h3><div class="note">' + (l.years_note ? esc(l.years_note) : 'No specific note for ' + l.year + '.') + '</div>' +
      '<details><summary>All ' + esc(l.model) + ' year guidance</summary><ul>' + g.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></details>' +
      (l.value_flag !== 'n/a' ? '<h3>Value</h3><p>' + esc(l.value_flag) + ': ' + fmtMoney(l.price) + ' vs. median ' + fmtMoney(l.group_median) + ' for ' + l.year + ' ' + esc(l.model) + ' in this data (' + Math.round(l.value_pct) + '%).</p>' : '') +
      '<h3>All fields</h3><dl class="kv">' + kvRows(l) + '</dl>' +
      '<h3>CPO program terms (' + esc(l.make) + ')</h3>' + progs.map(progHtml).join('');
    $('dlgBody').innerHTML = html;
    S.gal = { urls: photosOf(l), i: 0 };
    showDlg();
  }
  function galleryHtml(l, title) {
    var urls = photosOf(l);
    if (!urls.length) return '<div class="gal gal-none">No photo</div>';
    var multi = urls.length > 1;
    return '<section class="gal" aria-roledescription="carousel" aria-label="Photos of ' + esc(title) + '" tabindex="0">' +
      '<div class="gal-main"><img id="galImg" alt="Photo 1 of ' + urls.length + '" referrerpolicy="no-referrer" src="' + esc(urls[0]) + '">' +
      (multi ? '<button type="button" class="btn gal-nav prev" data-gal="prev" aria-label="Previous photo">&#8249;</button><button type="button" class="btn gal-nav next" data-gal="next" aria-label="Next photo">&#8250;</button>' : '') +
      '<span class="gal-count" id="galCount" aria-live="polite">1 / ' + urls.length + '</span></div>' +
      (multi ? '<div class="gal-thumbs">' + urls.map(function (u, i) {
        return '<button type="button" class="gal-th" data-gal="' + i + '" aria-label="Show photo ' + (i + 1) + ' of ' + urls.length + '"' + (i === 0 ? ' aria-current="true"' : '') + '><img loading="lazy" alt="" referrerpolicy="no-referrer" src="' + esc(u) + '"></button>';
      }).join('') + '</div>' : '') + '</section>';
  }
  function galGo(i) {
    var g = S.gal; if (!g || !g.urls.length) return;
    g.i = (i + g.urls.length) % g.urls.length;
    var img = $('galImg'); if (!img) return;
    var broken = img.parentNode.querySelector('.gal-fail'); if (broken) broken.remove();
    img.hidden = false; img.src = g.urls[g.i]; img.alt = 'Photo ' + (g.i + 1) + ' of ' + g.urls.length;
    $('galCount').textContent = (g.i + 1) + ' / ' + g.urls.length;
    Array.prototype.forEach.call(document.querySelectorAll('.gal-th'), function (b, k) {
      if (k === g.i) { b.setAttribute('aria-current', 'true'); if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else b.removeAttribute('aria-current');
    });
  }
  function showDlg() { var d = $('dlg'); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } $('dlg').scrollTop = 0; }
  function openCompare() {
    var ls = S.cmp.map(function (id) { return S.all.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
    var rows = [['Photo', function (l) { var p = photosOf(l)[0]; return p ? '<img class="cmp-ph" alt="Photo of ' + esc(l.year + ' ' + l.model) + '" loading="lazy" referrerpolicy="no-referrer" src="' + esc(p) + '">' : '<span class="muted">No photo</span>'; }], ['Year', function (l) { return l.year; }], ['Model', function (l) { return l.model; }], ['Trim', function (l) { return dash(l.trim); }],
      ['Price', function (l) { return fmtMoney(l.price); }], ['Mileage', function (l) { return fmtNum(l.mileage); }],
      ['vs median', function (l) { return l.value_pct == null ? '—' : Math.round(l.value_pct) + '%'; }],
      ['Drivetrain', function (l) { return dash(l.drivetrain); }], ['Dealer', function (l) { return dash(l.dealer_name); }],
      ['City', function (l) { return dash(l.dealer_city) + ', ' + dash(l.dealer_state); }], ['Distance', function (l) { return l.distance_miles == null ? '—' : l.distance_miles + ' mi'; }],
      ['VIN', function (l) { return dash(l.vin); }], ['CPO program', function (l) { return dash(l.cpo_program || l.certification_label); }],
      ['Year note', function (l) { return dash(l.years_note); }], ['Source', function (l) { return dash(l.source); }], ['Status', function (l) { return l.listing_status ? 'Sold / removed' : 'Listed'; }],
      ['Link', function (l) { return safeUrl(l.listing_url) ? '<a href="' + esc(l.listing_url) + '" target="_blank" rel="noopener">View listing</a>' : '—'; }]];
    $('dlgBody').innerHTML = '<h2 id="dlgTitle">Compare</h2><div class="cmp"><table><thead><tr><th></th>' + ls.map(function (l) { return '<th>' + l.id + '<br><button class="linkbtn" data-open="' + l.id + '">' + l.year + ' ' + esc(l.model) + '</button> <button class="btn" data-cmp-rm="' + l.id + '">Remove</button></th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th>' + ls.map(function (l) { return '<td>' + r[1](l) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    showDlg();
  }

  function progHtml(p) {
    var f = function (k, lbl) { return '<dt>' + lbl + '</dt><dd>' + dash(p[k]) + '</dd>'; };
    return '<div class="prog"><h3>' + esc(p.tier_name) + '</h3><dl>' + f('eligibility', 'Eligibility') + f('warranty', 'Warranty') + f('inspection', 'Inspection') + f('other_benefits', 'Other benefits') +
      '<dt>Source quote</dt><dd><em>' + dash(p.verbatim_quote) + '</em></dd><dt>Source</dt><dd>' + (safeUrl(p.source_url) ? '<a href="' + esc(p.source_url) + '" target="_blank" rel="noopener">' + esc(p.source_url) + '</a>' : '—') + '</dd></dl></div>';
  }
  function renderStatic() {
    $('guide').innerHTML = Object.keys(GUIDE).map(function (k) {
      return '<div><h3>' + esc(GUIDE[k].title) + '</h3><ul>' + GUIDE[k].items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div>';
    }).join('');
    var cp = S.meta.cpo_programs;
    $('cpo').innerHTML = (cp.programs || []).map(progHtml).join('') +
      (cp.problems ? '<details><summary>Caveats on program terms</summary><pre class="p">' + esc(cp.problems) + '</pre></details>' : '') +
      '<p class="muted">Terms are as captured from the pages linked above; confirm exact contract terms with the manufacturer or dealer.</p>';
    var bad = /block|403|410|gone|unavailable|not usable|404|406|not fetched|no .*listing/i;
    $('sources').innerHTML = (S.meta.sources_tried || []).map(function (j) {
      return '<h3>' + esc(j.job) + '</h3><ul class="src">' + j.sources.map(function (s) {
        var cls = /^ok|^fetched|^partial|^partly|^loaded/i.test(s.status) ? (bad.test(s.status) ? 'warn' : 'good') : bad.test(s.status) ? 'bad' : 'warn';
        var name = safeUrl(s.url) ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.source) + '</a>' : esc(s.source);
        return '<li>' + name + ' <span class="b ' + cls + '">' + esc(s.status) + '</span></li>';
      }).join('') + '</ul>' + (j.problems ? '<details><summary>Gaps and caveats</summary><pre class="p">' + esc(j.problems) + '</pre></details>' : '');
    }).join('');
  }

  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-open],[data-fav],[data-sort],[data-cmp-rm],[data-gal]');
      if (!t) return;
      if (t.dataset.gal != null) { var gv = t.dataset.gal; galGo(gv === 'prev' ? S.gal.i - 1 : gv === 'next' ? S.gal.i + 1 : Number(gv)); }
      else if (t.dataset.open) { openDetail(t.dataset.open); }
      else if (t.dataset.fav) {
        var id = t.dataset.fav; if (S.favs[id]) delete S.favs[id]; else S.favs[id] = 1; saveFavs();
        var dlgOpen = $('dlg').open && $('dlgBody').querySelector('[data-fav="' + id + '"]'); render(); if (dlgOpen) openDetail(id);
      } else if (t.dataset.sort) {
        var k = t.dataset.sort, cur = S.sort.split('-');
        S.sort = k + '-' + (cur[0] === k && cur[1] === 'asc' ? 'desc' : 'asc');
        if ($('sortBy').querySelector('option[value="' + S.sort + '"]')) $('sortBy').value = S.sort;
        render();
      } else if (t.dataset.cmpRm) {
        S.cmp = S.cmp.filter(function (x) { return x !== t.dataset.cmpRm; }); render();
        if (S.cmp.length >= 2) openCompare(); else $('dlg').close();
      }
    });
    document.addEventListener('change', function (e) {
      var c = e.target.dataset && e.target.dataset.cmp;
      if (!c) return;
      if (e.target.checked) {
        if (S.cmp.length >= 4) { e.target.checked = false; alert('You can compare up to 4 listings.'); return; }
        S.cmp.push(c);
      } else S.cmp = S.cmp.filter(function (x) { return x !== c; });
      $('btnCompare').textContent = 'Compare (' + S.cmp.length + ')'; $('btnCompare').disabled = S.cmp.length < 2;
    });
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('dot')) { e.preventDefault(); openDetail(e.target.dataset.open); }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !e.target.closest || !e.target.closest('.gal')) return;
      e.preventDefault(); galGo(S.gal.i + (e.key === 'ArrowRight' ? 1 : -1));
      var th = document.querySelector('.gal-th[aria-current]'); if (th && e.target.classList.contains('gal-th')) th.focus();
    });
    // Hotlinked photos can fail (listing removed, hotlink blocked). 'error' does not bubble, so listen in the capture phase.
    document.addEventListener('error', function (e) {
      var im = e.target; if (!im || im.tagName !== 'IMG') return;
      var ph = im.closest('.ph');
      if (ph) { ph.textContent = 'No photo'; return; }
      if (im.id === 'galImg') { im.hidden = true; if (!im.parentNode.querySelector('.gal-fail')) { var m = document.createElement('div'); m.className = 'gal-fail'; m.textContent = 'No photo'; im.parentNode.insertBefore(m, im); } return; }
      var th = im.closest('.gal-th'); if (th) { th.hidden = true; return; }
      if (im.classList.contains('cmp-ph')) { var sp = document.createElement('span'); sp.className = 'muted'; sp.textContent = 'No photo'; im.replaceWith(sp); }
    }, true);
    $('filters').addEventListener('input', render);
    $('filters').addEventListener('change', render);
    $('sortBy').addEventListener('change', function () { S.sort = $('sortBy').value; render(); });
    $('vCards').addEventListener('click', function () { S.view = 'cards'; $('vCards').classList.add('on'); $('vTable').classList.remove('on'); $('vCards').setAttribute('aria-pressed', 'true'); $('vTable').setAttribute('aria-pressed', 'false'); render(); });
    $('vTable').addEventListener('click', function () { S.view = 'table'; $('vTable').classList.add('on'); $('vCards').classList.remove('on'); $('vTable').setAttribute('aria-pressed', 'true'); $('vCards').setAttribute('aria-pressed', 'false'); render(); });
    $('btnCompare').addEventListener('click', openCompare);
    $('dlgClose').addEventListener('click', function () { $('dlg').close(); });
    $('dlg').addEventListener('click', function (e) { if (e.target === $('dlg')) $('dlg').close(); });
    $('btnReset').addEventListener('click', function () {
      $('filters').reset(); $('fDup').checked = true; $('fSold').checked = true; $('fUnder40').checked = true; render();
    });
  }

  function init() {
    loadFavs();
    Promise.all([fetch('data/listings.json').then(function (r) { return r.json(); }), fetch('data/meta.json').then(function (r) { return r.json(); })]).then(function (r) {
      S.meta = r[1]; S.all = enrich(r[0], S.meta);
      renderHeader(); setupFilters(); renderStatic(); bind(); render();
    }).catch(function (err) {
      $('list').innerHTML = '<div class="empty">Could not load data (' + esc(err.message) + '). Serve this folder over HTTP, e.g. <code>python3 -m http.server</code>; opening index.html via file:// blocks fetch.</div>';
    });
  }
  init();
})(typeof window !== 'undefined' ? window : globalThis);
