// Reports unique-listing counts per model under the default filters, and checks Sportage support.
const fs = require('fs'), path = require('path'), assert = require('assert');
const CPO = require('../assets/app.js');
const root = path.join(__dirname, '..');
const raw = JSON.parse(fs.readFileSync(path.join(root, 'data/listings.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8'));
const all = CPO.enrich(raw, meta);
const shown = CPO.applyFilters(all, { pmax: 32000, under40: true, hideDup: true, hideSold: true, favs: {} });
['CR-V', 'Sorento', 'Sportage'].forEach(m => console.log(m + ': ' + shown.filter(l => l.model === m).length + ' shown, ' + all.filter(l => l.model === m && !l.dup_of).length + ' unique total'));
console.log('total shown:', shown.length);
assert(CPO.isBestYear('Sportage', 2023) && !CPO.isBestYear('Sportage', 2022));
assert(CPO.yearNote('Sportage', 2019).startsWith('Avoid 2017-2022'));
const empty = CPO.modelStats([], 'Sportage');
assert(empty.count === 0 && empty.medPrice === null && empty.medMiles === null && empty.cheapest === null && empty.lowMiles === null);
console.log('OK');
