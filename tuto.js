// tuto.js — visites guidees (generale, IA, console, clic droit, transfert sur la carte), toutes dans le menu Aide.
//
// Apparence et deroulement d'EasyBloc R4 WiFi (harmonisation, dec. 2026) : une bulle blanche (sombre en theme sombre)
// se place a cote de la zone presentee, eclairee par un contour jaune qui pulse ; le reste de l'ecran est assombri et
// NE REAGIT PAS aux clics (seuls les boutons de la bulle repondent). Une visite MONTRE : l'eleve ne fait que « Suivant ».
// Quand une etape parle d'une categorie, d'un menu ou d'une fenetre, la visite l'ouvre elle-meme (avant) et la referme
// a l'etape suivante ou quand on quitte. Une etape dont la zone est absente (simulation masquee...) est sautee.
// Bulle : compteur « VISITE GUIDEE · 2 / 11 », titre sans numero, texte, points d'avancement, boutons « ◀ Precedent »,
// « Quitter » (lien) et « Suivant ▶ » (« Terminer ▶ » a la fin), couleur des visites violette (#660B84).
//
// Une visite MONTRE ce dont elle parle (etape 11, nov. 2026, modele EasyBloc R4) : elle ouvre la vraie
// fenetre derriere la bulle (fenetre IA, console : sans allumer camera ni micro), ou dessine un menu du clic
// droit simule, construit a partir du vrai menu de Blockly (decor.menu).
//
// Pour ajouter ou modifier une etape : une entree dans ETAPES_GENERAL, ETAPES_IA, ETAPES_CONSOLE ou ETAPES_CLIC_DROIT.
//   titre, texte  : contenu de la bulle (texte simple, traduit par langue.js : cle = texte francais exact)
//   cible         : selecteur CSS, ou fonction renvoyant un element ou une zone (absent = bulle centree)
//   avant()       : prepare l'ecran (ouvrir un panneau...) quand l'etape s'affiche
//   decor         : { menu: 'bloc' | 'fond', surligne: /texte a mettre en evidence/ } — menu du clic droit simule,
//                   retire des que le vrai menu s'ouvre
// Pas d'emoji dans les textes (regle du logiciel) : seuls les signes ▸ ▾ ◀ ▶ ✕ ✓ sont permis.

const $ = (sel, racine = document) => racine.querySelector(sel);

const bouton = id => document.getElementById(id);
// Texte affiche dans la langue choisie (langue.js) : les verifications des etapes comparent au texte traduit.
const trad = t => (typeof window.tr === 'function' ? window.tr(t) : t);
const panneauOuvert = (btnId) => { const b = bouton(btnId); return !!b && !b.classList.contains('inactif'); };
function ouvrir(btnId) { const b = bouton(btnId); if (b && b.classList.contains('inactif')) b.click(); }

// Ligne de la boite a outils (colonne de categories) portant ce nom.
function categorie(nom) {
    for (const e of document.querySelectorAll('.blocklyToolboxCategoryContainer')) {
        const lib = $('.blocklyToolboxCategoryLabel', e);
        // En anglais (langue.js), le libelle affiche est traduit : on compare aux deux
        const texte = lib ? lib.textContent.replace(/​/g, '').trim() : '';   // « Entrees/​Sorties » : coupure invisible (bandeau.js)
        if (lib && (texte === nom || texte === trad(nom))) return e;
    }
    return null;
}

// Zone qui englobe plusieurs elements (pour eclairer deux boutons voisins d'un coup). Elle se comporte comme un
// element pour la visite : rectangle (getBoundingClientRect) et parent (closest) du premier element.
function zone(...selecteurs) {
    const els = selecteurs.map(s => (typeof s === 'string' ? $(s) : s)).filter(e => e && e.getBoundingClientRect().width > 0);
    if (!els.length) return null;
    return {
        closest: s => els[0].closest(s),
        scrollIntoView: o => els[0].scrollIntoView(o),
        getBoundingClientRect: () => {
            const rs = els.map(e => e.getBoundingClientRect());
            const g = Math.min(...rs.map(r => r.left)), h = Math.min(...rs.map(r => r.top));
            const d = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
            return { left: g, top: h, right: d, bottom: b, width: d - g, height: b - h };
        },
    };
}

// Categorie de la colonne ouverte par la visite (sa colonne de blocs s'affiche), refermee en quittant l'etape.
function ouvrirCategorie(nom) {
    const boite = window.workspace && window.workspace.getToolbox && window.workspace.getToolbox();
    if (!boite || !boite.getToolboxItems) return;
    const item = boite.getToolboxItems().find(i => i.getName && (i.getName() === nom || i.getName() === trad(nom)));
    if (!item) return;
    // Deja ouverte (zone vide : Boucles s'ouvre seule) : la reselectionner la refermerait.
    if (boite.getSelectedItem && boite.getSelectedItem() !== item) boite.setSelectedItem(item);
    aRefermer.push(() => { try { boite.clearSelection(); } catch (e) { /* rien */ } });
}
// Menu deroulant du bandeau ouvert derriere la bulle (classe « visible »), referme en quittant l'etape. Ouvert juste
// apres le clic sur « Suivant » : sinon ce clic, vu comme un clic hors du menu, le refermerait aussitot.
function ouvrirMenu(idPanneau) {
    const p = document.getElementById(idPanneau);
    if (!p) return;
    setTimeout(() => p.classList.add('visible'), 30);
    aRefermer.push(() => p.classList.remove('visible'));
}
let aRefermer = [];
function refermerEtape() { aRefermer.splice(0).forEach(f => { try { f(); } catch (e) { /* rien */ } }); }

const blocs = () => (window.workspace ? window.workspace.getAllBlocks(false) : []);
const racineEst = (b, types) => types.includes(b.getRootBlock().type);
// Fiche du bloc (« Expliquer ce bloc ») ou, a defaut de fiche, ancienne fenetre d'aide
const ficheOuverte = () => ['#voile-fiche', '#voile-aide'].some(s => { const v = $(s); return !!v && v.classList.contains('ouvert'); });
function fermerFiche() {
    const v = $('#voile-fiche');
    if (v && v.classList.contains('ouvert')) { const f = $('#fiche-fermer'); if (f) f.click(); }
    const a = $('#voile-aide');
    if (a && a.classList.contains('ouvert')) { const f = $('#aide-fermer'); if (f) f.click(); }
}

