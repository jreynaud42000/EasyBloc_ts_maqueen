// piste-3d.js — Vue 3D du mode piste (dec. 2026, reprise de la vue 3D du projet mBot2 ; Three.js de lib/three).
//
// La simulation reste celle de un.js et piste-echelle.js : cette vue ne fait que la montrer en relief, sur les pistes a
// l'echelle (200 x 150 cm). Le sol est le dessin de la piste (texture recopiee du canevas), souleve aux etages et aux
// rampes ; les bascules sont des planches qui pivotent, les ponts des tabliers sur quatre piliers ; le robot actif est un
// petit chassis a sa taille reelle. Reperes : piste en cm (x vers la droite, y vers le bas, z vers le haut) ->
// Three.js : X = x - 100, Y = z, Z = y - 75. La scene n'est construite qu'au premier clic sur « Vue 3D ».
(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const tr = s => (window.tr ? window.tr(s) : s);
    const PE = () => window.PisteEchelle;
    const api = () => window.pisteMaqueenApi;

    let scene = null, camera, rendu, solMesh, texture, robot3d, robotType = null, obstacles3d, canevas3d = null;
    let bascules3d = [], ponts3d = [];
    let actif = false, solAJour = false, nbObstacles = -1;
    const cam = { lacet: -0.7, site: 0.85, distance: 240 };
    const FORMES = { cube: { l: 22, h: 22 }, 'mur-h': { l: 80, h: 10 }, 'mur-v': { l: 10, h: 80 }, canette: { r: 9 } };   // un.js
    const COULEURS = { maqueen: '#1e2124', kitrobot: '#2b6cb0', maqueenlite: '#24323f' };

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
        $('mode-piste-zone').appendChild(canevas3d);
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

    /** Robot actif : chassis a sa longueur reelle, deux roues, barre des capteurs de ligne a l'avant (en orange). */
    function creerRobot(etat) {
        if (robot3d) scene.remove(robot3d);
        robotType = etat.robot;
        const L = etat.longueur, l = L * 0.9;
        robot3d = new THREE.Group();
        robot3d.rotation.order = 'YZX';
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(L, 2.2, l - 2.6), new THREE.MeshLambertMaterial({ color: COULEURS[robotType] || '#333' }));
        chassis.position.y = 2.6;
        chassis.castShadow = true;
        robot3d.add(chassis);
        const carte = new THREE.Mesh(new THREE.BoxGeometry(L * 0.35, 0.3, l * 0.5), new THREE.MeshLambertMaterial({ color: '#111827' }));
        carte.position.set(-L * 0.2, 3.9, 0);
        robot3d.add(carte);
        const capteurs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, l * 0.45), new THREE.MeshLambertMaterial({ color: '#ff8a00' }));
        capteurs.position.set(L / 2 - 0.6, 3.9, 0);
        robot3d.add(capteurs);
        const matRoue = new THREE.MeshLambertMaterial({ color: '#141414' });
        for (const cote of [-1, 1]) {
            const roue = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1.2, 24), matRoue);
            roue.rotation.x = Math.PI / 2;
            roue.position.set(-L * 0.1, 2.1, cote * (l / 2 - 0.6));
            roue.castShadow = true;
            robot3d.add(roue);
        }
        scene.add(robot3d);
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
                const p = PE().versCm(etat.x, etat.y), [X, Y, Z] = versThree(p.x, p.y, etat.z);
                robot3d.position.set(X, Y, Z);
                robot3d.rotation.y = -etat.cap * Math.PI / 180;
                robot3d.rotation.z = etat.tangage;
                robot3d.rotation.x = etat.tombe ? 0.5 : 0;   // tombe : couche sur le cote
                robot3d.scale.setScalar(etat.echelle);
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

    function dimensionner() {
        const zone = $('mode-piste-zone');
        const l = Math.max(100, zone.clientWidth - 16), h = Math.max(100, zone.clientHeight - 16);
        if (canevas3d.width !== l || canevas3d.height !== h) {
            canevas3d.style.width = l + 'px'; canevas3d.style.height = h + 'px';
            rendu.setSize(l, h, false);
            camera.aspect = l / h;
            camera.updateProjectionMatrix();
        }
    }

    function boucle() {
        if (!actif) return;
        // Plus de piste a l'echelle (autre piste choisie) ou fenetre fermee : retour a la vue de dessus.
        if (!PE().fenetreOuverte() || !PE().estEchelle(api().pisteActuelle())) { basculer(false); return; }
        dimensionner();
        majScene();
        rendu.render(scene, camera);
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
        const bouton = $('vue3d-btn'), piste = $('maqueen-piste');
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
        if (piste) piste.style.visibility = actif ? 'hidden' : '';
        if (piste) piste.style.position = actif ? 'absolute' : '';
        if (bouton) {
            bouton.setAttribute('aria-pressed', String(actif));
            bouton.textContent = actif ? tr('Vue de dessus') : tr('Vue 3D');
            bouton.title = actif ? tr('Revenir à la vue de dessus (pour déplacer le robot ou poser des obstacles)')
                                 : tr('Voir la piste et le robot en 3D (étages, rampes, bascule). Glisser pour tourner, molette pour zoomer.');
        }
        if (actif) { solAJour = false; requestAnimationFrame(boucle); }
    }

    window.vuePiste3D = {
        basculer,
        solChange: () => { solAJour = false; },
        actif: () => actif,
        cam,
    };
})();
