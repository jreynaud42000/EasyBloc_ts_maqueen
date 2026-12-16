// reseau-vue.js : simulation de réseau dans l'esprit de Filius (nov. 2026), reprise d'EasyBloc Galaxia (js/reseau-vue.js,
// commit b58e5a2) et adaptée à la micro:bit équipée de la carte ELECFREAKS IoT:bit (maquette B choisie par l'utilisateur).
// Vue plein écran : palette d'appareils (micro:bit + IoT:bit, ordinateur, commutateur, routeur, serveur web, serveur
// MQTT, serveur ThingSpeak), plan où l'on place et relie les appareils, réglages de l'appareil choisi, modes Conception et
// Simulation (ping et requête web animés, journal des paquets, pannes nommées).
// Propre à la micro:bit :
// - le serveur MQTT (courtier) affiche ses sujets, leurs abonnés et le dernier message, et publie lui-même un message ;
// - le serveur ThingSpeak affiche les dernières valeurs reçues ;
// - une micro:bit du plan peut exécuter le programme d'une carte (Carte principale, ou Carte 1 / Carte 2 du multi-éditeur
//   radio) : ses blocs IoT:bit passent alors par le plan (window.EB_iotPlan, appelé par les substituts Brython de
//   index.html : _iot_wifi, _iot_mqtt, _iot_publier, _iot_abonner, _iot_message, _iot_thingspeak).
// Le plan est gardé sur le PC (localStorage « reseau_plan_v1 », à part pour chaque carte du multi-éditeur) et voyage avec
// le programme exporté (ligne « # reseau : {...} », un.js).
'use strict';

