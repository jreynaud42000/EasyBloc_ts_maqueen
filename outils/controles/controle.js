// controle.js : controles automatiques d'EasyBloc micro:bit (dec. 2026), utilises par les agents de .claude/agents.
//     node outils/controles/controle.js [fiches | anglais | exercices] [tout] [depuis=<commit>]
// Sans nom de controle : les trois. « tout » : listes completes (40 lignes sinon). « depuis » : commit de depart pour
// chercher les traductions retirees mais encore utiles (HEAD par defaut : modifications pas encore validees).
// Limites : ne lit pas les libelles passes par un tableau ou une variable, ni les textes de bandeau.js, tuto.js,
// index.html ou du simulateur ; ne juge ni le sens, ni les accords.
// Lecture seule : ne modifie aucun fichier. « ERREUR » = a corriger ; « A VOIR » = a juger par une personne ou un agent.
// Code de sortie 1 s'il y a au moins une ERREUR.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RACINE = path.join(__dirname, '..', '..');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8').replace(/\r\n/g, '\n');
const existe = f => fs.existsSync(path.join(RACINE, f));
const charger = f => { const w = {}; vm.runInNewContext(lire(f), { window: w, console }); return w; };
let erreurs = 0;
const ARGS = process.argv.slice(2), MAX = ARGS.includes('tout') ? Infinity : 40;
const DEPUIS = (ARGS.find(x => x.startsWith('depuis=')) || 'depuis=HEAD').slice(7);
function bilan(niveau, titre, liste) {
    if (niveau === 'ERREUR') erreurs += liste.length;
    console.log((liste.length ? niveau : 'ok') + ' : ' + titre + ' (' + liste.length + ')');
    liste.slice(0, MAX).forEach(x => console.log('    - ' + x));
    if (liste.length > MAX) console.log('    ... et ' + (liste.length - MAX) + ' autres');
}
const un = lire('un.js');
const definis = new Set([...un.matchAll(/Blockly\.Blocks\[['"]([^'"]+)['"]\]\s*=/g)].map(m => m[1]));
const menu = new Set([...un.matchAll(/"kind":\s*"block",\s*"type":\s*"([^"]+)"/g)].map(m => m[1]));
const categories = new Set([...un.matchAll(/"kind":\s*"category",\s*"name":\s*"([^"]+)"/g)].map(m => m[1]));
categories.add('Radio').add('Robots');   // noms donnes au lancement par reordonnerToolbox (un.js)
/** Aide courte de un.js (« type: "texte", »), affichee quand le bloc n'a pas de fiche. */
const aideCourte = t => { const m = new RegExp('^        ' + t + ':\\s*(?=["\'])', 'm').exec(un); return m ? litteral(un, m.index + m[0].length) : null; };
const titres = new Set([...un.matchAll(/"kind":\s*"label",\s*"text":\s*"([^"]+)"/g)].map(m => m[1]));
// Blocs fournis par Blockly (boucles, logique, variables...) ou fabriques par une boucle : la forme type: '...' suffit.
const blockly = lire('lib/blockly/blocks_compressed.js');
const connu = t => blockly.includes(t) || definis.has(t) || menu.has(t) || un.includes("'" + t + "'") || un.includes('"' + t + '"');
/** Types de blocs cites dans un programme au format Blockly, ou dans une regle (« bloc », « dans », « ancetre »). */
function types(o, acc = new Set()) {
    if (Array.isArray(o)) o.forEach(x => types(x, acc));
    else if (o && typeof o === 'object') {
        if (typeof o.type === 'string') acc.add(o.type);
        Object.entries(o).forEach(([k, v]) => { if (k !== 'fields' && k !== 'extraState') types(v, acc); });
    }
    return acc;
}
/** Copie du site : meme contenu que le fichier d'origine. */
const copies = fichiers => fichiers.filter(f => !existe('site_web/' + f) ||
    !fs.readFileSync(path.join(RACINE, f)).equals(fs.readFileSync(path.join(RACINE, 'site_web', f))));
const pages = d => fs.readdirSync(path.join(RACINE, d)).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5));

function fiches() {
    const FR = charger('outils/fiches/fiches-data.js').FICHES, EN = charger('outils/fiches/fiches-data-en.js').FICHES_EN;
    const ids = FR.map(f => f.t), pf = new Set(pages('aide')), pe = new Set(pages('aide/en'));
    const vus = new Set();
    bilan('ERREUR', 'fiche decrite deux fois dans fiches-data.js', ids.filter(t => vus.has(t) || !vus.add(t)));
    bilan('A VOIR', 'bloc du menu sans fiche ni aide courte (infobulle seulement)', [...menu].filter(t => !pf.has(t) && !aideCourte(t)));
    bilan('A VOIR', 'bloc du menu sans fiche (aide courte seulement)', [...menu].filter(t => !pf.has(t) && aideCourte(t)));
    bilan('ERREUR', 'fiche francaise sans fiche anglaise', [...pf].filter(t => !pe.has(t)));
    bilan('ERREUR', 'fiche decrite mais page absente', ids.filter(t => !pf.has(t) || !pe.has(t)));
    bilan('ERREUR', 'fiche sans texte anglais (fiches-data-en.js)', ids.filter(t => !EN[t]));
    bilan('ERREUR', 'texte anglais sans fiche francaise', Object.keys(EN).filter(t => !ids.includes(t)));
    bilan('ERREUR', 'fiche d\'un bloc inconnu de un.js', ids.filter(t => !connu(t)));
    bilan('ERREUR', 'champ obligatoire vide (titre, sert, util, legende)',
        FR.flatMap(f => ['titre', 'sert', 'util', 'legende'].filter(c => !f[c] || !f[c].length).map(c => f.t + ' : ' + c)));
    bilan('ERREUR', 'nombre de points different entre le francais et l\'anglais',
        FR.filter(f => EN[f.t]).flatMap(f => ['util', 'savoir'].filter(c => [].concat(f[c] || []).length !== [].concat(EN[f.t][c] || []).length).map(c => f.t + ' : ' + c)));
    bilan('ERREUR', 'exemple avec un bloc inconnu', FR.flatMap(f => [...types(f.exemple || [])].filter(t => !connu(t)).map(t => f.t + ' : ' + t)));
    const texte = h => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const page = (d, t) => texte(lire(d + t + '.html'));
    const perimee = (f, d, x) => [x.titre, ...[].concat(x.sert || [], x.util || [], x.savoir || [], x.legende || [])]
        .some(p => !page(d, f.t).includes(texte(String(p).replace(/\*\*/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))));
    bilan('ERREUR', 'page francaise pas regeneree apres un changement de texte', FR.filter(f => pf.has(f.t) && perimee(f, 'aide/', f)).map(f => f.t));
    bilan('ERREUR', 'page anglaise pas regeneree apres un changement de texte', FR.filter(f => EN[f.t] && pe.has(f.t) && perimee(f, 'aide/en/', EN[f.t])).map(f => f.t));
    bilan('ERREUR', 'copie du site differente', copies([...pf].map(t => 'aide/' + t + '.html').concat([...pe].map(t => 'aide/en/' + t + '.html'))));
    // Titre « jouer la note … sur … » : chaque morceau doit etre un texte de bloc de un.js (bloc renomme sans sa fiche ?)
    const morceaux = f => f.titre.split(/…|\(|\)|:|\d+/).map(x => x.trim()).filter(x => /[a-zà-ÿ]{3}/i.test(x));
    bilan('A VOIR', 'titre de fiche avec des mots absents de un.js (bloc renomme ?)', FR.filter(f => definis.has(f.t)).flatMap(f => morceaux(f).filter(x => !un.includes(x) && !un.includes(x.replace(/'/g, "\\'"))).map(x => f.t + ' : « ' + x + ' »')));
    bilan('A VOIR', 'page sans description dans fiches-data.js', [...pf].filter(t => !ids.includes(t)));
}

/** Chaines litterales accolees (« "a" + "b" ») lues a partir de la position i ; null si autre chose qu'un texte. */
function litteral(s, i) {
    let r = '';
    for (;;) {
        const m = /^\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')\s*/.exec(s.slice(i, i + 4000));
        if (!m) return null;
        r += vm.runInNewContext(m[1]);
        i += m[0].length;
        if (s[i] === '+') { i++; continue; }
        return /[,)\]]/.test(s[i]) ? r : null;
    }
}
function anglais() {
    const brut = lire('langue-en.js'), D = charger('langue-en.js').DICO_EN;
    const cles = Object.keys(D), serre = t => t.replace(/\s+/g, ' ').trim(), set = new Set(cles.map(serre));
    const lettres = t => /[a-zà-ÿ]{2}/i.test(t.replace(/\{\w+\}/g, ''));
    // Doublons : la derniere ligne l'emporte en silence
    const vus = {}, doubles = [];
    for (const m of brut.matchAll(/^\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*:/gm)) {
        const c = vm.runInNewContext(m[1]);
        if (vus[c]) doubles.push(c.slice(0, 100)); vus[c] = 1;
    }
    bilan('ERREUR', 'texte francais traduit deux fois', doubles);
    bilan('ERREUR', 'traduction vide', cles.filter(c => !String(D[c]).trim()));
    // Cle retiree depuis le commit de depart alors que le texte francais exact est encore dans le code
    let avant = {};
    try {
        const w = {};
        vm.runInNewContext(require('child_process').execFileSync('git', ['show', DEPUIS + ':langue-en.js'], { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 26 }), { window: w });
        avant = w.DICO_EN;
    } catch (erreur) { bilan('ERREUR', 'commit de depart illisible', [DEPUIS]); }
    const sources = fs.readdirSync(RACINE).filter(f => /\.(js|json|html)$/.test(f) && f !== 'langue-en.js').map(f => [f, lire(f)]);
    const cite = (s, c) => ['"', "'", '`'].some(q => { const t = c.split(q).join('\\' + q); return [t, ' ' + t, t + ' ', ' ' + t + ' '].some(x => s.includes(q + x + q)); }) || s.includes('>' + c + '<');
    bilan('ERREUR', 'traduction retiree depuis ' + DEPUIS + ' mais texte encore utilise', Object.keys(avant).filter(c => !(c in D))
        .map(c => [c, sources.filter(([, s]) => cite(s, c)).map(([f]) => f)]).filter(([, f]) => f.length).map(([c, f]) => c.slice(0, 90) + ' (' + f.join(', ') + ')'));
    const reperes = t => (String(t).match(/\{\w+\}/g) || []).sort().join();
    bilan('ERREUR', 'reperes {x} differents entre le francais et l\'anglais', cles.filter(c => c.indexOf('html:') && reperes(c) !== reperes(D[c])).map(c => c.slice(0, 100)));
    // Textes des blocs, infobulles et menu
    const textes = new Set([...categories, ...titres]);
    for (const m of un.matchAll(/(?:appendField|setTooltip)\(/g)) { const t = litteral(un, m.index + m[0].length); if (t) textes.add(t); }
    for (const m of un.matchAll(/new Blockly\.FieldDropdown\(\[([\s\S]*?)\]\s*\)/g)) {
        for (const o of m[1].matchAll(/\[\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*,/g)) textes.add(vm.runInNewContext(o[1]));
    }
    bilan('A VOIR', 'texte de bloc, infobulle ou menu sans traduction (nom propre ou broche : normal)', [...textes].filter(t => lettres(t) && !set.has(serre(t))));
    const fiche = new Set(pages('aide/en'));
    bilan('ERREUR', 'aide courte sans traduction (bloc sans fiche)', [...menu].filter(t => !fiche.has(t)).map(t => [t, aideCourte(t)])
        .filter(([, x]) => x && !set.has(serre(x))).map(([t, x]) => t + ' : ' + x.slice(0, 90)));
    const ex = JSON.parse(lire('exercices.json')), manque = [];
    for (const n of ex.niveaux) {
        // « Kitronik — STOP:bit » : noms propres, rien a traduire
        for (const t of [n.titre, n.notion]) if (t && !/^Kitronik — \S+:bit$/.test(t) && !set.has(serre(t))) manque.push('niveau ' + n.id + ' : ' + t);
        for (const e of n.exercices) for (const t of [e.titre, e.consigne.split('\n\n')[0], ...(e.indices || [])]) if (t && !set.has(serre(t))) manque.push(e.id + ' : ' + t.slice(0, 120));
    }
    bilan('ERREUR', 'texte d\'exercice sans traduction exacte', manque);
    bilan('A VOIR', 'traduction identique au francais (3 mots ou plus)', cles.filter(c => D[c] === c && c.trim().split(/\s+/).length > 2).map(c => c.slice(0, 100)));
    bilan('A VOIR', 'lettres accentuees dans l\'anglais (mot francais oublie ?)', cles.filter(c => /[àâçèéêëîïôùû]/i.test(String(D[c]).replace(/caf[eé]|É?l[eè]ve/g, '')) && c.indexOf('html:')).map(c => String(D[c]).slice(0, 110)));
    bilan('A VOIR', 'orthographe americaine (le projet suit l\'anglais britannique)', cles.filter(c => /\b(color|colors|center|analog|gray|behavior|meters?|liters?|customize|program+ing language)\b/i.test(String(D[c]).replace(/\b\w+[._]\w+/g, ''))).map(c => String(D[c]).slice(0, 110)));
    bilan('ERREUR', 'copie du site differente', copies(['langue-en.js', 'langue.js']));
}

function exercices() {
    const d = JSON.parse(lire('exercices.json')), tous = d.niveaux.flatMap(n => n.exercices.map(e => Object.assign({ n }, e)));
    const ids = new Set(tous.map(e => e.id)), vus = new Set();
    bilan('ERREUR', 'identifiant en double', [...d.niveaux.map(n => 'niveau ' + n.id), ...tous.map(e => e.id)].filter(i => vus.has(i) || !vus.add(i)));
    bilan('ERREUR', 'champ obligatoire vide (titre, consigne, regle)', tous.flatMap(e => ['titre', 'consigne', 'regle'].filter(c => !e[c]).map(c => e.id + ' : ' + c)));
    bilan('ERREUR', 'nombre d\'indices different de 3', tous.filter(e => (e.indices || []).length !== 3).map(e => e.id + ' : ' + (e.indices || []).length));
    bilan('ERREUR', '« apres » designe un exercice inconnu', d.niveaux.filter(n => n.apres && !ids.has(n.apres)).map(n => n.id + ' : ' + n.apres));
    const exts = new Set([...un.matchAll(/\{\s*nom:\s*'([^']+)'/g)].map(m => m[1]));
    bilan('ERREUR', 'extension inconnue', d.niveaux.flatMap(n => (n.extensions || []).filter(x => !exts.has(x)).map(x => n.id + ' : ' + x)));
    const regle = (r, acc = []) => {
        if (Array.isArray(r)) r.forEach(x => regle(x, acc));
        else if (typeof r === 'string') acc.push(r);
        else if (r) { [].concat(r.bloc || [], r.dans || [], r.ancetre || []).forEach(t => acc.push(t)); regle(r.tous, acc); regle(r.ou, acc); regle(r.contient, acc); }
        return acc;
    };
    bilan('ERREUR', 'regle avec un bloc inconnu', tous.flatMap(e => regle(e.regle).filter(t => !connu(t)).map(t => e.id + ' : ' + t)));
    bilan('ERREUR', 'solution ou depart avec un bloc inconnu', tous.flatMap(e => [...types(e.solution), ...types(e.depart)].filter(t => !connu(t)).map(t => e.id + ' : ' + t)));
    bilan('ERREUR', 'exercice sans solution (ni plan de reseau, ni code a reproduire)', tous.filter(e => !e.solution && !e.solution_reseau && !JSON.stringify(e.regle || {}).includes('"reseau"')).map(e => e.id));
    // Categories citees : « catégorie « X » », « X » › « Y »
    const noms = new Set([...categories, ...titres]), cites = [];
    for (const e of tous) for (const t of [e.consigne, ...(e.indices || [])]) {
        for (const m of t.matchAll(/catégories? « ([^»]+) »|« ([^»]+) » (?:›|>) « ([^»]+) »/g)) m.slice(1).filter(Boolean).forEach(c => { if (!c.split(/ (?:›|>) /).every(x => noms.has(x.trim()))) cites.push(e.id + ' : « ' + c + ' »'); });
    }
    bilan('A VOIR', 'categorie citee absente du menu actuel (menu renomme ?)', cites);
    bilan('ERREUR', 'copie du site differente', copies(['exercices.json', 'exercices.js', 'seances.js']));
    console.log('Reste a faire dans l\'editeur : verifier-solutions.js (chaque solution valide sa propre regle).');
}

const choix = ARGS.find(x => x !== 'tout' && !x.startsWith('depuis=')), CONTROLES = { fiches, anglais, exercices };
if (choix && !CONTROLES[choix]) { console.error('Controle inconnu : ' + choix); process.exit(2); }
for (const n of choix ? [choix] : Object.keys(CONTROLES)) { console.log('\n== ' + n + ' =='); CONTROLES[n](); }
console.log('\n' + erreurs + ' erreur(s).');
process.exit(erreurs ? 1 : 0);
