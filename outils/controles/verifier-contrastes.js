// verifier-contrastes.js : lisibilite et accessibilite de l'interface, dans l'editeur (dec. 2026).
// A charger DANS l'editeur (console ou outil de navigateur), dans un onglet de controle.
//     await verifierContrastes()                    // sombre, clair, contraste eleve sombre et clair, et les themes de saison
//     await verifierContrastes({ themes: ['clair'] })
// Resultat : { textes, contrastes, sansNom, petits, charte, nonMesures }.
//   contrastes : texte sous 4,5:1 (3:1 si grand : 24 px, ou 18,66 px en gras), le pire d'abord, avec les themes concernes ;
//                « (cache) » : fenetre ou menu ferme au moment du controle, couleurs lues quand meme ;
//   sansNom    : bouton, lien ou champ sans nom lisible par un lecteur d'ecran ;  petits : cible visible de moins de 24 px ;
//   charte     : couleur du bandeau differente du choix de l'utilisateur ;  nonMesures : texte sur une image, un degrade ou un dessin, a regarder.
// Limites : ne voit pas une fenetre creee seulement a l'ouverture (l'ouvrir, puis relancer) ; ne juge ni les pictogrammes, ni les dessins SVG (blocs, montage), ni les etats survol et focus, ni la mise en page.
(() => {
const THEMES = { sombre: ['', '', ''], clair: ['light', '', ''], 'sombre eleve': ['', 'high', ''], 'clair eleve': ['light', 'high', ''],
    printemps: ['', '', 'printemps'], ete: ['', '', 'ete'], automne: ['', '', 'automne'], noel: ['', '', 'noel'],
    microbit: ['', '', 'microbit'], salon: ['', '', 'salon'] };
// Bandeau violet uni en sombre et en clair (choix de l'utilisateur, nov. 2026, index.html) ; noir en contraste eleve.
const BANDEAU = { clair: 'rgb(106, 44, 145)', sombre: 'rgb(106, 44, 145)', 'sombre eleve': 'rgb(0, 0, 0)', 'clair eleve': 'rgb(0, 0, 0)' };
const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const lues = new Map();
/** Toute couleur CSS -> [r, v, b, a] (le navigateur la convertit). */
function rvb(c) {
    if (!lues.has(c)) { toile.clearRect(0, 0, 1, 1); toile.fillStyle = '#000'; toile.fillStyle = c; toile.fillRect(0, 0, 1, 1);
        const d = toile.getImageData(0, 0, 1, 1).data; lues.set(c, [d[0], d[1], d[2], d[3] / 255]); }
    return lues.get(c);
}
const poser = (h, b) => [0, 1, 2].map(i => h[i] * h[3] + b[i] * (1 - h[3])).concat(1);
const lum = c => { const [r, v, b] = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * v + 0.0722 * b; };
const rapport = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const nom = e => e.id ? '#' + e.id : (e.parentElement && e.parentElement.closest('[id]') ? '#' + e.parentElement.closest('[id]').id + ' ' : '') +
    e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
const hex = c => '#' + c.slice(0, 3).map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const visible = e => e.checkVisibility ? e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : !!e.offsetParent;

window.verifierContrastes = async function ({ themes = Object.keys(THEMES) } = {}) {
    if (typeof window.tr !== 'function' || !window.genererCodeTest) throw new Error('Editeur mal charge (fichier refuse par le serveur ?) : rechargez la page.');
    const racine = document.documentElement, avant = ['theme', 'contrast', 'saison'].map(k => racine.dataset[k]);
    const figer = document.createElement('style');
    figer.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
    document.head.append(figer);
    const tous = new Map();
    /** Par les vrais boutons : le theme des blocs et la memoire du choix suivent. */
    const regler = async (theme, contraste, saison) => {
        if ((racine.dataset.theme === 'light') !== (theme === 'light')) document.getElementById('btn-theme').click();
        if ((racine.dataset.contrast === 'high') !== (contraste === 'high')) document.getElementById('btn-contraste').click();
        if (saison) racine.dataset.saison = saison; else delete racine.dataset.saison;
    };
    const r = { textes: 0, contrastes: [], sansNom: [], petits: [], charte: [], nonMesures: new Set() };
    const lire = () => [...document.body.querySelectorAll('*')].filter(e => !e.closest('svg, script, style, noscript, template, option'));
    const avecTexte = () => lire().filter(e => [...e.childNodes].some(n => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.data)));
    try {
        for (const t of themes) {
            const [theme, contraste, saison] = THEMES[t];
            await regler(theme, contraste, saison);
            await new Promise(ok => setTimeout(ok, 120));
            const styles = new Map(), st = e => { if (!styles.has(e)) { const s = getComputedStyle(e); styles.set(e, { f: s.backgroundColor, i: s.backgroundImage, o: Number(s.opacity) }); } return styles.get(e); };
            const pires = new Map(), ecrits = avecTexte();   // relu a chaque theme : des panneaux se redessinent
            r.textes = ecrits.length;
            for (const e of ecrits) {
                if (e.closest(':disabled, [aria-disabled="true"], .inactif')) continue;   // commande desactivee : hors WCAG 1.4.3
                const s = getComputedStyle(e), chaine = [];
                if (s.position === 'absolute' && rvb(s.backgroundColor)[3] < 1 && visible(e)) { r.nonMesures.add(nom(e)); continue; }   // pose sur un dessin
                let image = false;
                for (let p = e; p; p = p.parentElement) {
                    const x = st(p); chaine.push(rvb(x.f));
                    if (x.i !== 'none' && rvb(x.f)[3] < 1) image = true;
                    if (rvb(x.f)[3] === 1) break;
                }
                if (image) { r.nonMesures.add(nom(e)); continue; }
                const fond = chaine.reverse().reduce((b, h) => poser(h, b), [255, 255, 255, 1]);
                const texte = poser(rvb(s.color), fond), c = rapport(texte, fond), px = parseFloat(s.fontSize);
                const seuil = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
                if (c + 0.005 >= seuil) continue;
                const cle = nom(e).replace(/\d+/g, 'N'), ancien = pires.get(cle);
                if (!ancien || c < ancien.c) pires.set(cle, { c, x: nom(e) + (visible(e) ? '' : ' (cache)') + ' : ' + c.toFixed(1) + ':1, ' + hex(texte) + ' sur ' + hex(fond) + ', « ' + e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) + ' »' });
            }
            pires.forEach((p, cle) => { if (!tous.has(cle)) tous.set(cle, { c: 99, themes: [] }); const x = tous.get(cle); x.themes.push(t); if (p.c < x.c) { x.c = p.c; x.x = p.x; } });
            const bandeau = document.getElementById('toolbar');
            if (BANDEAU[t] && bandeau && getComputedStyle(bandeau).backgroundColor !== BANDEAU[t]) r.charte.push(t + ' : bandeau ' + getComputedStyle(bandeau).backgroundColor + ' au lieu de ' + BANDEAU[t]);
        }
        for (const e of lire().filter(x => x.matches('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [tabindex="0"]'))) {
            const lu = [e.getAttribute('aria-label'), e.getAttribute('aria-labelledby') && e.getAttribute('aria-labelledby').split(/\s+/).map(i => (document.getElementById(i) || {}).textContent || '').join(' '),
                e.title, e.matches('input, select, textarea') ? [...(e.labels || [])].map(l => l.textContent).join(' ') || e.placeholder || (/^(button|submit)$/.test(e.type) ? e.value : '') : e.textContent,
                ...[...e.querySelectorAll('img[alt], svg title')].map(i => i.alt || i.textContent)];
            if (!lu.some(x => x && x.trim())) r.sansNom.push(nom(e) + (visible(e) ? '' : ' (cache)'));
            const b = e.getBoundingClientRect();
            if (visible(e) && b.width && (b.width < 23.5 || b.height < 23.5) && !e.matches('input[type="checkbox"], input[type="radio"], input[type="range"]')) r.petits.push(nom(e) + ' : ' + Math.round(b.width) + ' x ' + Math.round(b.height) + ' px');
        }
    } finally {
        await regler(avant[0] || '', avant[1] || '', avant[2] || '');
        figer.remove();
    }
    r.nonMesures = [...r.nonMesures];
    r.contrastes = [...tous.values()].sort((a, b) => a.c - b.c).map(p => p.x + ' [' + (p.themes.length === themes.length ? 'tous' : p.themes.join(', ')) + ']');
    return r;
};
})();
