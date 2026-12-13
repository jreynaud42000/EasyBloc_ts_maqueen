// Vue 3D du kit systeme domotique porte d'entree Technologie Services (dec. 2026, ref. 277864 / 277867),
// panneau Peripheriques > Porte d'entree. Three.js r128 local (lib/three) ; agrandissement commun (pergola-3d.js : EB_vue3D).
// D'apres la notice : mur noir imprime en 3D, deux volets sur charnieres replies vers l'arriere, carte Grove et micro:bit
// a gauche, capteur de mouvement PIR Grove en haut a droite, porte sous le PIR (charniere a droite) avec l'aimant colle
// dans son coin haut gauche, juste a cote de la micro:bit (sa boussole mesure le champ de l'aimant : porte fermee).
// API : window.porte3D.maj({ ouverte, mouvement }, n) (n = numero 1 a 3). Maquette aussi dans la scene commune (window.EB_kits.porte).
// La scene n'est construite qu'a la premiere apparition de la section ; l'animation tourne seulement quand elle est visible.
(function () {
    'use strict';
    // Plusieurs portes (dec. 2026) : un etat par numero d'exemplaire (1 a 3)
    const etats = [1, 2, 3].map(() => ({ ouverte: false, mouvement: false }));
    const etatN = n => etats[Math.max(1, Math.min(3, Number(n) || 1)) - 1];
    let api = null, echec = false;
    const OUVERTURE = 100;   // degres de la porte ouverte (vers l'exterieur, cote camera)

    function fabriquer(THREE, n) {
        const e = etatN(n);
        const kit = new THREE.Group();
        const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o));
        const add = (g, m, x, y, z, par) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (par || kit).add(o); return o; };
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const noir = std({ color: 0x111215, roughness: 0.75 });
        const noirMat = std({ color: 0x1c1e22, roughness: 0.85 });
        const acier = std({ color: 0xc8ccd2, metalness: 0.8, roughness: 0.3 });
        const blanc = std({ color: 0xf2f2f2, roughness: 0.5 });

        // Mur : panneau principal (largeur 6,4, hauteur 4,4) perce a droite, en bas, pour la porte
        const EP = 0.12, L = 6.4, H = 4.4;
        const P_X0 = 1.0, P_X1 = 2.95, P_H = 2.95;   // ouverture de la porte : de x = 1,0 a 2,95, du sol a y = 2,95
        const f = new THREE.Shape();
        f.moveTo(-L / 2, 0); f.lineTo(P_X0, 0); f.lineTo(P_X0, P_H); f.lineTo(P_X1, P_H); f.lineTo(P_X1, 0);
        f.lineTo(L / 2, 0); f.lineTo(L / 2, H); f.lineTo(-L / 2, H); f.closePath();
        const gm = new THREE.ExtrudeGeometry(f, { depth: EP, bevelEnabled: false }); gm.translate(0, 0, -EP / 2);
        add(gm, noir, 0, 0, 0);
        // Volets lateraux sur charnieres, replies vers l'arriere (etape 6 de la notice)
        const VOLET = 1.7, REPLI = 70 * Math.PI / 180;
        [-1, 1].forEach(c => {
            const pivot = new THREE.Group(); pivot.position.set(c * L / 2, 0, 0); kit.add(pivot);
            pivot.rotation.y = c * REPLI;
            add(B(VOLET, H, EP), noir, c * VOLET / 2, H / 2, -EP / 2, pivot);
            // Charniere : quatre noeuds cylindriques le long de l'arete
            for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.11, 0.11, H / 4 - 0.06, 14), noirMat, c * L / 2, H / 8 + i * H / 4, 0.02);
        });

        // Carte Grove (noire, quatre prises blanches) et micro:bit, a gauche
        const shield = add(B(2.3, 2.2, 0.08), std({ color: 0x15171a, roughness: 0.6 }), -1.25, 2.85, EP / 2 + 0.04);
        [-2.2, -0.3].forEach(x => [1.9, 3.8].forEach(y => add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), std({ color: 0xc98a3a, metalness: 0.6, roughness: 0.4 }), x, y, EP / 2 + 0.09).rotation.x = Math.PI / 2));
        for (let i = 0; i < 4; i++) add(B(0.36, 0.26, 0.2), std({ color: 0xeeeeee }), -2.0 + i * 0.5, 2.0, EP / 2 + 0.18);
        void shield;
        const mb = add(B(1.55, 1.25, 0.05), std({ color: 0x1a1d3a, roughness: 0.5 }), -1.25, 3.25, EP / 2 + 0.11);
        void mb;
        add(B(1.55, 0.18, 0.06), std({ color: 0xc9a227, metalness: 0.6, roughness: 0.4 }), -1.25, 2.6, EP / 2 + 0.12);   // connecteur dore
        const ledMat = std({ color: 0x4a1515, emissive: 0x220000, roughness: 0.5 });
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) add(B(0.07, 0.11, 0.03), ledMat, -1.55 + i * 0.15, 3.55 - j * 0.15, EP / 2 + 0.15);
        [-1.85, -0.65].forEach(x => { add(B(0.2, 0.2, 0.06), std({ color: 0x2b2b2b }), x, 3.25, EP / 2 + 0.15); add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), noirMat, x, 3.25, EP / 2 + 0.2).rotation.x = Math.PI / 2; });

        // Capteur PIR Grove dans son cadre, au-dessus de la porte
        add(B(1.95, 0.08, 0.2), noirMat, (P_X0 + P_X1) / 2, P_H + 0.12, EP / 2 + 0.1);
        add(B(1.95, 0.08, 0.2), noirMat, (P_X0 + P_X1) / 2, P_H + 1.15, EP / 2 + 0.1);
        add(B(1.5, 0.75, 0.05), std({ color: 0x1f3fbf, roughness: 0.5 }), (P_X0 + P_X1) / 2, P_H + 0.63, EP / 2 + 0.05);
        add(B(0.3, 0.22, 0.14), std({ color: 0xeeeeee }), P_X0 + 0.32, P_H + 0.63, EP / 2 + 0.12);
        const domeMat = std({ color: 0xf4f4f4, roughness: 0.35, emissive: 0x000000 });
        const dome = add(new THREE.SphereGeometry(0.27, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeMat, P_X1 - 0.5, P_H + 0.63, EP / 2 + 0.08);
        dome.rotation.x = Math.PI / 2;
        // Cable Grove : de la prise P1/P15 de la carte au capteur
        const cable = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-1.0, 1.95, EP / 2 + 0.2), new THREE.Vector3(-0.6, 1.55, EP / 2 + 0.25),
            new THREE.Vector3(0.45, 2.4, EP / 2 + 0.25), new THREE.Vector3(0.6, 3.5, EP / 2 + 0.22), new THREE.Vector3(P_X0 + 0.32, P_H + 0.63, EP / 2 + 0.16)]);
        add(new THREE.TubeGeometry(cable, 40, 0.035, 6, false), std({ color: 0xd8d8d8, roughness: 0.6 }), 0, 0, 0);

        // Porte : charniere verticale a droite (deux pattes et leurs vis M3), aimant dans le coin haut gauche, bouton
        const porte = new THREE.Group(); porte.position.set(P_X1, 0, EP / 2 + 0.05); kit.add(porte);
        const LP = P_X1 - P_X0 - 0.06;
        add(B(LP, P_H - 0.05, EP), noir, -LP / 2 - 0.03, (P_H - 0.05) / 2, 0, porte);
        add(B(0.34, 0.34, 0.2), noirMat, -LP + 0.2, P_H - 0.35, 0.12, porte);                                // logement de l'aimant
        const aimant = add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 18), acier, -LP + 0.2, P_H - 0.35, 0.24, porte);
        aimant.rotation.x = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), noirMat, -LP + 0.25, 1.35, 0.12, porte).rotation.x = Math.PI / 2;   // bouton
        [0.35, P_H - 0.45].forEach(y => {
            add(B(0.3, 0.16, 0.22), noirMat, -0.1, y, 0.06, porte);                                          // patte de la porte
            add(B(0.24, 0.24, 0.24), noirMat, P_X1 + 0.16, y - 0.2, EP / 2 + 0.1);                             // support du mur
        });
        add(new THREE.CylinderGeometry(0.035, 0.035, P_H - 0.2, 8), acier, P_X1 + 0.02, (P_H - 0.1) / 2 + 0.05, EP / 2 + 0.11);   // vis M3 (axe)
        // Etiquette Technologie Services sur la porte
        const c = document.createElement('canvas'); c.width = 256; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(10, 30); g.lineTo(220, 10); g.lineTo(246, 100); g.lineTo(30, 118); g.closePath(); g.fill();
        g.fillStyle = '#1d1f23'; g.font = 'bold 34px sans-serif'; g.fillText('Technologie', 30, 62);
        g.fillStyle = '#e8661e'; g.fillText('Services', 70, 98);
        const tEtiq = new THREE.CanvasTexture(c); tEtiq.encoding = THREE.sRGBEncoding;
        const etiq = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: tEtiq, transparent: true, roughness: 0.8 }));
        etiq.position.set(-LP / 2 - 0.1, 2.1, EP / 2 + 0.002); porte.add(etiq);

        const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let angle = e.ouverte ? OUVERTURE : 0, lueur = 0;
        function poser() { porte.rotation.y = angle * Math.PI / 180; }
        poser();
        function etape() {
            const cible = e.ouverte ? OUVERTURE : 0, pas = reduit ? 999 : 4;
            angle += Math.max(-pas, Math.min(pas, cible - angle));
            poser();
            // Dome du PIR : lueur orangee pendant un mouvement detecte
            const lc = e.mouvement ? 1 : 0;
            lueur += (lc - lueur) * (reduit ? 1 : 0.2);
            domeMat.emissive.setRGB(0.9 * lueur, 0.42 * lueur, 0.05 * lueur);
        }
        return { groupe: kit, etape, angle: () => angle };
    }

    function construire(box) {
        const v = window.EB_vue3D.creerVue(box, { cam: [3.2, 4.2, 8.4], cible: [0.2, 2.0, 0], dmin: 4, dmax: 16, hemi: 0.75, soleil: [4, 8, 7, 1.0] });
        const THREE = v.THREE;
        const sol = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 1 }));
        sol.rotation.x = -Math.PI / 2; sol.position.y = -0.01; sol.receiveShadow = true; v.scene.add(sol);
        const k = fabriquer(THREE); v.scene.add(k.groupe);
        v.surImage(k.etape);
        return { demarrer: v.demarrer, angle: k.angle };
    }

    function preparer() {
        const box = document.getElementById('grove-porte-3d');
        if (!box) return;
        if (!window.THREE || !window.THREE.OrbitControls || !window.EB_vue3D || !window.EB_vue3D.webglDisponible() || !window.IntersectionObserver) { echec = true; return; }
        let visible = false;
        const section = box.closest('.grove-bloc');
        // Scene commune (maquettes-3d.js) : la vue seule ne se construit ni ne s'anime
        const remplacee = () => !!(section && section.classList.contains('vue3d-commune'));
        const evaluer = () => {
            if (remplacee()) { if (api) api.demarrer(false); return; }
            if (visible && !api && !echec) {
                try {
                    api = construire(box);
                    box.hidden = false;
                    const aide = document.getElementById('grove-porte-3d-aide'); if (aide) aide.hidden = false;
                    window.porte3D.agrandir = window.EB_vue3D.preparerAgrandissement(box, {
                        poignee: document.getElementById('grove-porte-3d-poignee'), cle: 'porte3dHauteur' });
                } catch (e) { echec = true; console.warn("Vue 3D de la porte d'entrée indisponible :", e); box.hidden = true; return; }
            }
            if (api) api.demarrer(visible);
        };
        const obs = new IntersectionObserver(entrees => { visible = entrees.some(e => e.isIntersecting); evaluer(); });
        obs.observe(section || box);
        document.addEventListener('visibilitychange', evaluer);
        window.porte3D.reevaluer = evaluer;
    }

    window.porte3D = {
        maj(etat, n) { const e = etatN(n); e.ouverte = !!(etat && etat.ouverte); e.mouvement = !!(etat && etat.mouvement); },
        actif: () => !!api,
        angleAffiche: () => (api ? api.angle() : 0),
        reevaluer() {},
    };
    window.EB_kits = window.EB_kits || {};
    window.EB_kits.porte = fabriquer;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preparer); else preparer();
})();
