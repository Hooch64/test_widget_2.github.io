'use strict';
/* Widget Grist « Pilotage des téléservices »
   - Regroupement de l'histogramme : n'importe quelle colonne (mapping « Regroupement »)
   - Filtres multi-sélection : n'importe quelles colonnes (mapping « Filtres »)
   - Libellés dynamiques déduits des colonnes choisies (modifiables via l'engrenage ⚙) */
const DEF = {title:'Pilotage des téléservices', itemLabel:'téléservices', theme:'auto', sort:'statut',
  closedStatus:'Fermé', barSort:'auto', barMode:'single', labels:{}, colors:{}};
const ORDER = ['En service','En développement','Demande en cours','Fermé','Annulé'];
const BASE = {'En service':'#2fb35a','En développement':'#f5b83d','Demande en cours':'#4b8df8','Fermé':'#ec5f67','Annulé':'#8b94a3'};
const PAL = ['#a77bd6','#3ec1c1','#e58a4b','#d46aa8','#7aa63c','#c9a227'];
const NA = 'Non assignée';
let S = {...DEF}, M = null, ALL = [], CUR = null, SET = false, MODAL = null, OPEN = null, PQ = '';
const F = {f:{}, b:new Set(), s:new Set(), bc:null, q:'', sort:null, asc:true, lim:48};
// F.f : filtres par colonne {colId: Set(valeurs)} | F.b : barres sélectionnées | F.s : statuts sélectionnés

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rank = s => { const i = ORDER.indexOf(s); return i < 0 ? 99 : i; };
const hash = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);
const color = s => S.colors[s] || BASE[s] || PAL[hash(s) % PAL.length];
const ts = v => typeof v === 'number' ? v : (Date.parse(v) / 1000 || 0);
const fd = v => { if (v == null || v === '') return ''; const n = typeof v === 'number' ? v * 1000 : Date.parse(v);
  return isNaN(n) ? String(v) : new Date(n).toLocaleDateString('fr-FR'); };
// Tri naturel : 2020 < 2021 < 2100, « Non assignée » toujours en dernier
const nat = (a, b) => (a === NA) - (b === NA) || String(a).localeCompare(String(b), 'fr', {numeric: true});

// Libellé d'une colonne : surcharge saisie dans ⚙, sinon déduit de l'identifiant (Annee_d_ouverture -> Annee d’ouverture)
// Les identifiants Grist n'ont pas d'accents : on rétablit ceux des mots courants (modifiable colonne par colonne dans ⚙)
const ACC = {annee:'année', proprietaire:'propriétaire', thematique:'thématique', categorie:'catégorie', referent:'référent', entite:'entité',
  volumetrie:'volumétrie', hebergement:'hébergement', demarche:'démarche', generale:'générale', collectivite:'collectivité', vises:'visés',
  arret:'arrêt', etat:'état', securite:'sécurité', verifie:'vérifié', metier:'métier', teleservice:'téléservice', teleservices:'téléservices'};
