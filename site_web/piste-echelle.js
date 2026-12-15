// piste-echelle.js — Mode piste (dec. 2026, repris du projet mBot2, maquette B choisie par l'utilisateur).
//
// Pistes a l'echelle de 200 x 150 cm pour les trois robots du simulateur (Maqueen Plus, Kitrobot v2, Maqueen Lite),
// dalles de 25 cm du « Pack puzzle concours robotique » (Technologie Services, ref. 277697), editeur « Ma piste »
// en dalles et grande fenetre « Mode piste » posee sur la zone de blocs.
//
// Reperes : la piste partagee de un.js garde ses coordonnees internes (300 x 220 unites). Une piste a l'echelle y
// occupe 200 x 150 cm, soit U = 220 / 150 unites par cm, centree en largeur (marge X0 de chaque cote). Les dessins
// ci-dessous sont faits en cm ; un.js les place avec PisteEchelle.dessiner().
//
// Couleurs : celles du robot actif (un.js, couleursPisteRobotActif) — ligne noire sur fond blanc pour les trois robots
// depuis dec. 2026 (la variante ligne blanche sur fond vert reste ici si une piste la demande). Les teintes du relief, les marques vertes et la ligne
// d'arrivee sont choisies pour ne jamais etre lues comme la ligne par les capteurs (seuils de un.js).
(function () {
    'use strict';

    // ---------- Reperes ----------
    const LARGEUR = 200, HAUTEUR = 150;                 // cm
    const MQ_LARGEUR = 300, MQ_HAUTEUR = 220;           // unites de la piste partagee (un.js)
    const U = MQ_HAUTEUR / HAUTEUR;                     // unites par cm
    const X0 = (MQ_LARGEUR - LARGEUR * U) / 2;          // marge a gauche, en unites
    const DALLE = 25, COLONNES = LARGEUR / DALLE, RANGEES = HAUTEUR / DALLE, PIVOT_BASCULE = 3;

    const versUnites = (x, y) => ({ x: X0 + x * U, y: y * U });
    const versCm = (x, y) => ({ x: (x - X0) / U, y: y / U });

    // Largeur de la ligne des pistes a l'echelle, en cm (curseur « Largeur de la ligne » quand une telle piste est choisie).
    const CLE_LIGNE = 'easybloc_ts_piste_echelle_ligne';
    let largeurLigne = 2.5;
    try { const v = parseFloat(localStorage.getItem(CLE_LIGNE)); if (v >= 1 && v <= 5) largeurLigne = v; } catch (e) { /* stockage indisponible */ }

    // ---------- Teintes (selon les couleurs du robot actif) ----------
    function teintes(coul) {
        if (coul && coul.trait === '#ffffff') {   // Maqueen Plus / Lite : ligne claire sur fond vert
            return { fond: coul.fond, trait: '#ffffff', joint: '#47ad74', quad: '#43aa71', pente: '#45b075', etage1: '#2f945f',
                     etage2: '#26804f', socle: '#2f945f', bascule: '#3c9e66', marque: '#14532d', arrivee: '#8f1d1d', legende: '#1f6b43', pointille: '#2b7d50' };
        }
        // Relief en gris clairs bien distincts du blanc (visible en 3D), mais tres loin du noir : les capteurs (pixel < 100
        // sur R, V et B = ligne) ne le confondent jamais avec la ligne.
        // Fond creme papier et joints de dalles discrets mais visibles (maquette C, dec. 2026).
        return { fond: (coul && coul.fond) || '#f2eee5', trait: '#111111', joint: '#d6cfc0', socle: '#ddd6c8', quad: '#e6e1d6', pente: '#d5dae0', etage1: '#c3c9d1',
                 etage2: '#adb4be', bascule: '#cfd5dc', marque: '#2f9e44', arrivee: '#e03131', legende: '#5f6670', pointille: '#8a929c' };
    }

    // ---------- Dalles de 25 cm ----------
    // Chaque dalle est dessinee dans son repere (u vers la droite, v vers le bas, de 0 a 25 cm), la ligne entrant au
    // milieu du bord gauche, puis tournee de rot quarts de tour (sens des aiguilles d'une montre). Les pentes montent
    // vers u = 25. Hauteurs ESTIMEES (la fiche du pack ne les donne pas) : etage 1 a 6 cm, etage 2 a 12 cm, bascule
    // pivotant a 3 cm du sol. A corriger ici apres mesure du vrai pack (memes valeurs que le projet mBot2).
    const trait = (c, ...pts) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) c.lineTo(x, y); c.stroke(); };
    const droite = c => trait(c, [0, 12.5], [25, 12.5]);
    const virage = c => { c.beginPath(); c.arc(0, 25, 12.5, -Math.PI / 2, 0); c.stroke(); };
    const brancheT = c => { droite(c); trait(c, [12.5, 12.5], [12.5, 25]); };
    const brancheX = c => { droite(c); trait(c, [12.5, 0], [12.5, 25]); };
    const vert = (c, t, x, y) => { c.fillStyle = t.marque; c.fillRect(x, y, 3, 3); };
    const legende = (c, t, texte) => { c.fillStyle = t.legende; c.font = '3px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.fillText(window.tr ? window.tr(texte) : texte, 12.5, 5); };
    const DALLES = {
        droite: { nom: 'Ligne droite', dessin: droite },
        virage: { nom: 'Virage courbe', dessin: virage },
        virage_angle: { nom: 'Virage en angle', dessin: c => trait(c, [0, 12.5], [12.5, 12.5], [12.5, 25]) },
        double_virage: { nom: 'Double virage court', dessin: c => { c.beginPath(); c.moveTo(0, 12.5); c.bezierCurveTo(8, 12.5, 6, 20, 12.5, 20); c.bezierCurveTo(19, 20, 17, 12.5, 25, 12.5); c.stroke(); } },
        zigzag: { nom: 'Zigzag en angle', dessin: c => trait(c, [0, 12.5], [5, 6], [10, 19], [15, 6], [20, 19], [25, 12.5]) },
        zigzag_courbe: { nom: 'Zigzag courbe', dessin: c => { c.beginPath(); c.moveTo(0, 12.5); c.bezierCurveTo(4, 4, 8, 4, 12.5, 12.5); c.bezierCurveTo(17, 21, 21, 21, 25, 12.5); c.stroke(); } },
        discontinue: { nom: 'Ligne discontinue', dessin: c => { trait(c, [0, 12.5], [6, 12.5]); trait(c, [10, 12.5], [15, 12.5]); trait(c, [19, 12.5], [25, 12.5]); } },
        t: { nom: 'Croisement en T', dessin: brancheT },
        t_vert: { nom: 'Croisement en T, tourner (marque verte)', dessin: (c, t) => { brancheT(c); vert(c, t, 5, 15); } },
        t_demitour: { nom: 'Croisement en T, demi-tour (deux marques)', dessin: (c, t) => { brancheT(c); vert(c, t, 5, 15); vert(c, t, 5, 7); } },
        x: { nom: 'Croisement en X', dessin: brancheX },
        x_vert: { nom: 'Croisement en X, tourner (marque verte)', dessin: (c, t) => { brancheX(c); vert(c, t, 5, 15); } },
        arrivee: { nom: 'Arrivée (ligne rouge)', dessin: (c, t) => { droite(c); c.save(); c.strokeStyle = t.arrivee; c.lineWidth = 2; trait(c, [12.5, 3.5], [12.5, 21.5]); c.restore(); } },
        pente1: { nom: 'Pente étage 1 (monte vers la flèche)', fond: 'pente', h: u => 6 * u / 25, dessin: (c, t) => { legende(c, t, 'pente 1 ▸'); droite(c); } },
        pente2: { nom: 'Pente étage 2 (monte vers la flèche)', fond: 'pente', h: u => 6 + 6 * u / 25, dessin: (c, t) => { legende(c, t, 'pente 2 ▸'); droite(c); } },
        etage1: { nom: 'Étage 1, ligne droite', fond: 'etage1', h: () => 6, dessin: (c, t) => { legende(c, t, 'étage 1'); droite(c); } },
        etage1_virage: { nom: 'Étage 1, virage', fond: 'etage1', h: () => 6, dessin: (c, t) => { legende(c, t, 'étage 1'); virage(c); } },
        // Pont : tablier a 12 cm, evide dessous ; au sol, une ligne le croise a angle droit (passage inferieur).
        etage2: { nom: 'Étage 2, ligne droite (pont, passage dessous)', fond: 'etage2', pont: true, h: () => 12,
                  sol: c => trait(c, [12.5, 0], [12.5, 25]), dessin: (c, t) => { legende(c, t, 'étage 2 · pont'); droite(c); } },
        etage2_virage: { nom: 'Étage 2, virage', fond: 'etage2', h: () => 12, dessin: (c, t) => { legende(c, t, 'étage 2'); virage(c); } },
        bascule: { nom: 'Bascule', fond: 'bascule', bascule: true, dessin: (c, t) => {
            legende(c, t, 'bascule'); droite(c);
            c.save(); c.strokeStyle = t.pointille; c.lineWidth = 0.4; c.setLineDash([1.5, 1.5]); trait(c, [12.5, 0], [12.5, 25]); c.restore();
        } },
    };

    /** Une dalle dans son repere de 25 x 25 cm. modeSol : « affichage » (pont en transparence), « dessus », « dessous ». */
    function dessinerDalle(c, cell, t, modeSol = 'affichage') {
        const d = DALLES[cell.type];
        if (!d) return;
        c.save();
        c.translate(12.5, 12.5); c.rotate((cell.rot || 0) * Math.PI / 2); c.translate(-12.5, -12.5);
        c.strokeStyle = t.trait; c.lineWidth = largeurLigne; c.lineJoin = 'round'; c.lineCap = 'butt';
        if (d.pont && modeSol !== 'dessus') d.sol(c);
        if (d.pont && modeSol === 'dessous') { c.restore(); return; }
        if (d.fond) {
            c.globalAlpha = d.pont && modeSol === 'affichage' ? 0.6 : 1;
            c.fillStyle = t[d.fond]; c.fillRect(0, 0, DALLE, DALLE);
            c.globalAlpha = 1;
        }
        c.strokeStyle = t.trait; c.lineWidth = largeurLigne;
        d.dessin(c, t);
        c.restore();
    }
    // ---------- Joints en puzzle (maquette C, dec. 2026) ----------
    // Comme le vrai pack : deux tenons par bord de dalle, a 5,5 cm et 19,5 cm du coin, donc toujours a cote de la ligne
    // (qui entre au milieu du bord, 12,5 cm). Sens alterne d'un tenon a l'autre. Sur le pourtour, les tenons sont des
    // encoches remplies de la couleur de la table (« socle »).
    const TENONS = [5.5, 19.5], R_TENON = 1.6;
    /** Ajoute au chemin courant un tenon centre en (x, y) sur un bord dirige selon (ux, uy), saillant du cote s (+1/-1). */
    function tenon(c, x, y, ux, uy, s) {
        const nx = -uy * s, ny = ux * s, r = R_TENON;
        const P = (a, b) => [x + ux * a + nx * b, y + uy * a + ny * b];
        c.lineTo(...P(-r, 0));
        c.bezierCurveTo(...P(-r * 0.3, r * 0.3), ...P(-r * 1.5, r * 1.9), ...P(0, r * 1.9));
        c.bezierCurveTo(...P(r * 1.5, r * 1.9), ...P(r * 0.3, r * 0.3), ...P(r, 0));
    }
    /** Bord droit de (x0, y0) sur une longueur L, avec ses tenons ; sens(i) donne le cote de chaque tenon. */
    function bordPuzzle(c, x0, y0, ux, uy, L, sens) {
        c.moveTo(x0, y0);
        let i = 0;
        for (let a = 0; a < L; a += DALLE) for (const f of TENONS) { tenon(c, x0 + ux * (a + f), y0 + uy * (a + f), ux, uy, sens(i)); i++; }
        c.lineTo(x0 + ux * L, y0 + uy * L);
    }
    function jointsPuzzle(c, t) {
        c.save();
        // « darken » : le joint fonce le fond et les rampes mais laisse la ligne noire intacte (lecture des capteurs).
        c.globalCompositeOperation = 'darken';
        c.strokeStyle = t.joint; c.lineWidth = 0.35; c.lineJoin = 'round';
        let k = 0;
        for (let x = DALLE; x < LARGEUR; x += DALLE, k++) { c.beginPath(); bordPuzzle(c, x, 0, 0, 1, HAUTEUR, i => ((i + k) % 2 ? 1 : -1)); c.stroke(); }
        for (let y = DALLE; y < HAUTEUR; y += DALLE, k++) { c.beginPath(); bordPuzzle(c, 0, y, 1, 0, LARGEUR, i => ((i + k) % 2 ? 1 : -1)); c.stroke(); }
        // Pourtour : encoches tournees vers l'interieur, remplies de la couleur de la table.
        c.fillStyle = t.socle;
        const pourtour = [[0, 0, 1, 0, LARGEUR], [LARGEUR, 0, 0, 1, HAUTEUR], [LARGEUR, HAUTEUR, -1, 0, LARGEUR], [0, HAUTEUR, 0, -1, HAUTEUR]];
        for (const [x0, y0, ux, uy, L] of pourtour) {
            for (let a = 0; a < L; a += DALLE) for (const f of TENONS) {
                const x = x0 + ux * (a + f), y = y0 + uy * (a + f);
                c.beginPath(); c.moveTo(x - ux * R_TENON, y - uy * R_TENON); tenon(c, x, y, ux, uy, 1); c.closePath(); c.fill(); c.stroke();
            }
        }
        c.restore();
    }
    function dessinerGrille(c, grille, t, modeSol) {
        grille.forEach((rangee, r) => rangee.forEach((cell, col) => {
            if (!cell) return;
            c.save(); c.translate(col * DALLE, r * DALLE); dessinerDalle(c, cell, t, modeSol); c.restore();
        }));
        jointsPuzzle(c, t);
    }
    const grilleVide = () => Array.from({ length: RANGEES }, () => Array(COLONNES).fill(null));
    const copieGrille = g => g.map(rangee => rangee.map(cell => (cell ? { type: cell.type, rot: cell.rot || 0 } : null)));
    // Piste du concours : boucle avec zigzag, bascule, ligne discontinue, T avec marque verte, montee a l'etage 1 (virage)
    // puis a l'etage 2, descente, croisement en X et arrivee.
    const GRILLE_CONCOURS = (() => {
        const g = grilleVide(), p = (c, r, type, rot = 0) => { g[r][c] = { type, rot }; };
        p(1, 1, 'virage', 3); p(2, 1, 'pente1'); p(3, 1, 'pente2'); p(4, 1, 'etage2'); p(5, 1, 'pente2', 2); p(6, 1, 'etage1_virage');
        p(1, 2, 'x'); p(6, 2, 'pente1', 3);
        p(1, 3, 'arrivee', 1); p(6, 3, 't_vert', 3); p(7, 3, 'droite');
        p(1, 4, 'virage', 2); p(2, 4, 'droite'); p(3, 4, 'zigzag'); p(4, 4, 'bascule'); p(5, 4, 'discontinue'); p(6, 4, 'virage', 1);
        return g;
    })();

    // « Ma piste » : modifiable avec l'editeur, gardee dans ce navigateur.
    const CLE_PERSO = 'easybloc_ts_piste_dalles';
    const perso = { grille: grilleVide(), depart: [37.5, 112.5, 0], ouverte: false };
    function grilleValide(g) {
        return Array.isArray(g) && g.length === RANGEES && g.every(r => Array.isArray(r) && r.length === COLONNES &&
            r.every(cell => cell === null || (cell && DALLES[cell.type] && [0, 1, 2, 3].includes(cell.rot || 0))));
    }
    try {
        const m = JSON.parse(localStorage.getItem(CLE_PERSO));
        if (m && grilleValide(m.grille)) {
            perso.grille = copieGrille(m.grille); perso.ouverte = true;
            if (Array.isArray(m.depart) && m.depart.length === 3 && m.depart.every(Number.isFinite)) perso.depart = m.depart.map(Number);
        }
    } catch (e) { /* rien de memorise */ }
    function sauverPerso() {
        try { localStorage.setItem(CLE_PERSO, JSON.stringify({ grille: perso.grille, depart: perso.depart })); } catch (e) { /* stockage indisponible */ }
    }

    // ---------- Pistes a l'echelle ----------
    function quadrillage(c, t) {
        c.strokeStyle = t.quad; c.lineWidth = 0.15;
        for (let x = 10; x < LARGEUR; x += 10) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, HAUTEUR); c.stroke(); }
        for (let y = 10; y < HAUTEUR; y += 10) { c.beginPath(); c.moveTo(0, y); c.lineTo(LARGEUR, y); c.stroke(); }
    }
    function courbeFermee(c, pts) {   // Catmull-Rom fermee passant par tous les points
        const n = pts.length;
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < n; i++) {
            const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
            c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
        }
    }
    const SINUEUX = [[40, 28], [100, 48], [160, 28], [180, 75], [160, 122], [120, 100], [80, 126], [28, 112], [22, 70]];
    const PISTES = {
        e_libre: { nom: 'Sol libre', depart: () => [40, 75, 0], dessin: quadrillage },
        e_ovale: { nom: 'Ovale', depart: () => [92, 120, 0], dessin(c, t) {
            quadrillage(c, t);
            c.strokeStyle = t.trait; c.lineWidth = largeurLigne;
            c.beginPath(); c.arc(55, 75, 45, Math.PI / 2, 3 * Math.PI / 2); c.lineTo(145, 30);
            c.arc(145, 75, 45, -Math.PI / 2, Math.PI / 2); c.closePath(); c.stroke();
        } },
        e_sinueux: { nom: 'Circuit sinueux', depart: () => {   // sur la ligne, dans le sens du parcours
            const [p0, p1, pn] = [SINUEUX[0], SINUEUX[1], SINUEUX[SINUEUX.length - 1]];
            const a = Math.atan2(p1[1] - pn[1], p1[0] - pn[0]);
            return [p0[0] - Math.cos(a) * 5, p0[1] - Math.sin(a) * 5, a * 180 / Math.PI];
        }, dessin(c, t) {
            quadrillage(c, t);
            c.strokeStyle = t.trait; c.lineWidth = largeurLigne; c.lineJoin = 'round';
            c.beginPath(); courbeFermee(c, SINUEUX); c.closePath(); c.stroke();
        } },
        e_concours: { nom: 'Puzzle concours (dalles 25 cm)', depart: () => [55, 112.5, 0], grille: () => GRILLE_CONCOURS,
                      dessin: (c, t, mode) => dessinerGrille(c, GRILLE_CONCOURS, t, mode) },
        e_perso: { nom: 'Ma piste (dalles)', depart: () => perso.depart, grille: () => perso.grille,
                   dessin: (c, t, mode) => dessinerGrille(c, perso.grille, t, mode) },
    };

    // ---------- Relief des dalles (hauteurs en cm, pour la vue 3D et les etages) ----------
    /** Dalle sous le point (x, y en cm) d'une piste, et coordonnees du point dans le repere de la dalle, ou null. */
    function lieu(cle, x, y) {
        const p = PISTES[cle];
        if (!p || !p.grille) return null;
        const c = Math.floor(x / DALLE), r = Math.floor(y / DALLE);
        if (c < 0 || r < 0 || c >= COLONNES || r >= RANGEES) return null;
        const cell = p.grille()[r][c];
        if (!cell) return null;
        const th = (cell.rot || 0) * Math.PI / 2, dx = x - c * DALLE - 12.5, dy = y - r * DALLE - 12.5;
        return { c, r, cell, d: DALLES[cell.type], u: 12.5 + dx * Math.cos(th) + dy * Math.sin(th), v: 12.5 - dx * Math.sin(th) + dy * Math.cos(th) };
    }
    function hauteurFixe(cle, x, y) {
        const l = lieu(cle, x, y);
        return l && l.d && l.d.h && !l.d.pont ? l.d.h(l.u, l.v) : 0;
    }
    let bascules = {};   // « colonne,rangee » -> +1 (cote u = 0 en bas) ... -1 (cote u = 25 en bas)
    /** Hauteur sous un point, bascules et ponts compris. Sur un pont, le robot reste a son niveau : sur le tablier
     *  s'il y arrive d'en haut (zRef au-dessus de 6 cm), au sol dessous sinon. */
    function hauteur(cle, x, y, zRef) {
        const l = lieu(cle, x, y);
        if (l && l.d && l.d.pont) return zRef > 6 ? l.d.h(l.u, l.v) : 0;
        if (l && l.d && l.d.bascule) {
            const t = bascules[l.c + ',' + l.r] ?? 1;
            return PIVOT_BASCULE + t * PIVOT_BASCULE * (l.u - 12.5) / 12.5;
        }
        return hauteurFixe(cle, x, y);
    }
    /** Bascule : elle penche du cote du centre du robot (environ 0,4 s), puis revient a sa position de depart en 1 s. */
    function majBascules(cle, x, y, dt) {
        const l = lieu(cle, x, y);
        const ici = l && l.d && l.d.bascule ? l.c + ',' + l.r : null;
        for (const k of Object.keys(bascules)) {
            if (k === ici) continue;
            const t = bascules[k] + Math.min(dt * 2, 1 - bascules[k]);
            if (t >= 1) delete bascules[k]; else bascules[k] = t;
        }
        if (!ici) return;
        const t = bascules[ici] ?? 1, cible = l.u > 12.5 ? -1 : 1;
        bascules[ici] = t + Math.max(-dt * 5, Math.min(dt * 5, cible - t));
    }
    const pisteCourante = () => { const a = api(); return a ? a.pisteActuelle() : null; };
    const avecRelief = cle => !!(PISTES[cle] && PISTES[cle].grille);
    /**
     * Apres un deplacement d'un robot de un.js (etat : x, y en unites, cap en degres) : un bord d'etage pris de cote
     * bloque le robot, une sortie par le bord d'un etage le fait tomber (il reste sur place jusqu'a « Reinitialiser »),
     * sinon il suit le relief (z, tangage). Les pistes sans dalles restent plates.
     */
    function relief(etat, x0, y0, ms) {
        const cle = pisteCourante();
        if (!avecRelief(cle)) { etat.z = 0; etat.tangage = 0; etat.tombe = false; return null; }
        if (etat.tombe) { etat.x = x0; etat.y = y0; return 'tombe'; }
        const p = versCm(etat.x, etat.y), z0 = etat.z || 0, zN = hauteur(cle, p.x, p.y, z0);
        if (zN - z0 > 3) { etat.x = x0; etat.y = y0; return 'bloque'; }   // bord d'un etage : infranchissable
        if (z0 - zN > 3) {
            etat.tombe = true; etat.tangage = 0; etat.vGauche = 0; etat.vDroite = 0;
            const texte = window.tr ? window.tr('Le robot est tombé de l\'étage (chute de {n} cm). « Réinitialiser » le remet au départ.', { n: Math.round(z0 - zN) })
                                    : 'Le robot est tombé de l\'étage (chute de ' + Math.round(z0 - zN) + ' cm). « Réinitialiser » le remet au départ.';
            if (window.consoleAjouterLigne) window.consoleAjouterLigne(texte, 'err');
            message(texte, true);
            return 'chute';
        }
        etat.z = zN;
        majBascules(cle, p.x, p.y, (ms || 0) / 1000);
        const a = etat.cap * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
        etat.tangage = Math.atan2(hauteur(cle, p.x + c * 5, p.y + s * 5, zN) - hauteur(cle, p.x - c * 5, p.y - s * 5, zN), 10);
        return null;
    }
    /** Robot pose (depart, reinitialisation, glisser-deposer) : debout, a la hauteur du relief sous lui. */
    function replacer(etat, pos) {
        bascules = {};
        const cle = pisteCourante();
        etat.tombe = false; etat.tangage = 0;
        if (!avecRelief(cle) || !pos) { etat.z = 0; return; }
        const p = versCm(pos.x, pos.y);
        etat.z = hauteur(cle, p.x, p.y, 99);   // sur un pont : sur le tablier
    }
    /** Ponts et bascules de la piste courante, pour la vue 3D. */
    function elements(type) {
        const cle = pisteCourante(), liste = [];
        if (!avecRelief(cle)) return liste;
        PISTES[cle].grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
            const d = cell && DALLES[cell.type];
            if (d && d[type]) liste.push({ c, r, rot: cell.rot || 0, h: d.h ? d.h() : 0, t: bascules[c + ',' + r] ?? 1 });
        }));
        return liste;
    }

    // ---------- Dessin d'une piste dans le canevas de un.js (unites de 300 x 220) ----------
    const edition = { actif: false, choix: { type: 'droite', rot: 0 }, gomme: false };
    function dessiner(ctx, cle, coul, mode) {
        const p = PISTES[cle];
        if (!p) return;
        const t = teintes(coul);
        ctx.save();
        ctx.fillStyle = t.fond; ctx.fillRect(0, 0, MQ_LARGEUR, MQ_HAUTEUR);
        ctx.translate(X0, 0); ctx.scale(U, U);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        p.dessin(ctx, t, mode || 'affichage');
        if (edition.actif && cle === 'e_perso') {   // cases de la grille bien visibles pendant l'edition
            ctx.save();
            ctx.strokeStyle = t.trait === '#ffffff' ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.35)';
            ctx.lineWidth = 0.4; ctx.setLineDash([1.5, 1.5]);
            for (let x = 0; x <= LARGEUR; x += DALLE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HAUTEUR); ctx.stroke(); }
            for (let y = 0; y <= HAUTEUR; y += DALLE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LARGEUR, y); ctx.stroke(); }
            ctx.restore();
        }
        ctx.restore();
    }

    // ---------- API pour un.js ----------
    const api = () => window.pisteMaqueenApi || null;
    const $ = id => document.getElementById(id);
    const tr = s => (window.tr ? window.tr(s) : s);
    function message(texte, erreur) { const a = api(); if (a) a.message(texte, !!erreur); }

    // ---------- Grande fenetre « Mode piste » (posee sur la zone de blocs, comme la vue Montage) ----------
    const fenetre = { ouverte: false, el: null, zone: null, places: [], observateur: null };
    function creerFenetre() {
        if (fenetre.el) return fenetre.el;
        const hote = $('blockly-wrapper');
        if (!hote) return null;
        const el = document.createElement('section');
        el.id = 'mode-piste';
        el.hidden = true;
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-labelledby', 'mode-piste-titre');
        el.innerHTML =
            '<div class="mode-piste-entete">' +
              '<div class="mode-piste-titres"><h3 id="mode-piste-titre"></h3><span id="mode-piste-sous-titre"></span></div>' +
              '<div class="mode-piste-outils" id="mode-piste-outils"></div>' +
              '<button type="button" id="mode-piste-fermer"></button>' +
            '</div>' +
            '<div class="mode-piste-barres" id="mode-piste-barres"></div>' +
            '<div class="mode-piste-zone" id="mode-piste-zone"></div>' +
            '<div id="dalles-editeur" hidden>' +
              '<div class="dalles-outils" role="group">' +
                '<button type="button" id="dalles-pivoter"></button>' +
                '<button type="button" id="dalles-gomme" aria-pressed="false"></button>' +
                '<button type="button" id="dalles-depart"></button>' +
                '<button type="button" id="dalles-vide"></button>' +
                '<button type="button" id="dalles-concours"></button>' +
                '<button type="button" id="dalles-terminer" class="principal"></button>' +
              '</div>' +
              '<div id="dalles-palette" role="group"></div>' +
              '<p class="dalles-aide"></p>' +
            '</div>';
        hote.appendChild(el);
        el.querySelector('#mode-piste-titre').textContent = tr('Mode piste');
        el.querySelector('#mode-piste-sous-titre').textContent = tr('Pistes de 200 × 150 cm à l\'échelle des robots');
        const fermer = el.querySelector('#mode-piste-fermer');
        fermer.textContent = tr('Fermer');
        fermer.title = tr('Remettre la piste dans le panneau de la simulation (Échap)');
        fermer.addEventListener('click', () => basculerFenetre(false));
        const libelles = {
            'dalles-pivoter': ['↻ Pivoter', 'Tourner d\'un quart de tour la dalle choisie (clic droit sur une dalle posée : la tourner)'],
            'dalles-gomme': ['Gomme', 'Retirer les dalles sur lesquelles on clique'],
            'dalles-depart': ['Départ ici', 'Le robot partira de sa position actuelle (déplacez-le d\'abord, après « Terminé »)'],
            'dalles-vide': ['Piste vide', 'Retirer toutes les dalles'],
            'dalles-concours': ['Copier le concours', 'Repartir de la piste du concours'],
            'dalles-terminer': ['Terminé', 'Quitter l\'édition de « Ma piste »'],
        };
        for (const [id, [texte, titre]] of Object.entries(libelles)) {
            const b = el.querySelector('#' + id);
            b.textContent = tr(texte); b.title = tr(titre);
        }
        el.querySelector('.dalles-outils').setAttribute('aria-label', tr('Outils de l\'éditeur de piste'));
        el.querySelector('#dalles-palette').setAttribute('aria-label', tr('Dalles à poser'));
        el.querySelector('.dalles-aide').textContent =
            tr('Choisissez une dalle, puis cliquez une case : elle remplace celle qui s\'y trouve. Clic droit sur une dalle posée : la tourner.');
        el.querySelector('#dalles-pivoter').addEventListener('click', () => { edition.choix.rot = (edition.choix.rot + 1) % 4; vignettes(); });
        el.querySelector('#dalles-gomme').addEventListener('click', () => { edition.gomme = !edition.gomme; vignettes(); });
        el.querySelector('#dalles-depart').addEventListener('click', departIci);
        el.querySelector('#dalles-vide').addEventListener('click', () => {
            if (perso.grille.some(r => r.some(Boolean)) && !confirm(tr('Retirer toutes les dalles de « Ma piste » ?'))) return;
            perso.grille = grilleVide(); sauverPerso(); redessiner();
        });
        el.querySelector('#dalles-concours').addEventListener('click', () => {
            if (perso.grille.some(r => r.some(Boolean)) && !confirm(tr('Remplacer « Ma piste » par une copie de la piste du concours ?'))) return;
            perso.grille = copieGrille(GRILLE_CONCOURS); sauverPerso(); redessiner();
        });
        el.querySelector('#dalles-terminer').addEventListener('click', terminerEdition);
        fenetre.el = el;
        fenetre.zone = el.querySelector('#mode-piste-zone');
        fenetre.observateur = new ResizeObserver(ajusterTaille);
        fenetre.observateur.observe(fenetre.zone);
        return el;
    }

    // La piste garde ses proportions (300 x 220) et prend toute la place disponible dans la zone.
    function ajusterTaille() {
        const piste = $('maqueen-piste');
        if (!fenetre.ouverte || !piste || !fenetre.zone) return;
        const l = fenetre.zone.clientWidth - 16, h = fenetre.zone.clientHeight - 16;
        if (l <= 0 || h <= 0) return;
        piste.style.width = Math.floor(Math.min(l, h * MQ_LARGEUR / MQ_HAUTEUR)) + 'px';
    }

    // Les elements deplaces gardent leurs ecouteurs (un.js) : on les remet a leur place a la fermeture.
    function deplacer(el, cible) {
        if (!el || !cible) return;
        const repere = document.createComment('place de #' + (el.id || el.className));
        el.parentNode.insertBefore(repere, el);
        fenetre.places.push({ el, repere });
        cible.appendChild(el);
    }
    function basculerFenetre(ouvrir) {
        if (ouvrir === fenetre.ouverte) return;
        const el = creerFenetre();
        if (!el) return;
        const btn = $('mode-piste-btn');
        if (ouvrir) {
            const panneau = $('piste-panneau');
            deplacer(panneau && panneau.querySelector('.maqueen-piste-barre'), el.querySelector('#mode-piste-outils'));
            deplacer($('piste-obstacles-barre'), el.querySelector('#mode-piste-barres'));
            deplacer($('maqueen-edition-barre'), el.querySelector('#mode-piste-barres'));
            deplacer($('maqueen-piste'), fenetre.zone);
            el.hidden = false;
            fenetre.ouverte = true;
            const titre = $('piste-titre');
            el.querySelector('#mode-piste-sous-titre').textContent =
                (titre && titre.textContent && titre.textContent !== 'Piste' ? titre.textContent + ' · ' : '') +
                tr('Pistes de 200 × 150 cm à l\'échelle des robots');
            document.addEventListener('keydown', clavier, true);
            ajusterTaille();
            majBouton3D();
            setTimeout(() => { const f = $('mode-piste-fermer'); if (f) f.focus(); }, 30);
        } else {
            if (edition.actif) terminerEdition();
            // La vue choisie (dessus ou 3D) est gardee : la vue 3D suit la piste dans le panneau.
            while (fenetre.places.length) {
                const { el: noeud, repere } = fenetre.places.pop();
                repere.parentNode.insertBefore(noeud, repere);
                repere.remove();
            }
            const piste = $('maqueen-piste');
            if (piste) piste.style.width = '';
            el.hidden = true;
            fenetre.ouverte = false;
            document.removeEventListener('keydown', clavier, true);
            if (btn) btn.focus();
        }
        if (btn) {
            btn.setAttribute('aria-pressed', String(fenetre.ouverte));
            btn.querySelector('.mode-piste-libelle').textContent = fenetre.ouverte ? tr('Réduire') : tr('Mode piste');
            btn.title = fenetre.ouverte ? tr('Remettre la piste dans le panneau de la simulation')
                                        : tr('Agrandir la piste sur la zone de blocs (pistes à l\'échelle, dalles)');
        }
        const a = api();
        if (a) a.apresRedimension();
    }
    function clavier(e) {
        if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.fen-voile')) return;
        e.stopPropagation();
        if (edition.actif) terminerEdition(); else basculerFenetre(false);
    }

    /** Bascule « Dessus | 3D » (maquette C) : seulement sur les pistes a l'echelle, dans le panneau comme dans la fenetre. */
    let choixBranche = false;
    function majBouton3D() {
        const choix = $('piste-vue-choix'), a = api();
        if (!choix || !a) return;
        if (!choixBranche) {
            choixBranche = true;
            choix.addEventListener('click', e => {
                const b = e.target.closest('button[data-vue]');
                if (!b || !window.vuePiste3D) return;
                const en3d = b.dataset.vue === '3d';
                if (en3d && edition.actif) terminerEdition();
                if (en3d !== window.vuePiste3D.actif()) window.vuePiste3D.basculer(en3d);
            });
        }
        const echelle = Object.prototype.hasOwnProperty.call(PISTES, a.pisteActuelle());
        choix.hidden = !echelle;
        if (!echelle && window.vuePiste3D && window.vuePiste3D.actif()) window.vuePiste3D.basculer(false);
    }

    // ---------- Editeur « Ma piste » en dalles ----------
    function redessiner() { const a = api(); if (a) a.redessiner(); }
    function vignettes() {
        const palette = $('dalles-palette');
        if (!palette) return;
        const a = api(), t = teintes(a ? a.couleurs() : null);
        palette.textContent = '';
        for (const [type, d] of Object.entries(DALLES)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'dalle-vignette';
            b.title = tr(d.nom);
            b.setAttribute('aria-label', tr(d.nom));
            const choisi = !edition.gomme && edition.choix.type === type;
            b.setAttribute('aria-pressed', String(choisi));
            const cv = document.createElement('canvas');
            cv.width = 50; cv.height = 50;
            const c = cv.getContext('2d');
            c.fillStyle = t.fond; c.fillRect(0, 0, 50, 50);
            c.scale(2, 2);
            dessinerDalle(c, { type, rot: choisi ? edition.choix.rot : 0 }, t);
            b.appendChild(cv);
            b.addEventListener('click', () => {
                if (edition.choix.type !== type) edition.choix = { type, rot: 0 };
                edition.gomme = false;
                vignettes();
            });
            palette.appendChild(b);
        }
        const gomme = $('dalles-gomme');
        if (gomme) gomme.setAttribute('aria-pressed', String(edition.gomme));
    }
    function caseSous(e) {
        const cv = $('maqueen-piste-canevas');
        if (!cv) return null;
        const r = cv.getBoundingClientRect();
        const p = versCm((e.clientX - r.left) / r.width * MQ_LARGEUR, (e.clientY - r.top) / r.height * MQ_HAUTEUR);
        const col = Math.floor(p.x / DALLE), rangee = Math.floor(p.y / DALLE);
        return col >= 0 && rangee >= 0 && col < COLONNES && rangee < RANGEES ? { col, rangee } : null;
    }
    function poserDalle(e) {
        if (!edition.actif) return;
        const cas = caseSous(e);
        if (!cas) return;
        perso.grille[cas.rangee][cas.col] = edition.gomme ? null : { type: edition.choix.type, rot: edition.choix.rot };
        sauverPerso(); redessiner();
    }
    function tournerDalle(e) {
        if (!edition.actif) return;
        e.preventDefault();
        const cas = caseSous(e);
        const cell = cas && perso.grille[cas.rangee][cas.col];
        if (!cell) return;
        cell.rot = ((cell.rot || 0) + 1) % 4;
        sauverPerso(); redessiner();
    }
    function departIci() {
        const a = api(), etat = a && a.etatRobot();
        if (!etat) { message(tr('Posez d\'abord un bloc d\'un robot (Maqueen Plus, Kitrobot v2 ou Maqueen Lite).'), true); return; }
        const p = versCm(etat.x, etat.y);
        perso.depart = [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(etat.cap % 360)];
        sauverPerso();
        message(tr('Départ de « Ma piste » enregistré à la position du robot.'));
    }
    function entrerEdition() {
        const a = api();
        if (!a) return;
        // Premiere ouverture : on part d'une copie de la piste du concours (comme dans le projet mBot2).
        if (!perso.ouverte) { perso.grille = copieGrille(GRILLE_CONCOURS); perso.ouverte = true; sauverPerso(); }
        basculerFenetre(true);
        if (window.vuePiste3D && window.vuePiste3D.actif()) window.vuePiste3D.basculer(false);
        edition.actif = true;
        if (a.pisteActuelle() !== 'e_perso') a.changerPiste('e_perso');
        const piste = $('maqueen-piste');
        if (piste) piste.classList.add('edition-dalles');
        const editeur = $('dalles-editeur');
        if (editeur) editeur.hidden = false;
        const select = $('maqueen-piste-select');
        if (select) select.disabled = true;
        vignettes();
        redessiner();
    }
    function terminerEdition() {
        if (!edition.actif) return;
        edition.actif = false;
        const piste = $('maqueen-piste');
        if (piste) piste.classList.remove('edition-dalles');
        const editeur = $('dalles-editeur');
        if (editeur) editeur.hidden = true;
        const select = $('maqueen-piste-select');
        if (select) select.disabled = false;
        const a = api();
        if (a) a.changerPiste('e_perso');   // redessine et ramene le robot au depart de « Ma piste »
    }

    function installer() {
        const cv = $('maqueen-piste-canevas');
        if (cv) {
            cv.addEventListener('click', poserDalle);
            cv.addEventListener('contextmenu', tournerDalle);
        }
        const btn = $('mode-piste-btn');
        if (btn) btn.addEventListener('click', () => basculerFenetre(!fenetre.ouverte));
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer);
    else installer();

    window.PisteEchelle = {
        U, X0, LARGEUR, HAUTEUR, DALLE, COLONNES, RANGEES, PIVOT_BASCULE, DALLES, PISTES,
        versUnites, versCm, teintes, dessiner, lieu, hauteurFixe, hauteur, relief, replacer,
        ponts: () => elements('pont'), bascules: () => elements('bascule'),
        avecRelief: () => avecRelief(pisteCourante()),
        get largeurLigne() { return largeurLigne; },
        definirLargeurLigne(v) {
            largeurLigne = Math.max(1, Math.min(5, Number(v) || 2.5));
            try { localStorage.setItem(CLE_LIGNE, String(largeurLigne)); } catch (e) { /* stockage indisponible */ }
        },
        estEchelle: cle => Object.prototype.hasOwnProperty.call(PISTES, cle),
        editer: entrerEdition,
        terminerEdition,
        enEdition: () => edition.actif,
        basculerFenetre,
        majBouton3D,
        fenetreOuverte: () => fenetre.ouverte,
        perso: () => ({ grille: copieGrille(perso.grille), depart: perso.depart.slice() }),
        definirPerso(m) {
            if (!m || !grilleValide(m.grille)) return false;
            perso.grille = copieGrille(m.grille); perso.ouverte = true;
            if (Array.isArray(m.depart) && m.depart.length === 3 && m.depart.every(Number.isFinite)) perso.depart = m.depart.map(Number);
            sauverPerso();
            return true;
        },
        // Pour les verifications automatiques.
        test: { edition, poserCase(col, rangee, type, rot) { perso.grille[rangee][col] = type ? { type, rot: rot || 0 } : null; sauverPerso(); redessiner(); } },
    };
})();
