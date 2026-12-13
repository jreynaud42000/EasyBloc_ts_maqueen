// Vue 3D du kit pergola Technologie Services (dec. 2026), panneau Peripheriques > Pergola.
// Three.js r128 local (lib/three) : l'exe fonctionne hors ligne. Sans WebGL, le dessin SVG d'origine reste affiche.
// API : window.pergola3D.maj(angle, leds, n)  (angle 0-180, leds = 10 couleurs 0xRRGGBB, 0 = eteinte, n = numero 1 a 3)
//       window.pergola3D.pluie(niveau, n)     (0-1023, curseur « Pluie »)
// La scene n'est construite qu'a la premiere apparition de la section ; l'animation tourne seulement quand elle est visible.
(function () {
    'use strict';
    // Plusieurs pergolas (dec. 2026) : un etat par numero d'exemplaire (1 a 3)
    const etats = [1, 2, 3].map(() => ({ angle: 0, leds: new Array(10).fill(0), pluie: 0 }));
    const etatN = n => etats[Math.max(1, Math.min(3, Number(n) || 1)) - 1];
    let api = null;          // fonctions internes de la scene, une fois construite
    let echec = false;

    function webglDisponible() {
        try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
        catch (e) { return false; }
    }

    // Maquette de la pergola construite dans un groupe : vue seule (construire) ou scene commune (maquettes-3d.js).
    const instances = [];
    function fabriquer(THREE, n) {
        const kit = new THREE.Group(), e = etatN(n);
        // Textures dessinees (aucune image externe). Graine fixe : le bois et les plantes ont toujours le meme aspect.
        let graine = 7;
        const alea = () => { graine = (graine * 16807) % 2147483647; return (graine - 1) / 2147483646; };
        function tex(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; }
        const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o));
        const add = (g, m, x, y, z, par) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (par || kit).add(o); return o; };
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const boisTex = tex(256, 256, (g, w, h) => { g.fillStyle = '#e9cfa6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(170,120,70,.35)'; for (let i = 0; i < 26; i++) { g.beginPath(); const y = alea() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + 8, w * .6, y - 8, w, y + 3); g.stroke(); } });
        const bois = std({ map: boisTex, roughness: 0.75 });
        const sol = tex(512, 512, (g, w, h) => { g.fillStyle = '#d9dad8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#eeeeec'; g.lineWidth = 3;
            for (let i = 0; i < 40; i++) { const x = alea() * w, y = alea() * h; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, r = 40 + alea() * 20; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.stroke(); } });
        const mur = tex(1024, 720, (g, w, h) => {
            g.fillStyle = '#8e3b55'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a95a72'; g.lineWidth = 3;
            for (let y = 0, r = 0; y < h; y += 28, r++) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (r % 2) * 40; x < w; x += 80) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 28); g.stroke(); } }
            const dx = 250, dy = 150, dw = 524, dh = 570; g.fillStyle = '#f4f4f2'; g.fillRect(dx - 10, dy - 10, dw + 20, dh + 10);
            [[dx, 130], [dx + dw - 130, 130]].forEach(([x, l]) => { g.fillStyle = '#ffffff'; g.fillRect(x, dy, l, dh); g.strokeStyle = '#cfd3d6'; g.lineWidth = 2; for (let y = dy + 8; y < dy + dh; y += 9) { g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + l - 8, y); g.stroke(); } });
            g.fillStyle = '#9fb8cf'; g.fillRect(dx + 140, dy, dw - 280, dh); g.fillStyle = '#3b4a8a'; g.fillRect(dx + 140, dy + dh - 120, dw - 280, 120);
            g.fillStyle = '#2b2b2f'; g.fillRect(dx + 175, dy + dh - 230, 180, 90); g.fillStyle = '#8a5a34'; g.fillRect(dx + 190, dy + dh - 150, 150, 14);
            g.fillStyle = '#6a8f4a'; g.fillRect(dx + 220, dy + 60, 110, 70); g.strokeStyle = '#8a5a34'; g.lineWidth = 6; g.strokeRect(dx + 220, dy + 60, 110, 70);
            g.strokeStyle = '#d0d0d0'; g.lineWidth = 6; g.strokeRect(dx + 140, dy, (dw - 280) / 2, dh); g.strokeRect(dx + 140 + (dw - 280) / 2, dy, (dw - 280) / 2, dh); });
        const logo = tex(512, 96, (g, w, h) => { g.drawImage(boisTex.image, 0, 0, w, h); g.fillStyle = '#2a1d12'; g.font = '500 44px sans-serif'; g.textAlign = 'center'; g.fillText('Technologie Services', w / 2, 64); });
        const capt = tex(128, 64, (g, w, h) => { g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6d9de'; for (let i = 0; i < 9; i++) g.fillRect(14 + i * 11, 8, 4, 48); });

        // Socle, terrasse, mur de la maison, structure
        add(B(6.2, 0.06, 5.6), bois, 0.1, -0.5, 0);
        [[-2.9, -2.6], [-2.9, 2.6], [3.1, -2.6], [3.1, 2.6]].forEach(([x, z]) => add(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 6), std({ color: 0xc9a227, metalness: 0.7, roughness: 0.35 }), x, -0.26, z));
        add(B(6.2, 0.06, 5.6), [bois, bois, std({ map: sol, roughness: 0.9 }), bois, bois, bois], 0.1, -0.03, 0);
        add(B(0.14, 3.7, 5.4), [std({ map: mur, roughness: 0.95 }), bois, bois, bois, bois, bois], -2.85, 1.85, 0);
        [-1.65, 1.65].forEach(z => add(B(0.16, 2.75, 0.22), bois, 2.45, 1.37, z));
        add(B(0.16, 0.45, 3.6), [std({ map: logo }), bois, bois, bois, bois, bois], 2.45, 2.85, 0);
        [-1.72, 1.72].forEach(z => add(B(5.3, 0.4, 0.08), bois, -0.25, 2.85, z));
        // Lames orientables
        const lames = [];
        for (let i = 0; i < 4; i++) { const p = new THREE.Group(); p.position.set(-1.9 + i * 1.18, 3.0, 0); kit.add(p); add(B(1.12, 0.05, 3.36), bois, 0, 0, 0, p); lames.push(p); }
        // Servomoteur, palonnier et bielle
        const servo = new THREE.Group(); servo.position.set(-2.35, 2.82, -1.86); kit.add(servo);
        add(B(0.5, 0.26, 0.14), std({ color: 0x1f3fbf, roughness: 0.5 }), 0, 0, 0, servo);
        add(B(0.66, 0.04, 0.14), std({ color: 0x1f3fbf, roughness: 0.5 }), 0, 0.06, 0, servo);
        add(B(0.3, 0.1, 0.01), std({ color: 0xd8b24a }), -0.05, -0.02, -0.075, servo);
        const palonnier = new THREE.Group(); palonnier.position.set(0.12, 0.08, -0.08); servo.add(palonnier);
        add(B(0.05, 0.3, 0.02), std({ color: 0xf2f2f2 }), 0, 0.12, 0, palonnier);
        const bielle = add(B(4.0, 0.03, 0.03), std({ color: 0xf2f2f2 }), -0.1, 3.2, -1.78);
        // Capteur de pluie sur son support, contre le mur
        add(B(0.3, 0.2, 0.3), std({ color: 0xf4f4f4 }), -2.62, 2.35, 2.2);
        const bleu = std({ color: 0x1f5fbf });
        add(B(0.6, 0.03, 0.28), [bleu, bleu, std({ map: capt, roughness: 0.4 }), bleu, bleu, bleu], -2.25, 2.47, 2.2);
        // Ruban de 10 LED sous la poutre du mur
        add(B(0.06, 0.05, 3.3), std({ color: 0xf2f2f2 }), -2.75, 2.62, 0);
        const ledMat = [];
        for (let i = 0; i < 10; i++) { const m = std({ color: 0x333333, emissive: 0x000000 }); ledMat.push(m); add(new THREE.SphereGeometry(0.05, 12, 8), m, -2.71, 2.62, -1.5 + i * 0.333); }
        const lum = new THREE.PointLight(0xffffff, 0, 6, 2); lum.position.set(-2.1, 2.4, 0); kit.add(lum);
        // Mobilier : table, six chaises, deux pots de plantes
        const brun = std({ color: 0x4a3426, roughness: 0.6 }), chaise = std({ color: 0x6b4a33, roughness: 0.7 });
        add(B(1.7, 0.06, 0.9), brun, 0.2, 0.6, 0);
        [[-0.6, -0.36], [-0.6, 0.36], [1.0, -0.36], [1.0, 0.36]].forEach(([x, z]) => add(B(0.06, 0.58, 0.06), brun, 0.2 + x, 0.29, z));
        [[-0.4, -0.8, 0], [0.2, -0.8, 0], [0.8, -0.8, 0], [-0.4, 0.8, Math.PI], [0.2, 0.8, Math.PI], [0.8, 0.8, Math.PI]].forEach(([x, z, r]) => {
            const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; kit.add(g);
            add(B(0.4, 0.04, 0.38), chaise, 0, 0.36, 0, g); add(B(0.4, 0.42, 0.04), chaise, 0, 0.58, -0.18, g);
            [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]].forEach(([a, b]) => add(B(0.035, 0.36, 0.035), chaise, a, 0.18, b, g)); });
        [-2.25, 2.25].forEach(z => { add(new THREE.CylinderGeometry(0.2, 0.15, 0.45, 16), std({ color: 0x8db7d6, roughness: 0.5 }), -2.45, 0.22, z);
            for (let k = 0; k < 9; k++) { const f = add(new THREE.ConeGeometry(0.045, 0.8 + alea() * 0.3, 5), std({ color: 0x3f8a4a, roughness: 0.7 }), -2.45, 0.85, z);
                f.rotation.set((alea() - 0.5) * 0.6, k, (alea() - 0.5) * 0.6); } });

        // Pluie : trainees inclinees ; elles s'arretent sur le toit ferme et sur le capteur, eclaboussures au sol
        const NMAX = 700, gouttes = [];
        const pluie = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.022, 0.32, 5),
            new THREE.MeshBasicMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.85 }), NMAX);
        pluie.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pluie.count = 0; kit.add(pluie);
        const NE = 80, gEcl = new THREE.RingGeometry(0.02, 0.06, 12); gEcl.rotateX(-Math.PI / 2);
        const ecl = new THREE.InstancedMesh(gEcl, new THREE.MeshBasicMaterial({ color: 0xd8efff, transparent: true, opacity: 0.6, side: THREE.DoubleSide }), NE); kit.add(ecl);
        const vieEcl = new Array(NE).fill(0), posEcl = Array.from({ length: NE }, () => [0, -5, 0]); let iEcl = 0;
        const nouv = (g, haut) => { g.x = Math.random() * 6.4 - 2.7; g.y = haut ? 6 + Math.random() * 1.5 : Math.random() * 6; g.z = Math.random() * 5.6 - 2.8; g.v = 0.75 + Math.random() * 0.5; };
        for (let i = 0; i < NMAX; i++) { const g = {}; nouv(g, false); gouttes.push(g); }
        const tmp = new THREE.Object3D(), incl = 0.12;
        const eclabousser = (x, y, z) => { posEcl[iEcl] = [x, y, z]; vieEcl[iEcl] = 1; iEcl = (iEcl + 1) % NE; };
        const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        let angle = e.angle;
        function appliquerLeds() {
            let r = 0, v = 0, b = 0, n = 0;
            ledMat.forEach((m, i) => { const c = e.leds[i] || 0;
                m.color.setHex(c || 0x333333); m.emissive.setHex(c); m.emissiveIntensity = c ? 1.8 : 0;
                if (c) { r += c >> 16 & 255; v += c >> 8 & 255; b += c & 255; n++; } });
            // Lumiere d'ambiance : couleur moyenne des LED allumees, intensite selon leur nombre
            if (n) lum.color.setRGB(r / n / 255, v / n / 255, b / n / 255);
            lum.intensity = n ? 0.4 + 1.1 * n / 10 : 0;
        }
        appliquerLeds();

        // Une image : lames, bielle, pluie et eclaboussures (coordonnees du groupe)
        function etape() {
            angle += (e.angle - angle) * (reduit ? 1 : 0.08); const r = angle * Math.PI / 180;
            lames.forEach(l => { l.rotation.z = -r; }); palonnier.rotation.z = -r; bielle.position.x = -0.1 + Math.sin(r) * 0.12;
            const n = Math.round(NMAX * Math.min(1, e.pluie / 900)), ferme = angle < 25, vit = reduit ? 0.04 : 0.11 + e.pluie / 9000;
            pluie.count = n;
            for (let i = 0; i < n; i++) { const g = gouttes[i];
                g.y -= vit * g.v; g.x -= vit * g.v * incl;
                const sousToit = ferme && g.x > -2.7 && g.x < 2.5 && Math.abs(g.z) < 1.7 && g.y < 3.05 && g.y > 2.6;
                const capteur = g.x > -2.6 && g.x < -1.95 && Math.abs(g.z - 2.2) < 0.15 && g.y < 2.5 && g.y > 2.4;
                if (sousToit) { eclabousser(g.x, 3.06, g.z); nouv(g, true); }
                else if (capteur) { eclabousser(g.x, 2.49, g.z); nouv(g, true); }
                else if (g.y < 0.02) { if (Math.random() < 0.35) eclabousser(g.x, 0.01, g.z); nouv(g, true); }
                tmp.position.set(g.x, g.y, g.z); tmp.rotation.set(0, 0, incl); tmp.updateMatrix(); pluie.setMatrixAt(i, tmp.matrix); }
            pluie.instanceMatrix.needsUpdate = true;
            for (let i = 0; i < NE; i++) { const v = vieEcl[i]; const s = v > 0 ? 1 + (1 - v) * 3 : 0.0001;
                tmp.position.set(posEcl[i][0], posEcl[i][1], posEcl[i][2]); tmp.rotation.set(0, 0, 0); tmp.scale.set(s, s, s); tmp.updateMatrix(); ecl.setMatrixAt(i, tmp.matrix);
                vieEcl[i] = Math.max(0, v - 0.06); }
            tmp.scale.set(1, 1, 1); ecl.instanceMatrix.needsUpdate = true;
        }
        const inst = { groupe: kit, etape, appliquerLeds, n: Number(n) || 1 };
        instances.push(inst);
        return inst;
    }

    function construire(box) {
        const v = creerVue(box, { cam: [8.2, 5.4, 6.4], cible: [-0.2, 1.3, 0], dmin: 5, dmax: 16, hemi: 0.6, soleil: [6, 9, 3, 1.05] });
        const k = fabriquer(window.THREE); v.scene.add(k.groupe);
        v.surImage(k.etape);
        return { demarrer: v.demarrer, rendu: () => v.R.info.render.calls };
    }

    // Vue 3D commune (renderer, camera, commandes, lumieres, cadrage, boucle) : vues seules et scene commune.
    function creerVue(box, o) {
        const THREE = window.THREE;
        const W = () => Math.max(1, box.clientWidth), H = () => Math.max(1, box.clientHeight);
        const R = new THREE.WebGLRenderer({ antialias: true });
        R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.setSize(W(), H()); R.shadowMap.enabled = true;
        R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping;
        R.domElement.setAttribute('aria-hidden', 'true');
        box.appendChild(R.domElement);
        const scene = new THREE.Scene(); scene.background = new THREE.Color(o.fond || 0x1b1e24);
        const cam = new THREE.PerspectiveCamera(38, W() / H(), 0.1, 200); cam.position.set(o.cam[0], o.cam[1], o.cam[2]);
        const ctl = new THREE.OrbitControls(cam, R.domElement); ctl.target.set(o.cible[0], o.cible[1], o.cible[2]); ctl.enableDamping = true;
        ctl.maxPolarAngle = 1.5; ctl.minDistance = o.dmin; ctl.maxDistance = o.dmax; ctl.enablePan = false; ctl.update();
        scene.add(new THREE.HemisphereLight(0xe6eeff, 0x4a3c2c, o.hemi));
        const sun = new THREE.DirectionalLight(0xfff1d6, o.soleil[3]); sun.position.set(o.soleil[0], o.soleil[1], o.soleil[2]); sun.castShadow = true;
        const e = o.ombre || 5;
        sun.shadow.mapSize.set(o.ombre ? 2048 : 1024, o.ombre ? 2048 : 1024); Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, far: 60 });
        if (o.cibleSoleil) { sun.target.position.set(o.cibleSoleil[0], o.cibleSoleil[1], o.cibleSoleil[2]); scene.add(sun.target); }
        scene.add(sun);
        const appels = [];
        let actif = false, idAnim = 0;
        function image() {
            idAnim = 0;
            if (!actif) return;
            appels.forEach(f => f());
            ctl.update(); R.render(scene, cam);
            idAnim = requestAnimationFrame(image);
        }
        function demarrer(oui) {
            actif = !!oui && !document.hidden;
            if (actif && !idAnim) idAnim = requestAnimationFrame(image);
        }
        // Vue etroite et haute (panneau reduit) : on elargit l'angle vertical pour garder toute la maquette en largeur.
        const cadrer = () => { cam.aspect = W() / H(); const A0 = 1.4;
            cam.fov = cam.aspect < A0 ? 2 * Math.atan(Math.tan(19 * Math.PI / 180) * A0 / cam.aspect) * 180 / Math.PI : 38;
            cam.updateProjectionMatrix(); };
        cadrer();
        new ResizeObserver(() => { if (!box.clientWidth) return; R.setSize(W(), H()); cadrer(); }).observe(box);
        return { THREE, R, scene, cam, ctl, sun, demarrer, surImage: f => appels.push(f) };
    }

    /** Construit la vue dans #grove-pergola-3d a la premiere apparition de la section, puis anime seulement quand elle est visible. */
    function preparer() {
        const box = document.getElementById('grove-pergola-3d');
        const svg = document.getElementById('grove-pergola-visuel');
        if (!box) return;
        if (!window.THREE || !window.THREE.OrbitControls || !webglDisponible() || !window.IntersectionObserver) { echec = true; return; }
        let visible = false;
        const section = box.closest('.grove-bloc');
        const remplacee = () => !!(section && section.classList.contains('vue3d-commune'));
        const evaluer = () => {
            if (remplacee()) { if (api) api.demarrer(false); return; }
            if (visible && !api && !echec) {
                try {
                    api = construire(box);
                    box.hidden = false;
                    if (svg) svg.style.display = 'none';
                    const aide = document.getElementById('grove-pergola-3d-aide'); if (aide) aide.hidden = false;
                    window.pergola3D.agrandir = window.EB_vue3D.preparerAgrandissement(box, {
                        poignee: document.getElementById('grove-pergola-3d-poignee'), cle: 'pergola3dHauteur' });
                } catch (e) { echec = true; console.warn('Vue 3D de la pergola indisponible :', e); box.hidden = true; if (svg) svg.style.display = ''; return; }
            }
            if (api) api.demarrer(visible);
        };
        const obs = new IntersectionObserver(entrees => { visible = entrees.some(e => e.isIntersecting); evaluer(); });
        // La boite est cachee tant que la scene n'existe pas : on observe la section entiere.
        obs.observe(section || box);
        document.addEventListener('visibilitychange', evaluer);
        window.pergola3D.reevaluer = evaluer;
    }

    // ---- Agrandir la vue (variante C validee, dec. 2026) : poignee de hauteur (memorisee) + bouton plein cadre ----
    // Commun aux vues 3D des kits (pergola, portail) : window.EB_vue3D.preparerAgrandissement(box, { poignee, cle }).
    const HAUT_MIN = 160, HAUT_MAX = 720;
    const ICONE_AGRANDIR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6"/></svg>';
    const ICONE_REDUIRE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4v6h6M10 20v-6H4M14 10l6-6M10 14l-6 6"/></svg>';
    // ---- Poignee d'angle (dec. 2026, demande de l'utilisateur) : largeur et hauteur de la vue au glisser ----
    // En bas a droite de la vue. Largeur bornee a celle de « Peripheriques » ; la colonne de la section s'elargit avec
    // elle (CSS : .vue3d-largeur-fixe). Taille memorisee (cle + « Largeur ») ; double-clic : taille d'origine. Clavier :
    // fleches gauche / droite pour la largeur, haut / bas pour la hauteur (Maj : pas de 80 px) ; le bouton plein cadre
    // reste l'autre moyen d'agrandir sans glisser (audit ui-ux-pro-max : dragging movements).
    const LARG_MIN = 200;
    const ICONE_ANGLE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M14 6L6 14M14 10l-4 4M14 2L2 14"/></svg>';
    function preparerAngle(box, section, fixerHauteur, cleHauteur) {
        const tr = t => (window.tr ? window.tr(t) : t);
        const CLE_LARGEUR = cleHauteur + 'Largeur';
        const panneau = box.closest('#grove-panneau');
        const largeurMax = () => Math.max(LARG_MIN, (panneau ? panneau.clientWidth : (section && section.parentElement ? section.parentElement.clientWidth : 1200)) - 16);
        const fixerLargeur = (w, garder, borner) => {
            w = Math.max(LARG_MIN, Math.round(w)); if (borner) w = Math.min(largeurMax(), w);
            box.style.width = w + 'px';
            if (section) section.classList.add('vue3d-largeur-fixe');
            if (garder) { try { localStorage.setItem(CLE_LARGEUR, String(w)); } catch (e) { /* stockage indisponible */ } }
        };
        let memo = 0; try { memo = Number(localStorage.getItem(CLE_LARGEUR)) || 0; } catch (e) { memo = 0; }
        if (memo) fixerLargeur(memo, false, false);
        const angle = document.createElement('div');
        angle.className = 'vue3d-angle'; angle.tabIndex = 0; angle.setAttribute('role', 'button');
        const texte = tr('Taille de la vue 3D : glisser (double-clic : taille d\'origine ; flèches : largeur et hauteur)');
        angle.title = texte; angle.setAttribute('aria-label', texte);
        angle.innerHTML = ICONE_ANGLE;
        angle.addEventListener('pointerdown', e => {
            e.preventDefault(); e.stopPropagation();
            try { angle.setPointerCapture(e.pointerId); } catch (err) { /* pointeur deja relache */ }
            const x0 = e.clientX, y0 = e.clientY, w0 = box.clientWidth, h0 = box.clientHeight;
            const bouger = ev => { fixerLargeur(w0 + ev.clientX - x0, false, true); fixerHauteur(h0 + ev.clientY - y0, false); };
            const lacher = () => {
                angle.removeEventListener('pointermove', bouger); angle.removeEventListener('pointerup', lacher);
                angle.removeEventListener('pointercancel', lacher);
                fixerLargeur(box.clientWidth, true, true); fixerHauteur(box.clientHeight, true);
            };
            angle.addEventListener('pointermove', bouger); angle.addEventListener('pointerup', lacher); angle.addEventListener('pointercancel', lacher);
        });
        angle.addEventListener('dblclick', e => {
            e.stopPropagation();
            box.style.width = ''; box.style.height = '';
            if (section) section.classList.remove('vue3d-largeur-fixe');
            try { localStorage.removeItem(CLE_LARGEUR); localStorage.removeItem(cleHauteur); } catch (err) { /* rien */ }
        });
        angle.addEventListener('keydown', e => {
            const pas = e.shiftKey ? 80 : 20;
            if (e.key === 'ArrowRight') { e.preventDefault(); fixerLargeur(box.clientWidth + pas, true, true); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); fixerLargeur(box.clientWidth - pas, true, true); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); fixerHauteur(box.clientHeight + pas, true); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); fixerHauteur(box.clientHeight - pas, true); }
        });
        box.appendChild(angle);
    }

    function preparerAgrandissement(box, options) {
        const tr = t => (window.tr ? window.tr(t) : t);
        const section = box.closest('.grove-bloc');
        const poignee = options.poignee, CLE_HAUTEUR = options.cle;
        const limiter = h => Math.max(HAUT_MIN, Math.min(HAUT_MAX, Math.round(h)));
        const fixer = (h, garder) => {
            h = limiter(h); box.style.height = h + 'px';
            if (poignee) poignee.setAttribute('aria-valuenow', String(h));
            if (garder) { try { localStorage.setItem(CLE_HAUTEUR, String(h)); } catch (e) { /* stockage indisponible */ } }
        };
        let memo = 0; try { memo = Number(localStorage.getItem(CLE_HAUTEUR)) || 0; } catch (e) { memo = 0; }
        if (memo) fixer(memo, false);
        if (poignee) {
            poignee.hidden = false;
            poignee.setAttribute('aria-valuemin', String(HAUT_MIN)); poignee.setAttribute('aria-valuemax', String(HAUT_MAX));
            poignee.setAttribute('aria-valuenow', String(box.clientHeight));
            poignee.addEventListener('pointerdown', e => {
                e.preventDefault();
                try { poignee.setPointerCapture(e.pointerId); } catch (err) { /* pointeur deja relache */ }
                const y0 = e.clientY, h0 = box.clientHeight;
                const bouger = ev => fixer(h0 + ev.clientY - y0, false);
                const lacher = () => {
                    poignee.removeEventListener('pointermove', bouger); poignee.removeEventListener('pointerup', lacher);
                    poignee.removeEventListener('pointercancel', lacher); fixer(box.clientHeight, true);
                };
                poignee.addEventListener('pointermove', bouger); poignee.addEventListener('pointerup', lacher); poignee.addEventListener('pointercancel', lacher);
            });
            // Double-clic : hauteur d'origine
            poignee.addEventListener('dblclick', () => { box.style.height = ''; try { localStorage.removeItem(CLE_HAUTEUR); } catch (e) { /* rien */ } });
            poignee.addEventListener('keydown', e => {
                const pas = e.shiftKey ? 80 : 20;
                if (e.key === 'ArrowDown') { e.preventDefault(); fixer(box.clientHeight + pas, true); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); fixer(box.clientHeight - pas, true); }
            });
        }
        preparerAngle(box, section, fixer, CLE_HAUTEUR);
        if (!section) return () => {};
        const bouton = document.createElement('button');
        bouton.type = 'button'; bouton.className = 'vue3d-bouton vue3d-agrandir';
        let voile = null;
        const etiqueter = grand => {
            const t = tr(grand ? 'Réduire la vue 3D (Échap)' : 'Agrandir la vue 3D');
            bouton.innerHTML = grand ? ICONE_REDUIRE : ICONE_AGRANDIR; bouton.title = t; bouton.setAttribute('aria-label', t);
            bouton.setAttribute('aria-pressed', grand ? 'true' : 'false');
        };
        const clavier = e => { if (e.key === 'Escape') { e.stopPropagation(); basculer(false); } };
        function basculer(grand) {
            grand = !!grand;
            if (grand === section.classList.contains('vue3d-agrandie')) return;
            section.classList.toggle('vue3d-agrandie', grand);
            if (grand) {
                voile = document.createElement('div'); voile.className = 'vue3d-voile';
                voile.addEventListener('click', () => basculer(false));
                document.body.appendChild(voile);
                document.addEventListener('keydown', clavier, true);
            } else {
                if (voile) voile.remove();
                voile = null;
                document.removeEventListener('keydown', clavier, true);
            }
            etiqueter(grand);
            bouton.focus();
        }
        bouton.addEventListener('click', () => basculer(!section.classList.contains('vue3d-agrandie')));
        etiqueter(false);
        box.appendChild(bouton);
        return basculer;
    }
    // ---- Disposer les modules d'une scene commune (dec. 2026, demande de l'utilisateur) ----
    // Bouton « Disposer » en haut a gauche de la vue : en mode disposition, un clic sur un module le selectionne (cadre
    // jaune) et le glisser le deplace sur le sol ; ⟲ ⟳ le font pivoter de 15 deg (Maj : 90 deg) ; « Positions d'origine »
    // remet la disposition du decor. Clavier (focus dans la vue) : fleches pour deplacer (Maj : plus loin). Hors des
    // modules, le glisser fait toujours tourner la vue. Disposition retenue sur ce poste, pour chaque decor (o.cle).
    // o : { cle, decor() -> nom du decor, modules() -> [{ id, nom, groupe }] visibles, replacer() -> remet le decor }
    // Rend { lire(decor, id) -> { x, z, r } memorise ou undefined }, a appliquer par la scene quand elle place ses modules.
    const ICONE_TRIGO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
    const ICONE_HORAIRE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>';
    function preparerDisposition(v, box, o) {
        const THREE = v.THREE, tr = t => (window.tr ? window.tr(t) : t);
        let memo = {};
        try { memo = JSON.parse(localStorage.getItem(o.cle) || '{}') || {}; } catch (e) { memo = {}; }
        const garder = () => { try { localStorage.setItem(o.cle, JSON.stringify(memo)); } catch (e) { /* stockage indisponible */ } };
        const lire = (decor, id) => (memo[decor] && memo[decor][id]) || undefined;
        let actif = false, choisi = null;
        const cadre = new THREE.BoxHelper(undefined, 0xffd54a); cadre.visible = false; v.scene.add(cadre);
        v.surImage(() => { if (cadre.visible && choisi) cadre.update(); });

        // Barre d'outils
        const barre = document.createElement('div'); barre.className = 'vue3d-dispo';
        const bouton = (html, titre, classe) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html;
            b.title = tr(titre); b.setAttribute('aria-label', tr(titre)); if (classe) b.className = classe; return b; };
        const bDisposer = bouton(tr('Disposer'), 'Disposer les modules : cliquer sur un module puis le faire glisser');
        bDisposer.setAttribute('aria-pressed', 'false');
        const outils = document.createElement('div'); outils.className = 'vue3d-dispo-outils'; outils.hidden = true;
        const liste = document.createElement('select'); liste.setAttribute('aria-label', tr('Module à déplacer')); liste.title = tr('Module à déplacer');
        const bTrigo = bouton(ICONE_TRIGO, 'Tourner dans le sens trigonométrique (15°, Maj : 90°)', 'vue3d-dispo-icone');
        const bHoraire = bouton(ICONE_HORAIRE, 'Tourner dans le sens horaire (15°, Maj : 90°)', 'vue3d-dispo-icone');
        const bOrigine = bouton(tr('Positions d\'origine'), 'Remettre les modules de ce décor à leur place d\'origine');
        outils.append(liste, bTrigo, bHoraire, bOrigine); barre.append(bDisposer, outils); box.appendChild(barre);

        function majListe() {
            const mods = o.modules();
            liste.innerHTML = '';
            mods.forEach(m => { const op = document.createElement('option'); op.value = m.id; op.textContent = tr(m.nom); liste.appendChild(op); });
            if (!choisi || !mods.some(m => m.id === choisi.id)) choisir(mods[0] || null);
            else liste.value = choisi.id;
        }
        function choisir(m) {
            choisi = m;
            cadre.visible = !!(actif && m);
            if (m) { cadre.setFromObject(m.groupe); liste.value = m.id; }
            [bTrigo, bHoraire].forEach(b => { b.disabled = !m; });
        }
        function noter(m) {
            const d = o.decor(), g = m.groupe;
            memo[d] = memo[d] || {};
            memo[d][m.id] = { x: +g.position.x.toFixed(3), z: +g.position.z.toFixed(3), r: +g.rotation.y.toFixed(4) };
            garder();
        }
        const LIMITE = 16;
        const borner = val => Math.max(-LIMITE, Math.min(LIMITE, val));
        function basculer(oui) {
            actif = !!oui;
            bDisposer.setAttribute('aria-pressed', actif ? 'true' : 'false');
            outils.hidden = !actif;
            box.classList.toggle('vue3d-disposer', actif);
            if (actif) majListe(); else { cadre.visible = false; v.ctl.enabled = true; }
            if (actif && choisi) cadre.visible = true;
        }
        bDisposer.addEventListener('click', () => basculer(!actif));
        liste.addEventListener('change', () => choisir(o.modules().find(m => m.id === liste.value) || null));
        const tourner = (sens, e) => {
            if (!choisi) return;
            choisi.groupe.rotation.y += sens * (e.shiftKey ? Math.PI / 2 : Math.PI / 12);
            noter(choisi);
        };
        bTrigo.addEventListener('click', e => tourner(1, e));
        bHoraire.addEventListener('click', e => tourner(-1, e));
        bOrigine.addEventListener('click', () => { delete memo[o.decor()]; garder(); o.replacer(); if (choisi) cadre.setFromObject(choisi.groupe); });

        // Glisser un module sur le sol : rayon de la souris vers un plan horizontal a la hauteur du module
        const rayon = new THREE.Raycaster(), souris = new THREE.Vector2(), plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3();
        const viser = e => { const r = v.R.domElement.getBoundingClientRect();
            souris.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); rayon.setFromCamera(souris, v.cam); };
        function toucher(e) {
            viser(e);
            let meilleur = null, dist = Infinity;
            o.modules().forEach(m => { const t = rayon.intersectObject(m.groupe, true).filter(i => i.object.visible);
                if (t.length && t[0].distance < dist) { dist = t[0].distance; meilleur = m; } });
            return meilleur;
        }
        box.addEventListener('pointerdown', e => {
            if (!actif || e.target !== v.R.domElement || e.button !== 0) return;
            const m = toucher(e);
            if (!m) return;   // a cote d'un module : la vue tourne comme d'habitude
            e.stopPropagation(); e.preventDefault();
            choisir(m);
            v.ctl.enabled = false;
            plan.constant = -m.groupe.position.y;
            if (!rayon.ray.intersectPlane(plan, point)) { v.ctl.enabled = true; return; }
            const dx = m.groupe.position.x - point.x, dz = m.groupe.position.z - point.z;
            const cible = v.R.domElement;
            try { cible.setPointerCapture(e.pointerId); } catch (err) { /* pointeur deja relache */ }
            const bouger = ev => { viser(ev); if (rayon.ray.intersectPlane(plan, point)) {
                m.groupe.position.x = borner(point.x + dx); m.groupe.position.z = borner(point.z + dz); } };
            const lacher = () => {
                cible.removeEventListener('pointermove', bouger, true); cible.removeEventListener('pointerup', lacher, true);
                cible.removeEventListener('pointercancel', lacher, true);
                v.ctl.enabled = true; noter(m);
            };
            cible.addEventListener('pointermove', bouger, true); cible.addEventListener('pointerup', lacher, true); cible.addEventListener('pointercancel', lacher, true);
        }, true);
        // Curseur : main sur un module, fleches de rotation ailleurs
        box.addEventListener('pointermove', e => {
            if (!actif || e.buttons || e.target !== v.R.domElement) return;
            v.R.domElement.style.cursor = toucher(e) ? 'move' : '';
        });
        // Clavier : fleches pour deplacer le module choisi (le long des axes de la vue)
        box.addEventListener('keydown', e => {
            // Seulement depuis la barre d'outils (pas la liste, ni la poignee d'angle qui regle la taille de la vue)
            if (!actif || !choisi || !/^Arrow/.test(e.key) || e.target === liste || !barre.contains(e.target)) return;
            e.preventDefault();
            const pas = e.shiftKey ? 1 : 0.25, avant = new THREE.Vector3();
            v.cam.getWorldDirection(avant); avant.y = 0; avant.normalize();
            const droite = new THREE.Vector3(-avant.z, 0, avant.x);
            const d = e.key === 'ArrowUp' ? avant : e.key === 'ArrowDown' ? avant.clone().negate() : e.key === 'ArrowRight' ? droite : droite.clone().negate();
            choisi.groupe.position.x = borner(choisi.groupe.position.x + d.x * pas);
            choisi.groupe.position.z = borner(choisi.groupe.position.z + d.z * pas);
            noter(choisi);
        });
        return { lire, majListe: () => { if (actif) majListe(); } };
    }
    window.EB_vue3D = { preparerAgrandissement, webglDisponible, creerVue, preparerDisposition };
    window.EB_kits = window.EB_kits || {};
    window.EB_kits.pergola = fabriquer;

    window.pergola3D = {
        maj(angle, leds, n) {
            const e = etatN(n);
            e.angle = Math.max(0, Math.min(180, Number(angle) || 0));
            if (leds) e.leds = leds.slice(0, 10);
            instances.filter(k => k.n === (Number(n) || 1)).forEach(k => k.appliquerLeds());
        },
        pluie(niveau, n) { etatN(n).pluie = Math.max(0, Math.min(1023, Number(niveau) || 0)); },
        actif: () => !!api,
        reevaluer() {},
        appelsRendu: () => (api ? api.rendu() : 0),
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preparer); else preparer();
})();