const pretty = c => {
  const s = String(c).replace(/_/g, ' ').trim().split(' ').map(w => ACC[w.toLowerCase()] ? (/^[A-Z]/.test(w) ? ACC[w.toLowerCase()].charAt(0).toUpperCase() + ACC[w.toLowerCase()].slice(1) : ACC[w.toLowerCase()]) : w).join(' ')
    .replace(/(^| )([dlDL]) (?=[aeiouyhéèAEIOUYH])/g, '$1$2’');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const colLabel = c => (S.labels && S.labels[c]) || pretty(c);
const lcf = s => /^[A-ZÀ-Ý][a-zà-ÿ’']*(\s|$)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;  // « Année » -> « année », « SoNum » reste tel quel

// Normalise toute valeur Grist (texte, choix, référence, liste, booléen…) en texte lisible
function txt(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.filter(x => x !== 'L').map(txt).filter(Boolean).join(', ');
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'object') return txt(v.display ?? v.Libellé ?? Object.values(v).find(x => typeof x === 'string') ?? '');
  return String(v);
}
// Valeurs d'une colonne sous forme de liste de textes (une liste de choix peut avoir plusieurs valeurs)
function vals(c, raw) {
  const fmt = x => (/date/i.test(c) && typeof x === 'number') ? fd(x) : txt(x);
  return (Array.isArray(raw) ? raw.filter(x => x !== 'L') : [raw]).map(fmt).filter(Boolean);
}

const FK = ['titreTech', 'thematique', 'instance', 'idt', 'collectivite', 'mcoEntite', 'mcoResp', 'referent', 'sonum',
  'volMens', 'volAnn', 'usagers', 'typeDemarche', 'categorie', 'paiement', 'hebergement', 'progiciel', 'appMetier', 'codeCarto'];
const defAsc = k => !['idt', 'date'].includes(k); // ID et date : du plus récent au plus ancien par défaut

const FC = () => [].concat((M && M.filtres) || []);
const MC = () => [].concat((M && M.meta) || []);
const extraCols = () => [...new Set([M.groupe, ...FC(), ...MC()].filter(Boolean))];
const gv = (r, c) => (r.v[c] && r.v[c].length) ? r.v[c] : [NA];

function build(recs, m) {
  const EX = extraCols();
  ALL = recs.map(r => {
    const g = k => m[k] ? r[m[k]] : undefined;
    const v = {}; EX.forEach(c => v[c] = vals(c, r[c]));
    const o = {id: r.id, titre: txt(g('titre')), statut: txt(g('statut')) || '—', dg: txt(g('dg')), dir: txt(g('dir')),
      date: g('date'), dateFin: g('dateFin'), raw: r, f: {}, desc: txt(g('desc')), url: txt(g('url')), v};
    FK.forEach(k => o.f[k] = txt(g(k)));
    o.f.desc = o.desc; o.f.url = o.url; o.f.dg = o.dg; o.f.dir = o.dir; o.f.date = fd(o.date); o.f.dateFin = fd(o.dateFin);
    o.hay = [o.titre, o.statut, o.dg, o.dir, o.desc, ...Object.entries(r).filter(([k]) => k !== 'id').map(([, x]) => txt(x))].join(' ').toLowerCase();
    return o;
  });
}

// ---- Filtrage : chaque critère peut être ignoré (skip) pour calculer les effectifs des listes de filtres ----
const okF = (r, skip) => FC().every(c => c === skip || !(F.f[c] && F.f[c].size) || gv(r, c).some(x => F.f[c].has(x)));
// Si la colonne de l'histogramme est aussi un filtre, un clic sur une barre coche la valeur dans ce filtre ; sinon sélection propre à l'histogramme (F.b)
const inF = () => FC().includes(M.groupe);
const selG = () => inF() ? (F.f[M.groupe] || new Set()) : F.b;
const okB = r => inF() || !F.b.size || gv(r, M.groupe).some(x => F.b.has(x));
const okS = r => !F.s.size || F.s.has(r.statut);
const okQ = r => !F.q || r.hay.includes(F.q.toLowerCase());

const sortKeys = () => [{k:'statut', l:'Statut'}, {k:'titre', l:'Titre'},
  ...(M.idt ? [{k:'idt', l:'ID (récents en premier)'}] : []),
  ...(M.dg ? [{k:'dg', l:'DG propriétaire'}] : []), ...(M.dir ? [{k:'dir', l:'Direction propriétaire'}] : []),
  ...(M.date ? [{k:'date', l:'Date d’ouverture'}] : []),
  ...extraCols().map(c => ({k:'v:' + c, l:colLabel(c)}))];
function curSort() {
  const w = F.sort || S.sort || 'statut', n = w === 'sub' ? 'dir' : String(w).replace(/^m:/, 'v:');
  return sortKeys().some(x => x.k === n) ? n : 'statut';
}
function cmp(a, b, k) {
  if (k === 'statut') return rank(a.statut) - rank(b.statut) || a.statut.localeCompare(b.statut, 'fr') || a.titre.localeCompare(b.titre, 'fr');
  if (k === 'date') return ts(a.date) - ts(b.date);
  if (k === 'idt') return (Number(a.f.idt) || 0) - (Number(b.f.idt) || 0);
  if (k === 'titre' || k === 'dg' || k === 'dir') return nat(a[k] || '', b[k] || '');
  if (k.startsWith('v:')) { const c = k.slice(2); return nat((a.v[c] || []).join(', '), (b.v[c] || []).join(', ')); }
  return 0;
}
function visible() {
  const k = curSort();
  return ALL.filter(r => okF(r) && okB(r) && okS(r) && okQ(r))
    .sort((x, y) => (cmp(x, y, k) || x.titre.localeCompare(y.titre, 'fr')) * (F.asc ? 1 : -1));
}
function stats(rows) {
  const m = new Map(); rows.forEach(r => m.set(r.statut, (m.get(r.statut) || 0) + 1));
  return [...m].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], 'fr'));
}

