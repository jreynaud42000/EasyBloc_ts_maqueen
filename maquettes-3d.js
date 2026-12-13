// Scene 3D commune aux kits Technologie Services (dec. 2026, demande de l'utilisateur : les deux variantes au choix).
// Des que le programme utilise au moins deux des trois kits (pergola, portail, porte d'entree ; choix de l'utilisateur),
// la section « Maquettes » de Peripheriques remplace leurs vues ; seuls les kits utilises y apparaissent :
//   - decor « Table »  : les kits poses cote a cote sur un plan de travail, chacun a sa taille (variante A) ;
//   - decor « Jardin » : le portail agrandi a l'entree, la pergola sur sa terrasse, la porte d'entree dans le
//     prolongement du mur rouge de la maison (demande de l'utilisateur).
// Les legendes et les commandes (curseur Pluie, boutons de la porte) restent dans les sections des kits.
// Les maquettes viennent de pergola-3d.js, portail-3d.js et porte-3d.js (window.EB_kits) ; leur etat suit les vues seules.
// API : window.maquettes3D.kits({ pergola, portail, porte }) puis .reevaluer()  (un.js, rafraichirPanneauGrove)
// Plusieurs exemplaires (dec. 2026) : chaque valeur est le nombre d'exemplaires du kit (0 a 3). Les exemplaires 2 et 3 sont
// construits a la demande, decales d'un rang (DECALAGES) ; le plan de travail s'allonge et la camera recule d'autant.
(function () {
    'use strict';
    const CLE_DECOR = 'maquettes3dDecor';
    let api = null, echec = false;
    let decor = 'table';
    let kitsVisibles = { pergola: 1, portail: 1, porte: 1 };
    // Decalage (x, z) d'un exemplaire au suivant, par decor : un rang derriere sur la table, vers le jardin sinon
    const DECALAGES = {
        table: { pergola: [0, -6.6], portail: [0, -6.6], porte: [0, -6.6] },
        jardin: { pergola: [0, 7.2], portail: [0, 4.2], porte: [0, -3.6] },
    };
    const NOMS_KITS = { pergola: 'Pergola', portail: 'Portail', porte: "Porte d'entrée" };
    try { if (localStorage.getItem(CLE_DECOR) === 'jardin') decor = 'jardin'; } catch (e) { /* stockage indisponible */ }

    // Hauteur du dessous de la pergola (socle) : le plan de travail et la pelouse sont a ce niveau.
    const Y_SOL = -0.53;
    const DECORS = {
        // Variante A : kits a leur taille relative (le portail est plus petit que la pergola)
        // Porte d'entree (reduite : son mur fait 6,4 de large) entre la pergola et le portail
        table: { pergola: { x: -3.4, z: 0, r: 0, e: 1 }, porte: { x: 1.6, z: 0.2, r: 0, e: 0.45 }, portail: { x: 5.6, z: 0.4, r: 0, e: 0.62 },
                 cam: [3.2, 9.6, 15.0], cible: [1.0, 0.4, 0] },
        // Variante B : le portail, agrandi, ferme l'ouverture de la haie ; son boitier sert de pilier cote exterieur et le
        // vantail s'ouvre vers le jardin (groupe tourne d'un demi-tour). Ouvert, son bout arrive vers x = -0,5 : la pergola
        // est reculee (socle de x = -7,3 a -1,0) pour qu'il ne rentre pas dans la terrasse (capture de l'utilisateur).
        // Portail pivote de 90 deg dans le sens trigonometrique, vu du dessus (capture de l'utilisateur) : r = 1,5 pi.
        // Porte d'entree (capture de l'utilisateur) : tournee de 90 deg, dans le prolongement du mur rouge de la pergola
        // (x = -7,05, de z = -3,5 a 1,9) ; son mur va de z = -6,75 a -3,55, la micro:bit cote maison, face au jardin (+x).
        // y = 0 : posee sur une dalle au niveau de la terrasse (demande de l'utilisateur), qui sert aussi de seuil.
        jardin: { pergola: { x: -4.2, z: -0.8, r: 0, e: 1 }, porte: { x: -7.05, z: -5.15, r: Math.PI / 2, e: 0.5, y: 0 }, portail: { x: 4.6, z: -1.6, r: Math.PI * 1.5, e: 1.1 },
                  cam: [0.9, 10.5, 14.5], cible: [-1.0, 0.2, -1.6] },
    };

    function construire(box) {
        const v = window.EB_vue3D.creerVue(box, { cam: DECORS[decor].cam, cible: DECORS[decor].cible, dmin: 6, dmax: 28, hemi: 0.62,
            soleil: [7, 13, 6, 1.05], ombre: 10, cibleSoleil: [1, 0, 0] });
        const THREE = v.THREE;
        // Exemplaires de chaque kit, construits a la demande (n = 1 a 3) : exemplaires[kit][n - 1]
        const exemplaires = { pergola: [], portail: [], porte: [] };
        let boitierOpaque = null;
        function exemplaire(id, n) {
            if (!exemplaires[id][n - 1]) {
                const k = window.EB_kits[id](THREE, n);
                v.scene.add(k.groupe); v.surImage(k.etape);
                if (k.appliquerLeds) k.appliquerLeds();
                if (id === 'portail' && boitierOpaque !== null && k.boitierOpaque) k.boitierOpaque(boitierOpaque);
                exemplaires[id][n - 1] = k;
            }
            return exemplaires[id][n - 1];
        }
        const pergola = exemplaire('pergola', 1), portail = exemplaire('portail', 1), porte = exemplaire('porte', 1);

        const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85 }, o));
        const add = (g, m, x, y, z, par) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
        function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }
        let graine = 5;
        const alea = () => { graine = (graine * 16807) % 2147483647; return (graine - 1) / 2147483646; };

        // ---- Decor « Table » : plan de travail en bois clair sur pieds ----
        const table = new THREE.Group(); v.scene.add(table);
        const plateau = tex(512, 256, (g, w, h) => { g.fillStyle = '#c99a62'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,75,35,.3)';
            for (let i = 0; i < 40; i++) { g.beginPath(); const y = alea() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + 6, w * .6, y - 6, w, y + 2); g.stroke(); } });
        const plateauTable = add(new THREE.BoxGeometry(17, 0.35, 9.5), std({ map: plateau, roughness: 0.7 }), 0.9, Y_SOL - 0.175, 0.2, table);
        const piedsArriere = [];
        [[-7.2, -4.2], [-7.2, 4.6], [9, -4.2], [9, 4.6]].forEach(([x, z]) => {
            const pied = add(new THREE.BoxGeometry(0.4, 3, 0.4), std({ color: 0x6b4a33 }), x, Y_SOL - 1.85, z, table);
            if (z < 0) piedsArriere.push(pied); });
        // Plusieurs rangs d'exemplaires : plateau allonge vers l'arriere
        function allongerTable(rangs) {
            const extra = 6.6 * (rangs - 1);
            plateauTable.scale.z = (9.5 + extra) / 9.5; plateauTable.position.z = 0.2 - extra / 2;
            piedsArriere.forEach(p => { p.position.z = -4.2 - extra; });
        }

        // ---- Decor « Jardin » : pelouse, allee de gravier du portail a la terrasse, haies et massifs ----
        const jardin = new THREE.Group(); v.scene.add(jardin);
        const herbe = tex(512, 512, (g, w, h) => { g.fillStyle = '#4f7d3a'; g.fillRect(0, 0, w, h);
            for (let i = 0; i < 2500; i++) { g.fillStyle = alea() < 0.5 ? 'rgba(90,140,60,.6)' : 'rgba(60,100,40,.6)'; g.fillRect(alea() * w, alea() * h, 2, 5); } });
        herbe.wrapS = herbe.wrapT = THREE.RepeatWrapping; herbe.repeat.set(6, 6);
        const pelouse = add(new THREE.CircleGeometry(15, 64), std({ map: herbe, roughness: 1 }), 1, Y_SOL - 0.01, 0, jardin);
        pelouse.rotation.x = -Math.PI / 2; pelouse.castShadow = false;
        const gravier = tex(256, 256, (g, w, h) => { g.fillStyle = '#cbbfa8'; g.fillRect(0, 0, w, h);
            for (let i = 0; i < 1800; i++) { g.fillStyle = alea() < 0.5 ? '#b3a68e' : '#e0d7c4'; g.fillRect(alea() * w, alea() * h, 3, 3); } });
        gravier.wrapS = gravier.wrapT = THREE.RepeatWrapping; gravier.repeat.set(1, 1);
        const allee = add(new THREE.PlaneGeometry(3.1, 1.8), std({ map: gravier, roughness: 1 }), 0.55, Y_SOL, -1.7, jardin);
        allee.rotation.x = -Math.PI / 2; allee.castShadow = false;
        // Dalle de la porte d'entree (visible avec ce kit) : au niveau de la terrasse (dessus en y = 0), sous le kit et ses
        // volets, et devant la porte en guise de seuil ; elle touche la terrasse (z = -3,6)
        const alleePorte = add(new THREE.BoxGeometry(2.3, -Y_SOL, 3.25), std({ color: 0xdedad2, roughness: 0.9 }), -6.8, Y_SOL / 2, -5.225, jardin);
        const haie = std({ color: 0x2f5e2c, roughness: 0.95 });
        // Haie le long de x = 1,6 ; elle va jusqu'aux bords de l'allee (z = -2,6 et -0,8, demande de l'utilisateur)
        add(new THREE.BoxGeometry(0.6, 0.7, 4.4), haie, 1.55, Y_SOL + 0.35, -4.8, jardin);
        add(new THREE.BoxGeometry(0.6, 0.7, 6.8), haie, 1.55, Y_SOL + 0.35, 2.6, jardin);
        [[-6.5, 3.5], [-5.0, -7.8], [-0.5, 3.8], [-3.4, -6.6], [0.4, 5.2]].forEach(([x, z]) => {
            const b = add(new THREE.SphereGeometry(0.55 + alea() * 0.3, 14, 10), haie, x, Y_SOL + 0.35, z, jardin); b.scale.y = 0.75; });
        [[0.6, 3.0, 0xe0607e], [-0.6, 4.6, 0xf2c14e], [-6.0, 2.6, 0xe0607e]].forEach(([x, z, c]) => {
            for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.09, 8, 6), std({ color: c, roughness: 0.6 }), x + (alea() - 0.5) * 0.7, Y_SOL + 0.62, z + (alea() - 0.5) * 0.5, jardin); });

        // Disposition choisie par l'utilisateur (bouton « Disposer », EB_vue3D.preparerDisposition) : x, z et r memorises
        // Identifiant d'un exemplaire pour « Disposer » : « pergola » pour le premier (dispositions deja memorisees), puis
        // « pergola2 », « pergola3 »
        const idDispo = (id, n) => (n > 1 ? id + n : id);
        const tr = t => (window.tr ? window.tr(t) : t);
        const dispo = window.EB_vue3D.preparerDisposition(v, box, { cle: 'maquettes3dDisposition', decor: () => decor,
            modules: () => ['pergola', 'portail', 'porte'].flatMap(id => Array.from({ length: kitsVisibles[id] }, (x, k) => ({
                id: idDispo(id, k + 1), nom: tr(NOMS_KITS[id]) + (kitsVisibles[id] > 1 ? ' ' + (k + 1) : ''), groupe: exemplaire(id, k + 1).groupe }))),
            replacer: () => choisir(decor, false) });
        function placer(id, n, p, yBas) {
            const [dx, dz] = DECALAGES[decor][id];
            const base = Object.assign({}, p, { x: p.x + dx * (n - 1), z: p.z + dz * (n - 1) });
            const m = Object.assign(base, dispo.lire(decor, idDispo(id, n)) || {});
            const k = exemplaire(id, n);
            k.groupe.position.set(m.x, yBas, m.z); k.groupe.rotation.y = m.r; k.groupe.scale.setScalar(p.e);
        }
        const rangs = () => Math.max(1, kitsVisibles.pergola, kitsVisibles.portail, kitsVisibles.porte);
        let rangsCadres = 1;
        function choisir(d, recadrer) {
            decor = d;
            const D = DECORS[d];
            table.visible = d === 'table'; jardin.visible = d === 'jardin';
            v.scene.background.setHex(d === 'jardin' ? 0x9fc3df : 0x1b1e24);
            for (let n = 1; n <= 3; n++) {
                if (n <= kitsVisibles.pergola || exemplaires.pergola[n - 1]) placer('pergola', n, D.pergola, 0);
                // Le dessous des plaques du portail (y = 0,05 dans son groupe) pose sur le plan de travail ou la pelouse
                if (n <= kitsVisibles.portail || exemplaires.portail[n - 1]) placer('portail', n, D.portail, Y_SOL - 0.05 * D.portail.e);
                if (n <= kitsVisibles.porte || exemplaires.porte[n - 1]) placer('porte', n, D.porte, D.porte.y !== undefined ? D.porte.y : Y_SOL);
            }
            montrer();
            if (recadrer) cadrer();
        }
        // Camera du decor, reculee par exemplaire supplementaire (table : rangs vers l'arriere ; jardin : pergolas vers
        // la camera, portes vers la maison)
        function cadrer() {
            const D = DECORS[decor], recul = rangs() - 1, table = decor === 'table';
            v.cam.position.set(D.cam[0], D.cam[1] + (table ? 3 : 4) * recul, D.cam[2] + (table ? 2 : 7) * recul);
            v.ctl.target.set(D.cible[0], D.cible[1], D.cible[2] + (table ? -3.3 : 1.8) * recul);
            v.ctl.update();
            rangsCadres = rangs();
        }
        // Seuls les kits du programme sont montres ; le bouton du boitier n'a de sens qu'avec le portail
        function montrer() {
            ['pergola', 'portail', 'porte'].forEach(id => {
                for (let n = 1; n <= kitsVisibles[id]; n++) if (!exemplaires[id][n - 1]) { exemplaire(id, n); placer(id, n, DECORS[decor][id], id === 'pergola' ? 0 : id === 'portail' ? Y_SOL - 0.05 * DECORS[decor].portail.e : (DECORS[decor].porte.y !== undefined ? DECORS[decor].porte.y : Y_SOL)); }
                exemplaires[id].forEach((k, i) => { if (k) k.groupe.visible = i < kitsVisibles[id]; });
            });
            alleePorte.visible = kitsVisibles.porte > 0;
            allongerTable(decor === 'table' ? rangs() : 1);
            if (rangs() !== rangsCadres) cadrer();
            const b = box.querySelector('.vue3d-second'); if (b) b.hidden = !kitsVisibles.portail;
            dispo.majListe();
        }
        choisir(decor, false);
        return { demarrer: v.demarrer, choisir, montrer, anglePortail: portail.angle, anglePorte: porte.angle,
            boitierOpaque: o => { boitierOpaque = o; exemplaires.portail.forEach(k => { if (k && k.boitierOpaque) k.boitierOpaque(o); }); },
            exemplaires: () => ({ pergola: exemplaires.pergola.filter(k => k && k.groupe.visible).length,
                portail: exemplaires.portail.filter(k => k && k.groupe.visible).length, porte: exemplaires.porte.filter(k => k && k.groupe.visible).length }) };
    }

    // Choix du decor : deux boutons groupes en haut a gauche de la vue (aria-pressed sur le decor actif)
    function boutonsDecor(box) {
        const tr = t => (window.tr ? window.tr(t) : t);
        const groupe = document.createElement('div');
        groupe.className = 'vue3d-decor'; groupe.setAttribute('role', 'group'); groupe.setAttribute('aria-label', tr('Décor de la scène'));
        const boutons = [['table', 'Table'], ['jardin', 'Jardin']].map(([id, nom]) => {
            const b = document.createElement('button');
            b.type = 'button'; b.textContent = tr(nom); b.dataset.decor = id;
            b.title = tr(id === 'table' ? 'Les kits sur une table' : 'Les kits dans le jardin');
            b.addEventListener('click', () => {
                if (api) api.choisir(id, true);
                try { localStorage.setItem(CLE_DECOR, id); } catch (e) { /* stockage indisponible */ }
                majBoutons();
            });
            groupe.appendChild(b); return b;
        });
        const majBoutons = () => boutons.forEach(b => b.setAttribute('aria-pressed', b.dataset.decor === decor ? 'true' : 'false'));
        majBoutons();
        box.appendChild(groupe);
    }

    let evaluer = () => {};
    function preparer() {
        const box = document.getElementById('grove-maquettes-3d');
        if (!box) return;
        const section = box.closest('.grove-bloc');
        if (!window.THREE || !window.THREE.OrbitControls || !window.EB_vue3D || !window.EB_vue3D.webglDisponible()
            || !window.EB_kits || !window.EB_kits.pergola || !window.EB_kits.portail || !window.EB_kits.porte || !window.IntersectionObserver) { echec = true; return; }
        let visible = false;
        evaluer = () => {
            const montree = section && !section.classList.contains('replie');
            if (montree && visible && !api && !echec) {
                try {
                    api = construire(box);
                    box.hidden = false;
                    const aide = document.getElementById('grove-maquettes-3d-aide'); if (aide) aide.hidden = false;
                    boutonsDecor(box);
                    window.EB_kits.boutonBoitier(box, o => api.boitierOpaque(o));
                    api.montrer();
                    window.maquettes3D.agrandir = window.EB_vue3D.preparerAgrandissement(box, {
                        poignee: document.getElementById('grove-maquettes-3d-poignee'), cle: 'maquettes3dHauteur' });
                } catch (e) { echec = true; console.warn('Scène 3D commune indisponible :', e); box.hidden = true; return; }
            }
            if (api) api.demarrer(montree && visible);
        };
        const obs = new IntersectionObserver(entrees => { visible = entrees.some(e => e.isIntersecting); evaluer(); });
        obs.observe(section || box);
        document.addEventListener('visibilitychange', () => evaluer());
    }

    window.maquettes3D = {
        // La scene commune n'existe que si WebGL et les deux maquettes sont disponibles (sinon : vues separees)
        disponible: () => !echec && !!(window.THREE && window.EB_kits && window.EB_kits.pergola && window.EB_kits.portail
            && window.EB_kits.porte && window.EB_vue3D && window.EB_vue3D.webglDisponible()),
        kits(k) {
            const nb = x => Math.max(0, Math.min(3, x === true ? 1 : Number(x) || 0));
            kitsVisibles = { pergola: nb(k.pergola), portail: nb(k.portail), porte: nb(k.porte) };
            if (api) api.montrer();
        },
        exemplaires: () => (api ? api.exemplaires() : null),
        reevaluer: () => evaluer(),
        actif: () => !!api,
        decor: () => decor,
        anglePortail: () => (api ? api.anglePortail() : 0),
        anglePorte: () => (api ? api.anglePorte() : 0),
        choisir(d) { if (DECORS[d]) { if (api) api.choisir(d, true); else decor = d; } },
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preparer); else preparer();
})();