const ETAPES_GENERAL = [
    {
        titre: 'Bienvenue',
        texte: 'Cette visite guidée présente les outils du logiciel. Elle montre chaque outil à votre place : « Suivant » ' +
            'passe à l\'étape d\'après, « Précédent » revient en arrière, « Quitter » (ou la touche Échap) arrête la visite. ' +
            'Le menu « Aide » > « Visite guidée » la relance quand vous voulez.',
    },
    {
        titre: 'Les catégories de blocs',
        texte: 'Les blocs sont rangés par catégories dans cette colonne : Boucles, Temps, Matrice LED, Capteurs… Voici la ' +
            'catégorie « Boucles », ouverte : ses blocs apparaissent à côté. Les blocs se prennent avec la souris et se ' +
            'déposent dans la grande zone de droite.',
        cible: () => $('.blocklyToolbox'),
        avant: () => ouvrirCategorie('Boucles'),
    },
    {
        titre: 'Votre premier programme',
        texte: 'Un programme commence par le bloc « au démarrage » (exécuté une fois) et le bloc « répéter ' +
            'indéfiniment » (catégorie Boucles), accroché en dessous. Les autres blocs s\'emboîtent dedans, comme des pièces ' +
            'de puzzle : par exemple « matrice LED : afficher le motif » (catégorie Matrice LED). Un bloc posé seul, hors de ' +
            'ces blocs, est grisé et n\'est pas exécuté.',
        cible: '#blocklyDiv',
    },
    {
        titre: 'Le code MicroPython',
        texte: 'Pendant que vous placez des blocs, leur traduction en MicroPython (le vrai code qui tourne sur la ' +
            'carte) apparaît ici, en direct. Le bouton « ✎ Éditer » permet de l\'écrire à la main. Le bouton du code, ' +
            'dans la barre d\'outils, affiche ou masque ce panneau.',
        cible: '#code-container',
        avant: () => ouvrir('btn-vue-code'),
    },
    {
        titre: 'Le simulateur',
        texte: 'Cette carte micro:bit virtuelle exécute votre programme sans matériel : matrice de LED, boutons A et B, ' +
            'logo tactile, broches. Les modules Grove utilisés par le programme apparaissent dans le montage, branchés ' +
            'sur la carte ; le tableau « Périphériques » montre leur état et règle leurs mesures.',
        cible: '#simulator-container',
        avant: () => ouvrir('btn-vue-simu'),
    },
    {
        // Nov. 2026 : montage, choix de la carte d'extension et cablage automatique (montage.js).
        titre: 'Le montage et la carte d\'extension',
        texte: 'Dès qu\'un programme utilise un module (Grove, servomoteur, carte Kitronik…), le simulateur dessine le ' +
            'montage : la carte d\'extension, les modules et leurs fils. Le menu au-dessus du montage choisit la carte ' +
            'd\'extension (Grove Shield, BitMaker, Motor:bit). Un bandeau rouge signale deux modules sur la même broche : ' +
            'son bouton « Câbler automatiquement » leur donne des broches libres.',
        cible: () => { const c = $('#sim-carte'); return c && c.offsetWidth ? c : $('#simulator-container'); },
        avant: () => ouvrir('btn-vue-simu'),
    },
    {
        titre: 'Lancer la simulation',
        texte: 'Ce bouton démarre le programme sur la carte virtuelle ; pendant la simulation, il sert à l\'arrêter.',
        cible: '#tb-lancer',
        avant: () => ouvrir('btn-vue-simu'),
    },
    {
        titre: 'Boutons, gestes et capteurs',
        texte: 'Les boutons A et B de la carte virtuelle et « Secouer la carte » testent les blocs « lorsque le bouton… » et « ' +
            'lorsque… » (catégorie Capteurs). Les modules du montage se manipulent à la souris : tourner un potentiomètre, ' +
            'appuyer sur un bouton poussoir…',
        cible: '#simulateur-actions',
        avant: () => ouvrir('btn-vue-simu'),
    },
    {
        titre: 'La console',
        texte: 'Le bloc « afficher … dans la console » (catégorie Entrées/Sorties) écrit des messages ici, depuis le ' +
            'simulateur ou depuis la vraie carte branchée en USB (bouton « Connecter »). L\'onglet « Graphique » trace les ' +
            'valeurs en courbes, et le bouton d\'export les enregistre dans un fichier Excel.',
        cible: '#console-panneau',
        avant: () => ouvrir('btn-vue-console'),
    },
    {
        titre: 'Les extensions',
        texte: 'Le menu « Fichier » > « Extensions… » ajoute des catégories de blocs pour d\'autres cartes, comme la carte ' +
            'IoT:bit (WiFi, ThingSpeak et MQTT). Un clic sur une carte l\'ajoute à la colonne de gauche ou l\'en retire.',
        cible: '#extensions-btn',
        avant: () => ouvrirMenu('menu-fichier-panneau'),
    },
    {
        titre: 'Enregistrer et ouvrir',
        texte: 'Le menu « Fichier » commence un nouveau projet, charge un fichier .hex ou un script .py, et télécharge le ' +
            'programme (.hex pour la carte, .py pour un éditeur Python). Le nom du programme, affiché à côté, devient le ' +
            'nom du fichier téléchargé : un clic dessus le change.',
        cible: () => zone('#menu-fichier-panneau', '#tb-nomfichier'),
        avant: () => ouvrirMenu('menu-fichier-panneau'),
    },
    {
        titre: 'Envoyer sur la carte',
        texte: 'Branchez la micro:bit en USB : le bouton « Téléverser » envoie directement le programme par le câble (Chrome ' +
            'ou Edge). La visite « Transférer sur la carte » (menu « Aide ») détaille chaque étape.',
        cible: '#btn-envoyer',
    },
    {
        titre: 'L\'intelligence artificielle',
        texte: 'La fenêtre IA reconnaît des images (caméra) ou des sons (micro). L\'onglet « IA » apprend vos propres ' +
            'classes (quelques photos ou quelques sons par classe, sans entraînement) ; l\'onglet « QR code » lit des ' +
            'QR codes. Les classes reconnues déclenchent vos blocs.',
        cible: '#ia-fenetre',
        avant: () => { if (window.ouvrirPanneauIA) window.ouvrirPanneauIA(); },
    },
    {
        titre: 'Les blocs IA',
        texte: 'La catégorie « IA » contient « lorsque l\'IA reconnaît… » (à compléter avec le nom d\'une classe), « l\'IA ' +
            'reconnaît », « classe reconnue par l\'IA » et « confiance de l\'IA », puis trois blocs pour les QR codes. Lancez ' +
            'la simulation, puis la comparaison dans la fenêtre IA : les classes pilotent le programme.',
        cible: () => categorie('IA'),
        avant: () => ouvrirCategorie('IA'),
    },
    {
        titre: 'De l\'aide partout',
        texte: 'Clic droit sur un bloc > « Expliquer ce bloc » : la fiche du bloc et un programme d\'exemple, à ajouter à ' +
            'votre programme ou à mettre à sa place. Les boutons « ? » de la console et de la fenêtre IA ouvrent leur aide. ' +
            'Les flèches de la barre du haut défont et refont ; le menu « Affichage » règle le thème et le contraste ; le ' +
            'drapeau change la langue.',
        cible: '#blocklyDiv',
        decor: { menu: 'bloc', surligne: /Expliquer ce bloc|Explain this block/ },
    },
    {
        titre: 'C\'est terminé',
        texte: 'Vous connaissez l\'essentiel. Le menu « Aide » > « Visite guidée » relance la visite à tout moment.',
    },
];

// ---------- visite « Transferer sur la carte » (menu Aide, nov. 2026) ----------
// Du programme a la vraie carte : preparer et essayer le programme, brancher la carte, « Televerser » (fenetre
// d'envoi : generation, connexion par USB, ecriture ; autorisation de la carte la premiere fois, nov. 2026), redemarrage
// de la carte, methode du fichier .hex, problemes
// courants. L'etape « Televerser » attend un vrai clic (l'envoi demarre vraiment) ; « Suivant » reste possible sans carte.
const envoiOuvert = () => { const f = $('#fenetre-envoi'); return !!f && f.getBoundingClientRect().width > 0; };
const ETAPES_TRANSFERT = [
    {
        titre: 'Transférer sur la carte',
        texte: 'Cette visite montre comment mettre votre programme sur une vraie carte micro:bit, en 8 étapes. Il faut ' +
            'la carte, un câble USB et Chrome ou Edge (ou le logiciel installé). Sans carte, suivez quand même : ' +
            '« Suivant » passe à l\'étape d\'après.',
    },
    {
        titre: 'Un programme prêt',
        texte: 'On transfère le programme de l\'espace de travail, tel qu\'il est. Il faut au moins un bloc dans « au démarrage ' +
            'de la carte » ou « répéter indéfiniment » : un bloc posé seul est grisé et n\'est pas envoyé.',
        cible: '#blocklyDiv',
    },
    {
        titre: 'L\'essayer d\'abord',
        texte: 'Avant d\'envoyer, lancez la simulation : si le programme fait ce que vous voulez sur la carte virtuelle, ' +
            'il le fera sur la vraie. C\'est plus rapide que de recommencer un transfert.',
        cible: '#tb-lancer',
        avant: () => ouvrir('btn-vue-simu'),
    },
    {
        titre: 'Brancher la carte',
        texte: 'Reliez la micro:bit à l\'ordinateur avec le câble USB. La petite LED jaune au dos s\'allume. Rien ne se passe ? ' +
            'Essayez un autre câble : certains ne font que charger et ne transportent pas les données.',
    },
    {
        titre: 'Téléverser',
        texte: 'Le bouton « Téléverser » prépare le programme pour la carte et l\'envoie directement par le câble USB. Carte ' +
            'branchée, un clic suffit.',
        cible: '#btn-envoyer',
    },
    {
        titre: 'Autoriser la carte',
        texte: 'La première fois, le navigateur demande d\'autoriser la carte : choisissez « BBC micro:bit CMSIS-DAP », puis « ' +
            'Connexion ». Ce choix est retenu : les envois suivants se font d\'un seul clic. Le menu à gauche de « ' +
            'Téléverser » montre les cartes autorisées ; « Ajouter une carte… » en autorise une autre.',
        cible: () => (envoiOuvert() ? $('#fenetre-envoi') : $('#btn-envoyer')),
    },
    {
        titre: 'Suivre l\'envoi',
        texte: 'La fenêtre d\'envoi montre les trois étapes : génération du programme, connexion à la carte, écriture, avec le ' +
            'pourcentage. Seules les parties du programme qui ont changé sont envoyées : c\'est rapide.',
        cible: () => (envoiOuvert() ? $('#fenetre-envoi') : $('#btn-envoyer')),
    },
    {
        titre: 'La carte redémarre',
        texte: 'Pendant l\'écriture, la LED jaune clignote : ne débranchez pas la carte. La carte redémarre et votre programme ' +
            'commence tout seul ; il y reste même débranchée, jusqu\'au prochain transfert. La console reste connectée et ' +
            'montre ce que la carte écrit.',
    },
    {
        titre: 'Autre méthode : le fichier .hex',
        texte: 'Sans Chrome ni Edge, ou si l\'envoi direct échoue : menu « Fichier » > « Télécharger .hex », puis glissez le ' +
            'fichier sur le lecteur MICROBIT dans l\'explorateur de fichiers. Le résultat est le même.',
        cible: '#download-btn',
        avant: () => ouvrirMenu('menu-fichier-panneau'),
    },
    {
        titre: 'En cas de problème',
        texte: 'Bouton « Téléverser » grisé : le navigateur ne permet pas l\'envoi direct, utilisez le fichier .hex. « La carte ' +
            'est déjà utilisée » : fermez l\'autre onglet ou logiciel qui l\'utilise (un autre éditeur micro:bit, par ' +
            'exemple). La carte affiche un message ou un numéro qui défile : le programme a une erreur ; la console (bouton ' +
            '« Connecter ») la montre. Cette visite se relance par le menu « Aide » > « Visite guidée Transférer sur la ' +
            'carte ».',
    },
];