function donut(rows) {
  const R = 70, C = 2 * Math.PI * R, tot = rows.length, st = stats(rows);
  let acc = 0;
  const segs = tot ? st.map(([s, n]) => {
    const len = n / tot * C, gap = st.length > 1 ? Math.min(2.5, len / 2) : 0;
    const o = `<circle class="seg${F.s.size && !F.s.has(s) ? ' dim' : ''}" data-a="s" data-v="${esc(s)}" cx="100" cy="100" r="${R}" stroke="${color(s)}" stroke-dasharray="${len - gap} ${C - len + gap}" stroke-dashoffset="${-acc}"><title>${esc(s)} : ${n} (${Math.round(n / tot * 100)} %)</title></circle>`;
    acc += len; return o;
  }).join('') : `<circle class="seg" cx="100" cy="100" r="${R}" stroke="var(--bd)"/>`;
  const n = F.s.size ? st.filter(x => F.s.has(x[0])).reduce((a, x) => a + x[1], 0) : tot;
  const lab = F.s.size ? (F.s.size === 1 ? [...F.s][0] : F.s.size + ' statuts') : S.itemLabel;
  return `<svg viewBox="0 0 200 200" role="img" aria-label="Répartition par ${esc(lcf(colLabel(M.statut)))}"><g transform="rotate(-90 100 100)">${segs}</g>
    <text class="dn" x="100" y="104">${n}</text><text class="dl" x="100" y="122">${esc(lab)}</text></svg>`;
}

function bars(rows) {
  const m = new Map();
  rows.forEach(r => gv(r, M.groupe).forEach(k => { const o = m.get(k) || {n: 0, s: {}};
    o.n++; o.s[r.statut] = (o.s[r.statut] || 0) + 1; m.set(k, o); }));
  const L = [...m];
  // « auto » : si toutes les valeurs sont des nombres (années…), ordre chronologique ; sinon du plus grand au plus petit
  const numeric = L.length > 0 && L.filter(([k]) => k !== NA).every(([k]) => /^\d+([.,]\d+)?$/.test(k.trim()));
  const byLabel = S.barSort === 'label' || (S.barSort !== 'count' && numeric);
  L.sort(byLabel ? (a, b) => nat(a[0], b[0]) : (a, b) => b[1].n - a[1].n || nat(a[0], b[0]));
  const mx = L.length ? Math.max(...L.map(x => x[1].n)) : 1;
  return L.map(([k, o]) => `<div class="br${selG().has(k) ? ' on' : ''}" data-a="b" data-v="${esc(k)}" title="${esc(k)}">
    <span class="bl">${esc(k)}</span><div class="bt">${Object.entries(o.s).sort((a, b) => rank(a[0]) - rank(b[0])).map(([s, n]) =>
      `<i style="width:${n / mx * 100}%;background:${color(s)}" title="${esc(s)} : ${n}"></i>`).join('')}</div><b>${o.n}</b></div>`).join('')
    || '<div class="empty">Aucune donnée</div>';
}

function dateLine(r) {
  if (r.statut.toLowerCase() === S.closedStatus.toLowerCase()) return r.dateFin ? 'Fermé le ' + fd(r.dateFin) : '';
  if (!r.date) return '';
  return (ts(r.date) * 1000 > Date.now() ? 'Ouverture prévue le ' : 'Ouvert le ') + fd(r.date);
}

