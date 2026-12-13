// Scene 3D commune aux cartes Kitronik (dec. 2026, demande de l'utilisateur : les trois decors au choix).
// Des que le programme utilise au moins deux des trois cartes (feu STOP:bit, lampadaire LAMP:bit, barriere ACCESS:bit),
// la section « Cartes Kitronik » de Peripheriques montre ces cartes dans une meme scene ; seules les cartes utilisees
// y apparaissent :
//   - decor « Parking »         : route qui entre dans un parking, barriere a l'entree, feu avant la barriere,
//                                 lampadaire qui eclaire l'acces ;
//   - decor « Passage piéton »  : rue avec passage pieton, feu et lampadaire sur le trottoir d'en face, barriere a la
//                                 sortie d'un parking voisin ;
//   - decor « Table »           : les trois cartes posees cote a cote, a leur taille, comme en classe.
// Chaque carte est dessinee comme le produit (carte noire cerclee de blanc, micro:bit vissee) ; elle est agrandie dans
// les decors de rue. L'etat vient de « Peripheriques » (un.js : dessinerStopbit, dessinerLampbit, dessinerAccessbit),
// lu a chaque image : feux allumes, lampe allumee, angle de la barriere. Le curseur « Lumiere ambiante » du LAMP:bit
// fait passer la scene du jour a la nuit, pour voir la lampe s'allumer quand il fait sombre.
// Les legendes et le curseur restent dans les sections des cartes ; leurs petits dessins 2D sont masques.
// Plusieurs exemplaires (dec. 2026) : jusqu'a 3 cartes de chaque sorte ; l'exemplaire n lit son etat dans les copies
// « -n » de Peripheriques (#grove-stopbit-visuel-2...). Cles des cartes : stopbit, stopbit2, stopbit3, lampbit2...
// API : window.kitronik3D.cartes({ stopbit, lampbit, accessbit }) (nombre de cartes de chaque sorte, 0 a 3) puis .reevaluer()
//       (un.js, rafraichirPanneauGrove)
(function () {
    'use strict';
    const CLE_DECOR = 'kitronik3dDecor';
    let api = null, echec = false;
    let decor = 'parking';
    let cartesVisibles = { stopbit: 1, lampbit: 1, accessbit: 1 };
    const SORTES = ['stopbit', 'lampbit', 'accessbit'];
    const cleCarte = (sorte, n) => (n > 1 ? sorte + n : sorte);
    const idN = (id, n) => (n > 1 ? id + '-' + n : id);
    // Exemplaires 2 et 3 sans place reglee dans DECORS : place du premier decalee de (x, z) par exemplaire
    const DECALAGES = {
        table: { stopbit: [1.2, -1.6], lampbit: [1.2, -1.6], accessbit: [0, -2.2] },
        parking: { stopbit: [0, -3.0], lampbit: [0, 2.8], accessbit: [0, -3.5] },
        passage: { stopbit: [2.4, 0], lampbit: [-2.6, 0], accessbit: [2.6, 0] },
    };
    try { const d = localStorage.getItem(CLE_DECOR); if (d === 'table' || d === 'passage' || d === 'parking') decor = d; } catch (e) { /* stockage indisponible */ }

    // Position de chaque carte : x, z, rotation r (autour de la verticale), echelle e. La face des cartes regarde +z.
    const DECORS = {
        // Deuxieme STOP:bit (dec. 2026) : stopbit2, place a part dans chaque decor
        table: { stopbit: { x: -3.0, z: 0, r: 0, e: 1 }, stopbit2: { x: -1.8, z: -1.6, r: 0, e: 1 }, lampbit: { x: -0.6, z: 0, r: 0, e: 1 }, accessbit: { x: 4.2, z: 0, r: 0, e: 1 },
                 cam: [0.6, 4.6, 10.5], cible: [0.4, 1.3, 0] },
        // Route le long de z (de la camera vers le parking, z < 0) ; barriere a l'entree (z = 0), son bras traverse la route
        parking: { stopbit: { x: 2.7, z: 3.0, r: 0, e: 1.4 }, stopbit2: { x: -2.7, z: -2.6, r: Math.PI, e: 1.4 }, lampbit: { x: -2.6, z: 1.2, r: 0, e: 1.4 }, accessbit: { x: 2.65, z: 0, r: 0, e: 1.4 },
                   cam: [7.5, 7.0, 13.5], cible: [0, 1.4, -1.0] },
        // Rue le long de x ; trottoir d'en face en z < -2 ; sortie de parking entre x = 4,4 et 8
        passage: { stopbit: { x: 1.8, z: -2.9, r: 0, e: 1.4 }, stopbit2: { x: -1.2, z: 2.9, r: Math.PI, e: 1.4 }, lampbit: { x: -3.4, z: -3.3, r: -Math.PI / 2, e: 1.4 }, accessbit: { x: 8.7, z: -3.3, r: 0, e: 1.4 },
                   cam: [1.5, 8.0, 14.0], cible: [2.0, 1.2, -2.5] },
    };

    // ---- Etat lu dans « Peripheriques » ----
    const feuAllume = (c, n) => { const f = document.querySelector('#' + idN('grove-stopbit-visuel', n) + ' .stopbit-feu.' + c); return !!(f && f.classList.contains('allume')); };
    const lampeAllumee = n => { const s = document.getElementById(idN('grove-lampbit-visuel', n)); return !!(s && s.classList.contains('allume')); };
    const lumiereAmbiante = () => { const c = document.getElementById('grove-lampbit-lumiere'); return c ? Number(c.value) : 600; };
    // Bras du dessin : rotate(angle - 90) ; angle 90 = baissee, 0 = levee
    const angleBarriere = n => { const b = document.getElementById(idN('grove-accessbit-bras', n));
        const a = b ? /rotate\((-?[\d.]+)/.exec(b.getAttribute('transform') || '') : null; return a ? Number(a[1]) + 90 : 90; };

    function construire(box) {
        const v = window.EB_vue3D.creerVue(box, { cam: DECORS[decor].cam, cible: DECORS[decor].cible, dmin: 4, dmax: 30, hemi: 0.62,
            soleil: [7, 13, 6, 1.05], ombre: 12, cibleSoleil: [1, 0, -1] });
        const THREE = v.THREE;
        const hemi = v.scene.children.find(o => o.isHemisphereLight);
        const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o));
        const add = (g, m, x, y, z, par) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }
        let graine = 11;
        const alea = () => { graine = (graine * 16807) % 2147483647; return (graine - 1) / 2147483646; };
        const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const NOIR = std({ color: 0x1c1c1f, roughness: 0.55 }), BLANC = std({ color: 0xf2f2f2, roughness: 0.6 });
        const OR = std({ color: 0xd8b24a, metalness: 0.6, roughness: 0.35 });
        // Plaque aux coins arrondis (carte noire), extrudee vers +z
        function plaque(w, h, rayon, ep, mat, x, y, z, par) {
            const s = new THREE.Shape(), r = Math.min(rayon, w / 2, h / 2), x0 = -w / 2, y0 = 0;
            s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
            s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
            s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
            const g = new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false, curveSegments: 10 });
            return add(g, mat, x, y, z, par);
        }
        // Carte noire cerclee de blanc (liseré blanc juste derriere, un peu plus grand)
        function carte(w, h, rayon, x, y, par) {
            plaque(w + 0.08, h + 0.08, rayon + 0.04, 0.03, BLANC, x, y - 0.04, -0.035, par);
            return plaque(w, h, rayon, 0.05, NOIR, x, y, -0.02, par);
        }
        // micro:bit vissee sur la carte : plaque sombre, 25 LED, deux boutons, connecteur dore en bas
        const ledsMicrobit = tex(128, 104, (g, w, h) => { g.fillStyle = '#26282d'; g.fillRect(0, 0, w, h);
            g.fillStyle = '#3a3d44'; g.fillRect(6, 30, 16, 16); g.fillRect(w - 22, 30, 16, 16);
            for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { g.fillStyle = '#5a2020'; g.fillRect(38 + i * 12, 14 + j * 13, 5, 7); }
            g.fillStyle = '#d8b24a'; g.fillRect(0, h - 14, w, 14); });
        function microbit(x, y, z, par) {
            const m = std({ map: ledsMicrobit, roughness: 0.5 });
            add(B(0.9, 0.72, 0.04), [NOIR, NOIR, NOIR, NOIR, m, NOIR], x, y, z, par);
            [-0.32, 0.32].forEach(dx => add(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10), OR, x + dx, y - 0.3, z + 0.02, par).rotation.x = Math.PI / 2);
        }
        // Pied en croix « Kitronik »
        function pied(par, large) {
            add(B(large, 0.06, 0.22), NOIR, 0, 0.03, 0, par);
            add(B(0.22, 0.06, large * 0.6), NOIR, 0, 0.03, 0, par);
        }

        // ---- Feu tricolore STOP:bit : tete cerclee de blanc, trois LED de 10 mm sous leur visiere ----
        function feu(n) {
            const g = new THREE.Group();
            pied(g, 1.0);
            carte(0.82, 2.75, 0.32, 0, 0.12, g);
            const feux = [['rouge', 0xe00800, 2.45], ['orange', 0xffb000, 1.85], ['vert', 0x19e05a, 1.25]].map(([c, couleur, y]) => {
                const m = std({ color: new THREE.Color(couleur).multiplyScalar(0.25), emissive: couleur, emissiveIntensity: 0, roughness: 0.3 });
                add(new THREE.SphereGeometry(0.17, 20, 14), m, 0, y, 0.05, g);
                const visiere = add(new THREE.CylinderGeometry(0.23, 0.23, 0.26, 18, 1, true, Math.PI / 2, Math.PI),
                    std({ color: 0x111113, side: THREE.DoubleSide, roughness: 0.6 }), 0, y + 0.01, 0.15, g);
                visiere.rotation.x = Math.PI / 2;
                return { c, couleur, m, eteint: new THREE.Color(couleur).multiplyScalar(0.25).getHex() };
            });
            microbit(0, 0.52, 0.06, g);
            const halo = new THREE.PointLight(0xffffff, 0, 3.5, 2); halo.position.set(0, 1.85, 0.6); g.add(halo);
            function etape() {
                let n = 0;
                feux.forEach(f => { const on = feuAllume(f.c, n); f.m.emissiveIntensity = on ? 0.9 : 0; f.m.color.setHex(on ? f.couleur : f.eteint); if (on) { halo.color.setHex(f.couleur); n++; } });
                halo.intensity = n ? 1.2 : 0;
            }
            return { groupe: g, etape };
        }

        // ---- Lampadaire LAMP:bit : poteau, crosse vers +x, LED blanche au bout, capteur de lumiere en haut ----
        function lampadaire(n) {
            const g = new THREE.Group();
            pied(g, 1.0);
            carte(0.34, 2.95, 0.08, 0, 0.12, g);
            const crosse = new THREE.Group(); crosse.position.set(0, 2.9, 0); g.add(crosse);
            add(B(1.05, 0.2, 0.05), NOIR, 0.45, 0, 0.005, crosse);
            add(B(1.09, 0.03, 0.03), BLANC, 0.45, 0.115, -0.02, crosse);
            add(B(0.55, 0.14, 0.34), NOIR, 1.0, -0.06, 0.005, crosse);
            const ampoule = std({ color: 0xd8d8d0, emissive: 0xfff4d6, emissiveIntensity: 0, roughness: 0.3 });
            add(new THREE.SphereGeometry(0.11, 16, 10), ampoule, 1.0, -0.15, 0.005, crosse);
            // Capteur de lumiere transparent au sommet
            add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12), std({ color: 0xe8f2ff, transparent: true, opacity: 0.6, roughness: 0.1 }), 0, 3.12, 0, g);
            microbit(0, 0.52, 0.06, g);
            // Lumiere de la lampe : spot vers le sol et cone lumineux visible la nuit
            const spot = new THREE.SpotLight(0xfff1d0, 0, 9, 0.75, 0.5, 1.5); spot.position.set(1.0, 2.7, 0); g.add(spot);
            spot.target.position.set(1.0, 0, 0); g.add(spot.target);
            const cone = add(new THREE.ConeGeometry(0.95, 2.6, 24, 1, true),
                new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), 1.0, 1.45, 0.005, g);
            cone.castShadow = cone.receiveShadow = false;
            function etape(nuit) {
                const on = lampeAllumee(n);
                ampoule.emissiveIntensity = on ? 3 : 0;
                spot.intensity = on ? 1.4 + 2.2 * nuit : 0;
                cone.material.opacity = on ? 0.05 + 0.12 * nuit : 0;
            }
            return { groupe: g, etape };
        }

        // ---- Barriere ACCESS:bit : carte en T, micro:bit vissee en haut, buzzer, servomoteur bleu, bras rouge et blanc ----
        function barriere(n) {
            const g = new THREE.Group();
            add(B(1.0, 0.06, 0.55), NOIR, 0.15, 0.03, 0, g);
            carte(0.5, 2.0, 0.04, 0, 0.06, g);
            carte(1.25, 0.5, 0.06, 0, 2.06, g);
            microbit(0, 2.3, 0.06, g);
            // Buzzer rond et etiquette jaune « ACCESS:bit »
            add(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20), std({ color: 0x141416 }), 0, 1.7, 0.07, g).rotation.x = Math.PI / 2;
            const etiquette = tex(256, 64, (c, w, h) => { c.fillStyle = '#141416'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe14d';
                c.font = '600 34px sans-serif'; c.textAlign = 'center'; c.fillText('ACCESS:bit', w / 2, 44); });
            add(new THREE.PlaneGeometry(0.46, 0.115), new THREE.MeshBasicMaterial({ map: etiquette }), 0, 1.25, 0.035, g).castShadow = false;
            // Servomoteur bleu, a gauche de la tige
            const bleu = std({ color: 0x2f5fc4, roughness: 0.5 });
            add(B(0.34, 0.8, 0.26), bleu, -0.45, 0.5, 0.06, g);
            add(B(0.5, 0.06, 0.26), bleu, -0.45, 0.82, 0.06, g);
            // Bras : part de l'axe du servo vers -x ; il pivote autour de l'axe z (0 = baisse, -90 deg = leve)
            const pivot = new THREE.Group(); pivot.position.set(-0.45, 0.72, 0.24); g.add(pivot);
            const rouge = std({ color: 0xe63a2c, roughness: 0.5 });
            const L = 2.6;
            add(B(L, 0.16, 0.05), rouge, -L / 2, 0, 0, pivot);
            for (let i = 0; i < 4; i++) add(B(0.22, 0.165, 0.055), BLANC, -0.55 - i * 0.55, 0, 0, pivot);
            const disque = add(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 24), rouge, -L * 0.55, 0, 0.03, pivot); disque.rotation.x = Math.PI / 2;
            add(B(0.28, 0.07, 0.01), BLANC, -L * 0.55, 0, 0.055, pivot);
            add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), std({ color: 0xc0c4c8, metalness: 0.5, roughness: 0.4 }), 0, 0, 0.03, pivot).rotation.x = Math.PI / 2;
            let angle = 90;
            function etape() {
                const cible = Math.max(0, Math.min(180, angleBarriere(n)));
                angle += (cible - angle) * (reduit ? 1 : 0.1);
                pivot.rotation.z = -(90 - Math.min(90, angle)) * Math.PI / 180;
            }
            return { groupe: g, etape };
        }

        const FABRIQUES = { stopbit: feu, lampbit: lampadaire, accessbit: barriere };
        const cartes = {};
        SORTES.forEach(sorte => { for (let n = 1; n <= 3; n++) cartes[cleCarte(sorte, n)] = Object.assign(FABRIQUES[sorte](n), { sorte, n }); });
        Object.values(cartes).forEach(c => v.scene.add(c.groupe));

        // ---- Decors ----
        const asphalte = tex(256, 256, (g, w, h) => { g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, h);
            for (let i = 0; i < 2200; i++) { g.fillStyle = alea() < 0.5 ? '#55585e' : '#3f4247'; g.fillRect(alea() * w, alea() * h, 2, 2); } });
        asphalte.wrapS = asphalte.wrapT = THREE.RepeatWrapping;
        const herbe = tex(512, 512, (g, w, h) => { g.fillStyle = '#4f7d3a'; g.fillRect(0, 0, w, h);
            for (let i = 0; i < 2500; i++) { g.fillStyle = alea() < 0.5 ? 'rgba(90,140,60,.6)' : 'rgba(60,100,40,.6)'; g.fillRect(alea() * w, alea() * h, 2, 5); } });
        herbe.wrapS = herbe.wrapT = THREE.RepeatWrapping; herbe.repeat.set(7, 7);
        const sol = (geo, mat, x, z, par, y) => { const o = add(geo, mat, x, y === undefined ? 0 : y, z, par); o.rotation.x = -Math.PI / 2; o.castShadow = false; return o; };
        const route = (w, h, rx, ry) => { const t = asphalte.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return std({ map: t, roughness: 0.95 }); };
        const PEINTURE = std({ color: 0xf4f4f0, roughness: 0.7 });
        const BORDURE = std({ color: 0xbfc0bd, roughness: 0.9 });
        // Voiture simple : caisse, habitacle vitre, quatre roues (longueur le long de z)
        function voiture(couleur, x, z, r, par) {
            const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; par.add(g);
            const c = std({ color: couleur, roughness: 0.4, metalness: 0.2 });
            add(B(1.7, 0.6, 3.4), c, 0, 0.55, 0, g);
            add(B(1.5, 0.5, 1.8), [c, c, c, c, std({ color: 0x24303c, roughness: 0.2 }), std({ color: 0x24303c, roughness: 0.2 })], 0, 1.1, -0.2, g);
            [[-0.85, -1.1], [0.85, -1.1], [-0.85, 1.1], [0.85, 1.1]].forEach(([a, b]) =>
                add(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), std({ color: 0x18181a }), a, 0.32, b, g).rotation.z = Math.PI / 2);
            return g;
        }
        function buissons(liste, par) {
            const haie = std({ color: 0x2f5e2c, roughness: 0.95 });
            liste.forEach(([x, z]) => { const b = add(new THREE.SphereGeometry(0.6 + alea() * 0.3, 14, 10), haie, x, 0.35, z, par); b.scale.y = 0.75; });
        }

        // Table de classe
        const table = new THREE.Group(); v.scene.add(table);
        const plateau = tex(512, 256, (g, w, h) => { g.fillStyle = '#c99a62'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,75,35,.3)';
            for (let i = 0; i < 40; i++) { g.beginPath(); const y = alea() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + 6, w * .6, y - 6, w, y + 2); g.stroke(); } });
        add(B(12, 0.3, 4.6), std({ map: plateau, roughness: 0.7 }), 0.4, -0.15, 0, table);
        [[-5.3, -2.0], [-5.3, 2.0], [6.1, -2.0], [6.1, 2.0]].forEach(([x, z]) => add(B(0.35, 3, 0.35), std({ color: 0x6b4a33 }), x, -1.8, z, table));

        // Entree de parking
        const parking = new THREE.Group(); v.scene.add(parking);
        sol(new THREE.CircleGeometry(19, 64), std({ map: herbe, roughness: 1 }), 0, -1, parking, -0.02);
        sol(new THREE.PlaneGeometry(3.4, 14), route(3.4, 14, 1, 4), 0, 7, parking);
        sol(new THREE.PlaneGeometry(15, 9.5), route(15, 9.5, 4, 3), 0, -4.75, parking, 0.002);
        for (let i = 0; i < 5; i++) add(B(0.18, 0.03, 0.9), PEINTURE, 0, 0.015, 2.0 + i * 2.2, parking);
        add(B(3.4, 0.03, 0.3), PEINTURE, 0, 0.016, 0.9, parking);   // ligne d'arret avant la barriere
        for (let i = 0; i < 7; i++) add(B(0.1, 0.03, 3.2), PEINTURE, -6.75 + i * 2.25, 0.015, -7.6, parking);
        [-1.85, 1.85].forEach(x => add(B(0.3, 0.16, 14), BORDURE, x, 0.08, 7, parking));
        voiture(0xc0392b, -4.5, -7.6, 0, parking); voiture(0x2c6fbf, 2.25, -7.6, 0, parking); voiture(0xe0e0e0, 4.5, -7.6, 0, parking);
        voiture(0x3a8f5a, 0, 8.0, Math.PI, parking);
        buissons([[-4.0, 3.5], [-5.6, 2.0], [4.6, 4.5], [5.8, 2.6], [-7.5, -1.0], [7.8, -1.5]], parking);

        // Passage pieton
        const passage = new THREE.Group(); v.scene.add(passage);
        sol(new THREE.CircleGeometry(19, 64), std({ map: herbe, roughness: 1 }), 1, -2, passage, -0.02);
        sol(new THREE.PlaneGeometry(26, 4), route(26, 4, 6, 1), 1, 0, passage);
        [-3.0, 3.0].forEach(z => add(B(26, 0.16, 2), std({ color: 0xcfcfca, roughness: 0.9 }), 1, 0.08, z, passage));
        for (let i = 0; i < 6; i++) add(B(2.0, 0.03, 0.4), PEINTURE, 0.2, 0.015, -1.65 + i * 0.66, passage);
        for (let i = 0; i < 6; i++) add(B(1.2, 0.03, 0.12), PEINTURE, -9 + i * 4, 0.015, 0, passage).visible = i !== 2;
        // Sortie de parking : allee entre x = 4,4 et 8, petit parking derriere le trottoir
        sol(new THREE.PlaneGeometry(3.6, 2.04), route(3.6, 2, 1, 1), 6.2, -3.0, passage, 0.165);
        sol(new THREE.PlaneGeometry(8, 5.5), route(8, 5.5, 2, 2), 6.2, -6.75, passage, 0.004);
        voiture(0xe0a020, 5.0, -7.0, 0, passage); voiture(0x5a5f6a, 7.6, -7.0, 0, passage);
        buissons([[-6, -5.5], [-3, -6.5], [0.5, -5.2], [-9, -4.8], [11.5, -5.5], [-7, 5.5], [4, 5.8]], passage);

        const decorsGroupes = { table, parking, passage };
        // Disposition choisie par l'utilisateur (bouton « Disposer », EB_vue3D.preparerDisposition) : x, z et r memorises
        const dispo = window.EB_vue3D.preparerDisposition(v, box, { cle: 'kitronik3dDisposition', decor: () => decor,
            modules: () => [['stopbit', 'Feu STOP:bit'], ['lampbit', 'Lampadaire LAMP:bit'], ['accessbit', 'Barrière ACCESS:bit']]
                .flatMap(([sorte, nom]) => Array.from({ length: cartesVisibles[sorte] }, (x, k) => ({ id: cleCarte(sorte, k + 1),
                    nom: (window.tr ? window.tr(nom) : nom) + (cartesVisibles[sorte] > 1 ? ' ' + (k + 1) : ''), groupe: cartes[cleCarte(sorte, k + 1)].groupe }))),
            replacer: () => choisir(decor, false) });
        function placer(c, p, y, id) {
            const m = Object.assign({}, p, dispo.lire(decor, id) || {});
            c.groupe.position.set(m.x, y, m.z); c.groupe.rotation.y = m.r; c.groupe.scale.setScalar(p.e);
        }
        function choisir(d, recadrer) {
            decor = d;
            const D = DECORS[d];
            Object.entries(decorsGroupes).forEach(([k, g]) => { g.visible = k === d; });
            // Dans la rue, les cartes du trottoir sont posees sur la bordure (0,16)
            const yTrottoir = d === 'passage' ? 0.16 : 0;
            Object.entries(cartes).forEach(([cle, c]) => {
                const [dx, dz] = DECALAGES[d][c.sorte], b = D[c.sorte];
                const p = D[cle] || Object.assign({}, b, { x: b.x + dx * (c.n - 1), z: b.z + dz * (c.n - 1) });
                placer(c, p, yTrottoir, cle);
            });
            montrer();
            if (recadrer) { v.cam.position.set(D.cam[0], D.cam[1], D.cam[2]); v.ctl.target.set(D.cible[0], D.cible[1], D.cible[2]); v.ctl.update(); }
        }
        function montrer() { Object.values(cartes).forEach(c => { c.groupe.visible = c.n <= cartesVisibles[c.sorte]; }); dispo.majListe(); }

        // Jour / nuit d'apres la lumiere ambiante du LAMP:bit (seulement s'il est dans le programme)
        const CIEL_JOUR = new THREE.Color(0x9fc3df), CIEL_NUIT = new THREE.Color(0x0d1626), SALLE = new THREE.Color(0x1b1e24);
        let jour = 1;
        v.surImage(() => {
            const cible = cartesVisibles.lampbit ? Math.max(0, Math.min(1, lumiereAmbiante() / 700)) : 1;
            jour += (cible - jour) * (reduit ? 1 : 0.08);
            if (decor === 'table') v.scene.background.copy(SALLE); else v.scene.background.copy(CIEL_NUIT).lerp(CIEL_JOUR, jour);
            if (hemi) hemi.intensity = 0.12 + 0.5 * jour;
            v.sun.intensity = 0.08 + 0.97 * jour;
            Object.values(cartes).forEach(c => { if (c.groupe.visible) c.etape(1 - jour); });
        });
        choisir(decor, false);
        return { demarrer: v.demarrer, choisir, montrer, angle: () => angleBarriere(1),
            visibles: () => Object.keys(cartes).filter(k => cartes[k].groupe.visible) };
    }

    // Choix du decor : trois boutons groupes en bas a gauche de la vue (aria-pressed sur le decor actif)
    const NOMS = [['parking', 'Parking', 'Les cartes Kitronik à l\'entrée d\'un parking'],
                  ['passage', 'Passage piéton', 'Les cartes Kitronik autour d\'un passage piéton'],
                  ['table', 'Table', 'Les cartes Kitronik sur une table']];
    function boutonsDecor(box) {
        const tr = t => (window.tr ? window.tr(t) : t);
        const groupe = document.createElement('div');
        groupe.className = 'vue3d-decor'; groupe.setAttribute('role', 'group'); groupe.setAttribute('aria-label', tr('Décor de la scène'));
        const boutons = NOMS.map(([id, nom, titre]) => {
            const b = document.createElement('button');
            b.type = 'button'; b.textContent = tr(nom); b.dataset.decor = id; b.title = tr(titre);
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
        return majBoutons;
    }

    let evaluer = () => {}, majBoutons = () => {};
    function preparer() {
        const box = document.getElementById('grove-kitronik-3d');
        if (!box) return;
        const section = box.closest('.grove-bloc');
        if (!window.THREE || !window.THREE.OrbitControls || !window.EB_vue3D || !window.EB_vue3D.webglDisponible() || !window.IntersectionObserver) { echec = true; return; }
        let visible = false;
        evaluer = () => {
            const montree = section && !section.classList.contains('replie');
            if (montree && visible && !api && !echec) {
                try {
                    api = construire(box);
                    box.hidden = false;
                    const aide = document.getElementById('grove-kitronik-3d-aide'); if (aide) aide.hidden = false;
                    majBoutons = boutonsDecor(box);
                    api.montrer();
                    window.kitronik3D.agrandir = window.EB_vue3D.preparerAgrandissement(box, {
                        poignee: document.getElementById('grove-kitronik-3d-poignee'), cle: 'kitronik3dHauteur' });
                } catch (e) { echec = true; console.warn('Scène 3D des cartes Kitronik indisponible :', e); box.hidden = true; return; }
            }
            if (api) api.demarrer(montree && visible);
        };
        const obs = new IntersectionObserver(entrees => { visible = entrees.some(e => e.isIntersecting); evaluer(); });
        obs.observe(section || box);
        document.addEventListener('visibilitychange', () => evaluer());
    }

    window.kitronik3D = {
        // La scene n'existe que si WebGL et le moteur commun (pergola-3d.js) sont disponibles ; sinon, les dessins 2D restent
        disponible: () => !echec && !!(window.THREE && window.EB_vue3D && window.EB_vue3D.webglDisponible()),
        cartes(c) {
            const nb = x => Math.max(0, Math.min(3, x === true ? 1 : Number(x) || 0));
            cartesVisibles = { stopbit: nb(c.stopbit), lampbit: nb(c.lampbit), accessbit: nb(c.accessbit) };
            if (api) api.montrer();
        },
        visibles: () => (api ? api.visibles() : []),
        reevaluer: () => evaluer(),
        actif: () => !!api,
        decor: () => decor,
        angleBarriere: () => (api ? api.angle() : 90),
        choisir(d) { if (DECORS[d]) { if (api) api.choisir(d, true); else decor = d; majBoutons(); } },
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preparer); else preparer();
})();