// ---------- visite guidee de la partie IA (menu Aide > Visite guidee IA) ----------
const colVision = '.ia-colonne[data-genre="vision"]';
const colImm = '.ia-colonne[data-genre="immediat"]';
const colQR = '.ia-colonne[data-genre="qr"]';
const ouvrirCreation = genre => { const d = $('.ia-colonne[data-genre="' + genre + '"] .ia-creer'); if (d) d.open = true; };
const panneauIA = () => { if (window.ouvrirPanneauIA) window.ouvrirPanneauIA(); };

const ETAPES_IA = [
    {
        titre: 'L\'intelligence artificielle',
        texte: 'Cette visite montre comment faire reconnaître des images (caméra) ou des sons (micro) à votre programme. ' +
            'Principe : la reconnaissance se fait sur l\'ordinateur ; la carte micro:bit (ou le simulateur) reçoit seulement ' +
            'le nom de la classe reconnue, et vos blocs réagissent. L\'image et le son ne quittent jamais votre ordinateur. ' +
            'Il faut une caméra ou un micro pour essayer.',
    },
    {
        titre: 'Ouvrir la fenêtre IA',
        texte: 'Le bouton « IA » de la barre d\'outils ouvre la fenêtre IA ; « Terminé » la ferme (une reconnaissance en cours ' +
            'continue).',
        cible: '#btn-vue-ia',
    },
    {
        titre: 'Les onglets',
        texte: '« IA » apprend vos propres classes avec la caméra (objets, signes de la main, positions des bras) ' +
            'ou le micro (sons et mots). « QR code » lit et crée des QR codes. Deux onglets « Teachable Machine », pour ' +
            'charger un modèle déjà fait, apparaissent quand on coche la case prévue, en bas de l\'onglet « IA ». ' +
            'Tous envoient leur résultat aux blocs de la catégorie « IA ».',
        cible: '#ia-onglets',
        avant: panneauIA,
    },
    {
        titre: 'Créer ses classes : caméra ou micro',
        texte: 'L\'apprentissage immédiat n\'a pas besoin d\'entraînement : chaque exemple compte aussitôt. On choisit d\'abord ce ' +
            'que l\'IA doit reconnaître : « Des objets ou des images », « Des signes de la main », « Des positions des bras ' +
            '» (caméra) ou « Des sons ou des mots » (micro). La caméra et le micro ne s\'allument que sur un clic (« Allumer ' +
            'la caméra », « Une photo », « Enregistrer »), et le navigateur demande l\'autorisation.',
        cible: colImm + ' .ia-imm-camera',
        avant: () => { panneauIA(); ouvrirCreation('immediat'); },
    },
    {
        titre: 'Ajouter des exemples',
        texte: 'Chaque carte est une classe. Un clic sur son nom le change (par exemple « main », puis « fond ») : les blocs ' +
            'qui l\'utilisent suivent. Devant la caméra, ce qu\'elle doit reconnaître : « Une photo » ajoute un exemple à ' +
            'chaque clic, « Plusieurs photos » en ajoute en rafale jusqu\'à « Arrêter ». Variez l\'angle, la distance, la ' +
            'lumière. « Ajouter des images » prend des fichiers. Pour les sons : « Enregistrer », le son plusieurs fois ' +
            'avec un court silence entre deux, puis « Arrêter ». Chaque exemple apparaît en vignette : un clic dessus le ' +
            'supprime. « + Ajouter une classe » en ajoute une (8 au plus). Pour les gestes et les positions, seul le ' +
            'squelette est gardé, jamais la photo.',
        cible: colImm + ' .ia-creer-classes',
        avant: () => { panneauIA(); ouvrirCreation('immediat'); },
    },
    {
        titre: 'Tester',
        texte: '« Démarrer la comparaison » lance la reconnaissance en continu : une barre par classe montre la confiance en ' +
            'direct, et la classe retenue est mise en évidence. Si deux classes se confondent, ajoutez-leur des exemples : ' +
            'c\'est pris en compte aussitôt, sans rien relancer.',
        cible: colImm + ' .ia-demarrer',
        avant: panneauIA,
    },
    {
        titre: 'Le seuil de confiance',
        texte: 'En dessous de ce pourcentage, l\'IA considère qu\'elle ne reconnaît « rien » (classe vide). Un seuil élevé évite les ' +
            'fausses détections mais en rate davantage ; un seuil bas réagit plus vite mais se trompe plus souvent. ' +
            '80 % est un bon départ.',
        cible: '#ia-seuil-groupe',
        avant: panneauIA,
    },
    {
        titre: 'Enregistrer l\'apprentissage',
        texte: 'L\'apprentissage est rangé tout seul dans le fichier .py quand vous téléchargez le programme (menu « Fichier »), ' +
            'et rechargé quand vous rouvrez ce .py. Il n\'est pas dans le .hex. Seuls des nombres sont gardés, jamais les images ' +
            'ni les sons.',
        cible: colImm + ' .ia-creer-classes',
        avant: () => { panneauIA(); ouvrirCreation('immediat'); },
    },
    {
        titre: 'Exporter et importer un modèle',
        texte: '« Exporter le modèle », en bas de la fenêtre, enregistre l\'apprentissage dans un fichier .ebia (EasyBloc IA), ' +
            'avec le nom que vous lui donnez et les photos pour les objets ou images. Pour le garder, le partager ou le ' +
            'réutiliser dans un autre programme. « Importer un modèle » recharge un tel fichier, photos comprises ; après ' +
            'confirmation, il remplace les classes en cours.',
        cible: () => zone('#ia-pied .ia-imm-exporter', '#ia-pied .ia-imm-importer'),
        avant: () => { panneauIA(); if (window.iaOnglet) window.iaOnglet('immediat'); },
    },
    {
        titre: 'Ou charger un modèle Teachable Machine',
        texte: 'Les onglets « Teachable Machine » (caméra et micro) utilisent un modèle fait sur le site Teachable Machine. ' +
            'Collez son adresse puis « Charger » (il faut Internet), ou cliquez « Fichiers… » et sélectionnez ses trois fichiers ' +
            '(model.json, metadata.json, weights.bin) à la fois : cela fonctionne sans Internet. Démarrer un modèle arrête ' +
            'l\'apprentissage immédiat du même genre, et inversement.',
        cible: colVision + ' .ia-modele',
        avant: panneauIA,
    },
    {
        titre: 'Les sons',
        texte: 'Les sons et les mots s\'apprennent aussi dans l\'onglet « IA » : choisissez « Des sons ou des mots », allumez ' +
            'le micro, puis « Enregistrer » sous une classe et faites le son plusieurs fois. Pas besoin de classe « bruit de fond » : ' +
            'le silence ne déclenche rien. Un son reconnu le reste 1 seconde ; il pilote les blocs « son ». Rien n\'est enregistré, ' +
            'seul un dessin du timbre est gardé.',
        cible: colImm + ' .ia-imm-pastilles',
        avant: () => { panneauIA(); ouvrirCreation('immediat'); },
    },
    {
        titre: 'Les QR codes',
        texte: '« Lire les codes » fait lire les QR codes et codes-barres à la caméra ; leur texte arrive dans le programme. ' +
            '« Créer un QR code à imprimer » en fabrique un (par exemple « avancer », « stop ») à montrer ensuite à la caméra.',
        cible: colQR,
        avant: panneauIA,
    },
    {
        titre: 'Les blocs IA',
        texte: 'La catégorie « IA » de la boîte à outils contient quatre blocs : « lorsque l\'IA reconnaît… » (réagit au ' +
            'changement de classe), « l\'IA reconnaît… » (condition à placer dans un « si »), « classe reconnue par l\'IA » ' +
            '(le nom) et « confiance de l\'IA » (0 à 100) ; puis trois blocs pour les QR codes.',
        cible: () => categorie('IA'),
        avant: () => ouvrirCategorie('IA'),
    },
    {
        titre: 'Réagir à une classe',
        texte: 'Le bloc « lorsque l\'IA vision reconnaît … » se pose dans la zone de blocs ; on choisit la classe dans sa liste ' +
            '(ou « ✎ autre nom… » ; majuscules et accents sont sans importance). À l\'intérieur, ce que doit faire la carte ' +
            ': par exemple « matrice LED : afficher le motif » (cœur). Un second bloc pour l\'autre classe, et le programme ' +
            'obéit à la caméra.',
        cible: '#blocklyDiv',
    },
    {
        titre: 'Essayer dans le simulateur',
        texte: 'Lancez la simulation, puis la comparaison dans la fenêtre IA : quand la classe est reconnue, vos blocs ' +
            's\'exécutent sur la carte virtuelle. Le simulateur doit être en marche, sinon les résultats ne lui sont pas ' +
            'transmis.',
        cible: '#tb-lancer',
        avant: () => ouvrir('btn-vue-simu'),
    },
    {
        titre: 'Avec la vraie carte',
        texte: '1) Branchez la micro:bit en USB. 2) Dans la console, cliquez « Connecter ». 3) Téléversez le programme. ' +
            '4) Cliquez sur « Envoyer à la carte » ici, puis lancez la comparaison. EasyBloc reste ouvert : il reconnaît et ' +
            'envoie à la carte le nom de la classe par le câble USB. Chrome ou Edge sont nécessaires.',
        cible: '#ia-envoi-carte',
        avant: panneauIA,
    },
    {
        titre: 'Besoin d\'aide ?',
        texte: 'Le bouton « ? » de la fenêtre ouvre l\'aide complète de l\'IA. Clic droit sur un bloc IA > « Expliquer ce bloc » ' +
            'ouvre sa fiche, avec un exemple à essayer.',
        cible: '#btn-ia-aide',
        avant: panneauIA,
    },
    {
        titre: 'Vous savez tout faire',
        texte: 'Apprendre des classes ou charger un modèle, les tester, les exporter, programmer des réactions et les essayer dans ' +
            'le simulateur ou sur la carte. Cette visite se relance par le menu « Aide » > « Visite guidée IA ».',
    },
];

