// Loads listings.json, runs enrich() (incl. duplicate merging) and reports photo coverage of UNIQUE listings.
const fs = require('fs'), path = require('path'), assert = require('assert');
const CPO = require('../assets/app.js');
const root = path.join(__dirname, '..');
const raw = JSON.parse(fs.readFileSync(path.join(root, 'data/listings.json'), 'utf8'));
const meta = JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8'));
const all = CPO.enrich(raw, meta);
const uniq = all.filter(l => !l.dup_of);
const withPhoto = uniq.filter(l => CPO.photosOf(l).length > 0);
console.log('records:', all.length, 'unique listings:', uniq.length);
console.log('UNIQUE listings with a photo: ' + withPhoto.length + ' / ' + uniq.length);
const missing = uniq.filter(l => !CPO.photosOf(l).length);
missing.forEach(l => console.log('  no photo:', l.id, l.year, l.model, l.listing_url));
assert(uniq.every(l => !l.photos || l.photo_url), 'photo_url set whenever photos exist');
assert.strictEqual(CPO.applyFilters(all, { hideSold: true, hideDup: true }).length, uniq.length);
console.log('OK');