function card(r) {
  const c = color(r.statut);
  const chips = MC().filter(k => r.v[k] && r.v[k].length).slice(0, 6).map(k => `<span title="${esc(colLabel(k))} : ${esc(r.v[k].join(', '))}"><em>${esc(colLabel(k))}</em>${esc(r.v[k].join(', '))}</span>`).join('');
  return `<article class="card" style="--c:${c}" data-a="card" data-v="${r.id}">
    <div class="ch"><span class="bg">${esc(r.statut)}</span><span class="cd" title="${esc(r.dir || r.dg)}">${esc(r.dir || r.dg)}</span></div>
    <h3 title="${esc(r.titre)}">${esc(r.titre || '(sans titre)')}</h3><p class="ds" title="${esc(r.desc)}">${esc(r.desc)}</p>
    <div class="cf"><div class="chips">${chips}</div><span class="cdl">${esc(dateLine(r))}</span>${/^https?:/i.test(r.url) ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">Voir en ligne</a>` : ''}</div></article>`;
}

// Contenu de la modale : [clé, libellé, accord (0 masc., 1 fém., 2 plur.), largeur sur 12 colonnes]
const SECT = [
  ['Présentation', [['desc', 'Description', 1, 12]]],
  ['Identité', [['idt', 'ID', 0, 2], ['collectivite', 'Collectivité', 1, 3], ['thematique', 'Thématique', 1, 4], ['instance', 'Instance Publik', 1, 3]]],
  ['Rattachement', [['dg', 'DG propriétaire', 1, 6], ['dir', 'Direction propriétaire', 1, 6]]],
  ['Responsabilités', [['referent', 'Référent métier', 0, 4], ['mcoEntite', 'Entité en charge du MCO', 1, 3], ['mcoResp', 'Responsable MCO', 0, 3], ['sonum', 'SoNum', 0, 2]]],
  ['Calendrier et volumétrie', [['date', 'Date d’ouverture', 1, 3], ['dateFin', 'Date de fermeture', 1, 3], ['volMens', 'Volumétrie mensuelle', 1, 3], ['volAnn', 'Volumétrie annuelle', 1, 3]]],
  ['Démarche', [['usagers', 'Usagers visés', 2, 3], ['typeDemarche', 'Type de la démarche', 0, 4], ['categorie', 'Catégorie', 1, 3], ['paiement', 'Paiement en ligne', 0, 2]]],
  ['Technique', [['hebergement', 'Mode d’hébergement', 0, 3], ['progiciel', 'Progiciel support', 0, 4], ['appMetier', 'Application métier', 1, 3], ['codeCarto', 'Code Carto SI', 0, 2]]]
];
const cut = (v, n) => v.length > n ? v.slice(0, n).trimEnd() + '…' : v;

function fieldVal(r, k, fem) {
  const v = r.f[k] || '';
  if (!v) return `<span class="nr">${k === 'dg' || k === 'dir' ? NA : 'Non renseigné' + ['', 'e', 's'][fem]}</span>`;
  if (k === 'desc') return `<span class="fdesc">${esc(v)}</span>`;   // description complète dans la fiche
  if (k === 'url') return /^https?:\/\//i.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener" title="${esc(v)}">${esc(cut(v.replace(/^https?:\/\/(www\.)?/i, ''), 46))}</a>` : esc(cut(v, 46));
  if (k === 'usagers') return v.split(', ').map(u => `<span class="ck">${esc(u)}</span>`).join('');
  if (k === 'paiement' && /^(oui|non)$/i.test(v)) return `<span class="dot ${/oui/i.test(v) ? 'y' : 'n'}"></span>${esc(v)}`;
  return esc(v);
}

function renderModal() {
  const m = $('#md'), r = ALL.find(x => x.id === MODAL);
  if (!r) { m.hidden = true; m.innerHTML = ''; return; }
  const had = !m.hidden;
  m.hidden = false;
  // Colonnes choisies pour le regroupement / les filtres / les pastilles et absentes des sections ci-dessus
  const fixed = new Set([...FK, 'titre', 'statut', 'dg', 'dir', 'desc', 'date', 'dateFin', 'url'].map(k => M[k]).filter(Boolean));
  const extra = extraCols().filter(c => !fixed.has(c));
  const extraSec = extra.length ? `<section><h3>Autres critères</h3><dl class="mg">${extra.map(c =>
    `<div class="mf" style="--s:3"><dt>${esc(colLabel(c))}</dt><dd>${r.v[c].length ? esc(r.v[c].join(', ')) : '<span class="nr">Non renseigné</span>'}</dd></div>`).join('')}</dl></section>` : '';
  m.innerHTML = `<div class="mp" role="dialog" aria-modal="true" aria-label="${esc(r.titre)}" style="--c:${color(r.statut)}">
    <div class="mh"><div><span class="bg">${esc(r.statut)}</span><h2>${esc(r.titre || '(sans titre)')}</h2>
    <p class="tt">${r.f.titreTech ? esc(r.f.titreTech) : '<span class="nr">Titre technique non renseigné</span>'}</p></div>
    <div class="ma">${/^https?:/i.test(r.url) ? `<a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Voir en ligne</a>`
      : '<span class="btn dis" role="link" aria-disabled="true" tabindex="0" title="Aucune URL renseignée pour ce téléservice">Voir en ligne</span>'}
    <button class="ib" data-a="close" aria-label="Fermer">✕</button></div></div>
    <div class="mb">${SECT.map(([t, fs]) => `<section><h3>${t}</h3><dl class="mg">${fs.map(([k, l, fem, sp]) =>
      `<div class="mf" style="--s:${sp}"><dt>${l}</dt><dd>${fieldVal(r, k, fem)}</dd></div>`).join('')}</dl></section>`).join('')}${extraSec}</div></div>`;
  if (!had) m.querySelector('button').focus();
}