// ---------- visite guidee de la console (menu Aide > Visite guidee Console) ----------
const ouvrirConsole = () => ouvrir('btn-vue-console');
const menuContextuel = () => { const m = $('.blocklyContextMenu'); return m && m.offsetWidth > 0 ? m : null; };
const menuContient = texte => { const m = menuContextuel(); return !!m && (m.textContent.includes(texte) || m.textContent.includes(trad(texte))); };

const ETAPES_CONSOLE = [
    {
        titre: 'La console',
        texte: 'La console affiche les messages de votre programme : valeurs de capteurs, étapes, résultats… C\'est l\'outil pour ' +
            '« voir ce que fait le programme », dans le simulateur comme sur la vraie carte. Elle peut aussi tracer des courbes, ' +
            'exporter vers Excel et envoyer du texte à la carte. Cette visite vous guide pas à pas.',
    },
    {
        titre: 'Ouvrir la console',
        texte: 'La console se place en bas du logiciel. Le bouton de la console, dans la barre d\'outils, l\'affiche ou la ' +
            'masque. Elle s\'ouvre aussi toute seule à la première ligne reçue (sauf si vous l\'avez fermée vous-même).',
        cible: '#btn-vue-console',
        avant: ouvrirConsole,
    },
    {
        titre: 'Le bloc « afficher … dans la console »',
        texte: 'C\'est lui qui écrit dans la console. Il se trouve dans la catégorie « Entrées/Sorties » : il prend un texte ou ' +
            'une valeur (un capteur, un nombre, une variable…) et écrit une ligne à chaque exécution.',
        cible: () => categorie('Entrées/Sorties'),
        avant: () => ouvrirCategorie('Entrées/Sorties'),
    },
    {
        titre: 'Poser le bloc',
        texte: 'Le bloc « afficher … dans la console » se glisse dans « répéter indéfiniment » (ou « au démarrage ' +
            '»), avec un bloc de texte (catégorie Texte) ou un capteur, par exemple « température » (catégorie Capteurs). ' +
            'Un bloc « attendre » d\'une seconde en dessous est indispensable : sans pause, le programme écrirait des ' +
            'centaines de lignes à la seconde.',
        cible: '#blocklyDiv',
    },
    {
        titre: 'Lancer la simulation',
        texte: 'Les lignes apparaissent dans la console, dans l\'ordre où le programme les écrit. Lancer la simulation efface ' +
            'd\'abord la console. Seules les 1000 dernières lignes sont conservées.',
        cible: '#tb-lancer',
        avant: () => { ouvrir('btn-vue-simu'); ouvrirConsole(); },
    },
    {
        titre: 'La zone de texte',
        texte: 'Les lignes du simulateur s\'affichent en clair. Celles de la vraie carte sont en vert, les informations en gris italique. ' +
            'La poignée en bas à droite de la zone permet de l\'agrandir (la zone de blocs se réduit d\'autant).',
        cible: '#console-sortie',
        avant: ouvrirConsole,
    },
    {
        titre: 'L\'onglet Graphique',
        texte: 'L\'onglet « Graphique » trace en courbes les valeurs numériques de la console, au fil du temps (axe horizontal ' +
            'en secondes). Formats reconnus : un nombre par ligne (21.5), plusieurs courbes (12 40 7 ou (12, 40, 7)) ou des ' +
            'courbes nommées (temp:21 lum:40). Les autres lignes sont ignorées. Sa barre choisit la durée affichée, efface ' +
            'les mesures et les exporte (image, tableau CSV, Excel).',
        cible: '#onglet-console-graphique',
        avant: () => { ouvrirConsole(); const g = $('#onglet-console-graphique'); if (g) g.click(); },
    },
    {
        titre: 'Effacer la console',
        texte: 'Le bouton « Effacer » efface toutes les lignes de la console, y compris celles de la carte. Avant chaque simulation, la ' +
            'console est aussi effacée toute seule.',
        cible: '#btn-console-effacer',
        avant: () => { ouvrirConsole(); const t = $('#onglet-console-texte'); if (t) t.click(); },
    },
    {
        titre: 'Exporter vers Excel',
        texte: 'Le bouton « Excel » enregistre toutes les lignes affichées dans un fichier Excel (.xlsx) : numéro, ' +
            'heure, source (Simulateur, Carte ou Information), texte, et une colonne « Valeur numérique » remplie quand la ligne ' +
            'est un nombre : pratique pour faire des tableaux et des courbes de mesures.',
        cible: '#btn-console-exporter',
        avant: () => { ouvrirConsole(); const t = $('#onglet-console-texte'); if (t) t.click(); },
    },
    {
        titre: 'Lire la vraie carte',
        texte: '1) Branchez la micro:bit en USB. 2) Cliquez « Connecter » : la première fois, autorisez « BBC micro:bit ' +
            'CMSIS-DAP » (Chrome ou Edge seulement). 3) Téléversez le programme : il part par le même câble, la carte ' +
            'redémarre et la console reste connectée. Ses messages s\'affichent en vert. Si la connexion échoue, un autre ' +
            'onglet ou logiciel utilise déjà la carte : fermez-le.',
        cible: '#btn-console-carte',
        avant: ouvrirConsole,
    },
    {
        titre: 'Envoyer du texte à la carte',
        texte: 'Une fois la carte connectée, ce champ lui envoie du texte (Entrée ou « Envoyer »). La carte ne le lit que si le ' +
            'programme attend une saisie, ou si elle est en mode REPL (programme arrêté). Le texte envoyé s\'affiche en gris, ' +
            'précédé de « > ».',
        cible: '#console-saisie',
        avant: ouvrirConsole,
    },
    {
        titre: 'L\'aide et la fermeture',
        texte: 'Le bouton « ? » ouvre l\'aide complète de la console. Le bouton « Réduire » masque la console : elle ne se rouvrira alors plus ' +
            'toute seule, il faudra cliquer sur le bouton de la console.',
        cible: '#btn-console-aide',
        avant: ouvrirConsole,
    },
    {
        titre: 'Vous maîtrisez la console',
        texte: 'Afficher, tracer, exporter, lire la carte et lui répondre. Cette visite se relance par le menu « Aide » > ' +
            '« Visite guidée Console ».',
    },
];

