// Vue 3D du kit portail a bras articule Technologie Services (dec. 2026, variante B validee : boitier semi-transparent),
// panneau Peripheriques > Portail. Three.js r128 local (lib/three) ; agrandissement commun (pergola-3d.js : EB_vue3D).
// Chaine de transmission (d'apres la photo du kit) : servomoteur -> pignon (18 dents) -> secteur dente avec son bras
// -> biellette -> vantail. Bras, biellette, vantail et plaques forment un parallelogramme : la biellette garde sa
// longueur et reste parallele a elle-meme, le vantail tourne exactement comme le bras (variante validee, dec. 2026).
// API : window.portail3D.maj(angle, n)  (angle du servomoteur, 0 = ferme, 175 = ouvert ; n = numero 1 a 3)
// La scene n'est construite qu'a la premiere apparition de la section ; l'animation tourne seulement quand elle est visible.
(function () {
    'use strict';
    // Plusieurs portails (dec. 2026) : un angle par numero d'exemplaire (1 a 3)
    const angles = [0, 0, 0];
    const k3 = n => Math.max(1, Math.min(3, Number(n) || 1)) - 1;
    let api = null, echec = false;
    const OUVERTURE_VANTAIL = 90;                       // degres du vantail quand le servomoteur est a 175 deg (estimation)
    // Rayons primitifs : le secteur tourne de 90 deg quand le pignon tourne de 175 deg (rapport 90 / 175)
    const R_SECTEUR = 1.05, R_PIGNON = R_SECTEUR * OUVERTURE_VANTAIL / 175;

    // Maquette du portail construite dans un groupe : vue seule (construire) ou scene commune (maquettes-3d.js).
    function fabriquer(THREE, n) {
        const i3 = k3(n);
        const kit = new THREE.Group();
        let graine = 11;
        const alea = () => { graine = (graine * 16807) % 2147483647; return (graine - 1) / 2147483646; };
        function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }
        const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o));
        const add = (g, m, x, y, z, par) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (par || kit).add(o); return o; };
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const boisTex = tex(256, 256, (g, w, h) => { g.fillStyle = '#e2bf8c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(160,110,60,.35)'; for (let i = 0; i < 26; i++) { g.beginPath(); const y = alea() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + 8, w * .6, y - 8, w, y + 3); g.stroke(); } });
        const bois = std({ map: boisTex, roughness: 0.75 });
        const boisFonce = std({ map: boisTex, color: 0xc8a070, roughness: 0.75 });
        // Pieces mobiles plus foncees que les plaques, pour bien les distinguer vues de dessus
        const boisMobile = std({ map: boisTex, color: 0xb0743a, roughness: 0.7 });
        const laiton = std({ color: 0xc9a227, metalness: 0.7, roughness: 0.35 });
        const acier = std({ color: 0xc8ccd2, metalness: 0.8, roughness: 0.3 });
        const blanc = std({ color: 0xf2f2f2, roughness: 0.5 });


        // Deux plaques en bois avec leur languette (cote vantail), entretoises en laiton
        const Y_BAS = 0.05, Y_HAUT = 0.6, EP = 0.06;
        function plaque(y) {
            const f = new THREE.Shape();
            f.moveTo(-2, -1.8); f.lineTo(2, -1.8); f.lineTo(2, 1.1); f.lineTo(2.7, 1.1); f.lineTo(2.7, 1.8); f.lineTo(-2, 1.8); f.closePath();
            const g = new THREE.ExtrudeGeometry(f, { depth: EP, bevelEnabled: false }); g.rotateX(Math.PI / 2);
            const m = add(g, bois, 0, y + EP, 0); return m;
        }
        plaque(Y_BAS); plaque(Y_HAUT);
        [[-1.8, -1.6], [-1.8, 1.6], [1.8, -1.6]].forEach(([x, z]) => add(new THREE.CylinderGeometry(0.07, 0.07, Y_HAUT - Y_BAS, 6), laiton, x, (Y_BAS + Y_HAUT) / 2 + EP / 2, z));
        const yDessus = Y_HAUT + EP;

        // Engrenages : profil a dents, extrude puis couche dans le plan horizontal
        function profilDents(r, n, h, a0, a1) {
            const pts = [], pas = (a1 - a0) / n;
            for (let i = 0; i < n; i++) {
                const a = a0 + i * pas;
                pts.push([a, r], [a + pas * 0.15, r + h], [a + pas * 0.5, r + h], [a + pas * 0.65, r]);
            }
            pts.push([a1, r]);
            return pts.map(([a, rr]) => new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
        }
        function engrenage(pts, mat, epaisseur) {
            const f = new THREE.Shape(pts);
            const g = new THREE.ExtrudeGeometry(f, { depth: epaisseur, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
            const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
        }
        // Reperes (vue de dessus) : pivot du secteur P, charniere du vantail H. Angle a d'une piece : direction
        // (cos a, -sin a) dans le plan x / z ; 90 deg = vers l'arriere (ferme), 0 deg = vers +x (ouvert).
        const PIVOT = new THREE.Vector3(0.3, 0, 0.1), CHARNIERE = new THREE.Vector3(2.4, 0, 1.45);
        const LONG_BRAS = 1.5, DECALE = -0.1;   // bout du bras (et patte du vantail) : 1,5 le long de la piece, 0,1 sur le cote
        const Y_PIECES = yDessus + 0.05;          // pignon et secteur, poses sur la plaque du haut
        const dirA = a => new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
        // Pignon : a l'oppose du bras (vers l'avant gauche, hors des parois du boitier), a la distance d'engrenement
        const A_PIGNON = 215 * Math.PI / 180;
        const PIGNON = PIVOT.clone().addScaledVector(dirA(A_PIGNON), R_SECTEUR + R_PIGNON);
        // Servomoteur bleu entre les deux plaques, son axe traverse la plaque du haut
        const bleu = std({ color: 0x1f3fbf, roughness: 0.5 });
        add(B(0.62, 0.3, 0.3), bleu, PIGNON.x + 0.16, Y_HAUT - 0.17, PIGNON.z);
        add(B(0.82, 0.04, 0.3), bleu, PIGNON.x + 0.16, Y_HAUT - 0.03, PIGNON.z);
        add(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), blanc, PIGNON.x, yDessus, PIGNON.z);
        const pignon = new THREE.Group(); pignon.position.set(PIGNON.x, Y_PIECES, PIGNON.z); kit.add(pignon);
        pignon.add(engrenage(profilDents(R_PIGNON - 0.05, 18, 0.09, 0, Math.PI * 2), boisMobile, 0.06));
        add(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 20), boisMobile, 0, 0.085, 0, pignon);   // moyeu
        add(B(0.36, 0.02, 0.05), blanc, 0, 0.12, 0, pignon); add(B(0.05, 0.02, 0.36), blanc, 0, 0.12, 0, pignon);   // palonnier

        // Secteur dente, une seule piece avec son bras (rotation 0 : bras vers +x). Dents a l'oppose du bras,
        // meme pas que le pignon ; l'arc couvre toute la course (contact de 125 a 215 deg dans le repere du secteur).
        const secteur = new THREE.Group(); secteur.position.set(PIVOT.x, Y_PIECES, PIVOT.z); kit.add(secteur);
        const nDents = 15, demiArc = nDents * (2 * Math.PI / 18) * R_PIGNON / R_SECTEUR / 2;
        // Contour d'une seule piece (remarque de l'utilisateur, capture du secteur) : arc dente, bord droit jusqu'a la
        // racine du bras, bras effile, bout arrondi, retour par l'autre bord du bras. Forme : y = -z du monde, d'ou -DECALE.
        const ptsSect = profilDents(R_SECTEUR - 0.05, nDents, 0.09, A_PIGNON - Math.PI / 4 - demiArc, A_PIGNON - Math.PI / 4 + demiArc);
        const yb = -DECALE, LARG_RACINE = 0.34, LARG_BOUT = 0.12;
        ptsSect.push(new THREE.Vector2(0.28, yb - LARG_RACINE));
        ptsSect.push(new THREE.Vector2(LONG_BRAS, yb - LARG_BOUT));
        for (let i = 1; i < 12; i++) { const a = -Math.PI / 2 + i * Math.PI / 12; ptsSect.push(new THREE.Vector2(LONG_BRAS + Math.cos(a) * LARG_BOUT, yb + Math.sin(a) * LARG_BOUT)); }
        ptsSect.push(new THREE.Vector2(LONG_BRAS, yb + LARG_BOUT));
        ptsSect.push(new THREE.Vector2(0.28, yb + LARG_RACINE));
        secteur.add(engrenage(ptsSect, boisMobile, 0.06));
        // Vis filetee du pivot et son ecrou
        add(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 10), acier, 0, 0.3, 0, secteur);
        for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.05, 0.012, 4, 12), acier, 0, 0.16 + i * 0.06, 0, secteur).rotation.x = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 6), acier, 0, 0.1, 0, secteur);
        add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20), laiton, PIVOT.x, yDessus + 0.025, PIVOT.z);   // rondelle

        // Gravure de la plaque : logo et "Technologie Services"
        const grav = tex(512, 160, (g, w, h) => {
            g.clearRect(0, 0, w, h);
            g.save(); g.translate(80, 80); g.beginPath();
            for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); }
            g.closePath(); g.fillStyle = '#e8661e'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#f4f1ea'; g.stroke();
            g.fillStyle = '#f4f1ea'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TS', 0, 3);
            g.restore();
            g.fillStyle = 'rgba(110,62,24,.75)'; g.font = 'bold 50px sans-serif'; g.textBaseline = 'middle';
            g.fillText('Technologie', 160, 52); g.fillText('Services', 160, 112);
        });
        const plaqueGrav = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshStandardMaterial({ map: grav, transparent: true, roughness: 0.8 }));
        plaqueGrav.rotation.x = -Math.PI / 2; plaqueGrav.position.set(0.7, yDessus + 0.002, 1.4); kit.add(plaqueGrav);

        // Charniere : axe vertical dans les languettes des deux plaques, tenon carre dessus
        add(new THREE.CylinderGeometry(0.07, 0.07, yDessus - Y_BAS + 0.12, 12), boisFonce, CHARNIERE.x, (Y_BAS + yDessus) / 2 + 0.06, CHARNIERE.z);
        add(B(0.16, 0.12, 0.16), boisFonce, CHARNIERE.x, yDessus + 0.1, CHARNIERE.z);
        // Vantail (porte a barreaux, panneau plein en bas, traverse arrondie), relie a l'axe par deux pattes
        const vantail = new THREE.Group(); vantail.position.set(CHARNIERE.x, Y_BAS, CHARNIERE.z); kit.add(vantail);
        const X0 = 0.5, LV = 1.75;
        const fv = new THREE.Shape();
        fv.moveTo(X0, 0); fv.lineTo(X0 + LV, 0); fv.lineTo(X0 + LV, 1.3); fv.quadraticCurveTo(X0 + LV / 2, 1.8, X0, 1.3); fv.closePath();
        for (let i = 0; i < 6; i++) {
            const t = new THREE.Path(), x = X0 + 0.17 + i * 0.25, hy = xx => 1.33 + 0.16 * Math.sin((xx - X0) / LV * Math.PI);
            t.moveTo(x, 0.82); t.lineTo(x + 0.15, 0.82); t.lineTo(x + 0.15, hy(x + 0.15)); t.lineTo(x, hy(x)); t.closePath(); fv.holes.push(t);
        }
        const gv = new THREE.ExtrudeGeometry(fv, { depth: 0.07, bevelEnabled: false }); gv.translate(0, 0, -0.035);
        add(gv, bois, 0, 0, 0, vantail);
        add(B(X0 + 0.08, 0.06, 0.16), boisFonce, X0 / 2, 0.12, 0, vantail);                       // patte du bas
        add(B(X0 + 0.08, 0.06, 0.16), boisFonce, X0 / 2, yDessus - Y_BAS + 0.04, 0, vantail);     // patte du haut
        // Patte de la biellette, cote interieur, au niveau de la biellette
        const Y_BIEL = Y_PIECES + 0.1;
        add(B(0.24, 0.07, Math.abs(DECALE) + 0.04), boisFonce, LONG_BRAS, Y_BIEL - Y_BAS - 0.07, DECALE / 2, vantail);
        // Biellette : barre plate de longueur fixe (parallelogramme), bouts arrondis, vis a tete bleu clair
        const VEC_BIEL = CHARNIERE.clone().sub(PIVOT); const L_BIEL = VEC_BIEL.length();
        const biellette = new THREE.Group(); kit.add(biellette);
        biellette.rotation.y = Math.atan2(-VEC_BIEL.z, VEC_BIEL.x);
        add(B(L_BIEL, 0.05, 0.2), boisMobile, 0, 0, 0, biellette);
        [-L_BIEL / 2, L_BIEL / 2].forEach(x => add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16), boisMobile, x, 0, 0, biellette));
        const bleuClair = std({ color: 0x9fd3ef, roughness: 0.4, metalness: 0.2 });
        add(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 16), bleuClair, -L_BIEL / 2, 0.05, 0, biellette);
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 6), acier, L_BIEL / 2, 0.05, 0, biellette);
        // Boitier rouge semi-transparent (variante B) avec la carte Grove et la micro:bit sur le dessus
        const rougeMat = std({ color: 0xa31f1f, roughness: 0.6, transparent: true, opacity: 0.28, depthWrite: false });
        const boitier = new THREE.Group(); kit.add(boitier);
        add(B(3.2, 1.0, 3.2), rougeMat, -0.3, yDessus + 2.0, -0.1, boitier);
        add(B(0.08, 1.5, 3.2), rougeMat, -1.86, yDessus + 0.75, -0.1, boitier);
        add(B(3.2, 1.5, 0.08), rougeMat, -0.3, yDessus + 0.75, -1.66, boitier);
        boitier.children.forEach(m => { m.castShadow = false; });
        const carte = add(B(1.7, 0.05, 1.5), std({ color: 0x23265e, roughness: 0.5 }), -0.3, yDessus + 2.53, -0.1);
        for (let i = 0; i < 4; i++) add(B(0.18, 0.14, 0.2), std({ color: 0xeeeeee }), -1.0, yDessus + 2.6, -0.65 + i * 0.36);
        add(B(1.0, 0.04, 0.8), std({ color: 0x1b1b1b, roughness: 0.5 }), 0.05, yDessus + 2.57, -0.1);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) add(B(0.05, 0.02, 0.08), std({ color: 0xaa2222, emissive: 0x330000 }), -0.15 + i * 0.1, yDessus + 2.6, -0.3 + j * 0.1);
        void carte;

        const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let angle = angles[i3];
        const tmpA = new THREE.Vector3(), AXE_Y = new THREE.Vector3(0, 1, 0);
        function poser() {
            const r = angle * Math.PI / 180;
            pignon.rotation.y = r;
            // Ferme (0 deg) : vantail replie le long des plaques (90 deg) ; ouvert (175 deg) : vers l'exterieur (0 deg).
            // Le secteur tourne en sens inverse du pignon (rapport R_PIGNON / R_SECTEUR) ; le vantail suit le bras.
            const g = Math.PI / 2 - r * R_PIGNON / R_SECTEUR;
            secteur.rotation.y = g;
            vantail.rotation.y = g;
            // Biellette : du bout du bras (P + d) a la patte du vantail (H + d), d tourne avec le bras
            tmpA.set(LONG_BRAS, 0, DECALE).applyAxisAngle(AXE_Y, g);
            biellette.position.set(PIVOT.x + tmpA.x + VEC_BIEL.x / 2, Y_BIEL, PIVOT.z + tmpA.z + VEC_BIEL.z / 2);
        }
        poser();

        function etape() {
            // Vitesse d'un SG90 : environ 60 deg en 0,1 s ; ralentie ici pour que le mouvement se voie (~1 s pour 175 deg)
            const pas = reduit ? 999 : 3;
            angle += Math.max(-pas, Math.min(pas, angles[i3] - angle));
            poser();
        }
        function boitierOpaque(oui) {
            rougeMat.opacity = oui ? 1 : 0.28; rougeMat.transparent = !oui; rougeMat.depthWrite = !!oui; rougeMat.needsUpdate = true;
        }
        return { groupe: kit, etape, boitierOpaque, angle: () => angle };
    }

    function construire(box) {
        const v = window.EB_vue3D.creerVue(box, { cam: [2.0, 7.6, 7.6], cible: [1.1, 0.8, 0.3], dmin: 4, dmax: 16, hemi: 0.65, soleil: [5, 9, 4, 1.0] });
        const THREE = v.THREE;
        const sol = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 1 }));
        sol.rotation.x = -Math.PI / 2; sol.position.y = -0.02; sol.receiveShadow = true; v.scene.add(sol);
        const k = fabriquer(THREE); v.scene.add(k.groupe);
        v.surImage(k.etape);
        return { demarrer: v.demarrer, boitierOpaque: k.boitierOpaque, angle: k.angle };
    }

    // Bouton « Boitier opaque » / « Voir le mecanisme » ; appliquer(opaque) agit sur la maquette de la vue.
    function boutonBoitier(box, appliquer) {
        const tr = t => (window.tr ? window.tr(t) : t);
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'vue3d-bouton vue3d-second';
        let opaque = false;
        const etiqueter = () => {
            const t = tr(opaque ? 'Boîtier : voir à travers' : 'Boîtier : opaque');
            b.textContent = tr(opaque ? 'Voir le mécanisme' : 'Boîtier opaque');
            b.title = t; b.setAttribute('aria-pressed', opaque ? 'true' : 'false');
        };
        b.addEventListener('click', () => { opaque = !opaque; appliquer(opaque); etiqueter(); });
        etiqueter();
        box.appendChild(b);
    }

    function preparer() {
        const box = document.getElementById('grove-portail-3d');
        if (!box) return;
        if (!window.THREE || !window.THREE.OrbitControls || !window.EB_vue3D || !window.EB_vue3D.webglDisponible() || !window.IntersectionObserver) { echec = true; return; }
        let visible = false;
        const section = box.closest('.grove-bloc');
        const remplacee = () => !!(section && section.classList.contains('vue3d-commune'));
        const evaluer = () => {
            if (remplacee()) { if (api) api.demarrer(false); return; }
            if (visible && !api && !echec) {
                try {
                    api = construire(box);
                    box.hidden = false;
                    const aide = document.getElementById('grove-portail-3d-aide'); if (aide) aide.hidden = false;
                    boutonBoitier(box, o => api.boitierOpaque(o));
                    window.portail3D.agrandir = window.EB_vue3D.preparerAgrandissement(box, {
                        poignee: document.getElementById('grove-portail-3d-poignee'), cle: 'portail3dHauteur' });
                } catch (e) { echec = true; console.warn('Vue 3D du portail indisponible :', e); box.hidden = true; return; }
            }
            if (api) api.demarrer(visible);
        };
        const obs = new IntersectionObserver(entrees => { visible = entrees.some(e => e.isIntersecting); evaluer(); });
        obs.observe(section || box);
        document.addEventListener('visibilitychange', evaluer);
        window.portail3D.reevaluer = evaluer;
    }

    window.portail3D = {
        maj(angle, n) { angles[k3(n)] = Math.max(0, Math.min(180, Number(angle) || 0)); },
        actif: () => !!api,
        angleAffiche: () => (api ? api.angle() : 0),
        reevaluer() {},
    };
    window.EB_kits = window.EB_kits || {};
    window.EB_kits.portail = fabriquer;
    window.EB_kits.boutonBoitier = boutonBoitier;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preparer); else preparer();
})();