// ---- Filtres multi-sélection ----
function renderFilters() {
  const fc = FC();
  $('#fl').innerHTML = fc.length ? fc.map(c => {
    const sel = [...(F.f[c] || [])];
    const t = !sel.length ? 'Tous' : sel.length <= 2 ? sel.join(', ') : sel.length + ' sélectionnés';
    return `<button class="fb${sel.length ? ' on' : ''}" data-a="ft" data-col="${esc(c)}" aria-haspopup="listbox" aria-expanded="${OPEN === c}">
      <span class="fn">${esc(colLabel(c))}</span><span class="fv">${esc(t)}</span><span aria-hidden="true">▾</span></button>`;
  }).join('') : '<span class="mu">Aucun filtre configuré (panneau Grist › Filtres)</span>';
}

function placePop() {
  const p = $('#pop'); if (!OPEN || p.hidden) return;
  const btn = [...document.querySelectorAll('.fb')].find(b => b.dataset.col === OPEN); if (!btn) return;
  const r = btn.getBoundingClientRect(), w = Math.min(320, innerWidth - 16);
  p.style.width = w + 'px';
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  p.style.top = (r.bottom + 4) + 'px';
  p.style.maxHeight = Math.max(200, innerHeight - r.bottom - 16) + 'px';
}

function renderPop() {
  const p = $('#pop');
  if (!OPEN || !M || !FC().includes(OPEN)) { OPEN = null; p.hidden = true; return; }
  const c = OPEN, set = F.f[c] || new Set();
  const cnt = new Map();   // effectifs : autres filtres, barres et statuts appliqués, mais pas ce filtre
  ALL.filter(r => okF(r, c) && okB(r) && okS(r)).forEach(r => new Set(gv(r, c)).forEach(x => cnt.set(x, (cnt.get(x) || 0) + 1)));
  const all = new Set(); ALL.forEach(r => gv(r, c).forEach(x => all.add(x)));
  const vs = [...all].sort(nat), q = PQ.trim().toLowerCase();
  const shown = vs.filter(x => !q || x.toLowerCase().includes(q));
  const pl = $('#pl'), top = pl.scrollTop, fv = document.activeElement && pl.contains(document.activeElement) ? document.activeElement.dataset.v : null;
  $('#pt').textContent = colLabel(c);
  $('#phw').hidden = vs.length <= 8;
  pl.innerHTML = shown.slice(0, 300).map(x => { const n = cnt.get(x) || 0;
    return `<label class="op${n ? '' : ' z'}"><input type="checkbox" data-a="opt" data-col="${esc(c)}" data-v="${esc(x)}"${set.has(x) ? ' checked' : ''}><span class="ol">${esc(x)}</span><em>${n}</em></label>`; }).join('')
    + (shown.length > 300 ? '<p class="mu" style="padding:6px 12px">Affinez la recherche pour voir la suite…</p>' : '')
    || '<p class="mu" style="padding:10px 12px">Aucune valeur</p>';
  pl.scrollTop = top;
  if (fv != null) { const el = [...pl.querySelectorAll('input')].find(i => i.dataset.v === fv); if (el) el.focus(); }
  p.hidden = false; placePop();
}