// ---------- visite guidee du clic droit (menu Aide > Visite guidee clic droit) ----------
let nbBlocsDepart = 0;
const ETAPES_CLIC_DROIT = [
    {
        titre: 'Le clic droit',
        texte: 'Un clic droit (bouton droit de la souris) ouvre un menu d\'actions rapides. Il change selon l\'endroit : sur un ' +
            'bloc, ou sur le fond de la zone de blocs. Cette visite montre les actions utiles, avec le menu dessiné à côté ' +
            'd\'un bloc. « Annuler » (Ctrl+Z) rattrape toute erreur.',
    },
    {
        titre: 'Clic droit sur un bloc',
        texte: 'Un clic droit sur un bloc ouvre un menu à côté du bloc, comme celui dessiné ici. Expliquer ce bloc : sa fiche. ' +
            'Ajouter un commentaire : une note attachée au bloc. Dupliquer ce bloc : une copie. Dupliquer ce bloc et celui ' +
            'en dessous : une copie avec la suite. Entrées en ligne : change la forme du bloc. Désactiver ce bloc : le bloc ' +
            'est ignoré. Supprimer : retire le bloc et son contenu.',
        cible: '#blocklyDiv',
        decor: { menu: 'bloc' },
    },
    {
        titre: 'Expliquer ce bloc',
        texte: 'Cette entrée ouvre la fiche du bloc : à quoi il sert, comment l\'utiliser, ce qu\'il faut savoir, et un ' +
            'programme d\'exemple à essayer d\'un clic. La fiche se referme avec « Fermer » ou la touche Échap.',
        cible: '#blocklyDiv',
        decor: { menu: 'bloc', surligne: /Expliquer ce bloc|Explain this block/ },
    },
    {
        titre: 'Dupliquer un bloc',
        texte: '« Dupliquer ce bloc » copie le bloc avec son contenu. Quand d\'autres blocs sont accrochés dessous, « Dupliquer ' +
            'ce bloc seul » laisse la suite et « Dupliquer ce bloc et celui en dessous » la copie aussi. La copie apparaît ' +
            'juste à côté, à déplacer ensuite.',
        cible: '#blocklyDiv',
        decor: { menu: 'bloc', surligne: /Dupliquer|Duplicate/ },
    },
    {
        titre: 'Ajouter un commentaire',
        texte: 'Un commentaire est une note attachée à un bloc (une icône « ? » apparaît sur le bloc). Il explique à quoi sert ' +
            'ce bloc, pour vous ou pour quelqu\'un qui relit le programme. Le commentaire n\'est pas exécuté. Le menu propose ' +
            'ensuite « Modifier le commentaire » et « Retirer le commentaire ».',
        cible: '#blocklyDiv',
        decor: { menu: 'bloc', surligne: /commentaire|comment/i },
    },
    {
        titre: 'Désactiver un bloc',
        texte: 'Un bloc désactivé devient grisé et n\'est plus exécuté, ni dans le simulateur ni dans le code envoyé à la ' +
            'carte. C\'est utile pour tester une idée sans effacer ce qu\'on avait. Clic droit > « Activer ce bloc » pour le ' +
            'remettre.',
        cible: '#blocklyDiv',
        decor: { menu: 'bloc', surligne: /Désactiver|Disable/ },
    },
    {
        titre: 'Clic droit sur le fond',
        texte: 'Sur une zone vide, le menu agit sur tout l\'espace de travail : Annuler / Refaire, Nettoyer les blocs (les ' +
            'range proprement en colonne) et Supprimer les blocs (efface tout : rattrapable par « Annuler »).',
        cible: '#blocklyDiv',
        decor: { menu: 'fond', surligne: /Nettoyer|Clean up/ },
    },
    {
        titre: 'Supprimer, c\'est rattrapable',
        texte: 'Supprimer un bloc : clic droit > « Supprimer le bloc », ou sélectionnez-le et appuyez sur Suppr. En cas d\'erreur, ' +
            'la flèche « Défaire » de la barre du haut (ou Ctrl+Z) le ramène ; la flèche « Refaire » (Ctrl+Maj+Z) rejoue l\'action. ' +
            'Faire glisser un bloc sur la corbeille le supprime aussi.',
        cible: '#btn-annuler',
    },
    {
        titre: 'C\'est tout',
        texte: 'Dupliquer, commenter, désactiver, ranger, expliquer : tout se trouve sous le bouton droit. Cette visite se ' +
            'relance par le menu « Aide » > « Visite guidée clic droit ».',
    },
];

// Parcours en cours (general ou IA) : choisi au demarrage.
// ---------- « Mon premier programme » (menu Aide ; maquette B validee, dec. 2026) ----------
// Une MISSION, pas une visite : l'eleve construit lui-meme le programme (faire defiler son prenom, puis un coeur qui
// clignote). La page reste utilisable (pas de voile, cadre eclaire sans assombrir) ; chaque etape a :
//   verifier()  : vrai quand l'action demandee est faite -> « ✓ Bravo » et bouton Suivant mis en avant
//   montrer()   : bouton « Montre-moi » : la visite fait l'action a la place de l'eleve (pose le bloc...)
//   bravo       : texte affiche quand c'est fait
// « Suivant » reste toujours utilisable, pour ne jamais bloquer un eleve.
const ws = () => window.workspace;
const premierDe = type => (ws() ? ws().getBlocksByType(type, false).find(b => !b.isInsertionMarker()) : null) || null;
const auDemarrage = () => premierDe('au_demarrage');
const boucleInfinie = () => premierDe('boucle_infinie');
const contient = (parent, type, test) => !!parent && parent.getDescendants(false).some(b => b !== parent && b.type === type && (!test || test(b)));
const compter = (parent, type) => (parent ? parent.getDescendants(false).filter(b => b.type === type).length : 0);
const defiler = () => { const d = auDemarrage(); return d ? d.getDescendants(false).find(b => b.type === 'faire_defiler') || null : null; };
const blocTexteDefiler = () => { const f = defiler(); const t = f && f.getInputTargetBlock('VALEUR'); return t && t.type === 'text' ? t : null; };
const TEXTE_DEFAUT = 'Bonjour !';
const prenomEcrit = () => { const t = blocTexteDefiler(); const v = t ? String(t.getFieldValue('TEXT') || '').trim() : ''; return !!v && v !== TEXTE_DEFAUT; };
/** Ajoute une pile de blocs (JSON) a la fin de l'entree DO de `parent`. */
function ajouterDans(parent, def) {
    const w = ws();
    if (!w || !parent) return null;
    const b = Blockly.serialization.blocks.append(def, w, { recordUndo: true });
    let c = parent.getInput('DO').connection;
    while (c.targetBlock()) { let d = c.targetBlock(); while (d.getNextBlock()) d = d.getNextBlock(); c = d.nextConnection; }
    c.connect(b.previousConnection);
    return b;
}
function poserDemarrage() {
    if (auDemarrage()) return auDemarrage();
    const b = Blockly.serialization.blocks.append({ type: 'au_demarrage', x: 40, y: 40 }, ws(), { recordUndo: true });
    return b;
}
const attendre = (s, suite) => ({ type: 'attendre_temps', fields: { UNITE: 's' },
    inputs: { TEMPS: { shadow: { type: 'math_number', fields: { NUM: s } } } }, next: suite ? { block: suite } : undefined });
const simuLancee = () => !!window.simuEnCours;
function lancerSimulation(relancer) {
    const b = bouton('tb-lancer');
    if (!b) return;
    if (simuLancee()) { if (!relancer) return; b.click(); setTimeout(() => b.click(), 400); }
    else b.click();
}

// La carte doit se voir pour lancer la simulation : en affichage « Scene (lutins) » ou « Peripheriques seuls », elle est
// masquee, on passe donc a « Simulation et peripheriques » (menu Affichage du simulateur, bandeau.js).
function montrerCarte() {
    ouvrir('btn-vue-simu');
    if (!$('#simulator-container.vue-scene, #simulator-container.vue-tableau')) return;
    const deux = $('#sim-affichage [data-vue="deux"]');
    if (deux) deux.click();
}

