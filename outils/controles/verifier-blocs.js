// verifier-blocs.js : chaque bloc du menu, essaye un par un dans l'editeur (dec. 2026).
// A charger DANS l'editeur (console ou outil de navigateur), dans un onglet de controle : la zone de blocs est remplacee et
// toutes les extensions sont ajoutees. Les extensions et l'espace de travail d'origine sont remis a la fin.
//     await verifierBlocs()                          // tous les blocs, reglages du menu + chaque choix des listes deroulantes
//     await verifierBlocs({ motif: /^grove_buzzer/ })   // une partie ; { choix: false } : reglages du menu seulement
//     await verifierSimulateur({ motif: ... })       // chaque bloc execute par le simulateur
// Durees : 10 s sans les choix, 40 s avec, 30 s pour le simulateur : lancer sans attendre, puis lire le resultat.
// verifierBlocs     : { blocs, essais, generation, syntaxe, priorite, relecture, perdu, bruts, connus, enTexte, nonEssayes }
//   generation : le generateur leve une erreur, ou ne produit aucun code ;   syntaxe : Python invalide ;
//   priorite   : « 7001 + 7002 » pose dans une entree perd ses parentheses (7001 + 7002 * 1000) ;
//   relecture  : le .py relu ne redonne pas le meme programme, ou n'est pas relu du tout (« Echec ») ; bruts : relu en bloc de code gris ;
//   perdu      : le .py rouvert avec un bloc gris (seul, ou dans un texte assemble) ne redonne pas tout le code, sans s'ouvrir en texte ;
//   enTexte    : essais que l'editeur garde en texte, car un pilote ou un import manquerait (normal) ;
//   connus     : essais qui tombent dans les limites deja connues (relecture-connue.json), comptes seulement.
// verifierSimulateur : { blocs, erreurs, sansEffet, attentes, horsContexte }
//   erreurs    : message du simulateur ;  sansEffet : aucune action ni lecture du simulateur (a juger : normal pour un calcul) ;
//   attentes, horsContexte : blocs qui demandent un programme autour d'eux, a essayer a la main.
// Limites : un bloc « lorsque ... » est genere et relu, mais son contenu n'est pas declenche ; rien n'est essaye sur une carte.
(() => {
const pause = ms => new Promise(ok => setTimeout(ok, ms));
/** Rend la main au navigateur sans attendre : un onglet cache ralentit setTimeout a une fois par seconde. */
const souffler = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
/** Entrees « bloc » du menu complet (reglages et blocs fantomes compris), extensions ajoutees. */
async function menuComplet() {
    const x = window.extensionsTest.extensionsRetirees, ext = window.extensionsTest.EXTENSION_DU_BLOC;
    if (x.size) {
        // Un bloc d'une extension posee la reactive et reconstruit le menu : on en garde une seule a reactiver.
        const [type, nom] = [...ext].find(([t, n]) => x.has(n) && Blockly.Blocks[t]) || [];
        if (nom) { x.clear(); x.add(nom); const b = window.workspace.newBlock(type);
            for (let i = 0; x.size && i < 50; i++) await pause(100);   // un onglet cache est lent : on attend le menu
            b.dispose();
            if (x.size) throw new Error('Extensions non ajoutees : menu incomplet.'); }
    }
    const vus = new Map();
    (function visiter(l) { (l || []).forEach(e => {
        if (e.kind && e.kind.toLowerCase() === 'block' && e.type) { const c = JSON.stringify([e.type, e.fields, e.extraState]); if (!vus.has(c)) vus.set(c, e); }
        visiter(e.contents);
    }); })(window.workspace.options.languageTree.contents);
    return [...vus.values()];
}
const etatDe = e => { const r = { type: e.type }; ['fields', 'inputs', 'extraState', 'data'].forEach(k => { if (e[k]) r[k] = JSON.parse(JSON.stringify(e[k])); }); return r; };
/** Programme minimal qui contient le bloc : dans « au démarrage », ou dans une variable s'il donne une valeur. */
function programme(etat) {
    const b = window.workspace.newBlock(etat.type), valeur = !!b.outputConnection, pile = !!b.previousConnection;
    b.dispose();
    const x = { x: 40, y: 40 };
    if (!valeur && !pile) return [Object.assign(etat, x)];
    if (etat.type === 'controls_flow_statements') etat = { type: 'controls_repeat_ext', inputs: { TIMES: { shadow: { type: 'math_number', fields: { NUM: 2 } } }, DO: { block: etat } } };
    const dedans = valeur ? { type: 'variables_set', fields: { VAR: { id: 'v_essai' } }, inputs: { VALUE: { block: etat } } } : etat;
    return [Object.assign({ type: 'au_demarrage', inputs: { DO: { block: dedans } } }, x)];
}
function charger(blocs) {
    Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: blocs }, variables: [{ name: 'essai', id: 'v_essai' }] }, window.workspace);
}
const avecErreurs = async f => {   // garde et remet les extensions et le programme
    if (typeof window.tr !== 'function' || !window.genererCodeTest) throw new Error('Editeur mal charge (fichier refuse par le serveur ?) : rechargez la page.');
    const cles = ['easybloc_ts_extensions_retirees', 'easybloc_ts_extensions_ajoutees'], avant = cles.map(c => localStorage.getItem(c));
    const prog = Blockly.serialization.workspaces.save(window.workspace);
    try { return await f(); } finally {
        window.workspace.clear();
        Blockly.serialization.workspaces.load(prog, window.workspace);
        await pause(300);
        cles.forEach((c, i) => avant[i] === null ? localStorage.removeItem(c) : localStorage.setItem(c, avant[i]));
    }
};
// Seuls dans un programme, ces blocs echouent aussi sur la carte (boucle absente, liste vide) : ce n'est pas un defaut.
const HORS_CONTEXTE = new Set(['lists_getIndex', 'lists_setIndex', 'controls_forEach']);
const compte = b => { const n = {}; b.forEach(t => { n[t] = (n[t] || 0) + 1; }); return n; };
/** Code sans commentaires ni espaces : seule une difference de programme compte. */
const nu = c => c.replace(/^\s*#.*$/gm, '').replace(/\s+/g, ' ').trim();
const types = () => compte(window.workspace.getAllBlocks(false).map(b => b.type));

/** Rouvre un code comme l'editeur. Rend 'texte' (garde entier), 'ok', ou la premiere ligne perdue. */
function rouvrir(code) {
    const T = window.reconstructionTest, relu = T.reconstruireDepuisCode(T.SIGNATURE_EXPORT + '\n' + code);
    if (!relu) return 'texte';
    window.workspace.clear();
    try { Blockly.serialization.workspaces.load(relu, window.workspace); } catch (e) { return 'texte'; }
    return complet(code);
}
function complet(code) {
    if (window.reconstructionTest.relectureIncomplete(code)) return 'texte';
    const code2 = window.genererCodeTest();
    if (nu(code2) === nu(code)) return 'ok';
    const l2 = new Set(code2.split('\n').map(x => x.trim()));
    return code.split('\n').map(x => x.trim()).find(x => x && x[0] !== '#' && !l2.has(x)) || 'ok';
}
window.verifierBlocs = ({ motif = /./, choix = true, maxChoix = 40 } = {}) => avecErreurs(async () => {
    const r = { blocs: 0, essais: 0, generation: [], syntaxe: [], priorite: [], relecture: [], perdu: [], bruts: [], connus: 0, enTexte: 0, nonEssayes: [] };
    const connus = await (await fetch('/outils/controles/relecture-connue.json', { cache: 'no-store' })).json();
    const T = window.reconstructionTest;
    let dernier = performance.now();
    const menu = (await menuComplet()).filter(e => motif.test(e.type));
    // Sans evenements : ni panneaux, ni montage redessines a chaque essai (beaucoup plus rapide)
    Blockly.Events.disable();
    try {
    for (const entree of menu) {
        r.blocs++;
        // Reglages du menu, puis chaque choix de chaque liste deroulante
        const variantes = [['', etatDe(entree)]];
        try {
            if (choix) {
                charger(programme(etatDe(entree)));
                const b = window.workspace.getAllBlocks(false).find(x => x.type === entree.type);
                b.inputList.forEach(i => i.fieldRow.forEach(f => {
                    if (!(f instanceof Blockly.FieldDropdown) || f instanceof Blockly.FieldVariable || !f.name) return;
                    const options = f.getOptions(false).map(o => o[1]).filter(v => typeof v === 'string' && v !== f.getValue());
                    if (options.length > maxChoix) r.nonEssayes.push(entree.type + '.' + f.name + ' : ' + (options.length - maxChoix) + ' choix');
                    options.slice(0, maxChoix).forEach(v => { const e = etatDe(entree); e.fields = Object.assign({}, e.fields, { [f.name]: v }); variantes.push([f.name + '=' + v, e]); });
                }));
            }
        } catch (erreur) { r.generation.push(entree.type + ' : pose impossible, ' + erreur.message); continue; }
        // Un calcul dans chaque entree, pour chaque choix de liste : il doit rester entier dans le code
        try {
            const b0 = window.workspace.newBlock(entree.type);
            const entrees = b0.inputList.filter(i => i.connection && i.type === Blockly.inputs.inputTypes.VALUE && (!i.connection.getCheck() || i.connection.getCheck().includes('Number'))).map(i => i.name);
            b0.dispose();
            for (const [nom, etat] of variantes) for (const i of entrees) {
                const e = JSON.parse(JSON.stringify(etat)), nb = n => ({ block: { type: 'math_number', fields: { NUM: n } } });
                e.inputs = Object.assign({}, e.inputs, { [i]: { block: { type: 'math_arithmetic', fields: { OP: 'ADD' }, inputs: { A: nb(7001), B: nb(7002) } } } });
                delete e.x; delete e.y;
                charger(programme(e));
                const c = window.genererCodeTest();
                for (const m of c.matchAll(/7001 \+ 7002/g)) {
                    const avantM = c.slice(0, m.index).trimEnd(), apresM = c.slice(m.index + 11);
                    // Sans risque : parentheses, separateur, comparaison, condition, ou une autre addition
                    if (!/([(\[,=:<>+]|\b(return|in|if|else|while|elif|and|or|not))$/.test(avantM) || !/^\s*([)\],:<>=!+]|if\b|else\b|and\b|or\b|$|\n)/.test(apresM)) {
                        const t = entree.type + '.' + i + (nom ? ' [' + nom + ']' : '') + ' : « ' + c.split('\n').find(l => l.includes('7001 + 7002')).trim().slice(0, 90) + ' »';
                        if (!r.priorite.includes(t)) r.priorite.push(t);
                    }
                }
            }
        } catch (erreur) { r.nonEssayes.push(entree.type + ' : calcul dans une entree (forme variable du bloc)'); }
        // Le bloc de valeur dans un texte assemble : « créer un texte avec » n'est jamais gris, son contenu peut l'etre
        try {
            const e = JSON.parse(JSON.stringify(etatDe(entree))); delete e.x; delete e.y;
            const b0 = window.workspace.newBlock(entree.type), valeur = !!b0.outputConnection; b0.dispose();
            if (valeur) {
                charger(programme({ type: 'text_join', extraState: { itemCount: 2 }, inputs: { ADD0: { block: { type: 'text', fields: { TEXT: "l'eau" } } }, ADD1: { block: e } } }));
                const c = rouvrir(window.genererCodeTest());
                if (c === 'texte') r.enTexte++; else if (c !== 'ok') r.perdu.push(entree.type + ' dans un texte : « ' + c.slice(0, 90) + ' »');
            }
        } catch (erreur) { r.perdu.push(entree.type + ' dans un texte : Echec, ' + erreur.message.slice(0, 120)); }
        for (const [nom, etat] of variantes) {
            const titre = entree.type + (nom ? ' [' + nom + ']' : '');
            r.essais++;
            if (performance.now() - dernier > 200) { await souffler(); dernier = performance.now(); }
            let code = '', avant;
            try { charger(programme(etat)); code = window.genererCodeTest(); avant = types(); }
            catch (erreur) { r.generation.push(titre + ' : ' + erreur.message); continue; }
            if ((!code.trim() && entree.type !== 'au_demarrage') || /\bundefined\b|\[object |\bNaN\b/.test(code)) { r.generation.push(titre + ' : code vide ou « undefined »'); continue; }
            if (!nom) {   // pilote compris ; les variantes gardent le meme pilote. Compilation par Brython, sans executer
                try { __BRYTHON__.python_to_js(code, 'essai'); }
                catch (erreur) { r.syntaxe.push(titre + ' : ' + String((erreur.args && erreur.args[0]) || erreur.message || erreur)); continue; }
            }
            try {
                const relu = T.reconstruireDepuisCode(T.SIGNATURE_EXPORT + '\n' + code);
                if (!relu) { r.syntaxe.push(titre + ' : relecture impossible'); continue; }
                window.workspace.clear();
                Blockly.serialization.workspaces.load(relu, window.workspace);
                const apres = types(), code2 = window.genererCodeTest();
                if (apres.code_brut || apres.expression_brute) {
                    const c = complet(code);
                    if (c === 'texte') r.enTexte++; else if (c !== 'ok') r.perdu.push(titre + ' : « ' + c.slice(0, 90) + ' »');
                    if (connus.bruts.includes(entree.type) || connus.bruts.includes(titre)) r.connus++; else r.bruts.push(titre);
                }
                else if (!apres[entree.type] && connus.equivalents.includes(entree.type)) r.connus++;
                else if (!apres[entree.type]) r.relecture.push(titre + ' : relu en ' + Object.keys(apres).filter(t => !avant[t]).join(', '));
                else if (nu(code2) !== nu(code) && connus.equivalents.includes(titre)) r.connus++;
                else if (nu(code2) !== nu(code)) {
                    const l1 = code.split('\n'), l2 = new Set(code2.split('\n').map(x => x.trim()));
                    r.relecture.push(titre + ' : « ' + (l1.find(x => !l2.has(x.trim())) || 'ordre des lignes').trim().slice(0, 90) + ' »');
                }
            } catch (erreur) { r.relecture.push(titre + ' : Echec, ' + erreur.message.replace(/\s+/g, ' ').slice(-120)); }
        }
    }
    } finally { Blockly.Events.enable(); }
    return r;
});

window.verifierSimulateur = ({ motif = /./ } = {}) => avecErreurs(async () => {
    const r = { blocs: 0, erreurs: [], sansEffet: [], attentes: [], horsContexte: [] };
    const garde = {}, vus = new Set(), bouton = document.getElementById('run-sim');
    let erreur = null;
    // Appels du simulateur observes ; ceux du fonctionnement general ne comptent pas comme un effet du bloc
    const general = /^simu_(erreur|ok|clearQueue|jeton|longueurFile|tronquerFile|lancerTours|playQueue|effacerConsole|tempsDepart|tourSuivant|finDesTours|continuerOuLancer|invaliderSession)/;
    Object.keys(window).filter(k => /^simu_/.test(k) && typeof window[k] === 'function' && !general.test(k)).forEach(k => {
        garde[k] = window[k];
        window[k] = function (...a) { vus.add(k); return garde[k].apply(this, a); };
    });
    const err0 = window.simu_erreur, jouer0 = window.simu_playQueue, tours0 = window.simu_lancerTours;
    window.simu_erreur = m => { erreur = erreur || String(m); };
    window.simu_playQueue = () => {};   // la file d'actions n'est pas jouee : ni son, ni attente
    window.simu_lancerTours = () => {};
    try {
        for (const entree of (await menuComplet()).filter(e => motif.test(e.type))) {
            if (entree.type === 'attendre_jusqua') { r.attentes.push(entree.type); continue; }
            r.blocs++; erreur = null;
            try {
                charger(programme(etatDe(entree)));
                await souffler();
                window.currentPythonCode = window.genererCodeTest();
                vus.clear();   // apres les mises a jour du panneau : seuls les appels du programme comptent
                bouton.click();
                if (erreur === null && typeof window.simu_tourSuivant === 'function' && /while True:/.test(window.currentPythonCode)) window.simu_tourSuivant();
            } catch (e) { erreur = erreur || 'interne : ' + e.message; }
            if (erreur && HORS_CONTEXTE.has(entree.type)) r.horsContexte.push(entree.type + ' : ' + erreur.slice(0, 80));
            else if (erreur) r.erreurs.push(entree.type + ' : ' + erreur.slice(0, 160));
            else if (!vus.size) r.sansEffet.push(entree.type);
            window.simu_clearQueue();
        }
    } finally {
        Object.assign(window, garde);
        window.simu_erreur = err0; window.simu_playQueue = jouer0; window.simu_lancerTours = tours0;
        if (window.simu_invaliderSession) window.simu_invaliderSession();
    }
    return r;
});
})();
