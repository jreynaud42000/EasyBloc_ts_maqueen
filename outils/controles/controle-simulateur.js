// controle-simulateur.js : le simulateur et le dessin du montage suivent-ils les blocs ? (dec. 2026)
//     node outils/controles/controle-simulateur.js
// Compare : les fonctions des pilotes (un.js, code de la carte) et leurs substituts (index.html, code du simulateur) ;
// les blocs du menu et les modules dessines (montage.js) ; les broches lues par le montage et les champs des blocs.
// Lecture seule. « ERREUR » = a corriger ; « A VOIR » = a juger. Code de sortie 1 s'il y a au moins une ERREUR.
// Limites : compare les noms, les parametres et les multiplications, pas le deroulement. Le reste se lit, ou s'essaie dans
// l'editeur (verifier-blocs.js : verifierSimulateur).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const lire = f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8').replace(/\r\n/g, '\n');
const un = lire('un.js'), page = lire('index.html'), montage = lire('montage.js');
let erreurs = 0;
function bilan(niveau, titre, liste) {
    if (niveau === 'ERREUR') erreurs += liste.length;
    console.log((liste.length ? niveau : 'ok') + ' : ' + titre + ' (' + liste.length + ')');
    liste.forEach(x => console.log('    - ' + x));
}
const params = t => t.replace(/"/g, "'").split(',').map(x => x.trim()).filter(x => x && x !== 'self').map(x => x.split('=').map(y => y.trim()));

// ---------- Pilotes de la carte et substituts du simulateur ----------
const python = page.slice(page.indexOf('<script type="text/python">'));
const carte = new Map(), simu = new Map();
for (const m of un.matchAll(/^\s*['"`]def (_\w+)\(([^)]*)\):/gm)) if (!carte.has(m[1])) carte.set(m[1], params(m[2]));
for (const m of python.matchAll(/^    def (_\w+)\(([^)]*)\):/gm)) simu.set(m[1], params(m[2]));
const env = new Set([...python.matchAll(/'(_\w+)'\s*:/g), ...python.matchAll(/env\['(_\w+)'\]/g)].map(m => m[1]));
// Fonctions appelees par le code des blocs (hors definitions des pilotes)
const appelees = new Set();
un.split('\n').forEach(l => { if (!/^\s*['"`]\s*(def|class) /.test(l)) for (const m of l.matchAll(/(_[a-z]\w+)\(/g)) appelees.add(m[1]); });
bilan('A VOIR', 'fonction de pilote sans substitut dans le simulateur (normal si le pilote y est execute tel quel)',
    [...carte.keys()].filter(n => !simu.has(n) && !env.has(n) && !/__/.test(n)));
bilan('ERREUR', 'substitut ecrit mais absent de l\'environnement du programme (env)',
    [...simu.keys()].filter(n => carte.has(n) && !env.has(n)));
const ecart = (a, b) => {
    const obligatoires = l => l.filter(p => p.length === 1 && !p[0].startsWith('*')).length;
    if (b.some(p => p[0].startsWith('*'))) return false;
    return a.length !== b.length || obligatoires(a) !== obligatoires(b);
};
const texte = l => '(' + l.map(p => p.join('=')).join(', ') + ')';
bilan('ERREUR', 'parametres differents entre la carte et le simulateur',
    [...carte].filter(([n, p]) => simu.has(n) && ecart(p, simu.get(n))).map(([n, p]) => n + ' : carte ' + texte(p) + ', simulateur ' + texte(simu.get(n))));
bilan('A VOIR', 'valeur par defaut differente entre la carte et le simulateur',
    [...carte].filter(([n, p]) => simu.has(n) && !ecart(p, simu.get(n))).flatMap(([n, p]) => p.map((x, i) => [x, simu.get(n)[i]])
        .filter(([x, y]) => y && x[1] !== y[1]).map(([x, y]) => n + ' : ' + x.join('=') + ' / ' + y.join('='))));
// Constantes des formules (« * 1000 », « / 1023 », « 300 ») : comparees dans les fonctions courtes de meme nom
const corpsPy = (t, debut, cite) => { const l = t.slice(debut).split('\n'), r = [l[0].replace(/^.*?\):/, '')], marge = /^\s*/.exec(l[0])[0].length;
    for (const x of l.slice(1, 40)) {
        const s = cite ? (/^\s*['"`](.*)['"`],?\s*$/.exec(x) || [])[1] : x.slice(marge);
        if (s === undefined || (s.trim() && !/^\s/.test(s))) break;
        r.push(s);
    }
    return r.join('\n').replace(/#.*$/gm, ''); };
const formules = c => [...new Set((c.match(/[*\/]\s*\d+(\.\d+)?/g) || []).map(x => x.replace(/\s+/g, '')))].sort();
const ecarts = [];
for (const m of un.matchAll(/^\s*['"`]def (_\w+)\([^)]*\):/gm)) {
    const s = new RegExp('^    def ' + m[1] + '\\(', 'm').exec(python);
    if (!s || ecarts.some(x => x.startsWith(m[1] + ' '))) continue;
    const a = formules(corpsPy(un, m.index + /^\s*/.exec(m[0])[0].length, true)), b = formules(corpsPy(python, s.index, false));
    if (b.length && a.join() !== b.join()) ecarts.push(m[1] + ' : carte ' + (a.join(' ') || 'aucune') + ', simulateur ' + b.join(' '));
}
bilan('A VOIR', 'multiplications et divisions differentes entre la carte et le simulateur (unite ou echelle ?)', ecarts);
bilan('A VOIR', 'substitut sans effet (« pass » seul) : l\'eleve ne voit rien dans le simulateur',
    [...python.matchAll(/^    def (_\w+)\([^)]*\):\s*pass\s*$/gm)].map(m => m[1]).filter(n => carte.has(n)));

// ---------- Blocs et modules du montage ----------
const menu = [...new Set([...un.matchAll(/"kind":\s*"block",\s*"type":\s*"([^"]+)"/g)].map(m => m[1]))];
const debut = montage.indexOf('const MODULES = ['), modules = vm.runInNewContext(montage.slice(debut + 16, montage.indexOf('\n];', debut) + 2));
bilan('ERREUR', 'bloc materiel du menu sans module dessine dans le montage',
    menu.filter(t => /^(grove_|servo_)/.test(t) && !modules.some(m => m.motif.test(t))));
bilan('A VOIR', 'module du montage qui ne correspond a aucun bloc du menu', modules.filter(m => !menu.some(t => m.motif.test(t))).map(m => m.nom + ' ' + m.motif));
const corps = t => { const i = un.search(new RegExp("Blockly\\.Blocks\\[['\"]" + t + "['\"]\\]\\s*=")); if (i < 0) return null; const j = un.indexOf('Blockly.Blocks[', i + 10); return un.slice(i, j < 0 ? i + 4000 : j); };
bilan('A VOIR', 'broche lue par le montage mais champ absent du bloc (ou cree par une fonction : verifier)',
    menu.flatMap(t => modules.filter(m => m.motif.test(t) && m.champs).flatMap(m => m.champs.filter(c => corps(t) && !/ports?[A-Z]\w*\(|\bport\w*\(/i.test(corps(t)) && !new RegExp("['\"]" + c + "['\"]").test(corps(t))).map(c => t + ' : ' + c))));
const dessins = lire('modules-dessins.js') + montage;
bilan('ERREUR', 'dessin de module introuvable', [...new Set(modules.map(m => m.picto))].filter(p => !new RegExp("['\"]" + p + "['\"]\\s*[:\\]]|\\b" + p.replace(/^\d/, '\\$&') + "\\s*:").test(dessins.replace(montage.slice(debut, montage.indexOf('\n];', debut)), ''))));
console.log('\n' + erreurs + ' erreur(s).');
process.exit(erreurs ? 1 : 0);