function render() {
  const app = $('#app');
  if (!M || !M.titre || !M.statut || !M.groupe) {
    app.innerHTML = '<div class="pn empty"><h2>Configuration requise</h2>Associez les colonnes « Titre », « Statut » et « Regroupement (histogramme) » dans le panneau de droite de Grist. Les colonnes « Filtres », « DG propriétaire » et « Direction propriétaire » sont à renseigner ensuite.</div>';
    return;
  }
  if (!$('#kp')) shell();
  document.documentElement.dataset.theme = S.theme;
  // Nettoyage des sélections devenues invalides si le mapping change
  const fc = FC();
  Object.keys(F.f).forEach(c => { if (!fc.includes(c)) delete F.f[c]; });
  if (F.bc !== M.groupe || inF()) { F.b.clear(); F.bc = M.groupe; }

  const f1 = ALL.filter(r => okF(r)), forDonut = f1.filter(okB), forBars = ALL.filter(r => okF(r, inF() ? M.groupe : undefined) && okS(r)), sel = forDonut.filter(okS);
  const rows = visible();
  $('#ttl').textContent = S.title;
  const chips = [];
  fc.forEach(c => [...(F.f[c] || [])].forEach(v => chips.push(['f', c, v, colLabel(c)])));
  [...F.b].forEach(v => chips.push(['b', '', v, colLabel(M.groupe)]));
  [...F.s].forEach(v => chips.push(['s', '', v, colLabel(M.statut)]));
  $('#sub').textContent = chips.length ? `${sel.length} sur ${ALL.length} ${S.itemLabel}` : `Vue d’ensemble — ${ALL.length} ${S.itemLabel}`;
  renderFilters();
  $('#act').innerHTML = chips.length ? chips.map(([t, c, v, l]) =>
    `<button class="fch" data-a="rm" data-t="${t}" data-col="${esc(c)}" data-v="${esc(v)}"><em>${esc(l)}</em> ${esc(v)} ✕</button>`).join('') +
    '<button class="fch rs" data-a="clear">Tout réinitialiser</button>' : '';
  const st = stats(forDonut), tot = forDonut.length;
  $('#kp').innerHTML = `<button class="kt" data-a="s" data-v="" style="--c:var(--ac)" title="Total ${esc(S.itemLabel)} : ${tot}"><b>${tot}</b><span>Total ${esc(S.itemLabel)}</span></button>` +
    st.map(([s, n]) => `<button class="kt${F.s.has(s) ? ' on' : ''}" data-a="s" data-v="${esc(s)}" style="--c:${color(s)}" title="${esc(s)} : ${n} (${tot ? Math.round(n / tot * 100) : 0} %)"><b>${n}</b><span>${esc(s)} · ${tot ? Math.round(n / tot * 100) : 0} %</span></button>`).join('');
  $('#dt').textContent = 'Répartition par ' + lcf(colLabel(M.statut));
  $('#donut').innerHTML = donut(forDonut);
  $('#bt').textContent = 'Répartition par ' + lcf(colLabel(M.groupe));
  $('#bars').innerHTML = bars(forBars); $('#bars').classList.toggle('hs', selG().size > 0);
  const sk = curSort();
  $('#so').innerHTML = sortKeys().map(x => `<option value="${esc(x.k)}"${x.k === sk ? ' selected' : ''}>Trier par : ${esc(x.l)}</option>`).join('');
  $('#dir').textContent = F.asc ? '↑' : '↓';
  $('#cnt').textContent = `${rows.length} ${S.itemLabel}`;
  $('#cards').innerHTML = rows.slice(0, F.lim).map(card).join('') || '<div class="empty">Aucun résultat pour ces filtres.</div>';
  $('#more').hidden = rows.length <= F.lim;
  renderPop();
  if (MODAL !== null) renderModal();
}

function shell() {
  $('#app').innerHTML = `<header class="hd"><div class="hdt"><h1 id="ttl"></h1><p class="mu" id="sub"></p></div>
    <div class="hdr"><div class="fl" id="fl" role="group" aria-label="Filtres"></div>
    <button class="ib" data-a="gear" title="Paramètres du widget" aria-label="Paramètres">⚙</button></div></header>
    <section class="act" id="act"></section>
    <section class="kp" id="kp"></section>
    <section class="row"><div class="pn"><h2 id="dt"></h2><div class="donut" id="donut"></div></div>
    <div class="pn"><h2 id="bt"></h2><div class="bars" id="bars"></div></div></section>
    <section class="pn"><div class="tb"><input id="q" type="search" placeholder="Rechercher un service, un référent…">
    <select id="so"></select><button class="ib" id="dir" data-a="dir" title="Inverser le tri"></button>
    <span class="cnt" id="cnt"></span></div>
    <div class="cards" id="cards"></div><button id="more" data-a="more">Afficher plus</button></section>
    <aside id="set" hidden></aside><div class="ov" id="md" data-a="close" hidden></div>
    <div class="pop" id="pop" hidden role="dialog" aria-label="Choix des valeurs"><div class="pt" id="pt"></div>
    <div class="ph" id="phw"><input id="pq" type="search" placeholder="Rechercher dans la liste…"></div>
    <div class="pl" id="pl"></div>
    <div class="pf"><button data-a="pclear">Effacer</button><button class="pr" data-a="pclose">Fermer</button></div></div>`;
  $('#q').oninput = e => { F.q = e.target.value; F.lim = 48; render(); };
  $('#so').onchange = e => { F.sort = e.target.value; F.asc = defAsc(F.sort); render(); };
  $('#pq').oninput = e => { PQ = e.target.value; renderPop(); };
}