const ETAPES_MISSION = [
    {
        titre: 'Mon premier programme',
        texte: 'Vous allez écrire votre premier programme : faire défiler votre prénom sur la carte, puis faire clignoter un ' +
            'cœur. Vous faites chaque geste vous-même ; la visite vérifie et vous félicite. Si vous bloquez, le bouton ' +
            '« Montre-moi » fait l\'action à votre place. Le bouton « Suivant » reste toujours possible.',
    },
    {
        titre: 'À vous : le bloc « au démarrage »',
        texte: 'Ouvrez la catégorie « Boucles » et glissez le bloc « au démarrage » dans la zone de programmation. Ce qu\'on ' +
            'met dedans s\'exécute une seule fois, quand la carte démarre.',
        bravo: 'Bravo, le bloc « au démarrage » est posé !',
        cible: () => categorie('Boucles'),
        avant: () => ouvrirCategorie('Boucles'),
        verifier: () => !!auDemarrage(),
        montrer: () => poserDemarrage(),
    },
    {
        titre: 'À vous : faire défiler un texte',
        texte: 'Dans la catégorie « Matrice LED », glissez le bloc « matrice LED : faire défiler » à l\'intérieur de « au ' +
            'démarrage ». Il s\'emboîte quand on le lâche près de l\'encoche.',
        bravo: 'Bravo, le bloc est bien placé !',
        cible: () => categorie('Matrice LED'),
        avant: () => ouvrirCategorie('Matrice LED'),
        verifier: () => !!defiler(),
        montrer: () => {
            const d = poserDemarrage();
            if (!defiler()) ajouterDans(d, { type: 'faire_defiler', inputs: { VALEUR: { shadow: { type: 'text', fields: { TEXT: TEXTE_DEFAUT } } } } });
        },
    },
    {
        titre: 'À vous : écrire votre prénom',
        texte: 'Cliquez sur le texte « Bonjour ! » du bloc et remplacez-le par votre prénom, puis cliquez à côté pour valider.',
        bravo: 'Bravo, votre prénom est écrit !',
        cible: () => { const t = blocTexteDefiler(); return t && t.getSvgRoot() ? t.getSvgRoot() : $('#blocklyDiv'); },
        verifier: prenomEcrit,
        montrer: () => {
            const t = blocTexteDefiler();
            if (!t) { ETAPES_MISSION[2].montrer(); return; }
            const champ = t.getField('TEXT');
            try { champ.showEditor(); } catch (e) { champ.setValue(trad('Camille')); }
        },
    },
    {
        titre: 'À vous : lancer la simulation',
        texte: 'Cliquez sur « Lancer la simulation » : votre prénom défile sur la carte micro:bit du simulateur.',
        bravo: 'Bravo, regardez votre prénom défiler sur la carte !',
        cible: '#tb-lancer',
        avant: montrerCarte,
        verifier: ctx => simuLancee() || ctx.lance,
        montrer: () => lancerSimulation(false),
    },
    {
        titre: 'À vous : répéter indéfiniment',
        texte: 'Pour qu\'une action recommence sans fin, on utilise une boucle. Dans « Boucles », glissez « répéter ' +
            'indéfiniment » juste sous le bloc « au démarrage ».',
        bravo: 'Bravo, la boucle est en place !',
        cible: () => categorie('Boucles'),
        avant: () => ouvrirCategorie('Boucles'),
        verifier: () => !!boucleInfinie() && boucleInfinie().isEnabled(),
        montrer: () => {
            if (boucleInfinie()) return;
            const d = poserDemarrage();
            const b = Blockly.serialization.blocks.append({ type: 'boucle_infinie' }, ws(), { recordUndo: true });
            let bas = d; while (bas.getNextBlock()) bas = bas.getNextBlock();
            if (bas.nextConnection) bas.nextConnection.connect(b.previousConnection);
        },
    },
    {
        titre: 'À vous : afficher un cœur',
        texte: 'Dans « Matrice LED », glissez « matrice LED : afficher le motif cœur » dans la boucle. Ajoutez dessous ' +
            '« attendre » (catégorie Temps) et réglez 0.5 seconde : le cœur reste affiché une demi-seconde.',
        bravo: 'Bravo, le cœur s\'affichera une demi-seconde !',
        cible: () => categorie('Matrice LED'),
        avant: () => ouvrirCategorie('Matrice LED'),
        verifier: () => contient(boucleInfinie(), 'afficher_icone', b => b.getFieldValue('ICONE') === 'HEART')
            && contient(boucleInfinie(), 'attendre_temps'),
        montrer: () => {
            if (!boucleInfinie()) ETAPES_MISSION[5].montrer();
            const b = boucleInfinie();
            if (!contient(b, 'afficher_icone')) ajouterDans(b, { type: 'afficher_icone', fields: { ICONE: 'HEART' }, next: { block: attendre(0.5) } });
            else if (!contient(b, 'attendre_temps')) ajouterDans(b, attendre(0.5));
        },
    },
    {
        titre: 'À vous : effacer pour clignoter',
        texte: 'Pour que le cœur clignote, il faut aussi l\'éteindre. Ajoutez dans la boucle « matrice LED : effacer la ' +
            'matrice », puis un deuxième « attendre 0.5 seconde ».',
        bravo: 'Bravo, votre boucle allume puis éteint le cœur !',
        cible: () => categorie('Matrice LED'),
        avant: () => ouvrirCategorie('Matrice LED'),
        verifier: () => contient(boucleInfinie(), 'effacer_ecran') && compter(boucleInfinie(), 'attendre_temps') >= 2,
        montrer: () => {
            if (!ETAPES_MISSION[6].verifier()) ETAPES_MISSION[6].montrer();
            const b = boucleInfinie();
            if (!contient(b, 'effacer_ecran')) ajouterDans(b, { type: 'effacer_ecran', next: { block: attendre(0.5) } });
            else if (compter(b, 'attendre_temps') < 2) ajouterDans(b, attendre(0.5));
        },
    },
    {
        titre: 'À vous : relancer la simulation',
        texte: 'Relancez la simulation (« Arrêter » puis « Lancer la simulation ») : le prénom défile une fois, puis le cœur ' +
            'clignote sans s\'arrêter.',
        bravo: 'Bravo, votre cœur clignote !',
        cible: '#tb-lancer',
        avant: montrerCarte,
        verifier: ctx => ctx.lance,
        montrer: () => lancerSimulation(true),
    },
    {
        titre: 'Bravo, programme terminé !',
        texte: 'Vous avez écrit votre premier programme. Pour le garder, utilisez le menu Fichier puis « Télécharger .hex » : ce ' +
            'fichier se recharge plus tard et se copie aussi sur une vraie carte micro:bit (visite « Transférer sur la ' +
            'carte » du menu Aide). Essayez ' +
            'aussi de changer le motif ou la durée des pauses !',
    },
];
ETAPES_MISSION.titreVisite = 'Mon premier programme';
ETAPES_MISSION.mission = true;

let ETAPES = ETAPES_GENERAL;

// ---------- decor : menu du clic droit simule ----------
const echapper = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const texteOption = t => (typeof t === 'string' ? t : (t && t.textContent) || '');
function retirerDecor() { document.querySelectorAll('.tuto-faux').forEach(el => el.remove()); }

/** Le bloc montre par le menu simule : le premier qui n'est ni « au démarrage » ni « répéter indéfiniment », sinon le premier. */
function blocExemple() {
    const w = window.workspace;
    if (!w) return null;
    const tous = w.getTopBlocks(true).flatMap(t => t.getDescendants(true)).filter(b => !b.isShadow());
    const b = tous.find(x => x.type !== 'au_demarrage' && x.type !== 'boucle_infinie') || tous[0];
    return b && b.getSvgRoot() ? b : null;
}

/** Menu simule : ses choix sont ceux que Blockly afficherait vraiment, dans la langue choisie. */
function fauxMenu(type, surligne) {
    let choix = [], x, y;
    const w = window.workspace;
    if (!w) return;
    if (type === 'bloc') {
        const b = blocExemple();
        if (!b) return;
        const r = b.getSvgRoot().getBoundingClientRect();
        x = r.left + Math.min(70, r.width / 2);
        y = r.top + Math.min(16, r.height / 2);
        try { choix = b.generateContextMenu().map(o => ({ texte: texteOption(o.text), actif: o.enabled !== false })); }
        catch (e) { choix = []; }
    } else {
        const z = $('#blocklyDiv');
        if (!z) return;
        const r = z.getBoundingClientRect();
        x = r.left + r.width * 0.6;
        y = r.top + Math.min(r.height * 0.45, 260);
        try {
            choix = Blockly.ContextMenuRegistry.registry
                .getContextMenuOptions(Blockly.ContextMenuRegistry.ScopeType.WORKSPACE, { workspace: w })
                .map(o => ({ texte: texteOption(o.text), actif: o.enabled !== false }));
        } catch (e) { choix = []; }
    }
    if (!choix.length) return;
    const menu = document.createElement('div');
    menu.className = 'tuto-faux tuto-faux-menu';
    menu.setAttribute('aria-hidden', 'true');
    menu.setAttribute('data-i18n-non', '');              // deja dans la langue choisie (textes de Blockly)
    menu.innerHTML = choix.map(c => '<div class="' + (surligne && surligne.test(c.texte) ? 'surligne' : (c.actif ? '' : 'inactif'))
        + '">' + echapper(c.texte) + '</div>').join('');
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min(x + 4, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y + 4, innerHeight - menu.offsetHeight - 8)) + 'px';
    // Le pointeur de la souris, la ou l'on a « cliqué » avec le bouton droit
    const curseur = document.createElement('div');
    curseur.className = 'tuto-faux tuto-faux-curseur';
    curseur.setAttribute('aria-hidden', 'true');
    curseur.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l7 19 2.6-7.4L20 11z" '
        + 'fill="#000" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    curseur.style.left = (x - 3) + 'px';
    curseur.style.top = (y - 2) + 'px';
    document.body.appendChild(curseur);
}

/** Pose le decor d'une etape. Le menu simule n'est montre que tant que l'eleve n'a ni ouvert le vrai menu, ni fait l'action. */
function appliquerDecor(etape) {
    retirerDecor();
    const d = etape && etape.decor;
    if (!d || !actif) return;
    if (d.menu && !menuContextuel() && !ficheOuverte()) fauxMenu(d.menu, d.surligne);
}

// ---------- interface ----------
let actif = false;
let indice = 0, sens = 1;
let voile = null, spot = null, bulle = null, minuteur = null;
let etatDepart = null;   // panneaux ouverts au lancement de la visite, rendus tels quels en quittant

function creer() {
    voile = document.createElement('div');
    voile.id = 'tuto-voile';
    spot = document.createElement('div');
    spot.id = 'tuto-spot';
    spot.className = 'tuto-trou';
    bulle = document.createElement('div');
    bulle.id = 'tuto-bulle';
    bulle.className = 'tuto-bulle';
    bulle.setAttribute('role', 'dialog');
    bulle.setAttribute('aria-live', 'polite');
    document.body.append(voile, spot, bulle);
    // Pendant une visite, la page ne reagit pas : le voile prend tous les clics (seuls les boutons de la bulle repondent).
    voile.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); });
    voile.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
    bulle.addEventListener('click', e => {
        const b = e.target.closest('button[data-action]');
        if (!b) return;
        const action = b.dataset.action;
        if (action === 'quitter') arreter();
        else if (action === 'precedent') aller(indice - 1, -1);
        else if (action === 'montrer') { try { ETAPES[indice].montrer(); } catch (err) { /* rien */ } setTimeout(majEtat, 120); }
        else if (action === 'suivant') { if (indice >= ETAPES.length - 1) arreter(); else aller(indice + 1, 1); }
    });
}

