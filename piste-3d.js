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
    // Allure de chaque robot (estimee d'apres les photos ; cm) : couleur du chassis, diametre et largeur des roues,
    // position de l'essieu (fraction de la longueur depuis le centre, vers l'avant si positive), ultrasons a l'avant.
    const ALLURE = {
        maqueen:     { chassis: '#1e2124', bord: '#3a3f46', roueD: 4.3, roueL: 1.8, essieu: -0.12, hauteur: 1.6, sol: 1.1 },
        kitrobot:    { chassis: '#2b6cb0', bord: '#1f4f85', roueD: 4.2, roueL: 1.6, essieu: -0.05, hauteur: 1.4, sol: 1.2 },
        maqueenlite: { chassis: '#24323f', bord: '#3b4a59', roueD: 4.3, roueL: 1.7, essieu: -0.1, hauteur: 1.4, sol: 1.1 },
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
        scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f96', 1.1));
        const soleil = new THREE.DirectionalLight('#ffffff', 0.9);
        soleil.position.set(-80, 180, -60);
        soleil.castShadow = true;
        Object.assign(soleil.shadow.camera, { left: -130, right: 130, top: 110, bottom: -110, near: 10, far: 500 });
        soleil.shadow.mapSize.set(1024, 1024);
        scene.add(soleil);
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
        solMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texture }));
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

    /** Robot actif a sa longueur reelle : chassis arrondi, deux roues sur les cotes, roulette avant, carte micro:bit
        debout a l'arriere, deux yeux a ultrasons a l'avant, barre des capteurs de ligne dessous (en orange). L'avant est +x. */
    function creerRobot(etat) {
        if (robot3d) scene.remove(robot3d);
        robotType = etat.robot;
        const A = ALLURE[robotType] || ALLURE.maqueen, L = etat.longueur, l = L * 0.82, r = A.roueD / 2;
        const mat = c => new THREE.MeshLambertMaterial({ color: c });
        const ombre = m => { m.castShadow = true; return m; };
        robot3d = new THREE.Group();
        robot3d.rotation.order = 'YZX';
        // Chassis : plaque aux coins arrondis (forme extrudee), entre les roues.
        const lc = l - 2 * A.roueL - 0.4, rc = Math.min(2.2, lc / 3);
        const forme = new THREE.Shape();
        forme.moveTo(-L / 2 + rc, -lc / 2);
        forme.lineTo(L / 2 - rc, -lc / 2); forme.quadraticCurveTo(L / 2, -lc / 2, L / 2, -lc / 2 + rc);
        forme.lineTo(L / 2, lc / 2 - rc); forme.quadraticCurveTo(L / 2, lc / 2, L / 2 - rc, lc / 2);
        forme.lineTo(-L / 2 + rc, lc / 2); forme.quadraticCurveTo(-L / 2, lc / 2, -L / 2, lc / 2 - rc);
        forme.lineTo(-L / 2, -lc / 2 + rc); forme.quadraticCurveTo(-L / 2, -lc / 2, -L / 2 + rc, -lc / 2);
        const plaque = ombre(new THREE.Mesh(new THREE.ExtrudeGeometry(forme, { depth: A.hauteur, bevelEnabled: false }),
            [mat(A.chassis), mat(A.bord)]));
        plaque.rotation.x = -Math.PI / 2;
        plaque.position.y = A.sol;
        robot3d.add(plaque);
        const dessus = A.sol + A.hauteur;
        // Carte micro:bit debout a l'arriere (face avant noire, matrice de LED rouges).
        const carte = ombre(new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.2, 5.2), mat('#121417')));
        carte.position.set(-L * 0.28, dessus + 2.1, 0);
        robot3d.add(carte);
        const led = mat('#e53935');
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.28), led);
            p.position.set(-L * 0.28 + 0.15, dessus + 1.2 + i * 0.5, -1 + j * 0.5);
            robot3d.add(p);
        }
        // Ultrasons : deux cylindres argentes tournes vers l'avant.
        const metal = mat('#c8ccd2');
        for (const z of [-1.3, 1.3]) {
            const oeil = ombre(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.1, 20), metal));
            oeil.rotation.z = Math.PI / 2;
            oeil.position.set(L / 2 - 0.9, dessus + 1, z);
            robot3d.add(oeil);
        }
        const support = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.9, 4.4), mat('#1565c0'));
        support.position.set(L / 2 - 1.6, dessus + 0.95, 0);
        robot3d.add(support);
        // Capteurs de ligne sous l'avant, roulette avant.
        const capteurs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, l * 0.45), mat('#ff8a00'));
        capteurs.position.set(L / 2 - 0.8, A.sol - 0.2, 0);
        robot3d.add(capteurs);
        const roulette = new THREE.Mesh(new THREE.SphereGeometry(A.sol * 0.5, 12, 8), metal);
        roulette.position.set(L * 0.32, A.sol * 0.5, 0);
        robot3d.add(roulette);
        // Roues : pneu noir et jante claire ; elles tournent avec la distance parcourue (majScene).
        const pneu = mat('#141414'), jante = mat('#d9dde2');
        roues = [];
        for (const cote of [-1, 1]) {
            const roue = new THREE.Group();
            const p = ombre(new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.roueL, 28), pneu));
            p.rotation.x = Math.PI / 2;
            const j = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, r * 0.35, A.roueL + 0.05), jante);   // rayon visible : on voit tourner
            roue.add(p, j);
            roue.position.set(L * A.essieu, r, cote * (l / 2 - A.roueL / 2));
            roue.userData = { cote, r };
            robot3d.add(roue);
            roues.push(roue);
        }
        robot3d.userData.voie = l - A.roueL;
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