function openSet() {
  const a = $('#set'); a.hidden = !SET; if (!SET) return;
  const sts = [...new Set([...ORDER, ...ALL.map(r => r.statut)])];
  const keys = sortKeys(), cols = [...new Set([M.statut, ...extraCols()])];
  const f = (k, l) => `<label>${l}<input type="text" data-k="${k}" value="${esc(S[k])}"></label>`;
  const opt = (v, l, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${l}</option>`;
  a.innerHTML = `<div class="hd"><h2 style="flex:1;margin:0">Paramètres</h2><button class="ib" data-a="gear">✕</button></div>
    ${f('title', 'Titre du tableau de bord')}${f('itemLabel', 'Nom des éléments (ex. téléservices)')}${f('closedStatus', 'Statut considéré comme « fermé »')}
    <label>Thème<select data-k="theme">${opt('auto', 'Automatique', S.theme)}${opt('light', 'Clair', S.theme)}${opt('dark', 'Sombre', S.theme)}</select></label>
    <label>Tri des cartes par défaut<select data-k="sort">${keys.map(x => opt(esc(x.k), esc(x.l), S.sort)).join('')}</select></label>
    <label>Ordre des barres de l’histogramme<select data-k="barSort">${opt('auto', 'Automatique (chronologique pour des années, sinon par effectif)', S.barSort)}${opt('count', 'Par effectif décroissant', S.barSort)}${opt('label', 'Par libellé (ordre naturel)', S.barSort)}</select></label>
    <label>Clic sur une barre de l’histogramme<select data-k="barMode">${opt('single', 'Une seule barre à la fois', S.barMode)}${opt('multi', 'Plusieurs barres cumulables', S.barMode)}</select></label>
    <h2>Libellés des colonnes</h2><p class="mu" style="margin:0">Laissez vide pour utiliser le nom déduit de la colonne.</p>
    ${cols.map(c => `<label>Colonne « ${esc(c)} »<input type="text" data-l="${esc(c)}" value="${esc((S.labels || {})[c] || '')}" placeholder="${esc(pretty(c))}"></label>`).join('')}
    <h2>Couleurs des statuts</h2><div class="cg">${sts.map(s => `<label>${esc(s)}<input type="color" data-c="${esc(s)}" value="${color(s)}"></label>`).join('')}</div>
    <button class="fch" data-a="reset">Réinitialiser les réglages</button>`;
}

function persist() { try { grist.setOptions({...S}); } catch (e) {} }
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.k) { S[t.dataset.k] = t.value; if (t.dataset.k === 'sort') { F.sort = null; F.asc = defAsc(S.sort); } }
  else if (t.dataset.c) S.colors = {...S.colors, [t.dataset.c]: t.value};
  else if (t.dataset.l !== undefined) { const l = {...S.labels}; if (t.value.trim()) l[t.dataset.l] = t.value; else delete l[t.dataset.l]; S.labels = l; }
  else return;
  persist(); render();
});
document.addEventListener('change', e => {
  const t = e.target; if (t.dataset.a !== 'opt') return;
  const c = t.dataset.col, v = t.dataset.v, s = F.f[c] || (F.f[c] = new Set());
  t.checked ? s.add(v) : s.delete(v);
  if (!s.size) delete F.f[c];
  F.lim = 48; render();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (OPEN) { OPEN = null; renderPop(); renderFilters(); }
  else if (MODAL !== null) { MODAL = null; renderModal(); }
});
window.addEventListener('scroll', placePop);
window.addEventListener('resize', placePop);
const tog = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
document.addEventListener('click', e => {
  if (OPEN && !e.target.closest('#pop') && !e.target.closest('[data-a="ft"]')) { OPEN = null; renderPop(); renderFilters(); }
  const t = e.target.closest('[data-a]'); if (!t) return;
  const a = t.dataset.a, v = t.dataset.v, c = t.dataset.col;
  if (a === 'opt') return;   // géré par l'événement « change »
  if (a === 'close') { if (e.target !== t && !e.target.closest('button')) return; MODAL = null; renderModal(); return; }
  if (a === 'ft') { OPEN = OPEN === c ? null : c; PQ = ''; $('#pq').value = ''; renderFilters(); renderPop(); if (OPEN && !$('#phw').hidden) $('#pq').focus(); return; }
  if (a === 'pclose') { OPEN = null; renderPop(); renderFilters(); return; }
  if (a === 'pclear') { delete F.f[OPEN]; F.lim = 48; render(); return; }
  if (a === 'rm') { const s = t.dataset.t === 'f' ? F.f[c] : t.dataset.t === 'b' ? F.b : F.s; if (s) s.delete(v); if (t.dataset.t === 'f' && s && !s.size) delete F.f[c]; F.lim = 48; }
  else if (a === 'clear') { F.f = {}; F.b.clear(); F.s.clear(); F.lim = 48; }
  else if (a === 's') { if (!v) F.s.clear(); else tog(F.s, v); F.lim = 48; }
  else if (a === 'b') { const g = M.groupe, s = inF() ? (F.f[g] || (F.f[g] = new Set())) : F.b; if (S.barMode === 'multi') tog(s, v);
    else { const only = s.size === 1 && s.has(v); s.clear(); if (!only) s.add(v); }   // une seule barre : un 2e clic désélectionne
    if (inF() && !s.size) delete F.f[g]; F.lim = 48; }
  else if (a === 'dir') F.asc = !F.asc;
  else if (a === 'more') F.lim += 48;
  else if (a === 'gear') { SET = !SET; openSet(); return; }
  else if (a === 'reset') { S = {...DEF}; persist(); render(); openSet(); return; }
  else if (a === 'card') { if (e.target.closest('a')) return; CUR = MODAL = +v; try { grist.setCursorPos({rowId: CUR}); } catch (_) {} renderModal(); }
  render();
});

grist.ready({requiredAccess: 'read table', columns: [
  {name: 'titre', title: 'Titre (carte)', type: 'Any', description: 'Nom affiché en titre de chaque carte'},
  {name: 'statut', title: 'Statut (camembert)', type: 'Any', description: 'Colonne qui découpe le camembert'},
  {name: 'groupe', title: 'Regroupement (histogramme)', type: 'Any', description: 'Colonne comptée dans l’histogramme : DG, direction, SoNum, année…'},
  {name: 'filtres', title: 'Filtres (multi-sélection)', type: 'Any', optional: true, allowMultiple: true, description: 'Une liste de filtres à cases à cocher par colonne choisie'},
  {name: 'dg', title: 'DG propriétaire', type: 'Any', optional: true, description: 'Toujours affichée dans la fiche détaillée'},
  {name: 'dir', title: 'Direction propriétaire', type: 'Any', optional: true, description: 'Affichée sur les cartes et dans la fiche détaillée'},
  {name: 'desc', title: 'Description', type: 'Any', optional: true},
  {name: 'date', title: 'Date d’ouverture', type: 'Any', optional: true},
  {name: 'dateFin', title: 'Date de fermeture (Date d’arrêt)', type: 'Any', optional: true},
  {name: 'url', title: 'Lien (URL)', type: 'Any', optional: true},
  {name: 'titreTech', title: 'Titre technique', type: 'Any', optional: true},
  {name: 'idt', title: 'ID (tri du plus récent au plus ancien)', type: 'Any', optional: true},
  {name: 'collectivite', title: 'Collectivité', type: 'Any', optional: true},
  {name: 'thematique', title: 'Thématique', type: 'Any', optional: true},
  {name: 'instance', title: 'Instance Publik', type: 'Any', optional: true},
  {name: 'referent', title: 'Référent métier', type: 'Any', optional: true},
  {name: 'mcoEntite', title: 'Entité en charge du MCO', type: 'Any', optional: true},
  {name: 'mcoResp', title: 'Responsable MCO', type: 'Any', optional: true},
  {name: 'sonum', title: 'SoNum', type: 'Any', optional: true},
  {name: 'volMens', title: 'Volumétrie mensuelle', type: 'Any', optional: true},
  {name: 'volAnn', title: 'Volumétrie annuelle', type: 'Any', optional: true},
  {name: 'usagers', title: 'Usagers visés', type: 'Any', optional: true},
  {name: 'typeDemarche', title: 'Type de la démarche', type: 'Any', optional: true},
  {name: 'categorie', title: 'Catégorie', type: 'Any', optional: true},
  {name: 'paiement', title: 'Paiement en ligne', type: 'Any', optional: true},
  {name: 'hebergement', title: 'Mode d’hébergement', type: 'Any', optional: true},
  {name: 'progiciel', title: 'Progiciel support', type: 'Any', optional: true},
  {name: 'appMetier', title: 'Application métier', type: 'Any', optional: true},
  {name: 'codeCarto', title: 'Code Carto SI', type: 'Any', optional: true},
  {name: 'meta', title: 'Infos complémentaires (pastilles)', type: 'Any', optional: true, allowMultiple: true, description: 'Colonnes affichées en pastilles sur les cartes et triables'}
]});
grist.onOptions(o => { S = {...DEF, ...(o || {})}; if (!F.sort) F.asc = defAsc(S.sort); if (M) render(); });
grist.onRecords((recs, m) => { M = m; if (m && m.titre && m.statut && m.groupe) build(recs, m); render(); });
grist.onRecord(r => { CUR = r ? r.id : null; });