function cibleDe(etape) {
    if (!etape.cible) return null;
    try {
        let c = typeof etape.cible === 'function' ? etape.cible() : $(etape.cible);
        if (!c) return null;
        // Fenetre IA : une cible dans un onglet affiche cet onglet ; une cible hors de la fenetre la ferme (elle la cacherait).
        const onglet = c.closest && c.closest('#ia-panneau .ia-colonne');
        if (onglet && window.iaOnglet) window.iaOnglet(onglet.dataset.genre);
        else if (!(c.closest && c.closest('#ia-panneau')) && etape.cible !== '#btn-vue-ia' && window.fermerPanneauIA) window.fermerPanneauIA();
        const r = c.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? c : null;
    } catch (erreur) {
        return null;
    }
}

function placer() {
    if (!actif) return;
    const etape = ETAPES[indice];
    const c = cibleDe(etape);
    const vw = window.innerWidth, vh = window.innerHeight;
    bulle.style.maxHeight = (vh - 16) + 'px';
    if (!c) {
        spot.style.display = 'none';
        voile.classList.add('sombre');
        bulle.style.left = Math.max(8, (vw - bulle.offsetWidth) / 2) + 'px';
        bulle.style.top = Math.max(8, (vh - bulle.offsetHeight) / 3) + 'px';
        return;
    }
    voile.classList.remove('sombre');      // l'ombre du cadre eclaire assombrit le reste
    const r = c.getBoundingClientRect();
    const marge = r.height < 40 ? 3 : 6;
    const x = Math.max(0, r.left - marge), y = Math.max(0, r.top - marge);
    const l = Math.min(vw - x, r.width + 2 * marge), h = Math.min(vh - y, r.height + 2 * marge);
    Object.assign(spot.style, { display: 'block', left: x + 'px', top: y + 'px', width: l + 'px', height: h + 'px' });
    const bw = bulle.offsetWidth, bh = bulle.offsetHeight, e = 14;
    // A cote de la zone eclairee, du cote ou il y a la place (droite, gauche, dessous, dessus) ; sur la zone seulement
    // s'il n'y a aucune autre place.
    const centreY = Math.min(Math.max(8, r.top), vh - bh - 8), centreX = Math.min(Math.max(8, r.left), vw - bw - 8);
    // Categorie ouverte : la bulle se place a droite de sa colonne de blocs, pour ne pas la cacher.
    let droite = x + l;
    if (c.closest && c.closest('.blocklyToolbox')) {
        const volet = [...document.querySelectorAll('.blocklyFlyout')].map(f => f.getBoundingClientRect()).find(q => q.width > 0 && q.height > 0);
        if (volet) droite = Math.max(droite, volet.right);
    }
    const essais = [
        [droite + e, centreY], [x - bw - e, centreY],
        [centreX, y + h + e], [centreX, y - bh - e],
    ];
    let pos = null;
    for (const [px, py] of essais) {
        if (px >= 8 && py >= 8 && px + bw <= vw - 8 && py + bh <= vh - 8) { pos = [px, py]; break; }
    }
    if (!pos) pos = [Math.max(8, Math.min(r.left + 16, vw - bw - 8)), Math.max(8, Math.min(r.top + 16, vh - bh - 8))];
    // Menu simule : la bulle ne doit pas le cacher ; s'ils se chevauchent, elle passe de l'autre cote de l'ecran.
    const faux = $('.tuto-faux-menu');
    if (faux) {
        const m = faux.getBoundingClientRect();
        const chevauche = !(pos[0] + bw < m.left || pos[0] > m.right || pos[1] + bh < m.top || pos[1] > m.bottom);
        if (chevauche) pos = [m.left > vw / 2 ? 8 : vw - bw - 8, Math.max(8, Math.min(m.top, vh - bh - 8))];
    }
    bulle.style.left = pos[0] + 'px';
    bulle.style.top = pos[1] + 'px';
}

function contenu(i) {
    const etape = ETAPES[i], n = ETAPES.length;
    const points = ETAPES.map((_, k) => '<span class="tuto-point' + (k < i ? ' fait' : k === i ? ' ici' : '') + '"></span>').join('');
    bulle.innerHTML =
        '<div class="tuto-etape">' + echapper(trad(ETAPES.titreVisite || 'Visite guidée')) + ' · ' + (i + 1) + ' / ' + n + '</div>' +
        '<h2 id="tuto-titre"></h2>' +
        '<p id="tuto-texte"></p>' +
        (etape.verifier ? '<p class="tuto-etat" id="tuto-etat" role="status"></p>' : '') +
        '<div class="tuto-points" aria-hidden="true">' + points + '</div>' +
        '<div class="tuto-boutons">' +
        (i > 0 ? '<button type="button" data-action="precedent">◀ ' + echapper(trad('Précédent')) + '</button>' : '') +
        (etape.montrer ? '<button type="button" data-action="montrer">' + echapper(trad('Montre-moi')) + '</button>' : '') +
        '<span class="espace"></span>' +
        '<button type="button" class="lien" data-action="quitter">' + echapper(trad('Quitter')) + '</button>' +
        '<button type="button" class="principal" data-action="suivant">' +
        echapper(trad(i === n - 1 ? 'Terminer' : 'Suivant')) + ' ▶</button>' +
        '</div>';
    $('#tuto-titre', bulle).textContent = etape.titre;
    $('#tuto-texte', bulle).textContent = etape.texte;
    if (window.traduirePage) window.traduirePage(bulle);
    etatFait = null;
    majEtat();
}

// Mission : etat de l'etape (« A vous de jouer » / « ✓ Bravo »), relu par surveiller().
let etatFait = null, ctxEtape = { lance: false, simuAvant: false };
// Un programme court (prenom qui defile) finit avant le prochain coup d'oeil de surveiller() : on retient donc aussi
// le clic qui LANCE la simulation (phase de capture : lu avant que bandeau.js ne la demarre).
document.addEventListener('click', e => {
    if (actif && ETAPES.mission && !simuLancee() && e.target.closest && e.target.closest('#tb-lancer, #run-sim')) ctxEtape.lance = true;
}, true);
function majEtat() {
    const etape = ETAPES[indice];
    const zoneEtat = bulle && $('#tuto-etat', bulle);
    if (!etape || !etape.verifier || !zoneEtat) return;
    const now = simuLancee();
    if (now && !ctxEtape.simuAvant) ctxEtape.lance = true;   // simulation (re)lancee pendant l'etape
    ctxEtape.simuAvant = now;
    let fait = false;
    try { fait = !!etape.verifier(ctxEtape); } catch (e) { fait = false; }
    if (fait === etatFait) return;
    etatFait = fait;
    zoneEtat.classList.toggle('fait', fait);
    zoneEtat.textContent = fait ? '✓ ' + trad(etape.bravo || 'Bravo, c\'est fait !') : trad('À vous de jouer…');
    const suivant = $('button.principal', bulle);
    if (suivant) { suivant.classList.toggle('pret', fait); if (fait && !saisieEnCours()) suivant.focus(); }   // ne pas couper une saisie
    const montrer = $('button[data-action="montrer"]', bulle);
    if (montrer) montrer.hidden = fait;
    placer();
}

function aller(i, direction) {
    if (i < 0 || i >= ETAPES.length) return;
    sens = direction || 1;
    refermerEtape();
    indice = i;
    retirerDecor();
    ctxEtape = { lance: false, simuAvant: simuLancee() };
    const etape = ETAPES[i];
    try { if (etape.avant) etape.avant(); } catch (erreur) { /* l'etape s'affiche quand meme */ }
    contenu(i);
    // Les panneaux mettent un instant a s'ouvrir : on place la bulle (et le decor) apres leur mise en page. Une zone
    // absente (simulation masquee...) fait sauter l'etape, dans le sens de la visite.
    setTimeout(() => {
        if (indice !== i || !actif) return;
        const c = cibleDe(etape);
        if (etape.cible && !c) {
            const j = i + sens;
            if (j >= 0 && j < ETAPES.length) { aller(j, sens); return; }
        }
        if (c && c.closest && (c.closest('#ia-panneau') || c.closest('.blocklyToolbox'))) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        appliquerDecor(etape);
        placer();
        const b = $('button.principal', bulle); if (b) b.focus();
    }, 180);
    placer();
    setTimeout(placer, 450);
}

function surveiller() {
    if (!actif) return;
    majEtat();
    placer();
}