(function () {
  const T = (t, v) => (window.tr ? window.tr(t, v) : (v ? t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : t));

  // ================================================================ adresses
  const versNombre = ip => {
    const p = String(ip == null ? '' : ip).trim().split('.');
    if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
    return p.reduce((n, x) => n * 256 + Number(x), 0) >>> 0;
  };
  const versTexte = n => [24, 16, 8, 0].map(d => (n >>> d) & 255).join('.');
  const memeReseau = (a, b, masque) => {
    const na = versNombre(a), nb = versNombre(b), nm = versNombre(masque);
    return na !== null && nb !== null && nm !== null && ((na & nm) >>> 0) === ((nb & nm) >>> 0);
  };
  const reseauDe = (ip, masque) => { const n = versNombre(ip), m = versNombre(masque); return n === null || m === null ? '?' : versTexte((n & m) >>> 0); };
  const longueurMasque = m => { const n = versNombre(m); let k = 0; for (let i = 31; i >= 0 && n !== null && ((n >>> i) & 1); i--) k++; return k; };

  // ================================================================ appareils
  // Couleurs : texte blanc lisible sur chacune (contraste 4,5:1 au moins).
  const TYPES = {
    microbit: { nom: 'micro:bit', couleur: '#0E7C86', hote: true, prefixe: 'micro:bit ' },
    pc: { nom: 'Ordinateur', couleur: '#4d5966', hote: true, prefixe: 'PC ' },
    switch: { nom: 'Commutateur', couleur: '#0f6e56', hote: false, prefixe: 'Switch ' },
    routeur: { nom: 'Routeur', couleur: '#b5481f', hote: false, prefixe: 'Routeur ' },
    serveur: { nom: 'Serveur web', couleur: '#185fa5', hote: true, prefixe: 'Serveur ' },
    mqtt: { nom: 'Serveur MQTT', couleur: '#8a5300', hote: true, prefixe: 'MQTT ' },
    thingspeak: { nom: 'Serveur ThingSpeak', couleur: '#6b3f8f', hote: true, prefixe: 'ThingSpeak ' },
  };
  let etat = { appareils: [], liens: [] };
  let compteur = 1;
  const nouvelId = p => p + (compteur++) + '-' + Math.random().toString(36).slice(2, 6);
  const app = id => etat.appareils.find(a => a.id === id);
  const lien = id => etat.liens.find(l => l.id === id);
  const liensDe = a => etat.liens.filter(l => l.a === a.id || l.b === a.id);
  const autreBout = (l, a) => app(l.a === a.id ? l.b : l.a);
  const nomType = t => T(TYPES[t].nom);
  // Interface d'un routeur sur un lien (créée à la demande).
  function interfaceDe(r, l) {
    r.interfaces = r.interfaces || {};
    if (!r.interfaces[l.id]) r.interfaces[l.id] = { ip: '', masque: '255.255.255.0' };
    return r.interfaces[l.id];
  }
  // Extrémités IP d'un appareil : un hôte a une adresse, un routeur une par lien.
  function adressesDe(a) {
    if (TYPES[a.type].hote) return a.ip ? [{ ip: a.ip, masque: a.masque, lien: (liensDe(a)[0] || {}).id }] : [];
    if (a.type === 'routeur') return liensDe(a).map(l => Object.assign({ lien: l.id }, interfaceDe(a, l))).filter(i => i.ip);
    return [];
  }

  // ================================================================ acheminement
  // Segment (domaine de diffusion) atteint par un lien : on traverse les commutateurs, on s'arrête aux hôtes et routeurs.
  function segment(depart, lienDepart) {
    const vus = new Set([depart.id]), res = [], file = [{ a: autreBout(lienDepart, depart), l: lienDepart, chemin: [depart.id] }];
    while (file.length) {
      const { a, l, chemin } = file.shift();
      if (!a || vus.has(a.id)) continue;
      vus.add(a.id);
      const ch = chemin.concat(a.id);
      if (a.type === 'switch') { for (const k of liensDe(a)) if (k.id !== l.id) file.push({ a: autreBout(k, a), l: k, chemin: ch }); }
      else res.push({ appareil: a, lien: l, chemin: ch });
    }
    return res;
  }
  function trouverDans(seg, ip) {
    return seg.filter(e => {
      if (TYPES[e.appareil.type].hote) return e.appareil.ip === ip;
      if (e.appareil.type === 'routeur') return interfaceDe(e.appareil, e.lien).ip === ip;
      return false;
    });
  }

  /** Achemine un paquet de l'appareil « src » vers l'adresse « dst ». Renvoie { ok, chemin, etapes, panne, arrivee }. */
  function acheminer(src, dst) {
    const etapes = [], chemin = [src.id];
    const note = t => etapes.push(t);
    const perdu = panne => ({ ok: false, chemin, etapes, panne });
    if (versNombre(dst) === null) return perdu(T('« {dst} » n\'est pas une adresse IP', { dst }));
    let ici = src, ttl = 16;
    if (TYPES[src.type].hote) {
      const l = liensDe(src)[0];
      if (!l) return perdu(T('{nom} n\'est relié à rien (aucun câble ni WiFi)', { nom: src.nom }));
      if (!src.ip || versNombre(src.ip) === null || versNombre(src.masque) === null) return perdu(T('{nom} n\'a pas d\'adresse IP ou de masque valides', { nom: src.nom }));
      if (dst === src.ip) { note(T('{nom} se répond à lui-même', { nom: src.nom })); return { ok: true, chemin, etapes, arrivee: src }; }
      const seg = segment(src, l), res = reseauDe(src.ip, src.masque);
      let visee = dst;
      if (memeReseau(src.ip, dst, src.masque)) note(T('{nom} ({ip}) : {dst} est dans son réseau {res}, envoi direct', { nom: src.nom, ip: src.ip, dst, res }));
      else {
        if (!src.passerelle) return perdu(T('{nom} : {dst} est hors de son réseau {res} et aucune passerelle n\'est réglée', { nom: src.nom, dst, res }));
        if (!memeReseau(src.ip, src.passerelle, src.masque)) return perdu(T('{nom} : sa passerelle {gw} n\'est pas dans son propre réseau {res}', { nom: src.nom, gw: src.passerelle, res }));
        note(T('{nom} ({ip}) : {dst} est hors de son réseau, envoi à la passerelle {gw}', { nom: src.nom, ip: src.ip, dst, gw: src.passerelle }));
        visee = src.passerelle;
      }
      const trouves = trouverDans(seg, visee);
      if (!trouves.length) return perdu(T('aucun appareil n\'a l\'adresse {ip} sur le réseau local de {nom}', { ip: visee, nom: src.nom }));
      if (trouves.length > 1) note(T('attention : {n} appareils ont l\'adresse {ip} (conflit d\'adresses), le paquet n\'en atteint qu\'un', { n: trouves.length, ip: visee }));
      const e = trouves[0];
      chemin.push(...e.chemin.slice(1));
      if (visee === dst) { note(T('arrivée à {nom} ({ip})', { nom: e.appareil.nom, ip: dst })); return { ok: true, chemin, etapes, arrivee: e.appareil }; }
      if (e.appareil.type !== 'routeur') return perdu(T('la passerelle {ip} est {nom}, qui n\'est pas un routeur', { ip: visee, nom: e.appareil.nom }));
      ici = e.appareil;
    }
    while (ttl-- > 0) {
      const r = ici;
      if (liensDe(r).some(l => interfaceDe(r, l).ip === dst)) { note(T('arrivée au routeur {nom} ({ip})', { nom: r.nom, ip: dst })); return { ok: true, chemin, etapes, arrivee: r }; }
      let sortie = null, visee = dst;
      for (const l of liensDe(r)) { const i = interfaceDe(r, l); if (i.ip && memeReseau(i.ip, dst, i.masque)) { sortie = l; break; } }
      if (sortie) note(T('{nom} : {dst} est dans le réseau {res}, relié directement', { nom: r.nom, dst, res: reseauDe(dst, interfaceDe(r, sortie).masque) }));
      else {
        // Table de routage : la route la plus précise l'emporte.
        const routes = (r.routes || []).filter(x => versNombre(x.reseau) !== null && versNombre(x.masque) !== null && memeReseau(x.reseau, dst, x.masque))
          .sort((x, y) => longueurMasque(y.masque) - longueurMasque(x.masque));
        if (!routes.length) return perdu(T('{nom} : aucune route vers {dst} (ni réseau relié, ni ligne de la table de routage)', { nom: r.nom, dst }));
        const rt = routes[0];
        visee = rt.via;
        for (const l of liensDe(r)) { const i = interfaceDe(r, l); if (i.ip && memeReseau(i.ip, visee, i.masque)) { sortie = l; break; } }
        if (!sortie) return perdu(T('{nom} : la route vers {res} passe par {via}, qu\'aucune de ses interfaces ne peut joindre', { nom: r.nom, res: rt.reseau, via: visee }));
        note(T('{nom} : table de routage, {res}/{n} → routeur suivant {via}', { nom: r.nom, res: rt.reseau, n: longueurMasque(rt.masque), via: visee }));
      }
      const trouves = trouverDans(segment(r, sortie), visee);
      if (!trouves.length) return perdu(T('{nom} : aucun appareil n\'a l\'adresse {ip} sur le réseau {res}', { nom: r.nom, ip: visee, res: reseauDe(interfaceDe(r, sortie).ip, interfaceDe(r, sortie).masque) }));
      if (trouves.length > 1) note(T('attention : {n} appareils ont l\'adresse {ip} (conflit d\'adresses)', { n: trouves.length, ip: visee }));
      const e = trouves[0];
      chemin.push(...e.chemin.slice(1));
      if (visee === dst) { note(T('arrivée à {nom} ({ip})', { nom: e.appareil.nom, ip: dst })); return { ok: true, chemin, etapes, arrivee: e.appareil }; }
      if (e.appareil.type !== 'routeur') return perdu(T('{ip} est {nom}, qui n\'est pas un routeur', { ip: visee, nom: e.appareil.nom }));
      ici = e.appareil;
    }
    return perdu(T('paquet abandonné après 16 routeurs (boucle de routage ?)'));
  }
  const adresseRetour = a => TYPES[a.type].hote ? a.ip : (adressesDe(a)[0] || {}).ip;
  /** Aller et retour entre deux appareils : { ok, chemin, etapes, panne }. */
  function allerRetourDetail(src, cible) {
    const aller = acheminer(src, cible.ip);
    if (!aller.ok) return aller;
    if (aller.arrivee !== cible) return Object.assign(aller, { ok: false, panne: T('le paquet arrive à {nom}, pas à {cible}', { nom: aller.arrivee.nom, cible: cible.nom }) });
    const retour = acheminer(cible, adresseRetour(src));
    return { ok: retour.ok, chemin: aller.chemin.concat(retour.chemin.slice(1)),
      etapes: aller.etapes.map(t => T('aller') + ' · ' + t).concat(retour.etapes.map(t => T('retour') + ' · ' + t)),
      panne: retour.ok ? '' : T('réponse perdue : {p}', { p: retour.panne }) };
  }

  // ================================================================ courtier MQTT, ThingSpeak (état passager, jamais enregistré)
  // Derniers messages par serveur MQTT et par sujet, dernières valeurs par serveur ThingSpeak : mis à jour dans chaque
  // éditeur par le canal du plan (messages « mqtt » et « ts »), pour que le panneau du serveur soit à jour partout.
  const derniersMqtt = {};   // id du serveur -> { sujet: message }
  const valeursTs = {};      // id du serveur -> { champs: [..], heure }

  // ================================================================ interface
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let mode = 'conception', choix = null, outil = null, departLien = null, glisse = null, animation = null;

  const vue = document.createElement('section');
  vue.id = 'reseau-vue'; vue.hidden = true;
  vue.setAttribute('role', 'dialog'); vue.setAttribute('aria-label', 'Simulation de réseau');
  vue.innerHTML = `
    <header class="rv-entete">
      <h2>Réseau</h2>
      <div class="rv-modes" role="group" aria-label="Mode">
        <button type="button" data-mode="conception" aria-pressed="true">Conception</button>
        <button type="button" data-mode="simulation" aria-pressed="false">Simulation</button>
      </div>
      <span class="rv-espace"></span>
      <button type="button" id="rv-aide" title="Aide de la simulation de réseau : construire, régler, suivre les paquets, pannes">Aide</button>
      <button type="button" id="rv-exemple" title="Remplace le plan par un réseau d'exemple : deux micro:bit, un routeur, des serveurs MQTT et ThingSpeak">Exemple</button>
      <button type="button" id="rv-vider" title="Efface tous les appareils du plan">Tout effacer</button>
      <button type="button" id="rv-reduire" class="rv-icone" title="Réduire : la fenêtre devient une pastille en bas à droite, les paquets continuent d'être suivis" aria-label="Réduire la fenêtre Réseau"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 18h14"/></svg></button>
      <button type="button" id="rv-plein" class="rv-icone" aria-pressed="false" title="Plein écran (ou fenêtre flottante)" aria-label="Plein écran"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg></button>
      <button type="button" id="rv-fermer" class="rv-fermer" title="Fermer la vue Réseau (Échap)">Fermer</button>
    </header>
    <div class="rv-corps">
      <aside class="rv-palette" aria-label="Appareils">
        <p class="rv-titre">Appareils</p>
        ${Object.entries(TYPES).map(([t, d]) => `<button type="button" data-ajout="${t}" title="Ajouter : ${d.nom}"><i style="background:${d.couleur}"></i>${t === 'microbit' ? 'micro:bit + IoT:bit' : d.nom}</button>`).join('')}
        <p class="rv-titre">Liaison</p>
        <button type="button" id="rv-relier" aria-pressed="false" title="Cliquer sur un appareil puis sur un autre pour les relier (câble ; WiFi pour une micro:bit)"><i class="rv-i-cable"></i>Relier</button>
        <p class="rv-aide" id="rv-aide-palette">Cliquez sur un appareil pour l'ajouter au plan, puis faites-le glisser.</p>
      </aside>
      <div class="rv-plan-cadre"><svg id="rv-plan" role="img" aria-label="Plan du réseau"></svg></div>
      <aside class="rv-reglages" id="rv-reglages" aria-live="polite"></aside>
    </div>
    <div class="rv-journal-cadre">
      <div class="rv-journal-entete"><p class="rv-titre">Journal des paquets</p><button type="button" id="rv-journal-effacer">Effacer le journal</button></div>
      <ol id="rv-journal" aria-live="polite"></ol>
    </div>`;
  document.body.appendChild(vue);
  if (window.traduirePage) window.traduirePage(vue);
  const plan = $('rv-plan');

  // ---------------------------------------------------------------- dessin
  const L = 96, H = 58;   // taille d'un appareil sur le plan
  // Style « materiel realiste » (maquette A choisie par l'utilisateur, dec. 2026) : chaque appareil est dessine comme le
  // vrai materiel, centre sur (0, 0) dans un cadre de L x H ; la couleur du type reste en touche (bandeau, voyant,
  // pastille) pour reconnaitre les appareils d'un coup d'oeil.
  const leds = (xs, y, couleurs) => xs.map((x, k) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${couleurs[k % couleurs.length]}"/>`).join('');
  function tour(couleur, badge) {
    // Serveur en tour : facade, baies de disques, voyants, pastille du service
    return `<rect x="-17" y="-26" width="34" height="52" rx="3" fill="#2f3540" stroke="#8892a0" stroke-width="1"/>` +
      `<rect x="-17" y="-26" width="34" height="5" rx="2" fill="${couleur}"/>` +
      [-16, -9].map(y => `<rect x="-12" y="${y}" width="24" height="5" rx="1" fill="#1c2027" stroke="#566070" stroke-width=".6"/>`).join('') +
      `<circle cx="8" cy="-13.5" r="1.4" fill="#4cdb6b"/><circle cx="8" cy="-6.5" r="1.4" fill="#3a8ee6"/>` +
      `<circle cx="0" cy="11" r="9" fill="${couleur}" stroke="#fff" stroke-width="1.2"/><g transform="translate(0 11)">${badge}</g>` +
      `<rect x="-19" y="24" width="38" height="3" rx="1" fill="#1c2027"/>`;
  }
  function icone(t) {
    switch (t) {
      // micro:bit sur sa carte IoT:bit : carte noire et connecteur dore, micro:bit avec sa matrice et ses boutons, ondes WiFi
      case 'microbit': return '<rect x="-32" y="-14" width="64" height="34" rx="3" fill="#1f2328" stroke="#0E7C86" stroke-width="1.5"/>' +
        '<rect x="-30" y="12" width="60" height="6" fill="#c9a227"/>' + [-24, -14, -4, 6, 16, 24].map(x => `<rect x="${x}" y="12" width="1.2" height="6" fill="#8a6d10"/>`).join('') +
        '<rect x="-21" y="-24" width="42" height="34" rx="3" fill="#2a2a2e" stroke="#9aa3ad" stroke-width=".8"/>' +
        [-8, -4, 0, 4, 8].map(x => [-15, -11, -7, -3, 1].map(y => `<rect x="${x - 1}" y="${y - 1}" width="2" height="2" rx=".4" fill="${(x + y) % 8 === 0 ? '#ff4d4d' : '#5a1a1a'}"/>`).join('')).join('') +
        '<circle cx="-15" cy="-7" r="3" fill="#15161a" stroke="#9aa3ad" stroke-width=".7"/><circle cx="15" cy="-7" r="3" fill="#15161a" stroke="#9aa3ad" stroke-width=".7"/>' +
        '<path d="M26 -22 q5 -5 10 0 M23 -27 q8 -8 16 0" stroke="#5DCAA5" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
      // Ordinateur : ecran a bord fin, pied, clavier
      case 'pc': return '<rect x="-27" y="-26" width="54" height="36" rx="3" fill="#2b2f36" stroke="#8892a0" stroke-width="1"/>' +
        '<rect x="-23" y="-22" width="46" height="28" rx="1" fill="#3e6a96"/><path d="M-23 -6 L-5 -22 H5 L-23 4 Z" fill="#fff" opacity=".12"/>' +
        '<rect x="-19" y="-18" width="20" height="2" fill="#cfe3f5" opacity=".7"/><rect x="-19" y="-13" width="28" height="2" fill="#cfe3f5" opacity=".5"/>' +
        '<path d="M-5 10 h10 l3 7 h-16 Z" fill="#8892a0"/><rect x="-26" y="19" width="52" height="6" rx="2" fill="#3a3f47" stroke="#8892a0" stroke-width=".6"/>' +
        '<circle cx="0" cy="8" r="1" fill="#4d5966"/>';
      // Commutateur en baie 1U : oreilles vissees, 8 prises RJ45 avec leurs voyants, bandeau de la marque
      case 'switch': return '<rect x="-44" y="-12" width="88" height="24" rx="2" fill="#3d4450" stroke="#8892a0" stroke-width="1"/>' +
        '<rect x="-44" y="-12" width="5" height="24" fill="#0f6e56"/><circle cx="-41.5" cy="-6" r="1.2" fill="#1c2027"/><circle cx="-41.5" cy="6" r="1.2" fill="#1c2027"/>' +
        '<rect x="39" y="-12" width="5" height="24" fill="#2b3038"/><circle cx="41.5" cy="-6" r="1.2" fill="#1c2027"/><circle cx="41.5" cy="6" r="1.2" fill="#1c2027"/>' +
        [-32, -23, -14, -5, 4, 13, 22, 31].map((x, k) => `<rect x="${x - 3.5}" y="-3" width="7" height="8" rx=".6" fill="#111"/><rect x="${x - 1.5}" y="3" width="3" height="2" fill="#3d4450"/>` +
          `<circle cx="${x}" cy="-7" r="1.3" fill="${k < 3 ? '#4cdb6b' : k === 3 ? '#f2c94c' : '#28452f'}"/>`).join('');
      // Routeur : boitier, deux antennes, voyants en facade, bandeau orange
      case 'routeur': return '<line x1="-20" y1="-4" x2="-26" y2="-26" stroke="#aab2bd" stroke-width="2.4" stroke-linecap="round"/>' +
        '<line x1="20" y1="-4" x2="26" y2="-26" stroke="#aab2bd" stroke-width="2.4" stroke-linecap="round"/>' +
        '<rect x="-34" y="-6" width="68" height="22" rx="5" fill="#2f3540" stroke="#8892a0" stroke-width="1"/>' +
        '<rect x="-34" y="11" width="68" height="5" rx="2" fill="#b5481f"/>' + leds([-22, -15, -8, -1], 3, ['#4cdb6b', '#4cdb6b', '#f2c94c', '#4cdb6b']) +
        '<path d="M14 3 h12 l-3 -3 M26 7 h-12 l3 3" stroke="#e8ecf0" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
      case 'serveur': return tour('#185fa5', '<circle r="5.5" fill="none" stroke="#fff" stroke-width="1.2"/><path d="M-5.5 0 H5.5 M0 -5.5 Q-3.5 0 0 5.5 M0 -5.5 Q3.5 0 0 5.5" stroke="#fff" stroke-width="1" fill="none"/>');
      // Courtier MQTT : un centre qui redistribue vers trois branches
      case 'mqtt': return tour('#8a5300', '<path d="M0 0 L-4.5 -3.5 M0 0 L4.5 -3.5 M0 0 L0 5" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>' +
        '<circle r="1.8" fill="#fff"/><circle cx="-4.5" cy="-3.5" r="1.5" fill="#fff"/><circle cx="4.5" cy="-3.5" r="1.5" fill="#fff"/><circle cy="5" r="1.5" fill="#fff"/>');
      // ThingSpeak : courbe de mesures
      case 'thingspeak': return tour('#6b3f8f', '<path d="M-5.5 3 L-2 -1 L1 1.5 L5.5 -4" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>');
    }
    return '';
  }
  // Couleur des cables : une par sous-reseau (domaine traverse par les commutateurs), legende sur le plan. Lien dont le
  // sous-reseau est inconnu (aucune adresse) : gris.
  const COULEURS_RESEAUX = ['#3a8ee6', '#e5b12d', '#5DCAA5', '#e0679a', '#a78bfa', '#f08a4b'];
  function reseauDuLien(l) {
    const a = app(l.a), b = app(l.b); if (!a || !b) return '';
    for (const e of segment(a, l).concat(segment(b, l))) {
      const x = e.appareil;
      const i = TYPES[x.type].hote ? { ip: x.ip, masque: x.masque } : x.type === 'routeur' ? interfaceDe(x, e.lien) : null;
      if (i && versNombre(i.ip) !== null && versNombre(i.masque) !== null) return reseauDe(i.ip, i.masque) + '/' + longueurMasque(i.masque);
    }
    return '';
  }
  function etiquetteIp(a) {
    const live = configLive(a);
    if (live && !live.connecte) return T('programme : WiFi non connecté');
    if (TYPES[a.type].hote) return a.ip ? `${a.ip}/${longueurMasque(a.masque)}` : T('sans adresse');
    if (a.type === 'routeur') { const n = adressesDe(a).length; return n ? T(n > 1 ? '{n} interfaces' : '{n} interface', { n }) : T('à régler'); }
    return '';
  }
  function dessiner() {
    // Sous-reseaux des cables (couleur et legende), calcules d'abord : la legende se place sous les appareils
    const reseaux = [], reseauLien = {};
    for (const l of etat.liens) { const r = reseauDuLien(l); reseauLien[l.id] = r; if (r && !reseaux.includes(r)) reseaux.push(r); }
    const bas = Math.max(0, ...etat.appareils.map(a => a.y + H + 52));
    const largeur = Math.max(900, ...etat.appareils.map(a => a.x + L + 20)),
      hauteur = Math.max(420, bas + (reseaux.length ? 26 + 18 * reseaux.length : 0));
    plan.setAttribute('viewBox', `0 0 ${largeur} ${hauteur}`);
    plan.style.width = largeur + 'px'; plan.style.height = hauteur + 'px';
    let s = '';
    const couleurReseau = r => (r ? COULEURS_RESEAUX[reseaux.indexOf(r) % COULEURS_RESEAUX.length] : '');
    for (const l of etat.liens) {
      const a = app(l.a), b = app(l.b); if (!a || !b) continue;
      const wifi = a.type === 'microbit' || b.type === 'microbit';
      const x1 = a.x + L / 2, y1 = a.y + H / 2, x2 = b.x + L / 2, y2 = b.y + H / 2;
      const couleur = couleurReseau(reseauLien[l.id]);
      // Cable : gaine sombre sous un trait de couleur (WiFi : pointilles sans gaine)
      s += `<g class="rv-lien${choix === l.id ? ' choisi' : ''}" data-lien="${l.id}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="rv-lien-zone"/>` +
           (wifi ? '' : `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="rv-lien-gaine"/>`) +
           `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="rv-lien-trait${wifi ? ' wifi' : ''}"${couleur ? ` style="stroke: ${couleur}"` : ''}/>`;
      for (const [r, o] of [[a, b], [b, a]]) if (r.type === 'routeur') {
        const i = interfaceDe(r, l); if (!i.ip) continue;
        const dx = o.x - r.x, dy = o.y - r.y, lg = Math.hypot(dx, dy) || 1, d = Math.min(Math.max(75, lg * 0.3), lg / 2);
        const xi = r.x + L / 2 + dx / lg * d + (Math.abs(dy) > Math.abs(dx) ? 8 : 0), yi = r.y + H / 2 + dy / lg * d - (Math.abs(dy) > Math.abs(dx) ? 0 : 8);
        s += `<text x="${xi}" y="${yi}" class="rv-ip-interface" text-anchor="${Math.abs(dy) > Math.abs(dx) ? 'start' : 'middle'}">${esc(i.ip)}</text>`;
      }
      s += '</g>';
    }
    for (const a of etat.appareils) {
      const d = TYPES[a.type];
      if (!d) continue;
      s += `<g class="rv-appareil${choix === a.id ? ' choisi' : ''}${departLien === a.id ? ' depart' : ''}" data-app="${a.id}" transform="translate(${a.x} ${a.y})" tabindex="0" role="button" aria-label="${esc(nomType(a.type) + ' ' + a.nom + ', ' + etiquetteIp(a))}">` +
           `<rect x="-4" y="-4" width="${L + 8}" height="${H + 8}" rx="10" fill="transparent" class="rv-boite"/>` +
           `<g transform="translate(${L / 2} ${H / 2})">${icone(a.type)}</g>` +
           `<text x="${L / 2}" y="${H + 16}" class="rv-nom" text-anchor="middle">` +
           `<title>${esc(a.nom)}</title>${esc(a.nom.length > 18 ? a.nom.slice(0, 17) + '…' : a.nom)}</text>` +
           `<text x="${L / 2}" y="${H + 31}" class="rv-ip" text-anchor="middle">${esc(etiquetteIp(a))}</text>` +
           (a.type === 'microbit' && a.carte ? `<text x="${L / 2}" y="${H + 45}" class="rv-carte${configLive(a) ? ' en-marche' : ''}" text-anchor="middle">` +
             `${configLive(a) ? '▶ ' : ''}${esc(T(a.carte))}${a.carte === MON_ETIQUETTE ? ' ' + esc(T('(cet éditeur)')) : ''}</text>` : '') + '</g>';
    }
    // Legende des sous-reseaux (couleur des cables), sous les appareils ; le texte donne aussi l'information.
    if (reseaux.length) {
      s += `<g class="rv-legende" transform="translate(16 ${Math.max(bas, hauteur - 26 - 18 * reseaux.length) + 12})">` +
        `<text x="0" y="0" class="rv-legende-titre">${esc(T('Câbles par réseau'))}</text>` +
        reseaux.map((r, k) => `<line x1="0" y1="${14 + 18 * k}" x2="22" y2="${14 + 18 * k}" stroke="${COULEURS_RESEAUX[k % COULEURS_RESEAUX.length]}" stroke-width="4" stroke-linecap="round"/>` +
          `<text x="30" y="${18 + 18 * k}" class="rv-legende-texte">${esc(r)}</text>`).join('') + '</g>';
    }
    const paquets = plan.querySelector('#rv-paquets');
    s += '<g id="rv-paquets"></g>';
    plan.innerHTML = s;
    if (paquets) plan.replaceChild(paquets, plan.querySelector('#rv-paquets'));
  }

  // ---------------------------------------------------------------- réglages
  const champ = (id, libelle, valeur, aide) => `<label class="rv-champ" for="${id}">${esc(T(libelle))}<input id="${id}" type="text" value="${esc(valeur || '')}" spellcheck="false" autocomplete="off">${aide ? `<small>${esc(T(aide))}</small>` : ''}</label>`;
  const valide = v => !v || versNombre(v) !== null;
  const titre = t => `<p class="rv-titre">${esc(t)}</p>`;
  const aide = t => `<p class="rv-aide">${esc(t)}</p>`;

  // Panneau « Sujets » d'un serveur MQTT (maquette B) : sujets connus (abonnements des programmes en marche, messages
  // déjà publiés), abonnés et dernier message ; formulaire pour publier depuis le serveur lui-même.
  function sujetsDe(serveur) {
    const sujets = {};
    const ajouter = s => (sujets[s] = sujets[s] || { abonnes: [], dernier: null });
    for (const m of etat.appareils) {
      const k = configLive(m);
      if (!k || !k.connecte || k.courtier !== serveur.id) continue;
      for (const s of k.abos || []) ajouter(s).abonnes.push(m.nom);
    }
    for (const [s, msg] of Object.entries(derniersMqtt[serveur.id] || {})) ajouter(s).dernier = msg;
    return sujets;
  }
  function panneauSujets(a) {
    const sujets = sujetsDe(a), noms = Object.keys(sujets).sort();
    let h = `<p class="rv-sous">${esc(T('Sujets'))}</p>`;
    h += noms.length ? '<ul class="rv-sujets">' + noms.map(s => `<li><span class="rv-sujet">${esc(s)}</span>` +
      `<span>${esc(T('abonnés :'))} ${sujets[s].abonnes.length ? esc(sujets[s].abonnes.join(', ')) : esc(T('aucun'))}</span>` +
      `<span>${esc(T('dernier message :'))} ${sujets[s].dernier === null ? '—' : '« ' + esc(sujets[s].dernier) + ' »'}</span></li>`).join('') + '</ul>'
      : aide(T('Aucun sujet pour l\'instant : lancez un programme qui se connecte à ce serveur et s\'abonne à un sujet, ou publiez ci-dessous.'));
    h += `<p class="rv-sous">${esc(T('Publier depuis le serveur'))}</p>` + champ('rv-pub-sujet', 'Sujet', a._dernierSujet || noms[0] || '') +
      champ('rv-pub-msg', 'Message', a._dernierMsg || '') + `<button type="button" class="rv-primaire" id="rv-publier">${esc(T('Publier'))}</button>`;
    return h;
  }
  function panneauThingSpeak(a) {
    const v = valeursTs[a.id];
    return `<p class="rv-sous">${esc(T('Dernières valeurs reçues'))}</p>` + (v
      ? '<ul class="rv-sujets">' + v.champs.map((x, i) => x === null || x === undefined ? '' : `<li><span class="rv-sujet">${esc(T('champ {n}', { n: i + 1 }))}</span><span>${esc(x)}</span></li>`).join('') +
        `</ul><p class="rv-aide">${esc(T('reçues de {nom} à {heure}', { nom: v.de, heure: v.heure }))}</p>`
      : aide(T('Rien reçu pour l\'instant : le bloc « envoyer à ThingSpeak » d\'un programme en marche dépose ses valeurs ici.')));
  }
  function lierPublication(a) {
    const b = $('rv-publier'); if (!b) return;
    b.onclick = () => {
      a._dernierSujet = $('rv-pub-sujet').value.trim(); a._dernierMsg = $('rv-pub-msg').value;
      if (!a._dernierSujet) { journal(T('publication impossible : le sujet est vide'), 'perdu'); $('rv-pub-sujet').focus(); return; }
      publierDepuisServeur(a, a._dernierSujet, a._dernierMsg);
    };
    $('rv-pub-msg').onkeydown = e => { if (e.key === 'Enter') b.click(); };
  }

  function reglages() {
    const zone = $('rv-reglages');
    const sel = choix && (app(choix) || lien(choix));
    if (!sel) {
      zone.innerHTML = mode === 'conception'
        ? titre(T('Réglages')) + aide(T('Cliquez sur un appareil ou un lien du plan pour le régler.'))
        : titre(T('Simulation')) + aide(T('Cliquez sur un appareil pour lui faire envoyer un ping ou une requête web. Sur un serveur MQTT : ses sujets et la publication d\'un message.'));
      return;
    }
    if (sel.a) {   // lien
      const a = app(sel.a), b = app(sel.b);
      zone.innerHTML = titre(T('Liaison')) + `<p>${esc(a.nom)} ↔ ${esc(b.nom)}</p>` +
        aide(a.type === 'microbit' || b.type === 'microbit' ? T('Sans fil (WiFi) : la carte IoT:bit de la micro:bit n\'a pas de prise réseau.') : T('Filaire (câble réseau).')) +
        (mode === 'conception' ? `<button type="button" class="rv-danger" id="rv-suppr">${esc(T('Supprimer la liaison'))}</button>` : '');
      if ($('rv-suppr')) $('rv-suppr').onclick = supprimerChoix;
      return;
    }
    const a = sel, d = TYPES[a.type];
    if (mode === 'simulation') {
      let h = titre(a.nom) + aide(etiquetteIp(a));
      if (a.type === 'mqtt') h += panneauSujets(a);
      else if (a.type === 'thingspeak') h += panneauThingSpeak(a);
      h += `<p class="rv-sous">${esc(T('Tester la liaison'))}</p>` +
        `<label class="rv-champ" for="rv-cmd">${esc(T('Envoyer'))}<select id="rv-cmd"><option value="ping">${esc(T('un ping (question-réponse)'))}</option><option value="web">${esc(T('une requête web (page d\'un serveur)'))}</option></select></label>` +
        champ('rv-dest', 'Vers l\'adresse IP', a._dernierDest || '') +
        `<button type="button" class="rv-primaire" id="rv-envoyer">${esc(T('Envoyer'))}</button>`;
      zone.innerHTML = h;
      $('rv-envoyer').onclick = () => { a._dernierDest = $('rv-dest').value.trim(); envoyer(a, $('rv-cmd').value, a._dernierDest); };
      $('rv-dest').onkeydown = e => { if (e.key === 'Enter') $('rv-envoyer').click(); };
      lierPublication(a);
      return;
    }
    let h = titre(nomType(a.type)) + champ('rv-nom', 'Nom', a.nom);
    if (a.type === 'microbit') {
      const options = [...new Set(['Carte principale', 'Carte 1', 'Carte 2', MON_ETIQUETTE, ...Object.keys(cartes()), a.carte || ''])].filter(Boolean);
      h += `<label class="rv-champ" for="rv-carte">${esc(T('Programme exécuté'))}<select id="rv-carte"><option value="">${esc(T('aucun (appareil du plan seulement)'))}</option>` +
        options.map(o => `<option value="${esc(o)}"${o === a.carte ? ' selected' : ''}>${esc(T(o))}${o === MON_ETIQUETTE ? ' ' + esc(T('(cet éditeur)')) : ''}${cartes()[o] ? ' · ' + esc(T('en marche')) : ''}</option>`).join('') +
        `</select><small>${esc(T('Les blocs IoT:bit de ce programme (WiFi, MQTT, ThingSpeak) passent par le plan. « Carte 1 » et « Carte 2 » : multi-éditeur radio.'))}</small></label>`;
    }
    if (d.hote) {
      h += champ('rv-ip', 'Adresse IP', a.ip, 'ex. 192.168.1.10') + champ('rv-masque', 'Masque', a.masque, 'ex. 255.255.255.0') +
           champ('rv-passerelle', 'Passerelle', a.passerelle, 'adresse du routeur de son réseau');
      if (a.type === 'serveur') h += `<label class="rv-champ" for="rv-page">${esc(T('Page web servie'))}<textarea id="rv-page" rows="3">${esc(a.page || '')}</textarea></label>`;
      if (a.type === 'mqtt') h += aide(T('Les programmes s\'y connectent avec son adresse IP ou son nom (bloc « se connecter au serveur MQTT »).')) + panneauSujets(a);
      if (a.type === 'thingspeak') h += aide(T('Reçoit les valeurs du bloc « envoyer à ThingSpeak » (adresse réelle : api.thingspeak.com).')) + panneauThingSpeak(a);
      if (liensDe(a).length > 1) h += `<p class="rv-alerte">${esc(T('Un hôte n\'a qu\'une carte réseau : seule sa première liaison est utilisée.'))}</p>`;
    } else if (a.type === 'routeur') {
      const ls = liensDe(a);
      h += `<p class="rv-sous">${esc(T('Interfaces (une par liaison)'))}</p>` + (ls.length ? ls.map(l => {
        const i = interfaceDe(a, l), o = autreBout(l, a);
        return `<fieldset class="rv-interface"><legend>${esc(T('vers {nom}', { nom: o.nom }))}</legend>` +
          champ('rv-if-ip-' + l.id, 'Adresse IP', i.ip) + champ('rv-if-m-' + l.id, 'Masque', i.masque) + '</fieldset>';
      }).join('') : aide(T('Reliez d\'abord le routeur à d\'autres appareils.')));
      h += `<p class="rv-sous">${esc(T('Table de routage'))}</p><table class="rv-table"><thead><tr><th>${esc(T('Réseau'))}</th><th>${esc(T('Masque'))}</th><th>${esc(T('Routeur suivant'))}</th><th></th></tr></thead><tbody>` +
        (a.routes || []).map((r, k) => `<tr><td><input aria-label="${esc(T('Réseau de la route {n}', { n: k + 1 }))}" data-route="${k}" data-c="reseau" value="${esc(r.reseau)}"></td>` +
          `<td><input aria-label="${esc(T('Masque de la route {n}', { n: k + 1 }))}" data-route="${k}" data-c="masque" value="${esc(r.masque)}"></td>` +
          `<td><input aria-label="${esc(T('Routeur suivant de la route {n}', { n: k + 1 }))}" data-route="${k}" data-c="via" value="${esc(r.via)}"></td>` +
          `<td><button type="button" data-suppr-route="${k}" aria-label="${esc(T('Supprimer la route {n}', { n: k + 1 }))}" title="${esc(T('Supprimer cette route'))}">×</button></td></tr>`).join('') +
        `</tbody></table><button type="button" id="rv-ajout-route">${esc(T('Ajouter une route'))}</button>` +
        aide(T('Les réseaux reliés directement n\'ont pas besoin de route.'));
    } else h += aide(T('Le commutateur relie les appareils d\'un même réseau local ; il n\'a pas d\'adresse IP.'));
    h += `<button type="button" class="rv-danger" id="rv-suppr">${esc(T('Supprimer l\'appareil'))}</button>`;
    zone.innerHTML = h;
    const lier = (id, f) => { const e = $(id); if (e) e.oninput = () => { f(e.value.trim()); e.classList.toggle('invalide', id !== 'rv-nom' && id !== 'rv-page' && !valide(e.value.trim())); dessiner(); sauver(); }; };
    lier('rv-nom', v => { a.nom = v || d.nom; });
    lier('rv-ip', v => { a.ip = v; }); lier('rv-masque', v => { a.masque = v; }); lier('rv-passerelle', v => { a.passerelle = v; });
    lier('rv-page', v => { a.page = v; });
    if ($('rv-carte')) $('rv-carte').onchange = () => {
      // Une carte ne pilote qu'une micro:bit du plan.
      const v = $('rv-carte').value;
      for (const x of etat.appareils) if (x !== a && x.carte === v && v) x.carte = '';
      a.carte = v; dessiner(); sauver();
    };
    if (a.type === 'routeur') {
      for (const l of liensDe(a)) { lier('rv-if-ip-' + l.id, v => { interfaceDe(a, l).ip = v; }); lier('rv-if-m-' + l.id, v => { interfaceDe(a, l).masque = v; }); }
      zone.querySelectorAll('[data-route]').forEach(e => { e.oninput = () => { a.routes[+e.dataset.route][e.dataset.c] = e.value.trim(); e.classList.toggle('invalide', !valide(e.value.trim())); sauver(); }; });
      zone.querySelectorAll('[data-suppr-route]').forEach(e => { e.onclick = () => { a.routes.splice(+e.dataset.supprRoute, 1); reglages(); sauver(); }; });
      $('rv-ajout-route').onclick = () => { (a.routes = a.routes || []).push({ reseau: '', masque: '255.255.255.0', via: '' }); reglages(); sauver(); };
    }
    zone.querySelectorAll('input').forEach(e => { if (e.id && e.id !== 'rv-nom' && !e.id.startsWith('rv-pub') && !valide(e.value.trim())) e.classList.add('invalide'); });
    lierPublication(a);
    $('rv-suppr').onclick = supprimerChoix;
  }
  // Panneau d'un serveur ouvert : mis à jour quand un message ou une valeur arrive (sans voler la saisie en cours).
  function rafraichirPanneau(idServeur) {
    if (vue.hidden || choix !== idServeur) return;
    const actif = document.activeElement;
    if (actif && vue.contains(actif) && /INPUT|TEXTAREA|SELECT/.test(actif.tagName)) return;
    reglages();
  }

  // ---------------------------------------------------------------- actions de conception
  function ajouter(type) {
    const d = TYPES[type], n = etat.appareils.filter(a => a.type === type).length + 1;
    const cadre = vue.querySelector('.rv-plan-cadre');
    const a = { id: nouvelId('a'), type, nom: d.prefixe + n,
      x: Math.round(cadre.scrollLeft + 40 + (etat.appareils.length % 6) * 30), y: Math.round(cadre.scrollTop + 30 + (etat.appareils.length % 6) * 24) };
    if (d.hote) Object.assign(a, { ip: '', masque: '255.255.255.0', passerelle: '' });
    if (type === 'serveur') a.page = T('Bienvenue sur le serveur web !');
    if (type === 'routeur') Object.assign(a, { interfaces: {}, routes: [] });
    etat.appareils.push(a); choix = a.id;
    dessiner(); reglages(); sauver();
  }
  function relier(a, b) {
    if (a.id === b.id) return;
    if (etat.liens.some(l => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id))) { journal(T('{a} et {b} sont déjà reliés', { a: a.nom, b: b.nom }), 'info'); return; }
    if (a.type === 'microbit' && b.type === 'microbit') { journal(T('deux micro:bit ne se relient pas directement en WiFi : passez par un commutateur ou un routeur (point d\'accès WiFi)'), 'perdu'); return; }
    const l = { id: nouvelId('l'), a: a.id, b: b.id };
    etat.liens.push(l); choix = l.id;
    dessiner(); reglages(); sauver();
  }
  function supprimerChoix() {
    if (!choix) return;
    if (lien(choix)) etat.liens = etat.liens.filter(l => l.id !== choix);
    else {
      for (const r of etat.appareils) if (r.interfaces) for (const l of liensDe(app(choix) || {})) delete r.interfaces[l.id];
      etat.liens = etat.liens.filter(l => l.a !== choix && l.b !== choix);
      etat.appareils = etat.appareils.filter(a => a.id !== choix);
    }
    choix = null; dessiner(); reglages(); sauver();
  }

  // ---------------------------------------------------------------- simulation
  function journal(t, genre) {
    const li = document.createElement('li'); li.className = 'rv-j-' + (genre || 'info'); li.textContent = t;
    const ol = $('rv-journal'); ol.appendChild(li);
    while (ol.children.length > 400) ol.firstChild.remove();
    if (reduite && genre === 'titre') { paquetsReduite++; majPastille(); }
    if (!vue.hidden) li.scrollIntoView({ block: 'nearest' });
  }
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const reduit = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function animer(chemin, genre, perdu) {
    const g = $('rv-paquets'); if (!g || vue.hidden) return;
    const point = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    point.setAttribute('r', '9'); point.setAttribute('class', 'rv-paquet ' + genre);
    g.appendChild(point);
    const centre = id => { const a = app(id); return a ? [a.x + L / 2, a.y + H / 2] : [0, 0]; };
    let [x, y] = centre(chemin[0]);
    point.setAttribute('cx', x); point.setAttribute('cy', y);
    for (const id of chemin.slice(1)) {
      const [x2, y2] = centre(id), n = reduit() ? 1 : 14;
      for (let k = 1; k <= n; k++) { point.setAttribute('cx', x + (x2 - x) * k / n); point.setAttribute('cy', y + (y2 - y) * k / n); await pause(reduit() ? 120 : 28); }
      [x, y] = [x2, y2];
    }
    if (perdu) { point.setAttribute('class', 'rv-paquet perdu'); await pause(900); }
    else await pause(200);
    point.remove();
  }
  async function envoyer(src, cmd, dst) {
    if (animation) return;
    animation = true;
    const quoi = cmd === 'web' ? T('requête web') : T('ping');
    journal(T('{nom} : {quoi} vers {dst}', { nom: src.nom, quoi, dst: dst || T('(adresse vide)') }), 'titre');
    try {
      const aller = acheminer(src, dst);
      aller.etapes.forEach(t => journal(T('aller') + ' · ' + t));
      await animer(aller.chemin, 'aller', !aller.ok);
      if (!aller.ok) { journal(T('paquet perdu : {p}', { p: aller.panne }), 'perdu'); return; }
      const cible = aller.arrivee;
      if (cmd === 'web' && cible.type !== 'serveur') { journal(T('{nom} n\'est pas un serveur web : la requête reste sans réponse', { nom: cible.nom }), 'perdu'); return; }
      const retour = cible === src ? { ok: true, chemin: [src.id], etapes: [] } : acheminer(cible, adresseRetour(src));
      retour.etapes.forEach(t => journal(T('retour') + ' · ' + t));
      await animer(retour.chemin, 'retour', !retour.ok);
      if (!retour.ok) { journal(T('réponse perdue : {p}', { p: retour.panne }), 'perdu'); return; }
      journal(cmd === 'web' ? T('réponse du serveur {nom} : « {page} »', { nom: cible.nom, page: cible.page || '' })
                            : T('réponse de {dst} reçue par {nom} : la liaison fonctionne', { dst, nom: src.nom }), 'ok');
      noterFait(cmd === 'web' ? 'webs' : 'pings', { de: src.nom, vers: dst });
    } finally { animation = false; }
  }

  // ---------------------------------------------------------------- souris, clavier
  const pointPlan = e => { const r = plan.getBoundingClientRect(), vb = plan.viewBox.baseVal; return [(e.clientX - r.left) * vb.width / r.width, (e.clientY - r.top) * vb.height / r.height]; };
  plan.addEventListener('pointerdown', e => {
    const ga = e.target.closest('[data-app]'), gl = e.target.closest('[data-lien]');
    if (ga) {
      const a = app(ga.dataset.app);
      if (outil === 'relier' && mode === 'conception') {
        if (!departLien) { departLien = a.id; choix = a.id; journal(T('liaison : {nom} choisi, cliquez sur l\'appareil à relier', { nom: a.nom }), 'info'); }
        else { relier(app(departLien), a); departLien = null; }
        dessiner(); reglages(); return;
      }
      choix = a.id;
      if (mode === 'conception') { const [px, py] = pointPlan(e); glisse = { a, dx: px - a.x, dy: py - a.y, bouge: false }; plan.setPointerCapture(e.pointerId); }
      dessiner(); reglages(); return;
    }
    if (gl) { choix = gl.dataset.lien; dessiner(); reglages(); return; }
    choix = null; departLien = null; dessiner(); reglages();
  });
  plan.addEventListener('pointermove', e => {
    if (!glisse) return;
    const [px, py] = pointPlan(e);
    glisse.a.x = Math.max(0, Math.round(px - glisse.dx)); glisse.a.y = Math.max(0, Math.round(py - glisse.dy)); glisse.bouge = true;
    dessiner();
  });
  const fin = () => { if (glisse && glisse.bouge) sauver(); glisse = null; };
  plan.addEventListener('pointerup', fin); plan.addEventListener('pointercancel', fin);
  plan.addEventListener('keydown', e => {
    const ga = e.target.closest('[data-app]');
    if (ga && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (outil === 'relier' && mode === 'conception') {
        const a = app(ga.dataset.app);
        if (!departLien) { departLien = a.id; choix = a.id; } else { relier(app(departLien), a); departLien = null; }
      } else choix = ga.dataset.app;
      reglages(); dessiner();
      const f = plan.querySelector(`[data-app="${ga.dataset.app}"]`); if (f) f.focus();
    }
  });
  vue.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (departLien) { departLien = null; dessiner(); } else fermer(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'conception' && choix && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); supprimerChoix(); }
  });
  vue.querySelectorAll('[data-ajout]').forEach(b => { b.onclick = () => { if (mode === 'conception') ajouter(b.dataset.ajout); }; });
  $('rv-relier').onclick = () => {
    outil = outil === 'relier' ? null : 'relier'; departLien = null;
    $('rv-relier').setAttribute('aria-pressed', String(outil === 'relier'));
    $('rv-aide-palette').textContent = outil === 'relier' ? T('Cliquez sur un appareil, puis sur celui à relier. Échap annule.') : T('Cliquez sur un appareil pour l\'ajouter au plan, puis faites-le glisser.');
    dessiner();
  };
  vue.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => choisirMode(b.dataset.mode); });
  function choisirMode(m) {
    mode = m; outil = null; departLien = null;
    vue.classList.toggle('rv-simulation', m === 'simulation');
    vue.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    $('rv-relier').setAttribute('aria-pressed', 'false');
    vue.querySelectorAll('.rv-palette button').forEach(b => { b.disabled = m === 'simulation'; });
    dessiner(); reglages();
  }
  $('rv-journal-effacer').onclick = () => { $('rv-journal').innerHTML = ''; };
  $('rv-fermer').onclick = () => fermer();
  $('rv-aide').onclick = () => {
    const page = 'aide/' + (window.LANGUE === 'en' ? 'en/' : '') + 'vue-reseau.html';
    if (window.ouvrirPageAide) window.ouvrirPageAide(page, T('Aide : simulation de réseau')); else window.open(page, '_blank');
  };
  $('rv-vider').onclick = () => { if (!etat.appareils.length || confirm(T('Effacer tous les appareils du plan ?'))) { etat = { appareils: [], liens: [] }; choix = null; dessiner(); reglages(); sauver(); } };
  $('rv-exemple').onclick = () => { if (!etat.appareils.length || confirm(T('Remplacer le plan par le réseau d\'exemple ?'))) { etat = exemple(); choix = null; dessiner(); reglages(); sauver(); } };

  // ---------------------------------------------------------------- réseau d'exemple
  // Classe (192.168.1.0) : deux micro:bit en WiFi et le PC du professeur sur un commutateur ; un routeur vers le réseau
  // des serveurs (10.0.0.0) : serveur MQTT 10.0.0.5, serveur ThingSpeak 10.0.0.6.
  function exemple() {
    const e = { appareils: [], liens: [] };
    const A = (id, type, nom, x, y, plus) => { const a = Object.assign({ id, type, nom, x, y }, plus); e.appareils.push(a); return a; };
    const Hh = (ip, gw) => ({ ip, masque: '255.255.255.0', passerelle: gw });
    const multi = MON_ETIQUETTE !== 'Carte principale';
    A('m1', 'microbit', 'micro:bit 1', 30, 40, Object.assign(Hh('192.168.1.10', '192.168.1.1'), { carte: multi ? 'Carte 1' : 'Carte principale' }));
    A('m2', 'microbit', 'micro:bit 2', 30, 170, Object.assign(Hh('192.168.1.11', '192.168.1.1'), { carte: multi ? 'Carte 2' : '' }));
    A('pc', 'pc', 'PC prof', 30, 300, Hh('192.168.1.20', '192.168.1.1'));
    A('sw', 'switch', 'Switch 1', 200, 170, {});
    const r = A('r1', 'routeur', 'Routeur', 360, 170, { interfaces: {}, routes: [] });
    A('sw2', 'switch', 'Switch 2', 520, 170, {});
    A('mq', 'mqtt', 'MQTT', 680, 90, Hh('10.0.0.5', '10.0.0.1'));
    A('ts', 'thingspeak', 'ThingSpeak', 680, 250, Hh('10.0.0.6', '10.0.0.1'));
    const relie = (id, a, b) => e.liens.push({ id, a, b });
    relie('l1', 'm1', 'sw'); relie('l2', 'm2', 'sw'); relie('l3', 'pc', 'sw'); relie('l4', 'sw', 'r1'); relie('l5', 'r1', 'sw2');
    relie('l6', 'sw2', 'mq'); relie('l7', 'sw2', 'ts');
    r.interfaces = { l4: { ip: '192.168.1.1', masque: '255.255.255.0' }, l5: { ip: '10.0.0.1', masque: '255.255.255.0' } };
    return e;
  }

  // ---------------------------------------------------------------- ouverture, enregistrement
  // Fenêtre flottante (maquette A choisie par l'utilisateur, nov. 2026) : déplacée par sa barre de titre, redimensionnée
  // par son coin bas droit, position et taille retenues (« reseau_fenetre_v1 ») ; « Réduire » la remplace par une
  // pastille en bas à droite qui compte les paquets passés pendant ce temps ; « Plein écran » rend la vue d'origine.
  // Fenêtre trop étroite (multi-éditeur : une demi-largeur par carte) : plein écran d'office.
  const CLE_FENETRE = 'reseau_fenetre_v1';
  const MIN_L = 640, MIN_H = 420;
  let fen = null, reduite = false, paquetsReduite = 0;
  try { fen = JSON.parse(localStorage.getItem(CLE_FENETRE) || 'null'); } catch (e) { fen = null; }
  const pastille = document.createElement('button');
  pastille.type = 'button'; pastille.id = 'rv-pastille'; pastille.hidden = true;
  pastille.title = T('Rouvrir la fenêtre Réseau');
  document.body.appendChild(pastille);
  const etroit = () => window.innerWidth < 760 || window.innerHeight < 480;
  function retenirFenetre() { try { localStorage.setItem(CLE_FENETRE, JSON.stringify(fen)); } catch (e) { /* oublié */ } }
  // Garde la barre de titre à l'écran (au moins 120 px visibles, jamais au-dessus du bandeau).
  function placer() {
    const plein = (fen && fen.plein) || etroit();
    vue.classList.toggle('rv-plein', plein);
    $('rv-plein').setAttribute('aria-pressed', String(plein));
    $('rv-plein').hidden = etroit();
    if (plein) { vue.style.left = vue.style.top = vue.style.width = vue.style.height = ''; return; }
    const W = window.innerWidth, Hh = window.innerHeight, haut = (document.getElementById('toolbar') || { offsetHeight: 44 }).offsetHeight;
    if (!fen || !fen.l) fen = Object.assign(fen || {}, { l: Math.round(W * 0.72), h: Math.round((Hh - haut) * 0.78) });
    fen.l = Math.max(MIN_L, Math.min(fen.l, W)); fen.h = Math.max(MIN_H, Math.min(fen.h, Hh - haut));
    if (fen.x === undefined) { fen.x = Math.round((W - fen.l) / 2); fen.y = Math.round(haut + (Hh - haut - fen.h) / 2); }
    fen.x = Math.max(120 - fen.l, Math.min(fen.x, W - 120)); fen.y = Math.max(haut, Math.min(fen.y, Hh - 44));
    Object.assign(vue.style, { left: fen.x + 'px', top: fen.y + 'px', width: fen.l + 'px', height: fen.h + 'px' });
  }
  // Déplacement par la barre de titre (pas depuis ses boutons).
  const entete = vue.querySelector('.rv-entete');
  let deplace = null;
  entete.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button') || vue.classList.contains('rv-plein')) return;
    deplace = { dx: e.clientX - fen.x, dy: e.clientY - fen.y };
    entete.setPointerCapture(e.pointerId); e.preventDefault();
  });
  entete.addEventListener('pointermove', e => { if (!deplace) return; fen.x = e.clientX - deplace.dx; fen.y = e.clientY - deplace.dy; placer(); });
  const finDeplace = () => { if (deplace) { deplace = null; retenirFenetre(); } };
  entete.addEventListener('pointerup', finDeplace); entete.addEventListener('pointercancel', finDeplace);
  // Taille : poignée CSS « resize » du coin bas droit, relue ici.
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    if (vue.hidden || vue.classList.contains('rv-plein') || !fen) return;
    const l = Math.round(vue.offsetWidth), h = Math.round(vue.offsetHeight);
    if (l && h && (l !== fen.l || h !== fen.h)) { fen.l = l; fen.h = h; clearTimeout(placer.t); placer.t = setTimeout(retenirFenetre, 300); }
  }).observe(vue);
  window.addEventListener('resize', () => { if (!vue.hidden) placer(); });
  $('rv-plein').onclick = () => { fen = Object.assign(fen || {}, { plein: !(fen && fen.plein) }); retenirFenetre(); placer(); dessiner(); };
  $('rv-reduire').onclick = () => reduire();
  pastille.onclick = () => ouvrir();
  function majPastille() {
    pastille.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-2.5h14V17"/></svg>' +
      `<span>${esc(T('Réseau'))}</span><span class="rv-pastille-compte">· ${esc(T(paquetsReduite > 1 ? '{n} paquets' : '{n} paquet', { n: paquetsReduite }))}</span>`;
    pastille.setAttribute('aria-label', T('Rouvrir la fenêtre Réseau ({n} paquets depuis la réduction)', { n: paquetsReduite }));
  }

  let ouvreur = null;
  function ouvrir() {
    if (!reduite) ouvreur = document.activeElement;
    reduite = false; pastille.hidden = true;
    if (!etat.appareils.length) { etat = exemple(); sauver(); }
    vue.hidden = false; document.body.classList.add('reseau-ouvert');
    placer(); dessiner(); reglages();
    $('rv-fermer').focus();
  }
  function reduire() {
    reduite = true; paquetsReduite = 0; majPastille();
    vue.hidden = true; document.body.classList.remove('reseau-ouvert');
    pastille.hidden = false; pastille.focus();
  }
  function fermer() {
    reduite = false; pastille.hidden = true;
    vue.hidden = true; document.body.classList.remove('reseau-ouvert');
    if (ouvreur && ouvreur.focus && document.contains(ouvreur)) ouvreur.focus();
  }
  const CLE_PLAN = 'reseau_plan_v1';
  const copie = () => JSON.parse(JSON.stringify(etat, (k, v) => (k.startsWith('_') ? undefined : v)));
  let sauveEn = null;
  const sauver = () => {
    modifie = Date.now(); publier();
    document.dispatchEvent(new Event('eb-reseau-change'));   // exercices.js : nouvelle vérification
    clearTimeout(sauveEn);
    sauveEn = setTimeout(() => { try { localStorage.setItem(CLE_PLAN, JSON.stringify(copie())); } catch (e) { /* plan non retenu */ } }, 300);
  };
  function charger(d) {
    const ok = d && Array.isArray(d.appareils);
    etat = ok ? { appareils: d.appareils.filter(a => a && TYPES[a.type]), liens: Array.isArray(d.liens) ? d.liens : [] } : { appareils: [], liens: [] };
  }

  // ================================================================ plan partagé, programmes EasyBloc
  // Chaque éditeur a une étiquette (multi-éditeur : « Carte 1 », « Carte 2 » ; sinon « Carte principale »). Une micro:bit
  // du plan associée à une étiquette est pilotée par le programme de cette carte quand il tourne (annonces sur le canal
  // « microbit-reseau-v1 » : WiFi connecté, serveur MQTT, sujets suivis). L'éditeur qui détient le plan le publie (canal
  // « microbit-plan-v1 ») ; le plan modifié le plus récemment fait foi.
  const PARAM = new URLSearchParams(location.search).get('editeur');
  const MON_ETIQUETTE = PARAM === '1' || PARAM === '2' ? 'Carte ' + PARAM : 'Carte principale';
  const ID_EDITEUR = Math.random().toString(36).slice(2, 10);
  let modifie = 0;
  const plansRecus = {};
  const canal = nom => { try { return 'BroadcastChannel' in window ? new BroadcastChannel(nom) : null; } catch (e) { return null; } };
  const busPlan = canal('microbit-plan-v1'), busCartes = canal('microbit-reseau-v1');
  const pairs = {};   // étiquette -> { config, vu }
  const lieUneCarte = e => e.appareils.some(a => a.type === 'microbit' && a.carte);
  function publier() {
    if (!busPlan || !lieUneCarte(etat)) return;
    busPlan.postMessage({ type: 'plan', de: ID_EDITEUR, etat: copie(), t: modifie });
  }
  setInterval(publier, 2000);

  // État IoT:bit de CE programme quand il passe par le plan (remis à zéro à chaque lancement de la simulation).
  const iot = { connecte: false, courtier: null, abos: [], file: [], debut: 0 };
  const maConfig = () => ({ connecte: iot.connecte, courtier: iot.courtier, abos: iot.abos.slice() });
  // Programme en marche : window.simuEnCours (un.js) n'est levé qu'après les premiers blocs ; les 5 s qui suivent le
  // lancement (iot.debut, posé par reinitialiser) comptent donc aussi.
  const enMarche = () => !!window.simuEnCours || (iot.debut && Date.now() - iot.debut < 5000);
  // Programmes en marche (annonces de moins de 5 s, plus celui-ci).
  function cartes() {
    const t = Date.now(), res = {};
    for (const [et, p] of Object.entries(pairs)) if (t - p.vu < 5000) res[et] = p.config;
    if (enMarche()) res[MON_ETIQUETTE] = maConfig();
    return res;
  }
  function configLive(a) { return a.type === 'microbit' && a.carte ? cartes()[a.carte] || null : null; }
  function annoncer() { if (busCartes && enMarche()) busCartes.postMessage({ type: 'annonce', etiquette: MON_ETIQUETTE, config: maConfig() }); }
  setInterval(annoncer, 1500);

  if (busPlan) busPlan.onmessage = ev => {
    const d = ev.data || {};
    if (d.type === 'plan' && d.de !== ID_EDITEUR) plansRecus[d.de] = { etat: d.etat, t: d.t, vu: Date.now(), de: d.de };
    else if (d.type === 'anim' && d.proprio === ID_EDITEUR) animerPlan(d.chemin, d.ok, d.lignes);
    else if (d.type === 'mqtt') noterMqtt(d.serveur, d.sujet, d.message);
    else if (d.type === 'ts') noterTs(d.serveur, d.valeurs);
    else if (d.type === 'fait') noterFait(d.genre, d.valeur, true);
  };
  if (busCartes) busCartes.onmessage = ev => {
    const d = ev.data || {};
    if (d.type === 'annonce' && d.etiquette && d.etiquette !== MON_ETIQUETTE) pairs[d.etiquette] = { config: d.config || {}, vu: Date.now() };
    else if (d.type === 'livraison' && d.versCarte === MON_ETIQUETTE) recevoir(d.sujet, d.message);
  };
  function noterMqtt(serveur, sujet, message) {
    (derniersMqtt[serveur] = derniersMqtt[serveur] || {})[sujet] = message;
    rafraichirPanneau(serveur);
    noterFait('publies', { sujet }, true);
  }
  function noterTs(serveur, valeurs) { valeursTs[serveur] = valeurs; rafraichirPanneau(serveur); noterFait('ts', {}, true); }
  // Ce qui s'est vraiment passé depuis le dernier plan posé (exercices : ping envoyé, valeur reçue par ThingSpeak, sujet
  // publié, message remis). Partagé entre les éditeurs ; « eb-reseau-change » relance la vérification de l'exercice.
  let faits = { pings: [], webs: [], ts: [], publies: [], remis: [] };
  function noterFait(genre, valeur, local) {
    if (!faits[genre]) return;
    faits[genre].push(valeur);
    if (faits[genre].length > 100) faits[genre].shift();
    if (!local && busPlan) busPlan.postMessage({ type: 'fait', genre, valeur });
    document.dispatchEvent(new Event('eb-reseau-change'));
  }
  function recevoir(sujet, message) {
    if (!enMarche() || !iot.connecte || !iot.abos.includes(sujet)) return;
    if (iot.file.length < 50) iot.file.push({ sujet, message });
  }

  // Plan qui pilote l'étiquette : le plus récemment modifié parmi le mien et ceux reçus depuis moins de 6 s.
  function planPour(etiquette) {
    const candidats = Object.values(plansRecus).filter(p => Date.now() - p.vu < 6000);
    if (lieUneCarte(etat)) candidats.push({ etat, t: modifie, de: ID_EDITEUR });
    const bons = candidats.filter(p => p.etat.appareils.some(a => a.type === 'microbit' && a.carte === etiquette)).sort((x, y) => y.t - x.t);
    return bons.length ? { etat: bons[0].etat, proprio: bons[0].de } : null;
  }
  // Plan effectif : une micro:bit dont le programme tourne sans WiFi connecté n'a pas d'adresse.
  function effectif(e) {
    const c = JSON.parse(JSON.stringify(e)), live = cartes();
    for (const a of c.appareils) if (a.type === 'microbit' && a.carte && live[a.carte] && !live[a.carte].connecte) Object.assign(a, { ip: '', masque: '', passerelle: '' });
    return c;
  }
  function surEtat(e, f) { const avant = etat; etat = e; try { return f(); } finally { etat = avant; } }
  // Paquet d'un programme : animé sur le plan de l'éditeur propriétaire s'il est ouvert, et écrit dans son journal.
  function animerPlan(chemin, ok, lignes) {
    for (const [t, g] of lignes || []) journal(t, g);
    if (vue.hidden || animation || !chemin || !chemin.every(id => app(id))) return;
    animation = true;
    animer(chemin, 'aller', !ok).finally(() => { animation = false; });
  }
  function montrer(p, chemin, ok, lignes) {
    if (p.proprio === ID_EDITEUR) animerPlan(chemin, ok, lignes);
    else if (busPlan) busPlan.postMessage({ type: 'anim', proprio: p.proprio, chemin, ok, lignes });
  }
  setInterval(() => { if (!vue.hidden && !glisse && etat.appareils.some(a => a.carte)) { dessiner(); if (choix && app(choix) && /mqtt/.test(app(choix).type)) rafraichirPanneau(choix); } }, 1500);

  // Serveur désigné par un programme : adresse IP ou nom ; à défaut, le seul serveur de ce type dans le plan.
  function serveurDe(e, type, hote, lignes) {
    const h = String(hote || '').trim().toLowerCase();
    const tous = e.appareils.filter(a => a.type === type);
    const trouve = tous.find(a => a.ip === h || a.nom.toLowerCase() === h);
    if (trouve) return trouve;
    // Une adresse IP que personne n'a dans le plan : le serveur est injoignable (panne d'identifiant). Seul un NOM
    // inconnu (broker.hivemq.com, api.thingspeak.com…) désigne d'office l'unique serveur du plan.
    if (versNombre(h) !== null) return null;
    if (tous.length === 1) {
      if (h) lignes.push([T('« {h} » ne désigne aucun appareil du plan : {nom} ({ip}), seul serveur de ce type, est utilisé', { h: hote, nom: tous[0].nom, ip: tous[0].ip }), 'info']);
      return tous[0];
    }
    return null;
  }

  // ---- window.EB_iotPlan : appelé par les substituts Brython des blocs IoT:bit (index.html). Chaque fonction renvoie
  // { ok, texte } ; texte est montré dans « Périphériques » (un.js, simu_iot).
  window.EB_iotPlan = {
    actif: () => !!planPour(MON_ETIQUETTE),
    reinitialiser() { iot.connecte = false; iot.courtier = null; iot.abos = []; iot.file = []; iot.debut = Date.now(); },
    wifi(ssid) {
      const p = planPour(MON_ETIQUETTE); if (!p) return { ok: false, texte: '' };
      const m = p.etat.appareils.find(a => a.type === 'microbit' && a.carte === MON_ETIQUETTE);
      const lignes = [[T('{carte} · {nom} : connexion au WiFi « {ssid} »', { carte: T(MON_ETIQUETTE), nom: m.nom, ssid }), 'titre']];
      let ok = true, panne = '';
      if (!String(ssid).trim()) { ok = false; panne = T('nom du réseau WiFi vide'); }
      else if (!p.etat.liens.some(l => l.a === m.id || l.b === m.id)) { ok = false; panne = T('{nom} n\'est relié à aucun appareil du plan (point d\'accès WiFi)', { nom: m.nom }); }
      else if (versNombre(m.ip) === null || versNombre(m.masque) === null) { ok = false; panne = T('{nom} n\'a pas d\'adresse IP ou de masque valides dans le plan', { nom: m.nom }); }
      iot.connecte = ok; annoncer();
      lignes.push(ok ? [T('{nom} connectée : adresse {ip}, masque {masque}, passerelle {gw}', { nom: m.nom, ip: m.ip, masque: m.masque, gw: m.passerelle || T('(aucune)') }), 'ok']
                     : [T('connexion impossible : {p}', { p: panne }), 'perdu']);
      montrer(p, null, ok, lignes);
      return { ok, texte: ok ? `${ssid} (${m.ip})` : panne };
    },
    mqtt(hote, port) {
      const p = planPour(MON_ETIQUETTE); if (!p) return { ok: false, texte: '' };
      const e = effectif(p.etat), src = e.appareils.find(a => a.type === 'microbit' && a.carte === MON_ETIQUETTE);
      const lignes = [[T('{nom} : connexion au serveur MQTT « {h} »', { nom: src.nom, h: hote }), 'titre']];
      const fini = (ok, texte, chemin) => { iot.courtier = ok ? iot.courtier : null; annoncer(); montrer(p, chemin, ok, lignes); return { ok, texte }; };
      if (!iot.connecte) { lignes.push([T('connexion impossible : la micro:bit n\'est pas connectée au WiFi'), 'perdu']); return fini(false, T('WiFi non connecté'), null); }
      const s = serveurDe(e, 'mqtt', hote, lignes);
      if (!s) { lignes.push([T('aucun serveur MQTT du plan n\'a l\'adresse ou le nom « {h} »', { h: hote }), 'perdu']); return fini(false, T('serveur introuvable'), null); }
      const r = surEtat(e, () => allerRetourDetail(src, s));
      r.etapes.forEach(t => lignes.push([t, 'info']));
      if (!r.ok) { lignes.push([T('connexion perdue : {p}', { p: r.panne }), 'perdu']); return fini(false, r.panne, r.chemin); }
      iot.courtier = s.id;
      lignes.push([T('connectée à {nom} ({ip}), serveur MQTT', { nom: s.nom, ip: s.ip }), 'ok']);
      return fini(true, `${s.nom} (${s.ip}:${port})`, r.chemin);
    },
    abonner(sujet) {
      sujet = String(sujet);
      if (!iot.courtier) return { ok: false, texte: sujet };
      if (!iot.abos.includes(sujet)) iot.abos.push(sujet);
      annoncer();
      const p = planPour(MON_ETIQUETTE);
      if (p) montrer(p, null, true, [[T('{carte} s\'abonne au sujet « {s} »', { carte: T(MON_ETIQUETTE), s: sujet }), 'info']]);
      return { ok: true, texte: sujet };
    },
    publier(message, sujet) {
      const p = planPour(MON_ETIQUETTE); if (!p) return { ok: false, texte: '' };
      message = String(message); sujet = String(sujet);
      if (!iot.courtier) return { ok: false, texte: T('pas connectée au serveur MQTT') };
      const e = effectif(p.etat), src = e.appareils.find(a => a.type === 'microbit' && a.carte === MON_ETIQUETTE), s = e.appareils.find(a => a.id === iot.courtier);
      const lignes = [[T('{nom} → {serveur} : publier « {m} » sur « {s} »', { nom: src.nom, serveur: s ? s.nom : '?', m: message, s: sujet }), 'titre']];
      if (!s) { lignes.push([T('le serveur MQTT a disparu du plan'), 'perdu']); montrer(p, null, false, lignes); return { ok: false, texte: T('serveur introuvable') }; }
      const aller = surEtat(e, () => acheminer(src, s.ip));
      aller.etapes.forEach(t => lignes.push([t, 'info']));
      if (!aller.ok || aller.arrivee !== s) { lignes.push([T('message perdu : {p}', { p: aller.panne || '' }), 'perdu']); montrer(p, aller.chemin, false, lignes); return { ok: false, texte: aller.panne }; }
      const chemin = distribuer(e, s, sujet, message, lignes, aller.chemin);
      montrer(p, chemin, true, lignes);
      return { ok: true, texte: `${sujet} : ${message}` };
    },
    message() {
      const m = iot.file.shift();
      return m ? { ok: true, texte: m.message, sujet: m.sujet } : { ok: false, texte: '', sujet: '' };
    },
    thingspeak(cle, valeurs) {
      const p = planPour(MON_ETIQUETTE); if (!p) return { ok: false, texte: '' };
      const champs = Array.from(valeurs || []).map(v => (v === null || v === undefined || v === '' ? null : String(v)));   // case vide : champ non envoyé
      const e = effectif(p.etat), src = e.appareils.find(a => a.type === 'microbit' && a.carte === MON_ETIQUETTE);
      const lignes = [[T('{nom} → ThingSpeak : {v}', { nom: src.nom, v: champs.map((x, i) => x === null ? '' : T('champ {n}', { n: i + 1 }) + ' = ' + x).filter(Boolean).join(', ') }), 'titre']];
      const echec = (texte, chemin) => { lignes.push([texte, 'perdu']); montrer(p, chemin, false, lignes); return { ok: false, texte }; };
      if (!iot.connecte) return echec(T('envoi impossible : la micro:bit n\'est pas connectée au WiFi'), null);
      if (!String(cle).trim()) return echec(T('envoi refusé : clé d\'écriture (API key) vide'), null);
      const s = serveurDe(e, 'thingspeak', 'api.thingspeak.com', []);
      if (!s) return echec(T('aucun serveur ThingSpeak dans le plan (un seul est attendu)'), null);
      const r = surEtat(e, () => allerRetourDetail(src, s));
      r.etapes.forEach(t => lignes.push([t, 'info']));
      if (!r.ok) return echec(T('envoi perdu : {p}', { p: r.panne }), r.chemin);
      const v = { champs, de: src.nom, heure: new Date().toLocaleTimeString() };
      noterTs(s.id, v); if (busPlan) busPlan.postMessage({ type: 'ts', serveur: s.id, valeurs: v });
      lignes.push([T('valeurs enregistrées par {nom}', { nom: s.nom }), 'ok']);
      montrer(p, r.chemin, true, lignes);
      return { ok: true, texte: champs.map((x, i) => x === null ? '' : T('champ {n}', { n: i + 1 }) + ' = ' + x).filter(Boolean).join(' | ') };
    },
  };
  // Le courtier remet le message à chaque micro:bit abonnée dont le programme tourne et qui est connectée à lui ; chaque
  // remise suit le plan (le message peut se perdre au retour). Renvoie le chemin animé (aller, puis première remise).
  function distribuer(e, s, sujet, message, lignes, cheminAller) {
    noterMqtt(s.id, sujet, message);
    if (busPlan) busPlan.postMessage({ type: 'mqtt', serveur: s.id, sujet, message });
    const live = cartes();
    const abonnes = e.appareils.filter(a => a.type === 'microbit' && a.carte && live[a.carte] && live[a.carte].connecte &&
      live[a.carte].courtier === s.id && (live[a.carte].abos || []).includes(sujet));
    if (!abonnes.length) { lignes.push([T('{nom} : aucun abonné au sujet « {s} », le message est gardé comme dernier message', { nom: s.nom, s: sujet }), 'info']); return cheminAller; }
    lignes.push([T('{nom} : {n} abonné(s) au sujet « {s} »', { nom: s.nom, n: abonnes.length, s: sujet }), 'info']);
    let chemin = cheminAller;
    for (const m of abonnes) {
      const r = surEtat(e, () => acheminer(s, m.ip));
      r.etapes.forEach(t => lignes.push([t, 'info']));
      if (!r.ok || r.arrivee !== m) { lignes.push([T('remise à {nom} perdue : {p}', { nom: m.nom, p: r.panne || '' }), 'perdu']); continue; }
      if (m.carte === MON_ETIQUETTE) recevoir(sujet, message);
      else if (busCartes) busCartes.postMessage({ type: 'livraison', versCarte: m.carte, sujet, message });
      lignes.push([T('message remis à {nom} ({carte})', { nom: m.nom, carte: T(m.carte) }), 'ok']);
      noterFait('remis', { sujet, vers: m.nom, carte: m.carte });
      if (chemin === cheminAller) chemin = cheminAller.concat(r.chemin.slice(1));
    }
    return chemin;
  }
  // Publication depuis le panneau du serveur MQTT (vue ouverte) : distribution animée aux abonnés.
  async function publierDepuisServeur(s, sujet, message) {
    if (animation) return;
    const lignes = [[T('{nom} publie « {m} » sur « {s} »', { nom: s.nom, m: message, s: sujet }), 'titre']];
    const chemin = distribuer(effectif(etat), s, sujet, message, lignes, [s.id]);
    for (const [t, g] of lignes) journal(t, g);
    animation = true;
    try { if (chemin.length > 1) await animer(chemin, 'aller', false); } finally { animation = false; }
    rafraichirPanneau(s.id);
  }

  // ================================================================ exercices (réservé : mêmes règles que Galaxia)
  const appareilsDe = ref => String(ref).startsWith('type:') ? etat.appareils.filter(a => a.type === String(ref).slice(5)) : etat.appareils.filter(a => a.nom === ref);
  const ipsDe = ref => versNombre(ref) !== null ? [String(ref)] : appareilsDe(ref).map(adresseRetour).filter(Boolean);
  function allerRetour(src, dst, web) {
    const aller = acheminer(src, dst);
    if (!aller.ok || (web && aller.arrivee.type !== 'serveur')) return false;
    return aller.arrivee === src || acheminer(aller.arrivee, adresseRetour(src)).ok;
  }
  function verifier(r) {
    if (!r) return false;
    if (r.tous) return r.tous.every(verifier);
    if (r.ou) return r.ou.some(verifier);
    if (r.appareils_min) return Object.entries(r.appareils_min).every(([t, n]) => etat.appareils.filter(a => a.type === t).length >= n);
    if (r.ping || r.web) {
      const q = r.ping || r.web;
      return appareilsDe(q.de).some(src => ipsDe(q.vers).some(ip => ip !== adresseRetour(src) && allerRetour(src, ip, !!r.web)));
    }
    if (r.sans_conflit) {
      const ips = etat.appareils.flatMap(a => adressesDe(a).map(x => x.ip));
      return ips.length > 0 && new Set(ips).size === ips.length;
    }
    if (r.carte_associee) return etat.appareils.some(a => a.type === 'microbit' && a.carte);
    if (r.page_sauf !== undefined) return etat.appareils.some(a => a.type === 'serveur' && (a.page || '').trim() && (a.page || '').trim() !== r.page_sauf);
    // Ce qui s'est vraiment passé (faits) : ping ou requête web réussis, envoyés en mode Simulation ; valeur reçue par
    // ThingSpeak ; sujet publié au serveur MQTT ; message remis à une micro:bit abonnée.
    if (r.ping_envoye || r.web_envoye) {
      const q = r.ping_envoye || r.web_envoye, liste = r.ping_envoye ? faits.pings : faits.webs;
      const noms = q.de ? appareilsDe(q.de).map(a => a.nom) : null, ips = q.vers ? ipsDe(q.vers) : null;
      return liste.some(f => (!noms || noms.includes(f.de)) && (!ips || ips.includes(f.vers)));
    }
    if (r.ts_recu) return faits.ts.length > 0;
    if (r.mqtt_publie) return faits.publies.some(f => !r.mqtt_publie.sujet || f.sujet === r.mqtt_publie.sujet);
    if (r.mqtt_remis) return faits.remis.some(f => (!r.mqtt_remis.sujet || f.sujet === r.mqtt_remis.sujet) && (!r.mqtt_remis.carte || f.carte === r.mqtt_remis.carte));
    return false;
  }

  window.EB_reseauVue = {
    verifier, ouvrir, fermer,
    etat: () => (etat.appareils.length ? copie() : null),
    // Ligne ajoutée au programme exporté (un.js, commentaireMontage) ; relue à l'import.
    commentaire: () => (etat.appareils.length ? '# reseau : ' + JSON.stringify(copie()) + '\n' : ''),
    // Plan posé (import d'un fichier, exercice) : les faits passés ne comptent plus.
    restaurer(d) {
      charger(d); choix = null; modifie = Date.now();
      faits = { pings: [], webs: [], ts: [], publies: [], remis: [] };
      for (const k of Object.keys(derniersMqtt)) delete derniersMqtt[k];
      for (const k of Object.keys(valeursTs)) delete valeursTs[k];
      sauver(); if (!vue.hidden) { dessiner(); reglages(); }
    },
    faits: () => faits,
    etiquette: MON_ETIQUETTE,
    // essais automatiques
    acheminer: (nomSrc, dst) => { const a = etat.appareils.find(x => x.nom === nomSrc); return a ? acheminer(a, dst) : null; },
    envoyer: (nomSrc, cmd, dst) => { const a = etat.appareils.find(x => x.nom === nomSrc); return a ? envoyer(a, cmd, dst) : null; },
    publier: (nomServeur, sujet, message) => { const a = etat.appareils.find(x => x.nom === nomServeur); return a ? publierDepuisServeur(a, sujet, message) : null; },
    exemple, cartes, iot: () => iot,
  };

  // Plan retenu sur ce PC (à part pour chaque carte du multi-éditeur : clés préfixées par index.html).
  try { const t = localStorage.getItem(CLE_PLAN); if (t) { charger(JSON.parse(t)); modifie = 1; } } catch (e) { /* plan vide */ }

  // Acces reserve a la carte IoT:bit (dec. 2026, demande de l'utilisateur, maquette A) : sans elle, le bouton de la barre
  // de la simulation (attenue) et l'entree du menu Fichier affichent une petite fenetre qui propose d'ouvrir la fenetre
  // Extensions, au lieu d'ouvrir la vue. Carte retiree pendant que la vue est ouverte ou reduite : la vue se ferme.
  // (Avant : bouton cense etre masque, mais « .sim-btn { display: inline-flex } » l'emportait sur l'attribut hidden.)
  const iotActive = () => !window.extensionActive || window.extensionActive('IoT:bit');
  let voileIoT = null, ouvreurIoT = null;
  function fermerMessageIoT() {
    if (!voileIoT) return;
    voileIoT.remove(); voileIoT = null;
    document.removeEventListener('keydown', clavierIoT, true);
    if (ouvreurIoT && ouvreurIoT.focus && document.contains(ouvreurIoT)) ouvreurIoT.focus();
  }
  function clavierIoT(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fermerMessageIoT(); }
    else if (e.key === 'Tab') {   // le focus reste dans la petite fenetre
      const b = [...voileIoT.querySelectorAll('button')]; const i = b.indexOf(document.activeElement);
      e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
    }
  }
  function prevenirIoT() {
    if (voileIoT) return;
    ouvreurIoT = document.activeElement;
    voileIoT = document.createElement('div');
    voileIoT.className = 'fen-voile'; voileIoT.id = 'reseau-iot-voile';
    voileIoT.innerHTML = '<div class="fen-boite" role="alertdialog" aria-modal="true" aria-labelledby="reseau-iot-titre" aria-describedby="reseau-iot-texte">' +
      '<h3 class="fen-titre" id="reseau-iot-titre"></h3><div class="fen-corps reseau-iot-corps"><span class="reseau-iot-icone" aria-hidden="true">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-2.5h14V17"/></svg>' +
      '</span><p id="reseau-iot-texte"></p></div><div class="fen-pied"><button type="button" class="fen-btn"></button>' +
      '<button type="button" class="fen-btn principal"></button></div></div>';
    voileIoT.querySelector('h3').textContent = T('Réseau');
    voileIoT.querySelector('p').textContent = T('La simulation de réseau utilise la carte IoT:bit. Activez la carte « IoT:bit » dans la fenêtre Extensions pour y accéder.');
    const [btFermer, btExt] = voileIoT.querySelectorAll('.fen-pied button');
    btFermer.textContent = T('Fermer'); btExt.textContent = T('Ouvrir les extensions');
    btFermer.addEventListener('click', fermerMessageIoT);
    btExt.addEventListener('click', () => {
      ouvreurIoT = null; fermerMessageIoT();
      if (window.ouvrirFenetreExtensions) window.ouvrirFenetreExtensions();
    });
    voileIoT.addEventListener('click', e => { if (e.target === voileIoT) fermerMessageIoT(); });
    document.body.appendChild(voileIoT);
    document.addEventListener('keydown', clavierIoT, true);
    btExt.focus();
  }
  const ouvrirSiIoT = () => { if (iotActive()) ouvrir(); else prevenirIoT(); };
  window.EB_reseauVue.prevenirIoT = prevenirIoT;

  // Boutons : menu Fichier (toujours present) et barre de la simulation, tous deux soumis a la carte IoT:bit.
  const boutonMenu = $('reseau-menu-btn'); if (boutonMenu) boutonMenu.addEventListener('click', ouvrirSiIoT);
  const bouton = $('btn-reseau');
  if (bouton) {
    bouton.hidden = false;
    bouton.addEventListener('click', ouvrirSiIoT);
    const titreBouton = bouton.title;
    const majBouton = () => {
      const actif = iotActive();
      bouton.classList.toggle('sim-btn-inactif', !actif);
      bouton.setAttribute('aria-disabled', String(!actif));
      bouton.title = actif ? T(titreBouton) : T('Réseau : activez d\'abord la carte « IoT:bit » (Fichier > Extensions)');
      if (!actif && (!vue.hidden || !pastille.hidden)) fermer();
    };
    majBouton(); setInterval(majBouton, 1000);
  }
})();
