// piste-3d.js — Vue 3D du mode piste (dec. 2026, reprise de la vue 3D du projet mBot2 ; Three.js de lib/three).
//
// La simulation reste celle de un.js et piste-echelle.js : cette vue ne fait que la montrer en relief, sur les pistes a
// l'echelle (200 x 150 cm). Le sol est le dessin de la piste (texture recopiee du canevas), souleve aux etages et aux
// rampes ; les bascules sont des planches qui pivotent, les ponts des tabliers sur quatre piliers ; le robot actif est un
// petit chassis a sa taille reelle. Reperes : piste en cm (x vers la droite, y vers le bas, z vers le haut) ->
// Three.js : X = x - 100, Y = z, Z = y - 75. La scene n'est construite qu'au premier clic sur « 3D ».
// Maquette C (dec. 2026) : le canevas 3D est pose sur la piste (#maqueen-piste), il la suit donc du panneau a la fenetre
// « Mode piste ». Le robot affiche glisse vers la position calculee (lissage) au lieu de sauter d'un pas de simulation a
// l'autre ; la simulation et les capteurs ne changent pas. Sans lissage si le systeme demande moins d'animations.
(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const tr = s => (window.tr ? window.tr(s) : s);
    const PE = () => window.PisteEchelle;
    const api = () => window.pisteMaqueenApi;

    let scene = null, camera, rendu, solMesh, texture, robot3d, robotType = null, obstacles3d, canevas3d = null;
    let bascules3d = [], ponts3d = [];
    let actif = false, solAJour = false, nbObstacles = -1;
    let affiche = null, roues = [], dernierInstant = 0;   // robot tel qu'il est dessine (lisse) et ses roues
    const moinsAnimer = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cam = { lacet: -0.7, site: 0.85, distance: 240 };
    const FORMES = { cube: { l: 22, h: 22 }, 'mur-h': { l: 80, h: 10 }, 'mur-v': { l: 10, h: 80 }, canette: { r: 9 } };   // un.js
    // Rendu « realiste » (maquette A choisie par l'utilisateur, dec. 2026, prototypee avec le skill ui-ux-pro-max) :
    // materiaux physiques (MeshStandardMaterial), circuit mat, trous dores, ultrasons chromes, pneus crantes, LED qui
    // brillent. Mesures estimees d'apres les photos (cm) : largeur hors roues, couleur du circuit, pile 18650 (Plus),
    // module a ultrasons (Lite, Kitrobot), nombre de capteurs de ligne.
    const ALLURE = {
        maqueen:     { largeur: 8.4, circuit: '#141518', pile: true,  ultrasons: false, ligne: 5 },
        kitrobot:    { largeur: 8.0, circuit: '#2b6cb0', pile: false, ultrasons: true,  ligne: 2 },
        maqueenlite: { largeur: 7.4, circuit: '#121316', pile: false, ultrasons: true,  ligne: 2 },
    };

    const versThree = (x, y, z) => [x - PE().LARGEUR / 2, z, y - PE().HAUTEUR / 2];
    function texturer(cv) {
        const t = new THREE.CanvasTexture(cv);
        if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        return t;
    }

    function initialiser() {
        canevas3d = document.createElement('canvas');
        canevas3d.id = 'piste-3d-canevas';
        canevas3d.setAttribute('aria-label', tr('Piste du simulateur en 3D'));
        canevas3d.hidden = true;
        $('maqueen-piste').appendChild(canevas3d);
        // Les gestes sur la vue 3D ne doivent pas atteindre la piste (deplacer le robot, poser un obstacle, une dalle).
        ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu', 'touchstart'].forEach(t =>
            canevas3d.addEventListener(t, e => e.stopPropagation()));
        scene = new THREE.Scene();
        scene.background = new THREE.Color('#dfe3e8');
        camera = new THREE.PerspectiveCamera(45, 4 / 3, 1, 2000);
        rendu = new THREE.WebGLRenderer({ canvas: canevas3d, antialias: true });
        rendu.shadowMap.enabled = true;
        if ('outputEncoding' in rendu && THREE.sRGBEncoding) rendu.outputEncoding = THREE.sRGBEncoding;
        scene.add(new THREE.HemisphereLight('#ffffff', '#6f757d', 0.8));
        const soleil = new THREE.DirectionalLight('#ffffff', 1.15);
        soleil.position.set(-80, 180, -60);
        soleil.castShadow = true;
        Object.assign(soleil.shadow.camera, { left: -130, right: 130, top: 110, bottom: -110, near: 10, far: 500 });
        soleil.shadow.mapSize.set(1024, 1024);
        scene.add(soleil);
        const contreJour = new THREE.DirectionalLight('#9cc7ff', 0.45);   // liseré bleuté (rendu realiste)
        contreJour.position.set(140, 90, 120);
        scene.add(contreJour);
        texture = texturer(api().canevas());
        // Le canevas couvre 300 x 220 unites ; la piste a l'echelle n'en occupe que la largeur 200 * U, apres X0.
        texture.repeat.set(PE().LARGEUR * PE().U / 300, 1);
        texture.offset.set(PE().X0 / 300, 0);
        obstacles3d = new THREE.Group();
        scene.add(obstacles3d);
        manipulationCamera();
    }

    /** Morceau du canevas de la piste sous une dalle (pour les planches des bascules et les tabliers des ponts). */
    function morceauDalle(c, r) {
        const cv = api().canevas(), k = cv.width / 300, D = PE().DALLE, U = PE().U, cote = Math.round(D * U * k);
        const m = document.createElement('canvas');
        m.width = m.height = cote;
        m.getContext('2d').drawImage(cv, (PE().X0 + c * D * U) * k, r * D * U * k, cote, cote, 0, 0, cote, cote);
        return texturer(m);
    }

    /** Sol : plaque de 200 x 150 cm, 1,25 cm par maille, soulevee selon le relief de la piste. */
    function construireSol() {
        const cle = api().pisteActuelle(), L = PE().LARGEUR, H = PE().HAUTEUR, D = PE().DALLE;
        if (solMesh) { scene.remove(solMesh); solMesh.geometry.dispose(); }
        const geo = new THREE.PlaneGeometry(L, H, 160, 120);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, PE().hauteurFixe(cle, pos.getX(i) + L / 2, pos.getZ(i) + H / 2));
        geo.computeVertexNormals();
        texture.needsUpdate = true;
        // Sol blanc (ligne noire, dec. 2026) : teinte legerement grisee, sinon l'eclairage sature le blanc et efface les
        // gris clairs des rampes, de la passerelle et de la bascule.
        solMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texture, color: '#9e9c98' }));
        solMesh.receiveShadow = true;
        scene.add(solMesh);
        for (const g of ponts3d) scene.remove(g);
        ponts3d = [];
        for (const pt of PE().ponts()) {
            const bord = new THREE.MeshLambertMaterial({ color: '#c9ced4' });
            const tablier = new THREE.Mesh(new THREE.BoxGeometry(D, 0.6, D),
                [bord, bord, new THREE.MeshLambertMaterial({ map: morceauDalle(pt.c, pt.r) }), bord, bord, bord]);
            tablier.position.y = pt.h - 0.3;
            tablier.castShadow = tablier.receiveShadow = true;
            const groupe = new THREE.Group();
            groupe.add(tablier);
            const matPilier = new THREE.MeshLambertMaterial({ color: '#8a9199' });
            for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
                const pilier = new THREE.Mesh(new THREE.BoxGeometry(1.2, pt.h - 0.6, 1.2), matPilier);
                pilier.position.set(dx * (D / 2 - 0.6), (pt.h - 0.6) / 2, dz * (D / 2 - 0.6));
                pilier.castShadow = true;
                groupe.add(pilier);
            }
            const [X, , Z] = versThree(pt.c * D + D / 2, pt.r * D + D / 2, 0);
            groupe.position.set(X, 0, Z);
            scene.add(groupe);
            ponts3d.push(groupe);
        }
        for (const g of bascules3d) scene.remove(g);
        bascules3d = [];
        for (const bs of PE().bascules()) {
            const bord = new THREE.MeshLambertMaterial({ color: '#d7dbe0' });
            const planche = new THREE.Mesh(new THREE.BoxGeometry(D, 0.6, D),
                [bord, bord, new THREE.MeshLambertMaterial({ map: morceauDalle(bs.c, bs.r) }), bord, bord, bord]);
            planche.castShadow = planche.receiveShadow = true;
            planche.position.y = PE().PIVOT_BASCULE;
            const pied = new THREE.Mesh(new THREE.BoxGeometry(bs.rot % 2 ? D * 0.9 : 1.2, PE().PIVOT_BASCULE, bs.rot % 2 ? 1.2 : D * 0.9),
                new THREE.MeshLambertMaterial({ color: '#8a9199' }));
            pied.position.y = PE().PIVOT_BASCULE / 2;
            const groupe = new THREE.Group();
            const [X, , Z] = versThree(bs.c * D + D / 2, bs.r * D + D / 2, 0);
            groupe.position.set(X, 0, Z);
            groupe.add(planche, pied);
            groupe.userData = { planche, cle: bs.c + ',' + bs.r, rot: bs.rot };
            scene.add(groupe);
            bascules3d.push(groupe);
        }
        solAJour = true;
    }

    /** Plaque aux coins arrondis (forme extrudee) couchee a plat : longueur selon x, largeur selon z. */
    function plaque(L, W, h, r) {
        const f = new THREE.Shape(), a = L / 2, b = W / 2;
        f.moveTo(-a + r, -b); f.lineTo(a - r, -b); f.quadraticCurveTo(a, -b, a, -b + r);
        f.lineTo(a, b - r); f.quadraticCurveTo(a, b, a - r, b); f.lineTo(-a + r, b); f.quadraticCurveTo(-a, b, -a, b - r);
        f.lineTo(-a, -b + r); f.quadraticCurveTo(-a, -b, -a + r, -b);
        const g = new THREE.ExtrudeGeometry(f, { depth: h, bevelEnabled: false, curveSegments: 10 });
        g.rotateX(-Math.PI / 2);
        return g;
    }

    /** Maqueen Lite (DFRobot ROB0148, 85 x 81 x 44 mm) construit d'apres la photo vue de dessus de la vue 2D
        (maqueenlite.png, 136 x 127 px, avant a droite) : la photo est plaquee sur le dessus de la carte et du boitier
        de piles, les volumes (micro:bit debout, ultrasons, roues N20 de 43 mm, roulette) sont places aux positions
        mesurees sur la photo. Maquette A choisie par l'utilisateur (dec. 2026). Reperes en px de la photo agrandie x4
        (544 x 508) ; x vers l'avant, z vers la droite. */
    let photoLite = null;
    function creerMaqueenLite(L) {
        if (!photoLite) {
            photoLite = new THREE.TextureLoader().load('maqueenlite.png');
            if (THREE.sRGBEncoding) photoLite.encoding = THREE.sRGBEncoding;
            photoLite.anisotropy = 8;
        }
        const K = L / 544, CX = 272, CY = 254, X = px => (px - CX) * K, Z = py => (py - CY) * K;
        const g = new THREE.Group();
        const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0 }, o));
        const ombre = m => { m.castShadow = true; return m; };
        const matPhoto = mat('#ffffff', { map: photoLite, roughness: 0.6 });
        // Face horizontale dont la texture est le morceau de photo situe au-dessus d'elle.
        const facePhoto = (forme, y) => {
            const geo = new THREE.ShapeGeometry(forme), pos = geo.attributes.position, uv = [];
            for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) / K + CX) / 544, 1 - (-pos.getY(i) / K + CY) / 508);
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            const m = new THREE.Mesh(geo, matPhoto);
            m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
            return m;
        };
        const contour = pts => { const f = new THREE.Shape(); pts.forEach(([px, py], i) => i ? f.lineTo(X(px), -Z(py)) : f.moveTo(X(px), -Z(py))); return f; };
        const SOL = 1.25, EP = 0.16, haut0 = SOL + EP;          // carte de 1,6 mm a 1,25 cm du sol
        // 1. Carte principale : contour reel (nez chanfreine), dessus = photo.
        const f = contour([[5, 80], [285, 80], [290, 12], [385, 12], [512, 150], [512, 358], [385, 496], [290, 496], [285, 428], [5, 428]]);
        const bord = ombre(new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: EP, bevelEnabled: false }), mat('#101113', { roughness: 0.7 })));
        bord.rotation.x = -Math.PI / 2; bord.position.y = SOL;
        g.add(bord, facePhoto(f, haut0 + 0.005));
        // 2. Boitier de 3 piles AAA, parois noires, dessus = photo.
        const bx0 = 30, bx1 = 272, by0 = 84, by1 = 424, bh = 1.25;
        const boite = ombre(new THREE.Mesh(new THREE.BoxGeometry((bx1 - bx0) * K, bh, (by1 - by0) * K), mat('#17181a')));
        boite.position.set(X((bx0 + bx1) / 2), haut0 + bh / 2, Z((by0 + by1) / 2));
        g.add(boite, facePhoto(contour([[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]]), haut0 + bh + 0.005));
        // 3. Connecteur et micro:bit debout en travers, face LED vers l'avant (sourire allume).
        const conn = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.8, (440 - 70) * K), mat('#0b0b0c', { roughness: 0.8 })));
        conn.position.set(X(307), haut0 + 0.4, Z(255)); g.add(conn);
        const cv = document.createElement('canvas'); cv.width = 520; cv.height = 420;
        const c = cv.getContext('2d');
        c.fillStyle = '#16181b'; c.fillRect(0, 0, 520, 420);
        c.fillStyle = '#2b2e33'; c.fillRect(0, 0, 520, 14);
        const sourire = [[1, 1], [1, 3], [3, 0], [3, 4], [4, 1], [4, 2], [4, 3]];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
            c.fillStyle = sourire.some(([a, b]) => a === i && b === j) ? '#ff3b30' : '#3a2a2a';
            c.fillRect(170 + j * 38, 80 + i * 38, 14, 22);
        }
        for (const x of [70, 450]) {                                 // boutons A et B
            c.fillStyle = '#d9d9d9'; c.beginPath(); c.arc(x, 180, 30, 0, 7); c.fill();
            c.fillStyle = '#16181b'; c.beginPath(); c.arc(x, 180, 18, 0, 7); c.fill();
        }
        c.fillStyle = '#c9a04a'; for (let k = 0; k < 25; k++) c.fillRect(12 + k * 20, 370, 12, 50);   // peigne de contacts
        for (const x of [40, 160, 260, 360, 480]) { c.beginPath(); c.arc(x, 380, 16, 0, 7); c.fill(); }
        const face = new THREE.CanvasTexture(cv);
        if (THREE.sRGBEncoding) face.encoding = THREE.sRGBEncoding;
        face.anisotropy = 4;
        const noir = mat('#16181b', { roughness: 0.45 });
        const mb = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.2, 5.2),
            [mat('#ffffff', { map: face, roughness: 0.45, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: 0.15 }), noir, noir, noir, noir, noir]));
        mb.position.set(X(307) + 0.05, haut0 + 0.55 + 2.1, Z(255)); g.add(mb);
        // 4. Capteur a ultrasons : deux cylindres argentes couches vers l'avant sur leur petite carte.
        const us = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, (365 - 120) * K), mat('#101113'));
        us.position.set(X(388), haut0 + 0.55, Z(242)); g.add(us);
        for (const py of [160, 322]) {
            const cyl = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, (470 - 392) * K, 28, 1, true),
                mat('#d7dbe0', { metalness: 0.9, roughness: 0.22, side: THREE.DoubleSide })));
            cyl.rotation.z = Math.PI / 2; cyl.position.set(X(431), haut0 + 0.55, Z(py));
            const grille = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), mat('#2c3036', { roughness: 0.9 }));
            grille.rotation.y = Math.PI / 2; grille.position.set(X(470) - 0.02, haut0 + 0.55, Z(py));
            g.add(cyl, grille);
        }
        // 5. LED avant (petits domes lumineux) et roulette blanche sous le nez.
        for (const py of [92, 412]) {
            const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, 7, 0, Math.PI / 2), mat('#fff2c4', { emissive: '#ffd36b', emissiveIntensity: 0.8 }));
            l.position.set(X(412), haut0, Z(py)); g.add(l);
        }
        const roulette = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 12), mat('#eceff2', { roughness: 0.3 }));
        roulette.position.set(X(480), 0.6, Z(254)); g.add(roulette);
        // 6. Roues de 43 mm : pneu a chevrons, flanc sombre, moyeu clair ; moteurs N20 argentes.
        const R = 2.15, LW = 1.1, roues = [], pneu = mat('#151515', { roughness: 0.95 }), chevron = mat('#222222', { roughness: 1 });
        for (const cote of [-1, 1]) {
            const w = new THREE.Group();
            const p = ombre(new THREE.Mesh(new THREE.CylinderGeometry(R, R, LW, 40), pneu));
            p.rotation.x = Math.PI / 2; w.add(p);
            for (let k = 0; k < 30; k++) {
                const a = k / 30 * Math.PI * 2;
                for (const s of [-1, 1]) {
                    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, LW * 0.46), chevron);
                    ch.position.set(Math.cos(a) * (R + 0.01), Math.sin(a) * (R + 0.01), s * LW * 0.25);
                    ch.rotation.set(0, s * 0.5, a); w.add(ch);
                }
            }
            const flanc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.62, R * 0.62, LW + 0.04, 32), mat('#202020', { roughness: 0.8 }));
            flanc.rotation.x = Math.PI / 2;
            const moyeu = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, LW + 0.1, 20), mat('#cfd3d8', { metalness: 0.7, roughness: 0.3 }));
            moyeu.rotation.x = Math.PI / 2;
            w.add(flanc, moyeu);
            w.position.set(X(140), R, cote * Z(474)); w.userData = { cote, r: R };
            g.add(w); roues.push(w);
            const moteur = ombre(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 1.2), mat('#c9ccd0', { metalness: 0.6, roughness: 0.35 })));
            moteur.position.set(X(140), SOL - 0.5, cote * 2.2); g.add(moteur);
        }
        g.userData.roues = roues;
        g.userData.voie = 2 * Z(474);
        return g;
    }

    /** Maqueen Plus V3, version 18650 (DFRobot MBT0050-18650), construit d'apres une photo du vrai robot et le
        dessin vu de dessus de la vue 2D (#maqueen-robot-svg, viewBox 115 x 100, redessine d'apres la meme photo) :
        le dessin est rendu dans une texture plaquee sur la carte basse et le plateau haut ; les volumes sont places
        aux positions du dessin. Deux etages : carte basse (phares RGB rouges, micro:bit debout a l'avant, coque et
        roulette blanches), plateau haut sur colonnes dorees (pile 18650, support metallique du capteur laser
        matriciel 8 x 8), roues a jantes blanches a l'arriere (dec. 2026). */
    let dessinPlus = null;
    function textureDessinPlus() {
        if (dessinPlus) return dessinPlus;
        const cv = document.createElement('canvas'); cv.width = 920; cv.height = 800;
        const c = cv.getContext('2d'); c.fillStyle = '#16181b'; c.fillRect(0, 0, 920, 800);
        dessinPlus = new THREE.CanvasTexture(cv);
        if (THREE.sRGBEncoding) dessinPlus.encoding = THREE.sRGBEncoding;
        dessinPlus.anisotropy = 8;
        const svg = document.getElementById('maqueen-robot-svg');
        if (svg) {
            const copie = svg.cloneNode(true);
            copie.setAttribute('width', 920); copie.setAttribute('height', 800);
            const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copie)], { type: 'image/svg+xml' }));
            const img = new Image();
            img.onload = () => { c.drawImage(img, 0, 0, 920, 800); dessinPlus.needsUpdate = true; URL.revokeObjectURL(url); };
            img.src = url;
        }
        return dessinPlus;
    }
    function creerMaqueenPlus(L) {
        const K = L / 112, CX = 57, CY = 50, X = u => (u - CX) * K, Z = v => (v - CY) * K;
        // Le dessin est trace avant en haut puis tourne de 90 deg : (x, y) du trace -> (114 - y, x).
        const XT = y => X(114 - y), ZT = x => Z(x);
        const g = new THREE.Group();
        const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0 }, o));
        const ombre = m => { m.castShadow = true; return m; };
        const matDessin = mat('#ffffff', { map: textureDessinPlus(), roughness: 0.6 });
        const faceDessin = (forme, y) => {
            const geo = new THREE.ShapeGeometry(forme), pos = geo.attributes.position, uv = [];
            for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) / K + CX) / 115, 1 - (-pos.getY(i) / K + CY + 1) / 100);
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            const m = new THREE.Mesh(geo, matDessin);
            m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
            return m;
        };
        const contour = pts => { const f = new THREE.Shape(); pts.forEach(([x, y], i) => i ? f.lineTo(XT(y), -ZT(x)) : f.moveTo(XT(y), -ZT(x))); return f; };
        const coin = (cx, cy, a0) => Array.from({ length: 5 }, (_, k) => { const a = a0 + k / 4 * Math.PI / 2; return [cx + 7 * Math.cos(a), cy + 7 * Math.sin(a)]; });
        const plat = (f, ep, y, m) => { const o = ombre(new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: ep, bevelEnabled: false }), m)); o.rotation.x = -Math.PI / 2; o.position.y = y; return o; };
        const SOL = 1.2, EP = 0.16, haut0 = SOL + EP, PONT = 4.9;
        // 1. Carte basse noire chanfreinee sur sa coque blanche, dessus = dessin.
        const f = contour([[18, 1], [82, 1], [98, 17], [98, 56], [86, 56], ...coin(79, 106, 0), ...coin(21, 106, Math.PI / 2), [14, 56], [2, 56], [2, 17]]);
        g.add(plat(f, 0.55, SOL - 0.55, mat('#eeeeec', { roughness: 0.5 })), plat(f, EP, SOL, mat('#101113', { roughness: 0.7 })), faceDessin(f, haut0 + 0.005));
        // 2. Phares RGB rouges (gros domes) a l'avant.
        for (const x of [15.3, 84.7]) {
            const ph = new THREE.Mesh(new THREE.SphereGeometry(5.4 * K, 24, 12, 0, 7, 0, Math.PI / 2), mat('#e0281f', { roughness: 0.15, emissive: '#c62828', emissiveIntensity: 0.7 }));
            ph.position.set(XT(23.6), haut0, ZT(x)); g.add(ph);
        }
        // 3. Connecteur et micro:bit debout a l'avant, face LED vers l'avant (sourire allume).
        const conn = ombre(new THREE.Mesh(new THREE.BoxGeometry(7 * K, 0.8, 60 * K), mat('#0b0b0c', { roughness: 0.8 })));
        conn.position.set(XT(28.5), haut0 + 0.4, 0); g.add(conn);
        const cv = document.createElement('canvas'); cv.width = 520; cv.height = 420;
        const c = cv.getContext('2d');
        c.fillStyle = '#16181b'; c.fillRect(0, 0, 520, 420);
        c.fillStyle = '#2b2e33'; c.fillRect(0, 0, 520, 14);
        const sourire = [[1, 1], [1, 3], [3, 0], [3, 4], [4, 1], [4, 2], [4, 3]];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
            c.fillStyle = sourire.some(([p, q]) => p === i && q === j) ? '#ff3b30' : '#3a2a2a';
            c.fillRect(170 + j * 38, 80 + i * 38, 14, 22);
        }
        for (const x of [70, 450]) {
            c.fillStyle = '#d9d9d9'; c.beginPath(); c.arc(x, 180, 30, 0, 7); c.fill();
            c.fillStyle = '#16181b'; c.beginPath(); c.arc(x, 180, 18, 0, 7); c.fill();
        }
        c.fillStyle = '#c9a04a'; for (let k = 0; k < 25; k++) c.fillRect(12 + k * 20, 370, 12, 50);
        for (const x of [40, 160, 260, 360, 480]) { c.beginPath(); c.arc(x, 380, 16, 0, 7); c.fill(); }
        const face = new THREE.CanvasTexture(cv);
        if (THREE.sRGBEncoding) face.encoding = THREE.sRGBEncoding;
        face.anisotropy = 4;
        const noir = mat('#16181b', { roughness: 0.45 });
        const mb = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.2, 5.2),
            [mat('#ffffff', { map: face, roughness: 0.45, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: 0.15 }), noir, noir, noir, noir, noir]));
        mb.position.set(XT(28.7) + 0.05, haut0 + 0.5 + 2.1, 0); g.add(mb);
        // 4. Plateau haut sur quatre colonnes dorees, dessus = dessin.
        const fp = contour([[14, 35], [86, 35], [86, 110], [14, 110]]);
        g.add(plat(fp, EP, PONT, mat('#17181b', { roughness: 0.7 })), faceDessin(fp, PONT + EP + 0.005));
        const laiton = mat('#c9a04a', { metalness: 0.9, roughness: 0.3 });
        for (const [x, y] of [[18.5, 39.5], [81.5, 39.5], [18.5, 105.5], [81.5, 105.5]]) {
            const col = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, PONT - haut0, 6), laiton));
            col.position.set(XT(y), (PONT + haut0) / 2, ZT(x)); g.add(col);
        }
        const dessusPont = PONT + EP;
        // 5. Pile 18650 dans son support, sur le plateau.
        const support = ombre(new THREE.Mesh(new THREE.BoxGeometry(51 * K, 0.5, 26 * K), mat('#0d0d0d', { roughness: 0.7 })));
        support.position.set(XT(79.5), dessusPont + 0.25, 0);
        const pile = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 45 * K, 32), mat('#1d3f78', { roughness: 0.4, metalness: 0.2 })));
        pile.rotation.z = Math.PI / 2; pile.position.set(XT(79.5), dessusPont + 0.95, 0);
        const borne = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 4.5 * K, 32), mat('#c9ced4', { metalness: 0.9, roughness: 0.25 }));
        borne.rotation.z = Math.PI / 2; borne.position.set(XT(59.2), dessusPont + 0.95, 0);
        g.add(support, pile, borne);
        // 6. Support metallique et capteur laser matriciel 8 x 8 en hauteur, molettes argentees.
        const acier = mat('#b9bec4', { metalness: 0.85, roughness: 0.35 }), H = 4.0;
        const semelle = ombre(new THREE.Mesh(new THREE.BoxGeometry(3.6 * K, 0.1, 40 * K), acier));
        semelle.position.set(XT(38.3), dessusPont + 0.05, 0); g.add(semelle);
        for (const x of [31, 69]) {
            const montant = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.12, H, 0.45), acier));
            montant.position.set(XT(38.3), dessusPont + H / 2, ZT(x)); g.add(montant);
            const molette = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.35, 20), mat('#d5d9de', { metalness: 0.9, roughness: 0.2 }));
            molette.rotation.x = Math.PI / 2; molette.position.set(XT(38.3), dessusPont + H - 0.9, ZT(x) + (x < 50 ? -0.35 : 0.35)); g.add(molette);
        }
        const traverse = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 38 * K), acier));
        traverse.position.set(XT(38.3), dessusPont + H - 0.9, 0); g.add(traverse);
        const laser = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 32 * K), mat('#101113', { roughness: 0.5 })));
        laser.position.set(XT(35), dessusPont + H - 0.5, 0); g.add(laser);
        for (const dz of [-0.45, 0.45]) {
            const lentille = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), mat('#1d2a3a', { metalness: 0.4, roughness: 0.1, emissive: '#3b1020', emissiveIntensity: 0.6 }));
            lentille.rotation.y = Math.PI / 2; lentille.position.set(XT(35) + 0.09, dessusPont + H - 0.5, dz); g.add(lentille);
        }
        // 7. Roulette blanche sous l'avant.
        const boitier = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, SOL - 0.55 - 0.3, 20), mat('#eeeeec', { roughness: 0.5 }));
        boitier.position.set(XT(16), (SOL - 0.55 + 0.3) / 2 + 0.15, 0);
        const bille = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 10), mat('#f4f4f2', { roughness: 0.3 }));
        bille.position.set(XT(16), 0.45, 0);
        g.add(boitier, bille);
        // 8. Roues arriere : pneu a chevrons, jante blanche a rayons ; moteurs N20.
        const R = 25 * K, LW = 14 * K, roues = [], pneu = mat('#151515', { roughness: 0.95 }), chevron = mat('#262626', { roughness: 1 });
        const blanc = mat('#f2f2f0', { roughness: 0.45 }), creux = mat('#9aa0a6', { roughness: 0.6 });
        for (const cote of [-1, 1]) {
            const w = new THREE.Group();
            const p = ombre(new THREE.Mesh(new THREE.CylinderGeometry(R, R, LW, 40), pneu));
            p.rotation.x = Math.PI / 2; w.add(p);
            for (let k = 0; k < 32; k++) {
                const a = k / 32 * Math.PI * 2;
                for (const sg of [-1, 1]) {
                    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, LW * 0.46), chevron);
                    ch.position.set(Math.cos(a) * (R + 0.01), Math.sin(a) * (R + 0.01), sg * LW * 0.25);
                    ch.rotation.set(0, sg * 0.5, a); w.add(ch);
                }
            }
            const jante = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.68, R * 0.68, LW + 0.06, 32), blanc);
            jante.rotation.x = Math.PI / 2; w.add(jante);
            for (let k = 0; k < 5; k++) {                       // ajours entre les rayons, sur les deux faces
                const a = k / 5 * Math.PI * 2;
                for (const sg of [-1, 1]) {
                    const t = new THREE.Mesh(new THREE.CircleGeometry(R * 0.17, 16), creux);
                    t.position.set(Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4, sg * (LW / 2 + 0.035));
                    if (sg < 0) t.rotation.y = Math.PI;
                    w.add(t);
                }
            }
            w.position.set(XT(87), R, ZT(cote < 0 ? 7 : 93)); w.userData = { cote, r: R };
            g.add(w); roues.push(w);
            const moteur = ombre(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.2), mat('#c9ccd0', { metalness: 0.6, roughness: 0.35 })));
            moteur.position.set(XT(87), R, cote * (Z(86) - 0.7)); g.add(moteur);
        }
        g.userData.roues = roues;
        g.userData.voie = 2 * Z(93);
        return g;
    }

    /** Robot actif a sa longueur reelle, rendu realiste ; l'avant est +x. Les roues sont des groupes qui tournent
        autour de z avec la distance parcourue (lisser). */
    function creerRobot(etat) {
        if (robot3d) scene.remove(robot3d);
        robotType = etat.robot;
        if (robotType === 'maqueenlite' || robotType === 'maqueen') {
            robot3d = robotType === 'maqueen' ? creerMaqueenPlus(etat.longueur) : creerMaqueenLite(etat.longueur);
            robot3d.rotation.order = 'YZX';
            roues = robot3d.userData.roues;
            affiche = null;
            scene.add(robot3d);
            return;
        }
        const A = ALLURE[robotType] || ALLURE.maqueen, L = etat.longueur, W = A.largeur * L / ({ maqueen: 10.2, kitrobot: 9, maqueenlite: 8.5 }[robotType] || L);
        const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.55, metalness: o.m ?? 0, emissive: o.em || 0x000000 });
        const ombre = m => { m.castShadow = true; return m; };
        const sol = 1.1, h = 1.2, rw = 2.15, lw = 1.7, seg = 32;
        robot3d = new THREE.Group();
        robot3d.rotation.order = 'YZX';
        // Circuit entre les roues, trous de fixation dores
        const circuit = ombre(new THREE.Mesh(plaque(L, W - 2 * lw - 0.3, h, 1.2), mat(A.circuit, { r: 0.75 })));
        circuit.position.y = sol;
        robot3d.add(circuit);
        const dessus = sol + h, or = mat('#c9a04a', { m: 1, r: 0.3 });
        for (const [x, z] of [[L / 2 - 1, 1.8], [L / 2 - 1, -1.8], [-L / 2 + 1, 1.8], [-L / 2 + 1, -1.8]]) {
            const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16), or);
            t.position.set(x, dessus + 0.02, z);
            robot3d.add(t);
        }
        // Pile 18650 (Maqueen Plus) : corps bleu, borne argentee
        if (A.pile) {
            const pile = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 4.6, seg), mat('#1d3f78', { r: 0.4, m: 0.2 })));
            pile.rotation.z = Math.PI / 2;
            pile.position.set(-0.3, dessus + 0.9, 0);
            const borne = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.6, seg), mat('#c9ced4', { m: 0.9, r: 0.25 }));
            borne.rotation.z = Math.PI / 2;
            borne.position.set(1.9, dessus + 0.9, 0);
            robot3d.add(pile, borne);
        }
        // Carte micro:bit debout a l'arriere, matrice de LED rouges lumineuses (un sourire)
        const carte = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.2, 5.2), mat('#121417', { r: 0.4 })));
        carte.position.set(-L / 2 + 0.9, dessus + 2.1, 0);
        robot3d.add(carte);
        const led = mat('#ff3b30', { em: 0xff2a1a });
        for (const [i, j] of [[0, 1], [0, 3], [2, 0], [2, 4], [3, 1], [3, 2], [3, 3]]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.32), led);
            p.position.set(-L / 2 + 1.08, dessus + 3.4 - i * 0.5, -1 + j * 0.5);
            robot3d.add(p);
        }
        // Module a ultrasons : support bleu, deux capteurs chromes et leur grille sombre
        if (A.ultrasons) {
            const support = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2, 4.6), mat('#1565c0'));
            support.position.set(L / 2 - 1.4, dessus + 1, 0);
            robot3d.add(support);
            for (const z of [-1.3, 1.3]) {
                const oeil = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.2, seg), mat('#d5d9de', { m: 0.9, r: 0.25 })));
                oeil.rotation.z = Math.PI / 2;
                oeil.position.set(L / 2 - 0.8, dessus + 1.1, z);
                const grille = new THREE.Mesh(new THREE.CircleGeometry(0.55, seg), mat('#3a3f46'));
                grille.rotation.y = Math.PI / 2;
                grille.position.set(L / 2 - 0.19, dessus + 1.1, z);
                robot3d.add(oeil, grille);
            }
        }
        // Capteurs de ligne a l'avant (orange, legerement lumineux)
        const capteur = mat('#ff8a00', { em: 0x401a00 });
        for (let k = 0; k < A.ligne; k++) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.5), capteur);
            c.position.set(L / 2 - 0.6, dessus + 0.12, (k - (A.ligne - 1) / 2) * 1.1);
            robot3d.add(c);
        }
        // Roues : pneu cranté et jante metallique
        const pneu = mat('#1a1a1a', { r: 0.95 }), jante = mat('#cfd4da', { m: 0.8, r: 0.3 });
        roues = [];
        for (const cote of [-1, 1]) {
            const roue = new THREE.Group();
            const p = ombre(new THREE.Mesh(new THREE.CylinderGeometry(rw, rw, lw, seg), pneu));
            p.rotation.x = Math.PI / 2;
            const j = new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.55, rw * 0.55, lw + 0.08, seg), jante);
            j.rotation.x = Math.PI / 2;
            roue.add(p, j);
            for (let k = 0; k < 18; k++) {
                const cran = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, lw * 0.85), pneu), a = k / 18 * Math.PI * 2;
                cran.position.set(Math.cos(a) * rw, Math.sin(a) * rw, 0);
                cran.rotation.z = a;
                roue.add(cran);
            }
            roue.position.set(-L * 0.08, rw, cote * (W / 2 - lw / 2));
            roue.userData = { cote, r: rw };
            robot3d.add(roue);
            roues.push(roue);
        }
        const roulette = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 8), mat('#c8ccd2', { m: 0.8, r: 0.3 }));
        roulette.position.set(L * 0.33, 0.55, 0);
        robot3d.add(roulette);
        robot3d.userData.voie = W - lw;
        affiche = null;
        scene.add(robot3d);
    }

    /** Lissage : le robot dessine rejoint la position calculee en ~0,1 s ; un saut (robot replace, deplace a la souris)
        est suivi d'un coup. Les roues tournent de la distance parcourue par chacune. */
    function lisser(cible, dt) {
        const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
        const saut = !affiche || Math.hypot(cible.x - affiche.x, cible.z - affiche.z) > 15 || cible.tombe !== affiche.tombe;
        if (saut || moinsAnimer()) { affiche = Object.assign({}, cible); return; }
        const k = 1 - Math.exp(-dt / 0.09), kc = 1 - Math.exp(-dt / 0.14);
        const x0 = affiche.x, z0 = affiche.z, c0 = affiche.cap;
        affiche.x += (cible.x - affiche.x) * k;
        affiche.y += (cible.y - affiche.y) * k;
        affiche.z += (cible.z - affiche.z) * k;
        affiche.cap = c0 + angle(cible.cap - c0) * kc;
        affiche.tangage += (cible.tangage - affiche.tangage) * k;
        affiche.echelle = cible.echelle;
        affiche.tombe = cible.tombe;
        // Distance parcourue vers l'avant (signe) et rotation : roue gauche / droite (cm), puis angle de chaque roue.
        const avance = (affiche.x - x0) * Math.cos(c0) - (affiche.z - z0) * Math.sin(c0);   // avant local = (cos, 0, -sin)
        const dCap = angle(affiche.cap - c0), voie = robot3d.userData.voie || 6;
        for (const roue of roues) {
            const d = avance + roue.userData.cote * dCap * voie / 2;
            roue.rotation.z -= d / (roue.userData.r * (affiche.echelle || 1));
        }
    }

    function majScene() {
        if (!solAJour) construireSol();
        // obstacles : boites et canettes de 15 cm de haut (coordonnees de la piste en unites)
        const obs = api().obstacles(), U = PE().U;
        if (obs.length !== nbObstacles) {
            obstacles3d.clear();
            for (const o of obs) {
                const f = FORMES[o.forme] || FORMES.cube;
                const geo = f.r ? new THREE.CylinderGeometry(f.r / U, f.r / U, 12, 24) : new THREE.BoxGeometry(f.l / U, 15, f.h / U);
                const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: f.r ? '#c62828' : '#b07a46' }));
                m.castShadow = m.receiveShadow = true;
                obstacles3d.add(m);
            }
            nbObstacles = obs.length;
        }
        obs.forEach((o, i) => {
            const p = PE().versCm(o.x, o.y), f = FORMES[o.forme] || FORMES.cube, [X, , Z] = versThree(p.x, p.y, 0);
            obstacles3d.children[i].position.set(X, f.r ? 6 : 7.5, Z);
        });
        const etat = api().etatRobot();
        if (etat && etat.robot !== robotType) creerRobot(etat);
        if (robot3d) {
            robot3d.visible = !!etat;
            if (etat) {
                const maintenant = performance.now(), dt = Math.min(0.1, (maintenant - (dernierInstant || maintenant)) / 1000);
                dernierInstant = maintenant;
                const p = PE().versCm(etat.x, etat.y), [X, Y, Z] = versThree(p.x, p.y, etat.z);
                lisser({ x: X, y: Y, z: Z, cap: -etat.cap * Math.PI / 180, tangage: etat.tangage, echelle: etat.echelle, tombe: !!etat.tombe }, dt);
                robot3d.position.set(affiche.x, affiche.y, affiche.z);
                robot3d.rotation.y = affiche.cap;
                robot3d.rotation.z = affiche.tangage;
                robot3d.rotation.x = affiche.tombe ? 0.5 : 0;   // tombe : couche sur le cote
                robot3d.scale.setScalar(affiche.echelle);
            }
        }
        const etats = Object.fromEntries(PE().bascules().map(bs => [bs.c + ',' + bs.r, bs.t]));
        for (const g of bascules3d) {
            const { planche, cle, rot } = g.userData, angle = Math.atan((etats[cle] ?? 1) * PE().PIVOT_BASCULE / (PE().DALLE / 2));
            planche.rotation.set(0, 0, 0);
            if (rot === 0) planche.rotation.z = angle; else if (rot === 2) planche.rotation.z = -angle;
            else if (rot === 1) planche.rotation.x = -angle; else planche.rotation.x = angle;
        }
        const d = cam.distance;
        camera.position.set(d * Math.cos(cam.site) * Math.sin(cam.lacet), d * Math.sin(cam.site), d * Math.cos(cam.site) * Math.cos(cam.lacet));
        camera.lookAt(0, 0, 0);
    }

    /** Le canevas couvre la piste (CSS) ; on n'ajuste que sa resolution, a la taille affichee. */
    function dimensionner() {
        const piste = $('maqueen-piste'), ratio = Math.min(2, window.devicePixelRatio || 1);
        const l = Math.round(piste.clientWidth * ratio), h = Math.round(piste.clientHeight * ratio);
        if (l < 50 || h < 50) return false;
        if (canevas3d.width !== l || canevas3d.height !== h) {
            rendu.setSize(l, h, false);
            camera.aspect = l / h;
            camera.updateProjectionMatrix();
        }
        return true;
    }

    function boucle() {
        if (!actif) return;
        // Plus de piste a l'echelle (autre piste choisie) : retour a la vue de dessus.
        if (!PE().estEchelle(api().pisteActuelle())) { basculer(false); return; }
        if (dimensionner()) {   // piste cachee (simulateur replie) : rien a dessiner
            majScene();
            rendu.render(scene, camera);
        }
        requestAnimationFrame(boucle);
    }

    function manipulationCamera() {
        let prise = null;
        canevas3d.addEventListener('pointerdown', e => { prise = { x: e.clientX, y: e.clientY }; canevas3d.setPointerCapture(e.pointerId); canevas3d.classList.add('glisse'); });
        canevas3d.addEventListener('pointermove', e => {
            if (!prise) return;
            cam.lacet -= (e.clientX - prise.x) * 0.008;
            cam.site = Math.max(0.15, Math.min(1.5, cam.site + (e.clientY - prise.y) * 0.006));
            prise = { x: e.clientX, y: e.clientY };
        });
        const lacher = () => { prise = null; canevas3d.classList.remove('glisse'); };
        canevas3d.addEventListener('pointerup', lacher);
        canevas3d.addEventListener('pointercancel', lacher);
        canevas3d.addEventListener('wheel', e => { e.preventDefault(); cam.distance = Math.max(60, Math.min(450, cam.distance * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
        // Clavier : fleches pour tourner, + et - pour zoomer (la vue doit rester utilisable sans souris).
        canevas3d.tabIndex = 0;
        canevas3d.addEventListener('keydown', e => {
            const k = { ArrowLeft: () => { cam.lacet += 0.1; }, ArrowRight: () => { cam.lacet -= 0.1; },
                        ArrowUp: () => { cam.site = Math.min(1.5, cam.site + 0.08); }, ArrowDown: () => { cam.site = Math.max(0.15, cam.site - 0.08); },
                        '+': () => { cam.distance = Math.max(60, cam.distance * 0.9); }, '-': () => { cam.distance = Math.min(450, cam.distance * 1.1); } }[e.key];
            if (k) { k(); e.preventDefault(); }
        });
    }

    function basculer(ouvrir) {
        const choix = $('piste-vue-choix');
        if (ouvrir && !scene) {
            try {
                if (!window.THREE) throw new Error('Three.js absent');
                initialiser();
            } catch (e) {
                if (window.consoleAjouterLigne) window.consoleAjouterLigne(tr('Vue 3D indisponible sur cet ordinateur : ') + (e && e.message ? e.message : e), 'err');
                return;
            }
        }
        actif = !!ouvrir && !!scene;
        if (canevas3d) canevas3d.hidden = !actif;
        if (choix) choix.querySelectorAll('button[data-vue]').forEach(b =>
            b.setAttribute('aria-pressed', String((b.dataset.vue === '3d') === actif)));
        if (actif) { solAJour = false; affiche = null; dernierInstant = 0; requestAnimationFrame(boucle); }
    }

    window.vuePiste3D = {
        basculer,
        solChange: () => { solAJour = false; },
        actif: () => actif,
        affiche: () => (affiche ? Object.assign({}, affiche) : null),   // robot tel qu'il est dessine (tests)
        cam,
    };
})();