function demarrer(parcours) {
    if (actif) return;
    ETAPES = parcours || ETAPES_GENERAL;
    if (!voile) creer();
    // Mission : la page reste utilisable (pas de voile), le cadre eclaire n'assombrit presque pas.
    document.body.classList.toggle('tuto-mission', !!ETAPES.mission);
    etatDepart = ['btn-vue-console', 'btn-vue-simu', 'btn-vue-code'].map(id => [id, panneauOuvert(id)]);
    actif = true;
    document.body.classList.add('tuto-actif');
    voile.style.display = ETAPES.mission ? 'none' : 'block';
    bulle.style.display = 'block';
    minuteur = setInterval(surveiller, 400);
    aller(0, 1);
}

function arreter() {
    if (!actif) return;
    actif = false;
    clearInterval(minuteur);
    refermerEtape();
    retirerDecor();
    if (window.fermerPanneauIA) { try { window.fermerPanneauIA(); } catch (e) { /* rien */ } }
    // Les panneaux ouverts par la visite se referment ; ceux que l'eleve avait ouverts restent.
    (etatDepart || []).forEach(([id, ouvertAvant]) => {
        const b = bouton(id);
        if (b && !ouvertAvant && !b.classList.contains('inactif')) b.click();
    });
    document.body.classList.remove('tuto-actif', 'tuto-mission');
    voile.style.display = spot.style.display = bulle.style.display = 'none';
}

// Seule entree : menu Aide. (Re)demarre toujours la visite depuis le debut.
const btnMenu = bouton('tuto-menu-btn');
if (btnMenu) btnMenu.addEventListener('click', () => { arreter(); demarrer(ETAPES_GENERAL); });
const btnMenuConsole = bouton('tuto-console-menu-btn');
if (btnMenuConsole) btnMenuConsole.addEventListener('click', () => { arreter(); demarrer(ETAPES_CONSOLE); });
const btnMenuClicDroit = bouton('tuto-clicdroit-menu-btn');
if (btnMenuClicDroit) btnMenuClicDroit.addEventListener('click', () => { arreter(); demarrer(ETAPES_CLIC_DROIT); });
const btnMenuTransfert = bouton('tuto-transfert-menu-btn');
if (btnMenuTransfert) btnMenuTransfert.addEventListener('click', () => { arreter(); demarrer(ETAPES_TRANSFERT); });
// « Mon premier programme » : commence sur une zone vide (avec accord si des blocs y sont ; Ctrl+Z les rend).
const btnMenuMission = bouton('tb-mission');
if (btnMenuMission) {
    btnMenuMission.disabled = false;
    btnMenuMission.removeAttribute('title');
    btnMenuMission.addEventListener('click', () => {
        arreter();
        const w = ws();
        if (w && w.getAllBlocks(false).length) {
            if (!confirm(trad('La visite « Mon premier programme » commence sur une zone vide : les blocs actuels seront retirés (Ctrl+Z pour les retrouver). Continuer ?'))) return;
            if (window.simuEnCours) { const l = bouton('tb-lancer'); if (l) l.click(); }
            w.clear();
        }
        demarrer(ETAPES_MISSION);
    });
}
const btnMenuIA = bouton('tuto-ia-menu-btn');
if (btnMenuIA) btnMenuIA.addEventListener('click', () => { arreter(); demarrer(ETAPES_IA); });
window.addEventListener('resize', () => { placer(); if (actif) appliquerDecor(ETAPES[indice]); });
// Clavier pendant une visite : fleches pour avancer et reculer.
// Pendant une mission, l'eleve se sert du clavier (prenom, nombres) : les fleches ne changent pas d'etape.
const saisieEnCours = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
document.addEventListener('keydown', e => {
    if (!actif || ETAPES.mission) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); if (indice < ETAPES.length - 1) aller(indice + 1, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); aller(indice - 1, -1); }
}, true);
// Echap arrete la visite, SAUF s'il sert a fermer autre chose (menu contextuel, fiche d'un bloc) : phase de capture,
// pour lire l'etat avant que ces elements ne se ferment.
document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !actif) return;
    if (menuContextuel() || ficheOuverte()) return;
    if (ETAPES.mission && (saisieEnCours() || document.querySelector('.blocklyWidgetDiv:not(:empty), .blocklyDropDownDiv[style*="display: block"]'))) return;
    arreter();
}, true);

// ---------- message d'accueil : propose de « visiter » le menu Aide ----------
// Affiche a chaque demarrage, sous le bouton Aide, sauf si l'utilisateur a coche « Ne plus
// afficher ». Cliquer « Ouvrir le menu Aide » ouvre le menu et fait clignoter les visites.
const CLE_ACCUEIL = 'tuto-accueil-masque';
function accueilMasque() { try { return localStorage.getItem(CLE_ACCUEIL) === '1'; } catch (e) { return false; } }
function memoriserAccueilMasque() { try { localStorage.setItem(CLE_ACCUEIL, '1'); } catch (e) { /* stockage indisponible */ } }

let accueil = null;
function placerAccueil() {
    const cible = bouton('menu-aide-btn');
    if (!accueil || !cible) return;
    const r = cible.getBoundingClientRect();
    accueil.style.left = Math.max(8, Math.min(r.left, window.innerWidth - accueil.offsetWidth - 8)) + 'px';
    accueil.style.top = (r.bottom + 14) + 'px';
    const fleche = $('#tuto-accueil-fleche', accueil);
    if (fleche) fleche.style.left = Math.max(12, r.left + r.width / 2 - parseFloat(accueil.style.left) - 8) + 'px';
}
function fermerAccueil() {
    if (!accueil) return;
    if ($('#tuto-accueil-masquer', accueil).checked) memoriserAccueilMasque();
    accueil.remove();
    accueil = null;
    const cible = bouton('menu-aide-btn');
    if (cible) cible.classList.remove('tuto-clignote');
    window.removeEventListener('resize', placerAccueil);
}
function mettreEnAvantEntrees() {
    const entrees = ['tuto-menu-btn', 'tuto-ia-menu-btn', 'tuto-console-menu-btn', 'tuto-clicdroit-menu-btn'].map(bouton).filter(Boolean);
    entrees.forEach(e => e.classList.add('tuto-clignote'));
    const arret = () => entrees.forEach(e => e.classList.remove('tuto-clignote'));
    entrees.forEach(e => e.addEventListener('click', arret, { once: true }));
    const panneau = bouton('menu-aide-panneau');
    if (panneau) {
        const veille = setInterval(() => { if (!panneau.classList.contains('visible')) { arret(); clearInterval(veille); } }, 500);
    }
}
function afficherAccueil() {
    if (accueil || actif || accueilMasque() || !bouton('menu-aide-btn')) return;
    if (document.documentElement.dataset.editeur) return;   // multi-editeur radio : pas d'accueil dans chaque carte
    accueil = document.createElement('div');
    accueil.id = 'tuto-accueil';
    accueil.setAttribute('role', 'dialog');
    accueil.innerHTML =
        '<span id="tuto-accueil-fleche"></span>' +
        '<h4>Bienvenue</h4>' +
        '<p>Des <b>visites guidées</b> vous expliquent le logiciel pas à pas : visite générale, intelligence artificielle, ' +
        'console, clic droit et transfert sur la carte. Elles se trouvent dans le menu <b>Aide</b>. Voulez-vous le visiter ?</p>' +
        '<label id="tuto-accueil-label"><input type="checkbox" id="tuto-accueil-masquer"> Ne plus afficher ce message</label>' +
        '<div id="tuto-accueil-boutons">' +
        '<button id="tuto-accueil-plus-tard" class="btn-vue">Plus tard</button>' +
        '<button id="tuto-accueil-ouvrir" class="btn-vue pret">Ouvrir le menu Aide</button>' +
        '</div>';
    document.body.appendChild(accueil);
    placerAccueil();
    const cible = bouton('menu-aide-btn');
    cible.classList.add('tuto-clignote');
    window.addEventListener('resize', placerAccueil);
    $('#tuto-accueil-plus-tard', accueil).addEventListener('click', fermerAccueil);
    $('#tuto-accueil-ouvrir', accueil).addEventListener('click', e => {
        e.stopPropagation();                         // sinon le clic « hors menu » le refermerait aussitot
        fermerAccueil();
        const panneau = bouton('menu-aide-panneau');
        if (panneau && !panneau.classList.contains('visible')) cible.click();
        mettreEnAvantEntrees();
    });
    // Ouvrir le menu soi-meme vaut reponse : le message n'a plus lieu d'etre.
    cible.addEventListener('click', () => fermerAccueil(), { once: true });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && accueil) fermerAccueil(); });
setTimeout(afficherAccueil, 1200);

window.tutoTest = { cibleDe, demarrer, arreter, aller, ETAPES_GENERAL, ETAPES_IA, ETAPES_CONSOLE, ETAPES_CLIC_DROIT, ETAPES_TRANSFERT, ETAPES_MISSION, etapes: () => ETAPES, etat: () => ({ actif, indice, accueil: !!accueil }), categorie, afficherAccueil, fermerAccueil, CLE_ACCUEIL };
