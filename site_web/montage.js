// montage.js — vue « montage » du simulateur : la micro:bit enfichee dans sa carte d'extension
// (Grove Shield v2.0 ou BitMaker V2 de Seeed, au choix, ou carte moteurs DFRobot DFR0548 ou ELECFREAKS Motor:bit),
// les modules du programme
// disposes autour et relies par leurs cables.
//
// Ou s'affiche le montage : toujours dans la colonne du simulateur (micro:bit seule sans bloc d'extension), dans une
// vue qu'on zoome et deplace comme la zone des blocs (echelle fixe, molette, Recentrer / + / −, nov. 2026) ;
// « Agrandir » ouvre la meme scene par-dessus la zone de blocs. Une seule scene, deplacee d'un endroit a l'autre.
//
// Le montage montre OU chaque module est branche, d'apres les blocs poses, et ce que font les
// actionneurs pendant la simulation (moteurs, servos, LED, buzzer, relais, ecrans) : il recopie ce
// qu'affiche la liste « Peripheriques » (majVivant), qui garde les curseurs des capteurs. La carte micro:bit n'est pas copiee : #microbit-board est
// deplace dans le montage a l'ouverture et remis a sa place a la fermeture, avec ses
// identifiants et ses ecouteurs (broches, logo, boutons A et B, LED).
//
// Proportions : la micro:bit (52 mm) fait 280 unites, soit 5,4 unites par mm ; la carte Grove
// (72 mm x 72 mm) en fait 388. La Grove Shield v2.0 suit les photos du fabricant (ports, pastilles,
// connecteur), la BitMaker V2 (57 x 70 mm) la photo de dessus du fabricant, la DFR0548 le schema « Board
// Overview » de DFRobot, tournee d'un demi-tour pour que la micro:bit reste a l'endroit.

import { K_MODULE, DESSINS_MODULES, HUB_PRISES, MUX_PRISES, HUB_BAS_PRISE, COULEURS_LED, defsModules, allumerLed, allumerRelais, allumerBouton, allumerInterrupteur, allumerLumiere, allumerPir, allumerPotentiometre, allumerJoystick, allumerBarreLed, allumerQuatreDigits, allumerRuban, allumerLcdRgb, allumerGestes, allumerServo, NB_CHAINE_DESSINEES } from './modules-dessins.js';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const LARGEUR = 1000;                                   // largeur de la scene, en unites
const CARTE = { x: 360, y: 20, l: 280, h: 230 };        // place de la micro:bit dans la scene
const FENTE_GROVE = { x: 344, y: 226, l: 312, h: 58 };  // connecteur de la Grove Shield v2.0 (35 a 46 mm du haut)
const MODULE = { l: 170, h: 74 };                       // zone de dessin d'un module (hors libelles)

// ---------- Couleurs des fils ----------
const GROVE = ['#f2c230', '#f4f4f4', '#d63a2f', '#1b1b1b'];   // jaune SIG1, blanc SIG2, rouge VCC, noir GND
const F = { jaune: '#f2c230', blanc: '#f4f4f4', rouge: '#d63a2f', noir: '#1b1b1b',
            orange: '#f08a24', marron: '#6d4026', bleu: '#3a7bd5', rose: '#e58fb5', vert: '#2e9b4f' };

// ---------- Modules reconnus dans le programme ----------
// champs : listes deroulantes de broches du bloc ; i2c : module branche sur le bus I2C.
const MODULES = [
    { motif: /^grove_led_(etat|luminosite)$/,  nom: 'LED',                   champs: ['BROCHE'], picto: 'led' },
    { motif: /^grove_ruban_definir$/,         nom: 'Ruban RGB',             champs: ['BROCHE'], picto: 'ruban', large: true },
    { motif: /^grove_4d_definir$/,            nom: 'Afficheur 4 digits',    champs: ['CLK', 'DIO'], picto: '4d', large: true },
    // Blocs d'usage sans leur bloc « définir » (dec. 2026) : le programme marche quand meme, avec les broches par defaut
    // du pilote (un.js : _Afficheur4(pin0, pin1), NeoPixel(pin1, 16), DHT sur pin1). Le montage les dessine la ; avec
    // le bloc « définir », c'est lui qui donne les broches et ces entrees sont ignorees.
    { motif: /^grove_4d_(nombre|pendant|chiffre|points|luminosite|effacer)$/, nom: 'Afficheur 4 digits', picto: '4d', large: true,
      defaut: ['pin0', 'pin1'], definir: 'grove_4d_definir' },
    { motif: /^grove_ruban_(couleur|effacer|couleur_index|effacer_index|perso|perso_index|luminosite)$/, nom: 'Ruban RGB', picto: 'ruban',
      large: true, defaut: ['pin1'], definir: 'grove_ruban_definir' },
    // LED RGB (dec. 2026) : cle « picto|broche » dans « Peripheriques » (un.js, dessinerLedsRgb)
    { motif: /^grove_ledrgb_/,                nom: 'LED RGB',               champs: ['BROCHE'], picto: 'ledrgb' },
    { motif: /^grove_baton_/,                 nom: 'Bâton RGB',             champs: ['BROCHE'], picto: 'baton', large: true },
    { motif: /^grove_chaine_/,                nom: 'LED RGB chaînable',     champs: ['PORT'], picto: 'ledchaine', large: true },
    { motif: /^grove_infrarouge_/,            nom: 'Capteur infrarouge',    champs: ['BROCHE'], picto: 'infrarouge' },
    { motif: /^grove_ultrason_/,              nom: 'Ultrasons',             champs: ['BROCHE'], picto: 'ultrason', large: true },
    { motif: /^grove_joystick_(valeur|bouton)$/, nom: 'Joystick',           champs: ['BROCHE'], picto: 'joystick' },
    { motif: /^grove_joystick_direction$/,    nom: 'Joystick',              champs: ['X', 'Y'], picto: 'joystick' },
    { motif: /^grove_potentiometre$/,         nom: 'Potentiomètre',         champs: ['BROCHE'], picto: 'pot' },
    { motif: /^grove_bouton_/,                nom: 'Bouton poussoir',       champs: ['BROCHE'], picto: 'bouton' },
    { motif: /^grove_inter_/,                 nom: 'Interrupteur',          champs: ['BROCHE'], picto: 'inter' },
    { motif: /^grove_lumiere$/,               nom: 'Capteur de lumière',    champs: ['BROCHE'], picto: 'lumiere' },
    { motif: /^grove_pir$/,                   nom: 'Détecteur de mouvement', champs: ['BROCHE'], picto: 'pir' },
    { motif: /^grove_coeur_/,                 nom: 'Capteur cardiaque',     champs: ['BROCHE'], picto: 'coeur', large: true },
    { motif: /^grove_buzzer_/,                nom: 'Buzzer',                champs: ['BROCHE'], picto: 'buzzer' },
    { motif: /^grove_mp3_/,                   nom: 'Lecteur MP3-V3',           champs: ['PORT'], picto: 'mp3', large: true },
    { motif: /^grove_relais$/,                nom: 'Relais',                champs: ['BROCHE'], picto: 'relais' },
    { motif: /^grove_dht11_definir$/,         nom: 'DHT11',                 champs: ['BROCHE'], picto: 'dht11' },
    { motif: /^grove_dht22_definir$/,         nom: 'DHT22',                 champs: ['BROCHE'], picto: 'dht22' },
    { motif: /^grove_dht11_mesure$/,          nom: 'DHT11',                 picto: 'dht11', defaut: ['pin1'], definir: 'grove_dht11_definir' },
    { motif: /^grove_dht22_mesure$/,          nom: 'DHT22',                 picto: 'dht22', defaut: ['pin1'], definir: 'grove_dht22_definir' },
    { motif: /^grove_barre_/,                 nom: 'Bargraphe',             champs: ['PORT'], picto: 'barre', large: true },
    { motif: /^servo_/,                       nom: 'Servomoteur',           champs: ['BROCHE'], picto: 'servo', servo: true },
    { motif: /^grove_oled_/,                  nom: 'Écran OLED',            i2c: true, picto: 'oled', large: true },
    { motif: /^grove_lcd_/,                   nom: 'Écran LCD 16×2',        i2c: true, picto: 'lcd', large: true },
    { motif: /^grove_lcdrgb_/,                nom: 'Écran LCD RGB',         i2c: true, picto: 'lcdrgb', large: true },
    { motif: /^grove_bmp280$/,                nom: 'Capteur de pression',   i2c: true, picto: 'bmp280' },
    { motif: /^grove_sgp30$/,                 nom: 'Capteur COV',           i2c: true, picto: 'sgp30' },
    { motif: /^grove_rtc_/,                   nom: 'Horloge RTC',           i2c: true, picto: 'rtc' },
    { motif: /^grove_pca_/,                   nom: 'Carte servos PCA9685',  i2c: true, picto: 'servo16', large: true },
    { motif: /^grove_gestes_/,                nom: 'Capteur de gestes',     i2c: true, picto: 'paj7620' },
    { motif: /^grove_th_/,                    nom: 'Température, humidité', i2c: true, picto: 'dht20' },
    { motif: /^grove_couleur_/,               nom: 'Capteur de couleur',    i2c: true, picto: 'couleur' },
    { motif: /^grove_moteur_/,                nom: 'Pilote de moteurs I2C', i2c: true, picto: 'pilote' },
    { motif: /^grove_scd30_/,                 nom: 'Capteur CO₂ SCD30',     i2c: true, picto: 'scd30', large: true },
    { motif: /^grove_scd41_/,                 nom: 'Capteur CO₂ SCD41',     i2c: true, picto: 'scd41' },
    { motif: /^grove_mux_/,                   nom: 'Multiplexeur I2C',      i2c: true, picto: 'mux', large: true },
];
// Cartes Kitronik reliees par des fils (bloc « cabler » ou cablage automatique, un.js : window.kitronikCables) ;
// enfichees sur la micro:bit, elles n'ont pas de cable a dessiner.
// Plusieurs exemplaires (dec. 2026) : cle « ext + n » (stopbit2, lampbit3...), meme dessin ; l'etat de l'exemplaire n est
// lu dans les copies « -n » de « Peripheriques » (data-v, LECTEURS[ext]).
// Adresses I2C des modules (pilotes de un.js). Deux modules differents a la meme adresse ne peuvent pas fonctionner
// sur le meme bus : LCD 16x2 et LCD RGB (0x3E), LCD RGB (retroeclairage) et SCD41 (0x62).
const ADRESSES_I2C = {
    'Écran OLED': ['0x3C'], 'Écran LCD 16×2': ['0x3E'], 'Écran LCD RGB': ['0x3E', '0x62'], 'Capteur de pression': ['0x77'],
    'Capteur COV': ['0x58'], 'Horloge RTC': ['0x68'], 'Carte servos PCA9685': ['0x7F'], 'Capteur de gestes': ['0x73'],
    'Température, humidité': ['0x38'], 'Capteur de couleur': ['0x10'], 'Pilote de moteurs I2C': ['0x60', '0x65'],
    'Capteur CO₂ SCD30': ['0x61'], 'Capteur CO₂ SCD41': ['0x62'], 'Multiplexeur I2C': ['0x70'],
};
/** Canal du multiplexeur I2C (bloc « sur le canal … du multiplexeur I2C ») qui contient le bloc b, sinon undefined :
    le module est alors branche sur ce canal, et non sur le bus de la carte (dec. 2026). */
function canalMux(b) {
    for (let p = b.getSurroundParent(); p; p = p.getSurroundParent()) if (p.type === 'grove_mux_canal') return Number(p.getFieldValue('CANAL'));
    return undefined;
}
const KITRONIK_MONTAGE = { stopbit: { nom: 'STOP:bit', picto: 'stopbit', champs: ['ROUGE', 'ORANGE', 'VERT'] },
                           lampbit: { nom: 'LAMP:bit', picto: 'lampbit', champs: ['LAMPE', 'CAPTEUR'] },
                           accessbit: { nom: 'ACCESS:bit', picto: 'accessbit', champs: ['SERVO', 'BUZZER'] } };
const baseExt = ext => String(ext).replace(/\d+$/, '');
const numeroExt = ext => Number((/(\d+)$/.exec(ext) || [0, 1])[1]);
const idN = (id, n) => (Number(n) > 1 ? id + '-' + Number(n) : id);
const numeroBloc = b => (window.numeroModule ? window.numeroModule(b) : '1');
/** Bloc commun « moteur C.C. » (un.js, dec. 2026) vu comme le bloc de la carte choisie (dfr_moteur, motorbit_moteur...). */
const typeBloc = b => (window.typeEquivalentMcc ? window.typeEquivalentMcc(b) : b.type);
const BLOC_EXTENSION = /^(grove_|servo_|dfr_|motorbit_|mcc_|iotbit_|carte_|bitmaker_|pergola_|portail_|porte_|(stopbit|lampbit|accessbit)_cablage$)/;
// Lecteur de l'etat en direct (majVivant) quand il differe du dessin : plusieurs capteurs partagent le dessin « puce ».
const VIVANT = {
    'Capteur de pression': 'pression', 'Capteur COV': 'cov', 'Capteur de gestes': 'gestes', 'Température, humidité': 'th',
    'DHT11': 'th', 'DHT22': 'th', 'Capteur CO₂ SCD30': 'co2', 'Capteur CO₂ SCD41': 'co2', 'Horloge RTC': 'rtc',
    'Capteur de couleur': 'couleur', 'Capteur de lumière': 'lumiere', 'Ultrasons': 'ultrason', 'Potentiomètre': 'pot',
    'Détecteur de mouvement': 'pir', 'Bouton poussoir': 'bouton', 'Interrupteur': 'inter', 'Joystick': 'joystick', 'Carte servos PCA9685': 'servo16',
};

// ---------- Cartes d'extension ----------
// Chaque point de branchement donne l'origine des fils (x, y), leur direction de sortie (d)
// et l'ecart entre fils voisins le long du connecteur (pas, dans le sens perpendiculaire).
// Grove Shield v2.0 relevee sur les photos du fabricant : carte noire 72 x 72 mm (x 306 a 694, y 39 a 427)
// echancree en haut entre deux oreilles, micro:bit couchee sur la moitie haute et enfichee dans le connecteur
// du milieu, 4 ports Grove alignes en bas et ouverts vers le bas, 8 pastilles pour pinces crocodile sur les bords.
const GROVE_PCB = { x: 306, y: 39, l: 388, oreille: 58, encoche: 65 };
const PORTS_GROVE = {
    'I2C':    { x: 388, y: 404, d: [0, 1] }, 'P0/P14': { x: 462, y: 404, d: [0, 1] },
    'P1/P15': { x: 536, y: 404, d: [0, 1] }, 'P2/P16': { x: 611, y: 404, d: [0, 1] },
};
const PORT_DE_BROCHE = { pin0: 'P0/P14', pin14: 'P0/P14', pin1: 'P1/P15', pin15: 'P1/P15', pin2: 'P2/P16', pin16: 'P2/P16' };
// Pastilles (pinces crocodile ou fiches banane 4 mm) : GND, P8, P12, P13 a gauche ; 3V3, P0, P1, P2 a droite.
const PASTILLES_GROVE = {
    GND: { x: 322, y: 57, d: [-1, 0] },  P8: { x: 322, y: 115, d: [-1, 0] },
    P12: { x: 322, y: 355, d: [-1, 0] }, P13: { x: 322, y: 406, d: [-1, 0] },
    '3V3': { x: 678, y: 57, d: [1, 0] }, P0: { x: 678, y: 115, d: [1, 0] },
    P1: { x: 678, y: 355, d: [1, 0] },   P2: { x: 678, y: 406, d: [1, 0] },
};
const Y_SOUS_GROVE = 446;   // passage du fil 3V3 sous la carte, vers les modules de gauche

// BitMaker V2 relevee sur la photo de dessus du fabricant (114992653_front-05 : carte de 563 x 692 px pour
// 57 x 70 mm) ; chaque cote se convertit directement depuis les pixels de la photo. Carte noire, connecteur
// de la micro:bit a 13,5 mm du haut, 3 ports Grove a gauche (P8, I2C, P15) et 3 a droite (~P0, ~P1, ~P2),
// 4 LED RGB sur P13 en losange, 5 pastilles pour pinces crocodile en bas (0, 1, 2, VCC, GND).
const BM = { x: 346.5, y: 154, k: 307 / 563, ox: 418, oy: 186 };
const bx = px => BM.x + (px - BM.ox) * BM.k, by = py => BM.y + (py - BM.oy) * BM.k;
const BM_BAS = by(878);
const FENTE_BITMAKER = { x: bx(400), y: by(320), l: (1000 - 400) * BM.k, h: (390 - 320) * BM.k };
// Ports : centre vertical sur la photo, cote, signaux 1 et 2 (fils jaune et blanc), noms des fils de haut en bas.
const PORTS_BITMAKER = {
    'P8':  { cy: 467.5, g: true,  sig: ['pin8', 'pin14'], fils: ['GND', 'VCC', 'P14', 'P8'] },
    'I2C': { cy: 597.5, g: true,  sig: [],                fils: ['GND', 'VCC', 'SDA', 'SCL'] },
    'P15': { cy: 727.5, g: true,  sig: ['pin15', 'pin16'], fils: ['GND', 'VCC', 'P16', 'P15'] },
    '~P0': { cy: 467.5, g: false, sig: ['pin0', 'pin1'],  fils: ['~P0', '~P1', 'VCC', 'GND'] },
    '~P1': { cy: 597.5, g: false, sig: ['pin1', 'pin2'],  fils: ['~P1', '~P2', 'VCC', 'GND'] },
    '~P2': { cy: 727.5, g: false, sig: ['pin2', 'pin12'], fils: ['~P2', 'P12', 'VCC', 'GND'] },
};
// Port d'une broche seule : celui ou elle est le signal 1 (fil jaune).
const PORT_BITMAKER_DE_BROCHE = { pin8: 'P8', pin14: 'P8', pin15: 'P15', pin16: 'P15', pin0: '~P0', pin1: '~P1', pin2: '~P2', pin12: '~P2' };

/** Les 4 fils d'un port de la BitMaker, dans l'ordre de la serigraphie (de haut en bas, pas de 20 px sur la photo). */
function filsPortBitmaker(nom) {
    const p = PORTS_BITMAKER[nom];
    const x = p.g ? bx(403) : bx(998), d = [p.g ? -1 : 1, 0];
    const signal1 = p.fils[p.g ? 3 : 0];
    const couleur = f => f === 'GND' ? F.noir : f === 'VCC' ? F.rouge : f === signal1 ? F.jaune : F.blanc;
    return p.fils.map((f, i) => ({ x, y: by(p.cy + (i - 1.5) * 20), d, c: couleur(f) }));
}

function branchementBitmaker(pins, unCable) {
    // Un port qui porte toutes les broches du module (joystick X/Y sur ~P0, par exemple), sinon un cable par port.
    const entier = Object.keys(PORTS_BITMAKER).find(n => PORTS_BITMAKER[n].sig[0] === pins[0] &&
                                                         pins.every(b => PORTS_BITMAKER[n].sig.includes(b)));
    const ports = entier ? [entier] : [...new Set(pins.map(b => PORT_BITMAKER_DE_BROCHE[b]).filter(Boolean))];
    const sans = pins.filter(b => !PORT_BITMAKER_DE_BROCHE[b]).map(b => 'P' + b.slice(3));
    const res = { fils: ports.flatMap(filsPortBitmaker), etiquette: ports.concat(sans).join(' + '),
                  // Port et broches : sur cette carte, P1 et P2 sortent chacune sur deux ports.
                  occupe: ports.map(n => 'port ' + n).concat(pins) };
    if (sans.includes('P13')) res.alerte = 'P13 réservée aux LED de la carte';
    else if (sans.length) res.alerte = sans.join(', ') + ' sans port sur cette carte';
    // Module a un seul cable Grove (lecteur MP3, barre de LED) : ses deux broches doivent etre sur le meme port.
    else if (unCable && !entier && pins.length > 1) res.alerte = 'deux broches sur deux ports : choisir un port de la carte';
    return res;
}

// DFR0548 relevee sur le schema « Board Overview » du wiki DFRobot (750 x 673 px, carte de x 100 a 642 et de
// y 37 a 662). Sur la carte, le connecteur de la micro:bit est en bas : on la tourne d'un demi-tour (connecteur
// en haut, sous la micro:bit qui reste lisible), les inscriptions restant redessinees a l'endroit. Apres le
// demi-tour : bornier M1 a M4 en bas, alimentation, prise jack et interrupteur a gauche, broches de la micro:bit
// (P, 3V3, GND), servos (S, VIN, GND) et I2C a droite.
const DFR = { x: 344, y: 161, k: 312 / 542, ox: 642, oy: 662 };
const dx = px => DFR.x + (DFR.ox - px) * DFR.k, dy = py => DFR.y + (DFR.oy - py) * DFR.k;
const DFR_BAS = dy(37);
const FENTE = { x: dx(640), y: dy(545), l: 540 * DFR.k, h: 50 * DFR.k };
// Vis du bornier (pixels du schema) : la borne + de chaque moteur, puis la borne -.
const VIS_DFR = { 1: [538, 490], 2: [442, 394], 3: [346, 298], 4: [250, 202] };
const NOMS_VIS_DFR = { 1: ['1A+', '1A-'], 2: ['1B+', '1B-'], 3: ['2A+', '2A-'], 4: ['2B+', '2B-'] };
// Rangees de broches : ordonnee de chaque rangee sur le schema (pas de 24,3 px).
const yRangDfr = i => 432.3 - i * 24.33;
const GPIO_DFR = { P0: yRangDfr(0), P1: yRangDfr(1), P2: yRangDfr(2), P8: yRangDfr(3), P12: yRangDfr(4),
                   P13: yRangDfr(5), P14: yRangDfr(6), P15: yRangDfr(7), P16: yRangDfr(8) };
const COLONNES_GPIO = { S: 157, V: 133, G: 110 }, COLONNES_SERVO = { S: 268, V: 245, G: 220 };
const I2C_DFR = { C: 157, D: 133, V: 205, G: 181 };   // ordonnees des rangees ; broches prises a x 110

/** Fils d'une rangee a 3 broches (signal, V, G) vers la droite. */
function filsRangeeDfr(colonnes, y, couleurs) {
    return ['S', 'V', 'G'].map((c, i) => ({ x: dx(colonnes[c]), y: dy(y), d: [1, 0], c: couleurs[i] }));
}

// Motor:bit V1.6 relevee sur le dessin cote du wiki ELECFREAKS (carte blanche de 60 x 47,5 mm, de x 222 a 578 et
// de y 148 a 432 sur le dessin) : connecteur de la micro:bit en haut (pas de demi-tour), bornier bleu des moteurs a
// gauche (M1+, M1-, M2-, M2+), buzzer sur P0, broches G-3V3-S (P3 a P7, P9 a P11) et G-VCC-S (P13 a P16, P19 et P20,
// I2C sur P19 = SCL et P20 = SDA), alimentation 6 a 12 V et interrupteur a droite.
const MB = { x: 338.5, y: 228, k: 323 / 356, ox: 222, oy: 148 };
const mx = px => MB.x + (px - MB.ox) * MB.k, my = py => MB.y + (py - MB.oy) * MB.k;
const MB_BAS = my(432);
const FENTE_MOTORBIT = { x: mx(230), y: my(148), l: 340 * MB.k, h: 37 * MB.k };
const VIS_MOTORBIT = { 1: [222, 247], 2: [308, 283] };   // vis + puis - de chaque moteur (ordonnees sur le dessin)
const GAUCHE_MOTORBIT = [3, 4, 5, 6, 7, 9, 10, 11], DROITE_MOTORBIT = [13, 14, 15, 16, 19, 20];
const xBrocheMotorbit = n => GAUCHE_MOTORBIT.includes(n) ? 287 + GAUCHE_MOTORBIT.indexOf(n) * 15.2 : 487 + DROITE_MOTORBIT.indexOf(n) * 15;
const RANGS_MOTORBIT = { S: 257, V: 271, G: 285 };
const RESERVEES_MOTORBIT = { 1: 'M1', 8: 'M1', 2: 'M2', 12: 'M2' };

/** Fils d'une broche de la Motor:bit : a gauche ils descendent vers les modules du bas, a droite ils partent a droite. */
function filsBrocheMotorbit(n, couleurs) {
    const x = xBrocheMotorbit(n), gauche = GAUCHE_MOTORBIT.includes(n);
    return ['S', 'V', 'G'].map((r, i) => ({ x: mx(x) + (gauche ? (i - 1) * 3 : 0), y: my(RANGS_MOTORBIT[r]),
                                            d: gauche ? [0, 1] : [1, 0], c: couleurs[i] }));
}
function filsI2cMotorbit() {
    // P19 = SCL (fil jaune), P20 = SDA (blanc), alimentation prise sur la rangee VCC / GND de P19.
    return [{ x: mx(xBrocheMotorbit(19)), y: my(RANGS_MOTORBIT.S), d: [1, 0], c: F.jaune },
            { x: mx(xBrocheMotorbit(20)), y: my(RANGS_MOTORBIT.S), d: [1, 0], c: F.blanc },
            { x: mx(xBrocheMotorbit(19)), y: my(RANGS_MOTORBIT.V), d: [1, 0], c: F.rouge },
            { x: mx(xBrocheMotorbit(19)), y: my(RANGS_MOTORBIT.G), d: [1, 0], c: F.noir }];
}
function branchementMotorbit(pins, servo) {
    const fils = [], noms = pins.map(p => 'P' + p.slice(3));
    let alerte = '';
    pins.forEach((p, i) => {
        const n = Number(p.slice(3));
        if (RESERVEES_MOTORBIT[n]) { alerte = 'P' + n + ' : moteur ' + RESERVEES_MOTORBIT[n]; return; }
        if (n === 0) { alerte = 'P0 : buzzer de la carte'; return; }
        if (!GAUCHE_MOTORBIT.includes(n) && !DROITE_MOTORBIT.includes(n)) { alerte = 'P' + n + ' absente de la carte'; return; }
        const rang = filsBrocheMotorbit(n, [servo ? F.orange : (fils.length ? F.blanc : F.jaune), F.rouge, servo ? F.marron : F.noir]);
        fils.push(...(fils.length ? rang.slice(0, 1) : rang));
    });
    return { fils, etiquette: noms.join(' + '), occupe: noms, alerte };
}

// IoT:bit (ELECFREAKS EF03426, nov. 2026) relevee sur la photo de dessus du fabricant (carte de 71 x 63 mm, de x 192 a
// 606 et de y 120 a 475 sur la photo) : fente bleue de la micro:bit (0, 1, 2, 3V, G), au-dessus prise USB, interrupteur
// ON, porte-pile CR1220, horloge DS1307, buzzer (P0) et module WiFi Ai-WB2-12F (RX = P8, TX = P12) ; en bas, rangees
// G/V/S : P1, P2, P3, P4, P6, P7, P9 a gauche, P10, P13, P14, P15, P16, P19 (SCL), P20 (SDA) a droite, connecteur I2C
// (G, V, 19, 20) au milieu. La micro:bit couvre le haut de la carte, comme sur les autres cartes du montage.
const IOT = { k: 0.9236, ox: 405, oy: 320 };
const ix = px => 500 + (px - IOT.ox) * IOT.k, iy = py => 228 + (py - IOT.oy) * IOT.k;
const IOT_BAS = iy(475);
const FENTE_IOTBIT = { x: ix(232), y: iy(320), l: (578 - 232) * IOT.k, h: (388 - 320) * IOT.k };
const GAUCHE_IOTBIT = [1, 2, 3, 4, 6, 7, 9], DROITE_IOTBIT = [10, 13, 14, 15, 16, 19, 20];
const xBrocheIotbit = n => GAUCHE_IOTBIT.includes(n) ? 220 + GAUCHE_IOTBIT.indexOf(n) * 15.2 : 494 + DROITE_IOTBIT.indexOf(n) * 15.2;
const RANGS_IOTBIT = { S: 428, V: 443, G: 458 };
const RESERVEES_IOTBIT = { 0: 'buzzer de la carte', 8: 'WiFi', 12: 'WiFi' };
const I2C_IOTBIT = { G: 380, V: 395, 19: 410, 20: 425 };   // colonnes du connecteur I2C (rangee du haut, y 428)

/** Fils d'une broche des rangees G/V/S de l'IoT:bit : ils descendent vers les modules du bas. */
function filsBrocheIotbit(n, couleurs) {
    const x = xBrocheIotbit(n);
    return ['S', 'V', 'G'].map((r, i) => ({ x: ix(x) + (i - 1) * 3, y: iy(RANGS_IOTBIT[r]), d: [0, 1], c: couleurs[i] }));
}
function filsI2cIotbit() {
    return [[19, F.jaune], [20, F.blanc], ['V', F.rouge], ['G', F.noir]].map(([col, c]) => ({ x: ix(I2C_IOTBIT[col]), y: iy(428), d: [0, 1], c }));
}
function branchementIotbit(pins, servo) {
    const fils = [], noms = pins.map(p => 'P' + p.slice(3));
    let alerte = '';
    pins.forEach(p => {
        const n = Number(p.slice(3));
        if (RESERVEES_IOTBIT[n] !== undefined) { alerte = 'P' + n + ' : ' + RESERVEES_IOTBIT[n]; return; }
        if (!GAUCHE_IOTBIT.includes(n) && !DROITE_IOTBIT.includes(n)) { alerte = 'P' + n + ' absente des rangées G V S'; return; }
        const rang = filsBrocheIotbit(n, [servo ? F.orange : (fils.length ? F.blanc : F.jaune), F.rouge, servo ? F.marron : F.noir]);
        fils.push(...(fils.length ? rang.slice(0, 1) : rang));
    });
    return { fils, etiquette: noms.join(' + '), occupe: noms, alerte };
}

// ---------- Lecture du programme ----------
function broches(bloc, champs) {
    const res = [];
    for (const c of champs || []) {
        const v = bloc.getFieldValue(c);
        if (v) for (const p of String(v).split(/\s*,\s*/)) if (!res.includes(p)) res.push(p);
    }
    return res;
}

/** Modules a dessiner, chacun avec ses fils : [{ nom, picto, large, etiquette, note, fils: [{x, y, d, c}] }]. */
/** Regles de la carte d'extension du montage, sans lire les modules (nov. 2026) : le cablage automatique des cartes
    Kitronik (un.js) s'en sert pour respecter les ports et broches de la carte choisie (BitMaker, Grove, Motor:bit,
    DFR0548), comme le dessin et « Cabler automatiquement ». Meme choix de carte que lireMontage. */
window.montageRegles = () => {
    const types = (window.workspace ? window.workspace.getAllBlocks(false) : [])
        .filter(b => b.isEnabled() && !(b.getInheritedDisabled && b.getInheritedDisabled())).map(typeBloc);
    const dfr = types.some(t => /^dfr_/.test(t));
    const parBloc = types.some(t => t === 'carte_bitmaker' || /^bitmaker_/.test(t)) ? 'bitmaker'
                  : types.includes('carte_grove_shield') ? 'grove' : '';
    const iotbit = !dfr && types.some(t => /^iotbit_/.test(t));
    const motorbit = !dfr && !iotbit && (types.some(t => /^motorbit_/.test(t)) || (!parBloc && choixCarte() === 'motorbit'));
    const bitmaker = !dfr && !iotbit && !motorbit && (parBloc ? parBloc === 'bitmaker' : choixCarte() === 'bitmaker');
    const carte = dfr ? 'dfr' : iotbit ? 'iotbit' : motorbit ? 'motorbit' : bitmaker ? 'bitmaker' : 'grove';
    const brancher = pins => iotbit ? branchementIotbit(pins, false) : dfr ? branchementDfr(pins, false) : motorbit ? branchementMotorbit(pins, false) :
                             bitmaker ? branchementBitmaker(pins) : branchementGrove(pins);
    // DFR0548 : seules ses rangees de broches existent (une autre broche n'aurait pas de fil).
    const valide = pins => !dfr || pins.every(p => GPIO_DFR['P' + p.slice(3)] !== undefined);
    return { carte, brancher, valide };
};

function lireMontage() {
    // Blocs desactives (hachures), ou poses dans un bloc desactive : ignores, comme dans le programme envoye a la carte.
    const blocs = (window.workspace ? window.workspace.getAllBlocks(false) : [])
        .filter(b => b.isEnabled() && !(b.getInheritedDisabled && b.getInheritedDisabled()));
    const types = blocs.map(typeBloc);
    const dfr = types.some(t => /^dfr_/.test(t));
    // Des blocs Motor:bit imposent cette carte, comme ceux de la DFR0548 (celle-ci l'emporte si les deux sont poses).
    // Bloc « carte d'extension : … » ou blocs des LED de la BitMaker (nov. 2026) : ils imposent leur carte, comme les blocs
    // de la DFR0548 et de la Motor:bit (qui l'emportent) ; sans eux, le choix du menu du montage.
    const parBloc = types.some(t => t === 'carte_bitmaker' || /^bitmaker_/.test(t)) ? 'bitmaker'
                  : types.includes('carte_grove_shield') ? 'grove' : '';
    // Blocs IoT:bit (nov. 2026) : ils imposent la carte IoT:bit (la micro:bit ne peut etre que dans une carte).
    const iotbit = !dfr && types.some(t => /^iotbit_/.test(t));
    const motorbit = !dfr && !iotbit && (types.some(t => /^motorbit_/.test(t)) || (!parBloc && choixCarte() === 'motorbit'));
    const imposee = dfr ? 'dfr' : iotbit ? 'iotbit' : types.some(t => /^motorbit_/.test(t)) ? 'motorbit' : parBloc;
    const bitmaker = !dfr && !iotbit && !motorbit && (parBloc ? parBloc === 'bitmaker' : choixCarte() === 'bitmaker');
    const cables = window.kitronikCables ? window.kitronikCables() : [];
    const utile = types.some(t => BLOC_EXTENSION.test(t)) || cables.length > 0;
    const modules = new Map();
    const ajouter = (cle, m) => { if (!modules.has(cle)) { m.id = cle; modules.set(cle, m); } };

    for (const b of blocs) {
        if (dfr && /^dfr_(moteur|moteur_arreter)$/.test(typeBloc(b))) {
            const n = b.getFieldValue('MOTEUR');
            if (!VIS_DFR[n]) continue;
            const [plus, moins] = VIS_DFR[n];
            ajouter('M' + n, { nom: 'Moteur C.C.', picto: 'moteur', large: true, etiquette: 'M' + n, occupe: ['M' + n], cle: n,
                fils: [{ x: dx(plus), y: dy(10), d: [0, 1], c: F.rouge }, { x: dx(moins), y: dy(10), d: [0, 1], c: F.noir }] });
            continue;
        }
        if (motorbit && /^motorbit_moteur(_arreter)?$/.test(typeBloc(b))) {
            const n = b.getFieldValue('MOTEUR');
            if (!VIS_MOTORBIT[n]) continue;
            const [plus, moins] = VIS_MOTORBIT[n];
            ajouter('MB' + n, { nom: 'Moteur C.C.', picto: 'moteur', large: true, etiquette: 'M' + n, occupe: ['M' + n], cle: n,
                zone: 'motorbit-moteurs',
                fils: [{ x: mx(222), y: my(plus), d: [-1, 0], c: F.rouge }, { x: mx(222), y: my(moins), d: [-1, 0], c: F.noir }] });
            continue;
        }
        if (dfr && b.type === 'dfr_pas_a_pas') {
            const paire = b.getFieldValue('PAIRE'), modele = b.getFieldValue('MODELE') === '42' ? '42BYGH' : '28BYJ-48';
            const [a, c] = paire === '2' ? [3, 4] : [1, 2];
            const couleurs = modele === '42BYGH' ? [F.noir, F.vert, F.rouge, F.bleu] : [F.orange, F.rose, F.jaune, F.bleu];
            const fils = [];
            [a, c].forEach((n, i) => { VIS_DFR[n].forEach((vis, j) => fils.push({ x: dx(vis), y: dy(10), d: [0, 1], c: couleurs[i * 2 + j] })); });
            ajouter('PAS' + paire, { nom: 'Pas à pas ' + modele, picto: 'pas', modele, cle: paire, etiquette: 'M' + a + ' + M' + c, occupe: ['M' + a, 'M' + c], fils });
            continue;
        }
        if (dfr && b.type === 'dfr_servo') {
            const n = Number(b.getFieldValue('SERVO'));
            ajouter('S' + n, { nom: 'Servomoteur', picto: 'servo', etiquette: 'S' + n, occupe: ['S' + n], cle: 'DFR S' + n,
                fils: filsRangeeDfr(COLONNES_SERVO, yRangDfr(n - 1), [F.orange, F.rouge, F.marron]) });
            continue;
        }
        // LED de la BitMaker (blocs bitmaker_led...) : soudees sur la carte, pas de module ni de cable (comme un ruban sur P13).
        if (/^bitmaker_led/.test(b.type)) {
            if (bitmaker) ajouter('ruban-carte', { nom: 'LED RGB', etiquette: 'LED de la carte (P13)', fils: [], surCarte: true, note: '' });
            continue;
        }
        // Kit pergola Technologie Services (dec. 2026) : servomoteur des lames, ruban de 10 LED et capteur de pluie, sur
        // les broches du kit (un.js : window.cablagePergola), branches comme des modules ordinaires.
        // Plusieurs exemplaires (dec. 2026) : un jeu de modules par pergola (ids « pergola-servo2 »...), numero dans la note.
        if (/^pergola_/.test(b.type)) {
            if (modules.has('pergola-servo')) continue;
            const nbP = window.nombreExemplaires ? window.nombreExemplaires('pergola') : 1;
            for (let n = 1; n <= nbP; n++) {
            const suf = n > 1 ? String(n) : '', numero = nbP > 1 ? 'pergola ' + n : '';
            const [servo, led, pluie] = window.cablagePergola ? window.cablagePergola(n) : ['pin2', 'pin1', 'pin0'];
            const brancher = (pins, estServo) => iotbit ? branchementIotbit(pins, estServo) : dfr ? branchementDfr(pins, estServo) :
                motorbit ? branchementMotorbit(pins, estServo) : bitmaker ? branchementBitmaker(pins) : branchementGrove(pins);
            // Cablage automatique (carte d'extension sans place pour P2, P1, P0) : signale sous chaque module.
            const auto = window.modeCablagePergola && window.modeCablagePergola(n) === 'auto';
            // Bloc « Pergola : câbler » pose : chaque module est relie a son menu (SERVO, LED, PLUIE), pour que « Cabler
            // automatiquement » (cablerTout) puisse le deplacer, comme les cartes Kitronik cablees par un bloc.
            const blocCablage = !auto && blocs.find(x => x.type === 'pergola_cablage' && numeroBloc(x) === String(n));
            const noter = (m, champ) => {
                m.note = [numero, m.note, auto ? 'câblage automatique' : ''].filter(Boolean).join(', ');
                if (blocCablage) Object.assign(m, { blocs: [blocCablage], champs: [champ] });
                return m;
            };
            ajouter('pergola-servo' + suf, noter(Object.assign({ nom: 'Servomoteur', picto: 'servo', pins: [servo], cle: 'P' + servo.slice(3), servo: true, vivant: 'servoPergola' + suf },
                brancher([servo], true)), 'SERVO'));
            ajouter('pergola-ruban' + suf, noter(Object.assign({ nom: 'Ruban RGB', picto: 'ruban', large: true, pins: [led], cle: 'P' + led.slice(3), nb: 10 },
                brancher([led], false)), 'LED'));
            ajouter('pergola-pluie' + suf, noter(Object.assign({ nom: 'Capteur de pluie', picto: 'pluie', pins: [pluie], cle: 'P' + pluie.slice(3) },
                brancher([pluie], false)), 'PLUIE'));
            }
            continue;
        }
        // Kit portail a bras articule (dec. 2026) : son servomoteur Grove, sur la broche du kit (un.js : window.cablagePortail).
        if (/^portail_/.test(b.type)) {
            if (modules.has('portail-servo')) continue;
            const nbP = window.nombreExemplaires ? window.nombreExemplaires('portail') : 1;
            for (let n = 1; n <= nbP; n++) {
            const suf = n > 1 ? String(n) : '';
            const [servo] = window.cablagePortail ? window.cablagePortail(n) : ['pin0'];
            const branche = iotbit ? branchementIotbit([servo], true) : dfr ? branchementDfr([servo], true) :
                motorbit ? branchementMotorbit([servo], true) : bitmaker ? branchementBitmaker([servo]) : branchementGrove([servo]);
            const auto = window.modeCablagePortail && window.modeCablagePortail(n) === 'auto';
            const blocCablage = !auto && blocs.find(x => x.type === 'portail_cablage' && numeroBloc(x) === String(n));
            const m = Object.assign({ nom: 'Servomoteur', picto: 'servo', pins: [servo], cle: 'P' + servo.slice(3), servo: true, vivant: 'servoPortail' + suf }, branche);
            m.note = [nbP > 1 ? 'portail ' + n : 'portail', branche.note, auto ? 'câblage automatique' : ''].filter(Boolean).join(', ');
            if (blocCablage) Object.assign(m, { blocs: [blocCablage], champs: ['SERVO'] });
            ajouter('portail-servo' + suf, m);
            }
            continue;
        }
        // Kit porte d'entree (dec. 2026) : son detecteur de mouvement PIR Grove (un.js : window.cablagePorte). L'aimant de
        // la porte n'est pas un module : la boussole de la micro:bit le mesure.
        if (/^porte_/.test(b.type)) {
            if (modules.has('porte-pir')) continue;
            const nbP = window.nombreExemplaires ? window.nombreExemplaires('porte') : 1;
            for (let n = 1; n <= nbP; n++) {
            const suf = n > 1 ? String(n) : '';
            const [pir] = window.cablagePorte ? window.cablagePorte(n) : ['pin1'];
            const branche = iotbit ? branchementIotbit([pir], false) : dfr ? branchementDfr([pir], false) :
                motorbit ? branchementMotorbit([pir], false) : bitmaker ? branchementBitmaker([pir]) : branchementGrove([pir]);
            const auto = window.modeCablagePorte && window.modeCablagePorte(n) === 'auto';
            const blocCablage = !auto && blocs.find(x => x.type === 'porte_cablage' && numeroBloc(x) === String(n));
            const m = Object.assign({ nom: 'Détecteur de mouvement', picto: 'pir', pins: [pir], cle: 'P' + pir.slice(3) }, branche);
            m.note = [nbP > 1 ? "porte d'entrée " + n : "porte d'entrée", branche.note, auto ? 'câblage automatique' : ''].filter(Boolean).join(', ');
            if (blocCablage) Object.assign(m, { blocs: [blocCablage], champs: ['PIR'] });
            ajouter('porte-pir' + suf, m);
            }
            continue;
        }
        const def = MODULES.find(m => m.motif.test(typeBloc(b)));
        if (!def) continue;
        if (def.i2c) {
            // Module dans un bloc « sur le canal n du multiplexeur I2C » : un module par canal (deux LCD sur deux canaux).
            const canal = def.picto === 'mux' ? undefined : canalMux(b), cleI2c = canal === undefined ? def.nom : def.nom + ' · canal ' + canal;
            ajouter(cleI2c, { nom: def.nom, picto: def.picto, large: def.large, etiquette: canal === undefined ? 'I2C' : 'canal ' + canal, i2c: true, canal,
                fils: iotbit ? filsI2cIotbit() : dfr ? filsI2cDfr() : motorbit ? filsI2cMotorbit() : bitmaker ? filsPortBitmaker('I2C') : filsPort(PORTS_GROVE.I2C), blocs: [] });
            { const mi = modules.get(cleI2c); (mi.blocs = mi.blocs || []).push(b); }   // blocs du module (notice du cablage d'office au depot)
            // Pilote de moteurs : motoreducteur dessine sur chaque canal utilise (dec. 2026) ; « tous » (bloc commun) : les deux.
            if (def.picto === 'pilote' && !/_defaut$/.test(b.type)) {
                const m = modules.get(cleI2c), c = b.getFieldValue('CANAL') || b.getFieldValue('MOTEUR');
                m.sorties = m.sorties || [];
                (c === 'tous' ? [1, 2] : [Number(c)]).forEach(n => { if ((n === 1 || n === 2) && !m.sorties.includes(n)) m.sorties.push(n); });
                if (m.sorties.length) m.large = true;
            }
            // Pilote 16 servos : servomoteur dessine sur chaque voie ecrite en nombre (voie 0 = P1 ... 15 = P16)
            if (def.picto === 'servo16' && /^grove_pca_(angle|continu)$/.test(b.type)) {
                const cible = b.getInputTargetBlock('VOIE'), voie = cible && cible.type === 'math_number' ? Number(cible.getFieldValue('NUM')) : NaN;
                const m = modules.get(cleI2c);
                m.sorties = m.sorties || [];
                if (Number.isInteger(voie) && voie >= 0 && voie <= 15) {
                    const o = m.sorties.find(s => s.n === voie + 1);
                    if (o) o.continu = o.continu || b.type === 'grove_pca_continu';
                    else m.sorties.push({ n: voie + 1, continu: b.type === 'grove_pca_continu' });
                }
            }
            continue;
        }
        // Module sans son bloc « définir » : broches par defaut du pilote ; avec lui, c'est lui qui dessine le module.
        if (def.defaut && blocs.some(x => typeBloc(x) === def.definir)) continue;
        const pins = def.defaut ? def.defaut.slice() : broches(b, def.champs);
        if (!pins.length) continue;
        if (bitmaker && def.picto === 'ruban' && pins[0] === 'pin13') {
            // Sur la BitMaker, P13 pilote les 4 LED soudees : pas de module ni de cable, ce sont elles qui s'allument.
            ajouter('ruban-carte', { nom: def.nom, etiquette: 'LED de la carte (P13)', fils: [], surCarte: true,
                                     note: Number(b.getFieldValue('NB')) > 4 ? 'la carte n\'a que 4 LED' : '' });
            continue;
        }
        const cle = def.nom + '|' + pins.join(',');
        // Servomoteur a rotation continue (bloc « servo continu ») : dessine avec sa roue (modele R4)
        const continu = !!def.servo && b.type === 'servo_continu';
        if (modules.has(cle)) { if (continu) modules.get(cle).continu = true; modules.get(cle).blocs.push(b); continue; }
        ajouter(cle, Object.assign({ nom: def.nom, picto: def.picto, large: def.large, pins, cle: 'P' + pins[0].slice(3), continu,
            nb: def.picto === 'ruban' ? Number(b.getFieldValue('NB')) || 16 : undefined,
            blocs: [b], champs: def.champs, servo: !!def.servo, unCable: (def.champs || []).includes('PORT') },
            iotbit ? branchementIotbit(pins, def.servo) : dfr ? branchementDfr(pins, def.servo) : motorbit ? branchementMotorbit(pins, def.servo) :
            bitmaker ? branchementBitmaker(pins, (def.champs || []).includes('PORT')) : branchementGrove(pins, (def.champs || []).includes('PORT'))));
    }

    for (const k of cables) {
        const base = baseExt(k.ext), n = numeroExt(k.ext), def = KITRONIK_MONTAGE[base], pins = [...new Set(k.pins)];
        // Numero ajoute au nom des que le programme a plusieurs exemplaires de cette carte
        const plusieurs = cables.some(x => x !== k && baseExt(x.ext) === base);
        const nom = plusieurs ? def.nom + ' ' + n : def.nom;
        const m = Object.assign({ nom, picto: def.picto, large: true, pins, cle: 'P' + pins[0].slice(3), ext: k.ext, vivant: k.ext },
            iotbit ? branchementIotbit(pins, false) : dfr ? branchementDfr(pins, false) : motorbit ? branchementMotorbit(pins, false) :
            bitmaker ? branchementBitmaker(pins) : branchementGrove(pins));
        if (k.mode === 'auto') m.note = m.note ? m.note + ', câblage automatique' : 'câblage automatique';
        // Cablage par un bloc « cabler » : module mobile pour le cablage automatique general.
        // Le bloc « cabler » du bon exemplaire (numero du bloc, absent = 1).
        const blocCablage = k.mode === 'manuel' && blocs.find(b => b.type === base + '_cablage' && numeroBloc(b) === String(n));
        if (blocCablage) Object.assign(m, { blocs: [blocCablage], champs: def.champs });
        ajouter(nom, m);
    }

    // Carte Kitronik vissee (brochage d'origine) ET carte d'extension (modules Grove...) : selon le choix du menu
    // « Carte d'extension » (nov. 2026, l'utilisateur veut pouvoir choisir) : A « pinces » = la carte Kitronik est
    // dessinee a cote, reliee par pinces crocodile aux pastilles P0, P1, P2, 3V3 et GND de la Grove Shield (fils vers
    // ses broches sur les autres cartes) ; B « mention » = une ligne sous le montage, rien n'est dessine.
    const visseesAvecCarte = utile && window.kitronikVissees ? window.kitronikVissees() : [];
    const visseeAvecCarte = visseesAvecCarte.length === 1 ? visseesAvecCarte[0] : '';
    let mentionVissee = '';
    if (visseeAvecCarte && choixVissee() === 'mention') mentionVissee = visseeAvecCarte;
    else if (visseeAvecCarte) {
        const def = KITRONIK_MONTAGE[baseExt(visseeAvecCarte)], pins = [...new Set(window.cablageKitronik(visseeAvecCarte))];
        const grove = !dfr && !motorbit && !bitmaker && !iotbit;
        const m = Object.assign({ nom: def.nom, picto: def.picto, large: true, pins, cle: 'P' + pins[0].slice(3) },
            iotbit ? branchementIotbit(pins, false) : dfr ? branchementDfr(pins, false) : motorbit ? branchementMotorbit(pins, false) :
            bitmaker ? branchementBitmaker(pins) : branchementPincesGrove(pins));
        if (grove) m.note = 'pinces crocodile';
        ajouter(def.nom, m);
    }

    // LED chainables : autant de modules que le plus grand numero ecrit en nombre dans les blocs (dessin limite, voir la note).
    for (const m of modules.values()) if (m.picto === 'ledchaine') {
        const numeros = m.blocs.map(b => b.getInputTargetBlock && b.getInput('LED') && b.getInputTargetBlock('LED'))
            .filter(c => c && c.type === 'math_number').map(c => Math.floor(Number(c.getFieldValue('NUM'))));
        const nb = Math.max(1, ...numeros.filter(n => n <= 50));
        m.nb = Math.min(nb, NB_CHAINE_DESSINEES);
        if (nb > m.nb) m.note = nb + ' LED en chaîne';
    }

    // Deux modules sur le meme port (ou la meme broche) : possible dans le programme, pas sur la table.
    const parPort = {};
    for (const m of modules.values()) for (const k of new Set(m.occupe || [])) (parPort[k] = parPort[k] || []).push(m);
    // Danger signale par un bandeau rouge et un contour rouge autour des modules (choix de l'utilisateur, nov. 2026).
    // Un meme couple peut se partager le port et la broche : une seule ligne, avec la broche (pin0 -> P0) si connue.
    const conflits = new Map();
    for (const [port, liste] of Object.entries(parPort)) {
        if (liste.length < 2) continue;
        const cle = liste.map(m => m.id).sort().join('|'), broche = /^pin\d+$/.test(port) ? 'P' + port.slice(3) : '';
        const deja = conflits.get(cle);
        if (!deja) conflits.set(cle, { port: broche || port.replace(/^port\s*/, ''), noms: liste.map(m => m.nom) });
        else if (broche) deja.port = broche;
        liste.forEach(m => { m.alerte = m.alerte || 'broche partagée'; m.conflit = true; });
    }
    // Bus de la carte (i2c) et modules sur un canal du multiplexeur (surCanal) : un canal ouvert, ses modules
    // partagent le bus avec ceux de la carte.
    // Le multiplexeur en dernier sur le hub : il est long et ses modules sont dessous ; avant, les cables des autres
    // modules du hub le traversaient.
    const i2c = [...modules.values()].filter(m => m.i2c && m.canal === undefined).sort((a, b) => (a.picto === 'mux') - (b.picto === 'mux'));
    const surCanal = [...modules.values()].filter(m => m.i2c && m.canal !== undefined).sort((a, b) => a.canal - b.canal);
    // Deux modules I2C differents a la meme adresse : bandeau rouge et contour rouge, sans « Cabler automatiquement »
    // (un autre cablage n'y change rien : il faut retirer l'un des deux, ou les mettre sur deux canaux du multiplexeur).
    const conflitsI2c = [], vus = new Set();
    for (const bus of [i2c, ...[...new Set(surCanal.map(m => m.canal))].map(c => i2c.concat(surCanal.filter(m => m.canal === c)))]) {
        const parAdresse = {};
        for (const m of bus) for (const a of ADRESSES_I2C[m.nom] || []) (parAdresse[a] = parAdresse[a] || []).push(m);
        for (const [adresse, l] of Object.entries(parAdresse)) {
            const cle = adresse + '|' + l.map(m => m.id).sort().join('|');
            if (l.length < 2 || vus.has(cle)) continue;
            vus.add(cle);
            conflitsI2c.push({ adresse, noms: l.map(m => m.nom), ids: l.map(m => m.id) });
            l.forEach(m => { m.alerte = m.alerte || 'adresse I2C partagée'; m.conflit = true; });
        }
    }
    let liste = [...modules.values()].filter(m => !surCanal.includes(m));
    if (i2c.length > 1 && !dfr && !motorbit && !iotbit) liste = avecHubs(liste, i2c);
    else if (i2c.length > 1) i2c.forEach(m => { m.note = 'bus I2C partagé'; });
    // Multiplexeur : ses modules partent de la prise de leur canal (CH0 = prise 2), sur la rangee du dessous ; ranges
    // juste apres lui. Le multiplexeur prend le cable de la carte (ou du hub) sur sa prise d'entree, comme un hub.
    const mux = liste.find(m => m.picto === 'mux');
    if (mux && surCanal.length) {
        mux.hub = 'mux';
        surCanal.forEach(m => {
            m.source = { hub: mux.id, prise: m.canal + 2 };
            m.niveau = (mux.niveau || 0) + 1;
            m.note = 'canal ' + m.canal + ' du multiplexeur';
        });
        liste.splice(liste.indexOf(mux) + 1, 0, ...surCanal);
    }

    // Sans bloc d'extension : la micro:bit seule dans la scene (carte « aucune »), comme la simulation du modele.
    const carte = !utile ? 'aucune' : dfr ? 'dfr' : iotbit ? 'iotbit' : motorbit ? 'motorbit' : bitmaker ? 'bitmaker' : 'grove';
    // Une carte Kitronik vissee sur la micro:bit (sans carte d'extension ni fils) : dessinee fixee a la carte.
    const vissees = !utile && window.kitronikVissees ? window.kitronikVissees() : [];
    const vissee = vissees.length === 1 ? vissees[0] : '';
    const brancher = (pins, servo, unCable) => iotbit ? branchementIotbit(pins, servo) : dfr ? branchementDfr(pins, servo) : motorbit ? branchementMotorbit(pins, servo) :
                                      bitmaker ? branchementBitmaker(pins, unCable) : branchementGrove(pins, unCable);
    return { utile, imposee, carte, modules: liste, conflits: [...conflits.values()], conflitsI2c, brancher, vissee, visseeAvecCarte, mentionVissee };
}

/** Plusieurs modules I2C sur une carte a prises Grove (Grove Shield, BitMaker) : une prise ne prend qu'un cable, on
    intercale un Hub I2C Grove (choix de l'utilisateur, nov. 2026). Cable de la carte sur J1 du premier hub, un module
    par prise J2, J3, J4 ; au-dela de 3 modules, hubs chaines (J4 d'un hub vers J1 du suivant, « Chainable » chez
    Seeed). m.source : hub et prise d'ou part le cable du module (relierHubs, une fois les places connues) ;
    m.niveau : rangee du module (le hub avant ses modules, disposer). */
function avecHubs(liste, i2c) {
    const nbHubs = Math.max(1, Math.ceil((i2c.length - 3) / 2) + 1);
    const hubs = [];
    for (let h = 1; h <= nbHubs; h++) {
        hubs.push({ id: 'hub' + h, nom: 'Hub I2C', picto: 'hub', hub: h, niveau: h - 1,
            etiquette: h === 1 ? 'I2C' : 'J4 du hub ' + (h - 1),
            fils: i2c[0].fils.map(f => Object.assign({}, f)),
            source: h > 1 ? { hub: 'hub' + (h - 1), prise: 4 } : null });
    }
    let i = 0;
    hubs.forEach((hub, h) => {
        for (const prise of h < nbHubs - 1 ? [2, 3] : [2, 3, 4]) {
            const m = i2c[i++];
            if (!m) break;
            m.source = { hub: hub.id, prise };
            m.niveau = h + 1;
            m.note = 'hub I2C' + (nbHubs > 1 ? ' ' + (h + 1) : '') + ', J' + prise;
        }
    });
    // Ordre : les autres modules, puis chaque hub suivi de ses modules
    const autres = liste.filter(m => !m.i2c);
    const ordonnes = [];
    hubs.forEach(hub => ordonnes.push(hub, ...i2c.filter(m => m.source.hub === hub.id)));
    return autres.concat(ordonnes);
}
/** Broches d'une prise du hub (dessinHub : GND, VCC, SDA, SCL de haut en bas, prise ouverte vers le haut), dans l'ordre
    des fils GROVE (jaune SCL, blanc SDA, rouge VCC, noir GND). Comme sur la prise D2 de reference (demande de
    l'utilisateur, nov. 2026) : chaque fil entre par l'ouverture et finit sur sa broche, les fils decales en biais pour
    ne pas se cacher (noir a gauche et le moins enfonce, jaune a droite et le plus enfonce). */
const HUB_BROCHES_Y = [12.5, 10.5, 8.5, 6.5];
// J2 a J4 s'ouvrent vers le bas (variante B, nov. 2026) : broches en ordre inverse, GND la moins enfoncee en bas.
function brochesHub(geo, prise) {
    const cx = (geo.def.prises || HUB_PRISES)[prise - 1];
    return GROVE.map((c, i) => geo.point(cx - 1.6 + (3 - i) * 0.95, prise > 1 ? 19 - HUB_BROCHES_Y[i] : HUB_BROCHES_Y[i]));
}
const pointBroche = (p, c) => cercle(p.x, p.y, 2.4, `fill="${c}" stroke="#333" stroke-width="0.8"`);

/** Cables des modules branches sur un hub : ils partent des broches de la prise (J2 a J4) du hub, vers le bas (la
    prise s'ouvre vers le bas, vers les modules ; variante B, nov. 2026), une fois celui-ci place. */
function relierHubs(modules) {
    for (const m of modules) {
        if (!m.source) continue;
        const hub = modules.find(x => x.id === m.source.hub), geo = hub && geometrie(hub);
        if (!geo) continue;
        const a = geo.rot * Math.PI / 180, d = [Math.round(-Math.sin(a)), Math.round(Math.cos(a))];
        const broches = brochesHub(geo, m.source.prise);
        m.fils = GROVE.map((c, i) => ({ x: broches[i].x, y: broches[i].y, d, c, surHub: true }));
    }
}

function filsPort(p) {
    // Les 4 fils sortent cote a cote du connecteur, perpendiculairement a la direction de sortie
    // (vers le bas sur la Grove v2.0 : GND, 3V3, signal 2, signal 1 de gauche a droite, comme sur la carte).
    return GROVE.map((c, i) => ({ x: p.x - p.d[1] * (i - 1.5) * 8, y: p.y + p.d[0] * (i - 1.5) * 8, d: p.d, c }));
}
function filsI2cDfr() {
    // Connecteur IIC : C (SCL, fil jaune), D (SDA, blanc), V (rouge), G (noir).
    return [['C', F.jaune], ['D', F.blanc], ['V', F.rouge], ['G', F.noir]].map(([b, c]) => ({ x: dx(110), y: dy(I2C_DFR[b]), d: [1, 0], c }));
}

function branchementGrove(pins, unCable) {
    const fils = [], etiquettes = [];
    let horsGrove = false;
    for (const port of [...new Set(pins.map(p => PORT_DE_BROCHE[p]).filter(Boolean))]) {
        fils.push(...filsPort(PORTS_GROVE[port]));
        etiquettes.push(port);
    }
    const autres = pins.filter(p => !PORT_DE_BROCHE[p]);
    if (autres.length) {
        // Pastilles du bord : un fil a pince crocodile par signal, plus GND (a gauche) et 3V3 (a droite, le fil
        // passe sous la carte pour rejoindre le module, range a gauche avec les pastilles P8, P12 et P13).
        horsGrove = true;
        const pince = nom => Object.assign({ pince: true }, PASTILLES_GROVE[nom]);
        autres.forEach((p, i) => { if (PASTILLES_GROVE['P' + p.slice(3)]) fils.push(Object.assign(pince('P' + p.slice(3)), { c: i ? F.blanc : F.jaune })); });
        const v = PASTILLES_GROVE['3V3'];
        fils.push(Object.assign(pince('GND'), { c: F.noir }),
                  Object.assign(pince('3V3'), { c: F.rouge, passage: [[v.x + 46, v.y], [v.x + 46, Y_SOUS_GROVE], [GROVE_PCB.x - 20, Y_SOUS_GROVE]] }));
        etiquettes.push(autres.map(p => 'P' + p.slice(3)).join('/'));
    }
    const occupe = [...new Set(pins.map(p => PORT_DE_BROCHE[p] || 'P' + p.slice(3)))];
    const res = { fils, etiquette: etiquettes.join(' + '), note: horsGrove ? 'hors port Grove' : '', occupe };
    // Module a un seul cable Grove (lecteur MP3, barre de LED) : ses broches ne doivent pas tomber sur deux ports, ni
    // a cheval entre un port et les pastilles (P8 / P12, tout sur pastilles, reste permis comme avant).
    if (unCable && pins.length > 1 && occupe.length > 1 && pins.some(p => PORT_DE_BROCHE[p])) {
        res.alerte = 'deux broches sur deux ports : choisir un port de la carte';
    }
    return res;
}

/** Carte Kitronik vissee sur la micro:bit, la micro:bit etant dans la Grove Shield : pinces crocodile sur les
    pastilles du bord de la Grove Shield (P0, P1, P2 et 3V3 a droite, GND a gauche ; son fil passe sous la carte). */
function branchementPincesGrove(pins) {
    const pince = nom => Object.assign({ pince: true }, PASTILLES_GROVE[nom]);
    const fils = pins.filter(p => PASTILLES_GROVE['P' + p.slice(3)])
        .map((p, i) => Object.assign(pince('P' + p.slice(3)), { c: i ? F.blanc : F.jaune }));
    const gnd = PASTILLES_GROVE.GND;
    fils.push(Object.assign(pince('3V3'), { c: F.rouge }),
              Object.assign(pince('GND'), { c: F.noir, passage: [[gnd.x - 30, gnd.y], [gnd.x - 30, Y_SOUS_GROVE], [GROVE_PCB.x + GROVE_PCB.l + 30, Y_SOUS_GROVE]] }));
    return { fils, etiquette: pins.map(p => 'P' + p.slice(3)).join(' + '),
             occupe: [...new Set(pins.map(p => PORT_DE_BROCHE[p] || 'P' + p.slice(3)))] };
}

function branchementDfr(pins, servo) {
    // Connecteurs a 3 broches (signal, V, G) : cable complet sur le premier signal, fil seul pour les suivants.
    const fils = [];
    pins.forEach((p, i) => {
        const nom = 'P' + p.slice(3), y = GPIO_DFR[nom];
        if (y === undefined) return;
        const rangee = filsRangeeDfr(COLONNES_GPIO, y, [servo ? F.orange : (i ? F.blanc : F.jaune), F.rouge, servo ? F.marron : F.noir]);
        fils.push(...(i ? rangee.slice(0, 1) : rangee));
    });
    const noms = pins.map(p => 'P' + p.slice(3));
    return { fils, etiquette: noms.join(' + '), occupe: noms };
}

// ---------- Disposition des modules autour de la carte ----------
function disposer(modules, basCarte) {
    const cotes = { g: [], d: [], b: [] };
    for (const m of modules) {
        if (m.surCarte) continue;
        if (dimensions(m) && dimensions(m).fixe) {
            // Ruban de LED (modele R4) : fixe, au-dessus de la carte, centre ; son cable descend jusqu'au port.
            m.fixe = true;
            m.x = LARGEUR / 2 - MODULE.l / 2;
            m.y = CARTE.y - 50 - hauteurModule(m);
            continue;
        }
        if (!m.fils.length) { m.cote = 'b'; m.ancre = [LARGEUR / 2, basCarte]; cotes.b.push(m); continue; }
        const [dx] = m.fils[0].d;
        m.cote = dx < 0 ? 'g' : dx > 0 ? 'd' : 'b';
        m.ancre = m.fils.reduce((s, f) => [s[0] + f.x / m.fils.length, s[1] + f.y / m.fils.length], [0, 0]);
        cotes[m.cote].push(m);
    }
    let bas = basCarte;
    for (const c of ['g', 'd']) {
        let y = 16;
        cotes[c].sort((a, b) => (a.niveau || 0) - (b.niveau || 0) || a.ancre[1] - b.ancre[1]).forEach(m => {
            m.y = Math.max(y, m.ancre[1] - 60);
            m.x = c === 'g' ? 30 : LARGEUR - 30 - MODULE.l;
            y = m.y + hauteurModule(m, c === 'g' ? 'droite' : 'gauche') + 96;
            bas = Math.max(bas, y);
        });
    }
    // Rangee du bas (les ports Grove v2.0 sont tous en bas) : chaque module sous son port, a la ligne si elle deborde.
    // Chaque ligne est centree sous ses ports, sans sortir de la scene.
    // Chaque module prend sa largeur reelle (au moins une case) : l'ecran LCD RGB (80 mm) ne chevauche pas ses voisins.
    const [xMin, xMax, ecart] = [30, LARGEUR - 30, 20];
    // Hub I2C : chaque niveau (hub, puis ses modules) commence une nouvelle ligne
    const tries = cotes.b.sort((a, b) => (a.niveau || 0) - (b.niveau || 0) || a.ancre[0] - b.ancre[0]);
    const lignes = [];
    for (const m of tries) {
        const l = largeurModule(m, 'haut'), ligne = lignes[lignes.length - 1];
        if (ligne && ligne.niveau === (m.niveau || 0) && ligne.largeur + ecart + l <= xMax - xMin) { ligne.modules.push(m); ligne.largeur += ecart + l; }
        else lignes.push({ modules: [m], largeur: l, niveau: m.niveau || 0 });
    }
    let yLigne = basCarte + 90;
    for (const { modules: ligne, largeur } of lignes) {
        const centre = ligne.reduce((s, m) => s + m.ancre[0], 0) / ligne.length;
        let x = Math.max(xMin, Math.min(centre - largeur / 2, xMax - largeur));
        const hLigne = Math.max(...ligne.map(m => hauteurModule(m, 'haut')));   // le module le plus haut de la ligne
        ligne.forEach(m => {
            const l = largeurModule(m, 'haut');
            m.x = x + (l - MODULE.l) / 2;   // m.x : bord gauche de la case, le dessin est centre dessus
            m.y = yLigne;
            x += l + ecart;
            bas = Math.max(bas, m.y + hLigne + 96);
        });
        yLigne += hLigne + 110;
    }
    return bas + 10;
}

// Modules dessines d'apres le modele (modules-dessins.js) : comme le modele (rotationVers, r4-board-svg.js), chaque module
// est tourne par quart de tour pour que sa prise regarde le port d'ou part son cable (afficheurs : jamais tournes). Sa
// taille reelle (une fois tourne) compte pour le rangement et la place des libelles.
const COTES = ['haut', 'droite', 'bas', 'gauche'];   // dans le sens des aiguilles d'une montre
const ARRIVEE = { haut: [0, 1], droite: [-1, 0], bas: [0, -1], gauche: [1, 0] };   // sens du cable qui arrive sur une prise
function rotationVers(def, cote) {
    if (def.afficheur) return 0;
    return ((COTES.indexOf(cote) - COTES.indexOf(def.connecteur.sens)) * 90 + 360) % 360;
}
/** Cote ou doit se trouver la prise : vers le port de la carte d'extension (depart des fils), ou celui du rangement. */
function coteVoulu(m) {
    if (m.x !== undefined && m.fils && m.fils.length) {
        const px = m.fils.reduce((s, f) => s + f.x, 0) / m.fils.length, py = m.fils.reduce((s, f) => s + f.y, 0) / m.fils.length;
        const dx = px - (m.x + MODULE.l / 2), dy = py - (m.y + MODULE.h / 2);
        return Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 'bas' : 'haut') : (dx > 0 ? 'droite' : 'gauche');
    }
    return { g: 'droite', d: 'gauche', b: 'haut' }[m.cote] || 'haut';
}
/** Dessin d'un module avec sa taille du moment (le ruban depend de son nombre de LED : def.taille). */
function dimensions(m) {
    const def = DESSINS_MODULES[m.picto];
    return def && def.taille ? Object.assign({}, def, def.taille(m)) : def;
}
/** Hauteur occupee par un module (au moins la case MODULE.h), pour le rangement et les libelles. */
function hauteurModule(m, cote) {
    const def = dimensions(m);
    if (!def) return m.picto === 'accessbit' ? HAUTEUR_ACCESSBIT : /^(stopbit|lampbit)$/.test(m.picto) ? HAUTEUR_KITRONIK : MODULE.h;
    const rot = rotationVers(def, cote || coteVoulu(m));
    // deborde : ce qui depasse du circuit (oreilles, lentille du PIR), en mm de chaque cote, pour ne pas toucher les libelles
    return Math.max(MODULE.h, ((rot % 180 ? def.largeur : def.hauteur) + 2 * (def.deborde || 0)) * K_MODULE);
}
/** Largeur occupee par un module (au moins la case MODULE.l), pour le rangement. */
function largeurModule(m, cote) {
    const def = dimensions(m);
    // ACCESS:bit : la barriere deborde de la carte ; sa place la contient (sinon elle chevauchait le module voisin).
    if (!def) return m.picto === 'accessbit' ? LARGEUR_ACCESSBIT : MODULE.l;
    const rot = rotationVers(def, cote || coteVoulu(m));
    return Math.max(MODULE.l, ((rot % 180 ? def.hauteur : def.largeur) + 2 * (def.deborde || 0)) * K_MODULE);
}
/** Geometrie d'un module dessine : rotation, centre, et passage d'un point du dessin (mm) a la scene. */
function geometrie(m) {
    const def = dimensions(m);
    if (!def || m.x === undefined) return null;
    const rot = rotationVers(def, coteVoulu(m));
    const w0 = def.largeur * K_MODULE, h0 = def.hauteur * K_MODULE, haut = hauteurModule(m);
    const cx = m.x + MODULE.l / 2, cy = m.y + haut / 2, a = rot * Math.PI / 180;
    const point = (px, py) => {
        const x = px * K_MODULE - w0 / 2, y = py * K_MODULE - h0 / 2;
        return { x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a) };
    };
    const cote = COTES[(COTES.indexOf(def.connecteur.sens) + rot / 90) % 4];
    return { def, rot, cx, cy, w0, h0, haut, point, cote };
}

/** Point d'arrivee du cable sur le module (cote tourne vers la carte) et direction d'arrivee. */
function arrivee(m) {
    const geo = geometrie(m);
    if (geo) {
        // Module dessine (modele R4) : sur sa prise (tournee vers le port), le cable y arrive en sens inverse de sa sortie.
        const p = geo.point(geo.def.connecteur.x, geo.def.connecteur.y);
        return { x: p.x, y: p.y, d: ARRIVEE[geo.cote] };
    }
    if (m.cote === 'g') return { x: m.x + MODULE.l / 2 + largeurPcb(m) / 2 + 8, y: m.y + MODULE.h / 2, d: [-1, 0] };
    if (m.cote === 'd') return { x: m.x + MODULE.l / 2 - largeurPcb(m) / 2 - 8, y: m.y + MODULE.h / 2, d: [1, 0] };
    return { x: m.x + MODULE.l / 2, y: m.y - 6, d: [0, 1] };
}
const largeurPcb = m => (m.large ? 150 : 74);
/** Cosses du motoreducteur (dessin SVG_MOTEUR_TT de un.js, viewBox -1 -1 81 46, cosses en (78,6 ; 15) et (78,6 ; 29)),
    une fois le dessin imbrique dans 150 x 80 au centre du module (dessinModule). */
function cossesMoteur(m) {
    const cx = m.x + MODULE.l / 2, cy = m.y + MODULE.h / 2, k = Math.min(150 / 81, 80 / 46);
    const x0 = cx - 75 + (150 - 81 * k) / 2, y0 = cy - 40 + (80 - 46 * k) / 2;
    return [15, 29].map(vy => ({ x: x0 + (78.6 + 1) * k, y: y0 + (vy + 1) * k }));
}

// ---------- Dessin ----------
const r = (x, y, l, h, att) => `<rect x="${x}" y="${y}" width="${l}" height="${h}" ${att || ''}/>`;
const cercle = (x, y, rayon, att) => `<circle cx="${x}" cy="${y}" r="${rayon}" ${att || ''}/>`;
const texte = (x, y, t, att) => `<text x="${x}" y="${y}" ${att || ''}>${t}</text>`;
const trTexte = t => (window.trTexte ? window.trTexte(String(t)) : String(t));
const echap = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function trou(x, y) { return cercle(x, y, 9, 'fill="#c9a54a"') + cercle(x, y, 5, 'fill="#0b0b0b"'); }

function dessinCarteGrove() {
    const { x, y, l, oreille, encoche } = GROVE_PCB, droite = x + l, bas = y + l;
    // Carte noire echancree en haut : la micro:bit couvre l'echancrure.
    let s = `<path d="M${x + 8} ${y} H${x + oreille} V${y + encoche} H${droite - oreille} V${y} H${droite - 8} Q${droite} ${y} ${droite} ${y + 8} ` +
            `V${bas - 8} Q${droite} ${bas} ${droite - 8} ${bas} H${x + 8} Q${x} ${bas} ${x} ${bas - 8} V${y + 8} Q${x} ${y} ${x + 8} ${y} Z" ` +
            'fill="#111214" stroke="#34383e" stroke-width="2"/>';
    // Prise micro USB et voyant PWR a gauche, connecteur plat a droite, quelques composants.
    s += r(x - 4, 166, 30, 30, 'rx="3" fill="#b9bec4" stroke="#7d838a"') + r(x + 2, 174, 18, 14, 'rx="2" fill="#5d636a"');
    // Textes verticaux, comme sur la carte : a l'horizontale, la micro:bit les cacherait.
    const vertical = (tx, ty, t) => texte(tx, ty, t, `class="montage-serigraphie petite" text-anchor="middle" dominant-baseline="central" transform="rotate(90 ${tx} ${ty})"`);
    s += vertical(x + 40, 181, 'USB');
    s += r(x + 14, 250, 10, 6, 'fill="#e8e8e8"') + vertical(x + 40, 253, 'PWR');
    s += r(droite - 30, 186, 18, 80, 'rx="2" fill="#e6dcc6" stroke="#9b917c"') + r(droite - 26, 192, 6, 68, 'fill="#3b3b3b"');
    [[372, 300], [398, 300], [600, 300], [626, 300]].forEach(([cx, cy]) => {
        s += r(cx, cy, 14, 8, 'fill="#c9a26a"') + r(cx + 4, cy, 6, 8, 'fill="#3a2f22"'); });
    // Pastilles pour pinces crocodile : cuivre au bord, nom sous forme verticale comme sur la carte.
    for (const [nom, p] of Object.entries(PASTILLES_GROVE)) {
        const g = p.d[0] < 0, bord = g ? x : droite - 34;
        s += r(bord, p.y - 17, 34, 34, 'rx="9" fill="#d9822b"') + cercle(p.x, p.y, 12, 'fill="#f0b45e"') +
             cercle(p.x, p.y, 7, 'style="fill: var(--fond-chrome)"');
        const tx = g ? p.x + 26 : p.x - 26;
        s += texte(tx, p.y, nom, `class="montage-serigraphie petite" text-anchor="middle" dominant-baseline="central" transform="rotate(${g ? 90 : -90} ${tx} ${p.y})"`);
    }
    // Ports Grove ouverts vers le bas, dessines comme ceux de la BitMaker (choix de l'utilisateur, nov. 2026) :
    // boitier beige vu de profil, ouverture plus foncee cote cable, 4 broches dorees cote carte. Leur nom est imprime
    // dessous sur la carte, mais les cables le cacheraient : il passe au-dessus.
    for (const [nom, p] of Object.entries(PORTS_GROVE)) {
        s += r(p.x - 27, p.y - 52, 54, 52, 'rx="3" fill="#ece3d6" stroke="#bfb3a2"');
        s += r(p.x - 18, p.y - 28, 36, 25, 'rx="2" fill="#d8cdbb" stroke="#c9bca7"');
        [-12, -4, 4, 12].forEach(dx => { s += r(p.x + dx - 1.75, p.y - 60, 3.5, 8, 'fill="#c9a54a"'); });
        s += texte(p.x, p.y - 64, nom, 'class="montage-serigraphie" text-anchor="middle"');
    }
    return s;
}

function dessinCarteBitmaker() {
    // Rectangle (x1, y1) - (x2, y2) et texte, en pixels de la photo.
    const rp = (x1, y1, x2, y2, att) => r(bx(x1), by(y1), (x2 - x1) * BM.k, (y2 - y1) * BM.k, att);
    const tp = (x, y, t, att) => texte(bx(x), by(y), t, att);
    let s = rp(418, 186, 981, 878, 'rx="9" fill="#111214" stroke="#34383e" stroke-width="2"');
    // Bandeau du haut (en partie sous la micro:bit) : prise batterie JST, micro USB, selecteur 5 V / 3,3 V.
    s += rp(462, 192, 530, 268, 'rx="2" fill="#ece3d6" stroke="#bfb3a2"') + rp(472, 202, 520, 240, 'fill="#d8cdbb"');
    s += rp(655, 178, 742, 228, 'rx="3" fill="#c0c4c8" stroke="#7d838a"');
    s += rp(845, 205, 935, 247, 'rx="2" fill="#1b1b1b"') + rp(858, 212, 892, 240, 'fill="#c0c4c8"');
    s += tp(437, 248, 'GND', 'class="montage-serigraphie micro"') + tp(433, 278, 'VBAT', 'class="montage-serigraphie micro"');
    s += tp(828, 203, '5V', 'class="montage-serigraphie micro" text-anchor="middle"');
    s += tp(950, 203, '3.3V', 'class="montage-serigraphie micro" text-anchor="middle"');
    // Ports Grove beiges ouverts vers l'exterieur, noms des fils et etiquette blanche du port.
    for (const [nom, p] of Object.entries(PORTS_BITMAKER)) {
        const [x1, x2] = p.g ? [403, 490] : [893, 998];
        s += rp(x1, p.cy - 62, x2, p.cy + 62, 'rx="3" fill="#ece3d6" stroke="#bfb3a2"');
        s += rp(p.g ? x1 + 6 : x2 - 46, p.cy - 40, p.g ? x1 + 46 : x2 - 6, p.cy + 40, 'rx="2" fill="#d8cdbb" stroke="#c9bca7"');
        p.fils.forEach((f, i) => {
            const y = p.cy + (i - 1.5) * 20;
            s += rp(p.g ? 492 : 880, y - 4, p.g ? 512 : 900, y + 4, 'fill="#c9a54a"');
            s += tp(p.g ? 518 : 874, y + 4, f, `class="montage-serigraphie micro" text-anchor="${p.g ? 'start' : 'end'}"`);
        });
        // Etiquette blanche du port, mesuree sur la photo (44 x 25 px).
        const ex = p.g ? 582 : 823;
        s += rp(ex - 22, p.cy - 13, ex + 22, p.cy + 12, 'rx="2" fill="#f4f4f4"') +
             tp(ex, p.cy + 6, nom, 'class="montage-etiquette moyenne" text-anchor="middle"');
        if (!p.g) s += tp(ex, p.cy + 30, 'Analog', 'class="montage-serigraphie micro" text-anchor="middle"');
    }
    // Reperes A et B, nom de la carte, trous de fixation.
    s += rp(570, 405, 600, 432, 'rx="2" fill="#f4f4f4"') + tp(585, 426, 'A', 'class="montage-etiquette moyenne" text-anchor="middle"');
    s += rp(795, 405, 825, 432, 'rx="2" fill="#f4f4f4"') + tp(810, 426, 'B', 'class="montage-etiquette moyenne" text-anchor="middle"');
    s += rp(615, 450, 785, 482, 'rx="8.7" fill="#f4f4f4"') + tp(700, 474, 'BitMaker', 'class="montage-etiquette" text-anchor="middle"');
    s += tp(700, 500, 'V2', 'class="montage-serigraphie micro" text-anchor="middle"');
    for (const x of [620, 783]) s += cercle(bx(x), by(553), 17 * BM.k, 'style="fill: var(--fond-chrome)"');
    // 4 LED RGB adressables (Pixel 0 a 3) en losange autour de l'etiquette P13.
    // Un ruban defini sur P13 les allume (voir copierLedsCarte) ; eteintes, elles restent blanches.
    [[700, 690], [745, 722], [700, 754], [652, 722]].forEach(([x, y], i) => {
        s += rp(x - 10, y - 10, x + 10, y + 10, `class="montage-pixel" data-led="${i}" fill="#f4f4f4" stroke="#9a9a9a"`) +
             cercle(bx(x), by(y), 2.5, 'fill="#8a6d6d"'); });
    s += rp(681, 713, 719, 731, 'fill="#f4f4f4"') + tp(700, 727, 'P13', 'class="montage-etiquette petite" text-anchor="middle"');
    // Pastilles pour pinces crocodile : cuivre jusqu'au bord, trou oblong, nom dessous.
    [[445, 540, '0'], [555, 650, '1'], [665, 740, '2'], [752, 845, 'VCC'], [855, 950, 'GND']].forEach(([x1, x2, nom]) => {
        s += rp(x1, 805, x2, 878, 'rx="4" fill="#c8a27c"');
        s += rp(x1 + 10, 813, x2 - 10, 848, `rx="${17.5 * BM.k}" style="fill: var(--fond-chrome)"`);
        s += tp((x1 + x2) / 2, 870, nom, 'class="montage-pastille" text-anchor="middle"');
    });
    return s;
}

function dessinCarteIotbit() {
    // Rectangle et texte en pixels de la photo du fabricant ; carte blanche, serigraphie noire.
    const rp = (x1, y1, x2, y2, att) => r(ix(x1), iy(y1), (x2 - x1) * IOT.k, (y2 - y1) * IOT.k, att);
    const tp = (x, y, t, att) => texte(ix(x), iy(y), t, att);
    const ser = (x, y, t, ancre) => tp(x, y, t, `class="montage-serigraphie-noire" text-anchor="${ancre || 'middle'}"`);
    // Carte avec son encoche en haut (a gauche du milieu) et ses quatre trous de fixation.
    let s = `<path d="M${ix(206)} ${iy(120)} H${ix(322)} V${iy(150)} A${12 * IOT.k} ${12 * IOT.k} 0 0 0 ${ix(334)} ${iy(162)} H${ix(360)} ` +
            `A${12 * IOT.k} ${12 * IOT.k} 0 0 0 ${ix(372)} ${iy(150)} V${iy(120)} H${ix(592)} Q${ix(606)} ${iy(120)} ${ix(606)} ${iy(134)} ` +
            `V${iy(461)} Q${ix(606)} ${iy(475)} ${ix(592)} ${iy(475)} H${ix(206)} Q${ix(192)} ${iy(475)} ${ix(192)} ${iy(461)} V${iy(134)} ` +
            `Q${ix(192)} ${iy(120)} ${ix(206)} ${iy(120)} Z" fill="#f4f6f8" stroke="#9aa3ab" stroke-width="2"/>`;
    for (const [x, y] of [[212, 140], [588, 140], [212, 365], [588, 365]]) s += cercle(ix(x), iy(y), 11 * IOT.k, 'style="fill: var(--fond-chrome)"');
    // Prise USB, interrupteur ON, porte-pile CR1220, horloge DS1307 (a gauche, en partie sous la micro:bit).
    s += rp(192, 178, 222, 206, 'rx="2" fill="#a7adb4" stroke="#6b7075"') + ser(250, 166, 'USB', 'start');
    s += rp(196, 236, 222, 250, 'rx="2" fill="#111"') + tp(209, 247, 'ON', 'class="montage-cartouche" text-anchor="middle"');
    s += rp(194, 254, 222, 322, 'rx="2" fill="#2b2b2b"') + rp(200, 262, 216, 288, 'rx="1" fill="#8a8f98"');
    s += cercle(ix(290), iy(262), 40 * IOT.k, 'fill="#a5583a" stroke="#7a3d26"') + cercle(ix(290), iy(262), 16 * IOT.k, 'fill="#c9a54a"') +
         ser(340, 222, 'CR1220', 'start');
    s += rp(382, 280, 412, 302, 'fill="#1b1b1b"') + ser(398, 250, 'DS1307 RTC');
    // Buzzer (P0) en haut a droite, module WiFi Ai-WB2-12F et son antenne a droite.
    s += cercle(ix(518), iy(148), 26 * IOT.k, 'class="mv-buzzer-carte" fill="#1b1b1b"') + cercle(ix(518), iy(148), 4 * IOT.k, 'fill="#555"');
    s += rp(462, 220, 606, 320, 'rx="3" fill="#1f2433"') + rp(474, 230, 566, 306, 'rx="2" fill="#c9ccd1"') +
         tp(520, 262, 'Ai-WB2-12F', 'class="montage-cartouche" text-anchor="middle" style="fill:#1f2433"') +
         rp(570, 226, 602, 314, 'rx="2" fill="#141821"');
    s += ser(548, 182, 'WiFi : RX P8 · TX P12');
    // Rangees G/V/S : signal jaune, V rouge, G noir ; numeros dans des cartouches noirs, comme sur la carte.
    const rangee = n => [['S', '#f2c230'], ['V', '#d63a2f'], ['G', '#1b1b1b']].map(([rg, c]) =>
        rp(xBrocheIotbit(n) - 6.5, RANGS_IOTBIT[rg] - 6.5, xBrocheIotbit(n) + 6.5, RANGS_IOTBIT[rg] + 6.5, `fill="${c}" stroke="#111"`) +
        rp(xBrocheIotbit(n) - 2, RANGS_IOTBIT[rg] - 2, xBrocheIotbit(n) + 2, RANGS_IOTBIT[rg] + 2, 'fill="#c9a54a"')).join('');
    const numero = (x, t) => rp(x - 7, 405, x + 7, 418, 'rx="2" fill="#111"') + tp(x, 415, t, 'class="montage-cartouche" text-anchor="middle"');
    GAUCHE_IOTBIT.concat(DROITE_IOTBIT).forEach(n => { s += rangee(n) + numero(xBrocheIotbit(n), String(n)); });
    s += ser(xBrocheIotbit(19), 398, 'CL') + ser(xBrocheIotbit(20), 398, 'DA');
    [['S', 428], ['V', 443], ['G', 458]].forEach(([t, y]) => { s += ser(338, y + 3, t) + ser(478, y + 3, t); });
    // Connecteur I2C femelle au milieu (G, V, 19, 20).
    s += rp(372, 420, 434, 464, 'rx="2" fill="#1b1b1b"');
    Object.entries(I2C_IOTBIT).forEach(([nom, x]) => {
        s += numero(x, nom === '19' || nom === '20' ? nom : nom) + rp(x - 3, 425, x + 3, 431, 'fill="#555"') + rp(x - 3, 448, x + 3, 454, 'fill="#555"');
    });
    return s;
}

function dessinCarteMotorbit() {
    // Rectangle (x1, y1) - (x2, y2) et texte, en pixels du dessin cote. Serigraphie noire sur la carte blanche.
    const rp = (x1, y1, x2, y2, att) => r(mx(x1), my(y1), (x2 - x1) * MB.k, (y2 - y1) * MB.k, att);
    const tp = (x, y, t, att) => texte(mx(x), my(y), t, att);
    const ser = (x, y, t, ancre) => tp(x, y, t, `class="montage-serigraphie-noire" text-anchor="${ancre || 'middle'}"`);
    let s = rp(222, 148, 578, 432, 'rx="9" fill="#f7f7f5" stroke="#8d939a" stroke-width="2"');
    for (const [x, y] of [[300, 218], [493, 218], [300, 410], [493, 410]]) {
        s += cercle(mx(x), my(y), 13 * MB.k, 'fill="#e0b84a"') + cercle(mx(x), my(y), 7 * MB.k, 'style="fill: var(--fond-chrome)"');
    }
    // Bornier bleu des moteurs et noms des bornes.
    s += rp(222, 210, 268, 322, 'rx="3" fill="#2f7fc4" stroke="#1d5b91"');
    [[222, 'M1+'], [247, 'M1-'], [283, 'M2-'], [308, 'M2+']].forEach(([y, nom]) => {
        s += cercle(mx(242), my(y), 9 * MB.k, 'fill="#d8dde2" stroke="#6b7075"') +
             `<path d="M${mx(242) - 5} ${my(y)} H${mx(242) + 5} M${mx(242)} ${my(y) - 5} V${my(y) + 5}" stroke="#6b7075" stroke-width="1.2"/>`;
        // Noms des bornes ecrits a la verticale, comme sur la carte : a l'horizontale ils mordraient sur les broches.
        s += tp(276, y, nom, `class="montage-serigraphie-noire" text-anchor="middle" dominant-baseline="central" transform="rotate(90 ${mx(276)} ${my(y)})"`);
    });
    // Buzzer passif (P0), voyant PWR, puce TB6612, regulateurs.
    s += rp(225, 340, 280, 395, 'rx="4" fill="#222"') + cercle(mx(252), my(367), 14 * MB.k, 'class="mv-buzzer-carte" fill="#3a3a3a"');
    s += ser(252, 404, 'P0');
    s += rp(326, 372, 340, 384, 'fill="#e65a4a"') + ser(318, 381, 'PWR', 'end');
    s += rp(318, 300, 352, 352, 'fill="#222"') + tp(335, 330, 'TB6612', 'class="montage-cartouche" text-anchor="middle"');
    s += rp(420, 330, 452, 356, 'fill="#2b2b2b"') + rp(372, 388, 404, 412, 'fill="#2b2b2b"') + cercle(mx(440), my(398), 13 * MB.k, 'fill="#3a3a3a"');
    // Broches G-3V3-S (gauche, signal jaune) et G-VCC-S (droite, signal bleu), numeros dessus, noms des rangees.
    const rangee = (n, signal) => [['S', signal], ['V', '#d63a2f'], ['G', '#1b1b1b']].map(([rg, c]) =>
        rp(xBrocheMotorbit(n) - 6.5, RANGS_MOTORBIT[rg] - 6.5, xBrocheMotorbit(n) + 6.5, RANGS_MOTORBIT[rg] + 6.5, `fill="${c}" stroke="#111"`) +
        rp(xBrocheMotorbit(n) - 2, RANGS_MOTORBIT[rg] - 2, xBrocheMotorbit(n) + 2, RANGS_MOTORBIT[rg] + 2, 'fill="#c9a54a"')).join('');
    GAUCHE_MOTORBIT.forEach(n => { s += rangee(n, '#f2c230') + ser(xBrocheMotorbit(n), 245, String(n)); });
    DROITE_MOTORBIT.forEach(n => { s += rangee(n, '#2f7fc4') + ser(xBrocheMotorbit(n), 245, String(n)); });
    const cartouche = (x, y, t) => rp(x - 10, y - 6.5, x + 10, y + 6.5, 'fill="#111"') + tp(x, y + 3, t, 'class="montage-cartouche" text-anchor="middle"');
    [['S', 'SIG'], ['V', '3V3'], ['G', 'GND']].forEach(([rg, t]) => { s += cartouche(412, RANGS_MOTORBIT[rg], t); });
    [['S', 'SIG'], ['V', 'VCC'], ['G', 'GND']].forEach(([rg, t]) => { s += cartouche(468, RANGS_MOTORBIT[rg], t); });
    s += ser(524, 230, 'I2C : 19 SCL · 20 SDA', 'end');
    // Selecteur VCC 5 V / 3,3 V, alimentation 6 a 12 V, interrupteur OFF/ON.
    s += rp(530, 205, 570, 222, 'rx="2" fill="#1b1b1b"') + rp(533, 208, 548, 219, 'fill="#d8dde2"');
    s += tp(536, 200, '5V', 'class="montage-serigraphie-noire mini" text-anchor="middle"') +
         tp(551, 200, 'VCC', 'class="montage-serigraphie-noire mini" text-anchor="middle"') +
         tp(566, 200, '3V3', 'class="montage-serigraphie-noire mini" text-anchor="middle"');
    s += rp(533, 313, 575, 365, 'rx="3" fill="#2f7fc4" stroke="#1d5b91"');
    for (const y of [326, 352]) s += cercle(mx(554), my(y), 9 * MB.k, 'fill="#d8dde2" stroke="#6b7075"');
    s += ser(527, 330, 'GND', 'end') + ser(527, 356, 'VIN', 'end') + ser(500, 343, 'DC 6-12V', 'end');
    s += ser(500, 386, 'MOTOR:BIT', 'end') + rp(512, 375, 574, 390, 'fill="#111"');
    s += tp(528, 386, 'OFF', 'class="montage-cartouche" text-anchor="middle"') + tp(558, 386, 'ON', 'class="montage-cartouche" text-anchor="middle"');
    s += rp(532, 403, 568, 418, 'rx="2" fill="#1b1b1b"') + rp(552, 406, 565, 415, 'fill="#d8dde2"');
    return s;
}

function dessinCarteDfr() {
    // Rectangle (x1, y1) - (x2, y2) du schema, retourne ; texte a l'endroit.
    const rp = (x1, y1, x2, y2, att) => r(dx(x2), dy(y2), (x2 - x1) * DFR.k, (y2 - y1) * DFR.k, att);
    const tp = (x, y, t, att) => texte(dx(x), dy(y), t, att);
    const ser = (x, y, t, ancre) => tp(x, y, t, `class="montage-serigraphie micro" text-anchor="${ancre || 'middle'}"`);
    let s = rp(100, 37, 642, 662, 'rx="9" fill="#15171a" stroke="#34383e" stroke-width="2"');
    for (const [x, y] of [[130, 68], [615, 68], [130, 592], [615, 592]]) {
        s += cercle(dx(x), dy(y), 18 * DFR.k, 'fill="#c9a54a"') + cercle(dx(x), dy(y), 9 * DFR.k, 'style="fill: var(--fond-chrome)"');
    }
    // Bornier vert des moteurs (8 vis), noms des bornes et des moteurs.
    s += rp(178, 10, 565, 112, 'rx="3" fill="#2f9e5b" stroke="#1d6b3c"') + rp(178, 10, 565, 40, 'fill="#25804a"');
    for (const [n, vis] of Object.entries(VIS_DFR)) {
        vis.forEach((x, j) => {
            s += cercle(dx(x), dy(72), 20 * DFR.k, 'fill="#c0c4c8" stroke="#6b7075"') +
                 `<path d="M${dx(x) - 7} ${dy(72)} H${dx(x) + 7} M${dx(x)} ${dy(72) - 7} V${dy(72) + 7}" stroke="#6b7075" stroke-width="1.5"/>`;
            s += ser(x, 126, NOMS_VIS_DFR[n][j]);
        });
        s += tp((vis[0] + vis[1]) / 2, 150, 'M' + n, 'class="montage-etiquette-claire" text-anchor="middle"');
    }
    // Alimentation : bornier - +, prise jack, interrupteur ON/OFF, voyant PWR.
    s += rp(588, 140, 640, 240, 'rx="3" fill="#2f9e5b" stroke="#1d6b3c"');
    for (const y of [166, 212]) s += cercle(dx(607), dy(y), 17 * DFR.k, 'fill="#c0c4c8" stroke="#6b7075"');
    s += tp(560, 160, '−', 'class="montage-serigraphie" text-anchor="middle"') + tp(560, 206, '+', 'class="montage-serigraphie" text-anchor="middle"');
    s += ser(500, 245, '3,5 à 5,5 V');
    s += rp(537, 250, 640, 345, 'rx="3" fill="#1b1b1b" stroke="#444"') + rp(560, 270, 600, 325, 'fill="#2b2b2b"');
    s += rp(535, 350, 650, 478, 'rx="3" fill="#d9d9d9" stroke="#999"') + rp(640, 395, 690, 430, 'rx="2" fill="#2b2b2b"');
    s += ser(520, 395, 'ON', 'end') + ser(520, 440, 'OFF', 'end');
    s += rp(492, 400, 503, 410, 'fill="#e65a4a"') + ser(497, 425, 'PWR');
    // Composants (pilotes de moteurs, PCA9685).
    s += rp(322, 215, 368, 290, 'fill="#222"') + rp(378, 215, 424, 290, 'fill="#222"') + rp(318, 370, 380, 442, 'fill="#222"');
    // Rangees de broches : couleur du plastique comme sur la carte, et nom de chaque colonne imprime.
    const rangee = (colonnes, y) => [['G', '#2b2b2b'], ['V', '#b8352b'], ['S', '#5cae3e']].map(([c, coul]) =>
        rp(colonnes[c] - 10, y - 10, colonnes[c] + 10, y + 10, `fill="${coul}" stroke="#111"`) +
        rp(colonnes[c] - 3, y - 3, colonnes[c] + 3, y + 3, 'fill="#c9a54a"')).join('');
    Object.entries(GPIO_DFR).forEach(([nom, y]) => { s += rangee(COLONNES_GPIO, y) + ser(175, y + 4, nom, 'end'); });
    for (let n = 1; n <= 8; n++) s += rangee(COLONNES_SERVO, yRangDfr(n - 1)) + ser(285, yRangDfr(n - 1) + 4, 'S' + n, 'end');
    [['GND', 110], ['3V3', 133], ['P', 157], ['GND', 220], ['VIN', 245], ['S', 268]].forEach(([t, x]) => { s += ser(x, 462, t); });
    // Connecteur IIC : deux colonnes de 4 broches, D C G V.
    for (const [b, y] of Object.entries(I2C_DFR)) {
        for (const x of [110, 133]) s += rp(x - 10, y - 10, x + 10, y + 10, 'fill="#8d9399" stroke="#111"') + rp(x - 3, y - 3, x + 3, y + 3, 'fill="#c9a54a"');
        s += ser(152, y + 4, b, 'end');
    }
    s += ser(122, 110, 'IIC');
    return s;
}

/** Cartes Kitronik reliees par des fils : carte noire, pastilles 0 1 2 3V GND du cote de la micro:bit, et leur
    element en petit (feu, lampadaire, barriere). Les classes mv-k* suivent la simulation (majVivant). */
// Cartes Kitronik dessinees d'apres les photos du fabricant (variante A choisie par l'utilisateur, nov. 2026) :
// silhouette en hauteur, carte noire a inscriptions blanches, pied en croix « Kitronik ». STOP:bit : tete cerclee de
// blanc, trois LED bombees de 10 mm (rouge, jaune, verte) ; LAMP:bit : poteau, crosse cerclee de blanc, LED blanche
// diffusante au bout, capteur de lumiere transparent en haut ; ACCESS:bit : buzzer rond, servomoteur bleu, barriere
// rouge « KITRONIK ». Les pastilles 0 1 2 3V GND sont sur le bord tourne vers la carte d'extension (sens s : +1 si
// le module est a droite de la carte, -1 a gauche) ; la crosse et la barriere partent de l'autre cote.
const PASTILLES_KITRONIK = ['0', '1', '2', '3V', 'GND'];
const HAUTEUR_KITRONIK = 204;   // hauteur reservee dans le montage (au lieu de MODULE.h)
const HAUTEUR_ACCESSBIT = 272;  // carte en T de l'ACCESS:bit (580 x 150 / 325)
const INSCRIPTIONS_KITRONIK = {
    stopbit: ['0 RED', '1 YLW', '2 GRN', '3V', 'GND'],
    lampbit: ['P0', 'P1', 'P2', '3V', '0V'],   // comme sur la carte (photo)
    accessbit: ['0 SERVO', '1 BUZZ', '2', '3V', 'GND'],
};
const sensKitronik = m => (m.cote === 'g' ? -1 : 1);
// ACCESS:bit d'apres la photo du kit fournie par l'utilisateur (nov. 2026) : carte noire en T. Barre du haut : cinq
// grosses pastilles « P0 BARRIER », « P1 BUZZER », « P2 », « 3V », « 0V » (vissees sous les anneaux de la micro:bit) ;
// tige centrale cerclee de blanc (profil en I), trois petites pastilles, buzzer rond, interrupteur ON sur le bord droit,
// etiquette a bandes « ACCESS:bit / Access barrier for BBC micro:bit », deux ecrous, logo « Kitronik » ; la carte
// s'elargit a droite dans le bas. Servomoteur bleu vertical a gauche de la tige (fils orange, rouge, marron) ; barriere
// rouge vers la gauche, avec un disque « sens interdit », qui pivote sur l'axe du servo.
// Coordonnees locales (u, v) mesurees sur la photo (carte de 325 de large, barre allongee de 25 pour les inscriptions) ;
// o : { x0, y0 (coin haut gauche de la carte), k (echelle), miroir (barriere vers la droite), bras (longueur, en
// unites de la scene), police (taille des inscriptions) }.
const PASTILLES_ACCESSBIT_U = [23, 87, 160, 232, 295], PASTILLE_ACCESSBIT_V = 30;
const CONTOUR_KITRONIK = '#7a7f87';   // contour des cartes noires (contraste avec le fond sombre du montage)
function accessbitT(o) {
    const k = o.k, X = u => o.x0 + k * (o.miroir ? 325 - u : u), Y = v => o.y0 + k * v;
    const NOIR = '#1c1c1f', BLANC = '#f4f4f4', police = o.police || 10;
    const chemin = pts => 'M' + pts.map(([u, v]) => X(u).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' L') + ' Z';
    const ecrit = (u, v, t, taille, couleur) => texte(X(u), Y(v), t,
        `fill="${couleur || BLANC}" font-family="sans-serif" font-size="${taille || police}" font-weight="600" text-anchor="middle"`);
    const pads = PASTILLES_ACCESSBIT_U.map(u => ({ x: X(u), y: Y(PASTILLE_ACCESSBIT_V) }));
    const pivot = { x: X(40), y: Y(435) };
    // Contour gris clair (audit ui-ux-pro-max, nov. 2026) : la carte noire se detache du fond sombre du montage.
    let svg = `<path d="${chemin([[0, 0], [325, 0], [325, 100], [240, 100], [240, 250], [325, 250], [325, 580], [100, 580], [100, 100], [0, 100]])}" fill="${NOIR}" stroke="${CONTOUR_KITRONIK}" stroke-width="1.5" stroke-linejoin="round"/>`;
    // Profil en I cerclé de blanc sur la tige, et filet blanc sous la barre (barre allongee : les inscriptions des
    // pastilles restent visibles sous le bord de la micro:bit vissee).
    svg += `<path d="${chemin([[120, 106], [220, 106], [220, 570], [120, 570]])}" fill="none" stroke="${BLANC}" stroke-width="${Math.max(1, 2.5 * k)}"/>` +
           `<path d="M${X(120)} ${Y(106)} L${X(100)} ${Y(100)} M${X(220)} ${Y(106)} L${X(240)} ${Y(100)} M${X(120)} ${Y(570)} L${X(100)} ${Y(576)} M${X(220)} ${Y(570)} L${X(240)} ${Y(576)}" stroke="${BLANC}" stroke-width="${Math.max(1, 2.5 * k)}"/>` +
           r(Math.min(X(4), X(321)), Y(99), 317 * k, Math.max(1, 2 * k), `fill="${BLANC}"`);
    // Grosses pastilles et inscriptions.
    svg += pads.map(p => cercle(p.x, p.y, 16 * k, `fill="#ffe14d" stroke="#c9a54a" stroke-width="${Math.max(1, 2 * k)}"`) +
                         cercle(p.x, p.y, 7 * k, `fill="${NOIR}"`)).join('') +
           // Deux lignes sous chaque pastille, la seconde finit avant le filet blanc (v 99) quelle que soit l'echelle.
           [['P0', 'BARRIER'], ['P1', 'BUZZER'], ['P2'], ['3V'], ['0V']].map(([a, b], i) => {
               // Version simplifiee (carte cablee, petite) : une seule ligne, « BARRIER » et « BUZZER » n'y tiennent pas.
               if (o.simplifie) return ecrit(PASTILLES_ACCESSBIT_U[i], 82, a);
               // Interligne de 1,15 police et seconde ligne plus petite : « BARRIER » et « BUZZER » ne se touchent plus.
               const ecart = 1.15 * police / k, v1 = Math.min(86, 97.5 - ecart);
               return ecrit(PASTILLES_ACCESSBIT_U[i], v1, a) + (b ? ecrit(PASTILLES_ACCESSBIT_U[i], v1 + ecart, b, police * 0.72) : '');
           }).join('');
    // Petites pastilles (trop petites une fois reduites : version complete seulement), buzzer, interrupteur.
    if (!o.simplifie) svg += [140, 155, 170].map(u => cercle(X(u), Y(118), 5 * k, 'fill="#c9a54a"')).join('');
    svg += cercle(X(160), Y(190), 44 * k, `fill="#141416" stroke="#3a3a3e" stroke-width="${Math.max(1, 2 * k)}"`) + cercle(X(160), Y(190), 5 * k, 'fill="#5a5a5e"') +
           `<path d="${chemin([[226, 118], [236, 118], [236, 162], [226, 162]])}" fill="#3a3a3e"/>` + (o.simplifie ? '' : ecrit(214, 142, 'ON', police * 0.8));
    // Etiquette a bandes noires et blanches ; reduite, seulement « ACCESS:bit » dans un fin liseré (les deux lignes et
    // les bandes epaisses la rendaient illisible).
    svg += o.simplifie
        ? `<path d="${chemin([[104, 290], [232, 290], [232, 346], [104, 346]])}" fill="#141416" stroke="${BLANC}" stroke-width="1.5" stroke-dasharray="3 2"/>` +
          ecrit(168, 318 + 0.35 * police / k, 'ACCESS:bit', police, '#ffe14d')
        : `<path d="${chemin([[104, 285], [232, 285], [232, 360], [104, 360]])}" fill="#141416" stroke="${BLANC}" stroke-width="${Math.max(2, 7 * k)}" stroke-dasharray="${8 * k} ${7 * k}"/>` +
          ecrit(168, 310, 'ACCESS:bit', police * 1.1, '#ffe14d') + ecrit(168, 330, 'Access barrier', police * 0.7) + ecrit(168, 350, 'for BBC micro:bit', police * 0.7);
    // Ecrous et logo.
    const ecrou = (u, v) => `<path d="${chemin([[u - 12, v - 7], [u, v - 14], [u + 12, v - 7], [u + 12, v + 7], [u, v + 14], [u - 12, v + 7]])}" fill="#c0c4c8" stroke="#7a7f85"/>` +
                            cercle(X(u), Y(v), 5 * k, 'fill="#8a8f95"');
    svg += ecrou(132, 420) + ecrou(280, 420) +
           `<path d="${chemin([[105, 515], [235, 515], [235, 555], [105, 555]])}" fill="none" stroke="${BLANC}" stroke-width="${Math.max(1, 2 * k)}" stroke-linejoin="round"/>` +
           ecrit(170, 542, 'Kitronik', police * 1.1);
    // Servomoteur bleu vertical, ses fils, puis la barriere (groupe qui pivote) et le palonnier.
    svg += `<path d="M${X(70)} ${Y(360)} C${X(40)} ${Y(330)} ${X(70)} ${Y(270)} ${X(105)} ${Y(290)}" fill="none" stroke="#e8902a" stroke-width="${Math.max(1.5, 4 * k)}"/>` +
           `<path d="M${X(62)} ${Y(360)} C${X(30)} ${Y(325)} ${X(62)} ${Y(258)} ${X(105)} ${Y(278)}" fill="none" stroke="#c0392b" stroke-width="${Math.max(1.5, 4 * k)}"/>` +
           // Reduit : servo etroit, a droite de l'axe et colle a la tige : la barriere part nettement du palonnier.
           (o.simplifie
               ? `<path d="${chemin([[40, 360], [100, 360], [100, 560], [40, 560]])}" fill="#2f5fc4"/>` +
                 `<path d="${chemin([[30, 376], [108, 376], [108, 394], [30, 394]])}" fill="#2f5fc4"/>`
               : `<path d="${chemin([[-10, 355], [85, 355], [85, 580], [-10, 580]])}" fill="#2f5fc4"/>` +
                 `<path d="${chemin([[-20, 372], [95, 372], [95, 390], [-20, 390]])}" fill="#2f5fc4"/>`);
    const L = (o.bras || 300) / k, sens = o.miroir ? 1 : -1;
    svg += `<g class="mv-kbras" data-s="${sens}" data-v="${o.v || 'grove-accessbit-bras'}" style="transform-origin: ${pivot.x}px ${pivot.y}px">` +
           `<path d="${chemin([[40, 408], [40 - L, 408], [40 - L, 462], [40, 462]])}" fill="#e63a2c" stroke-linejoin="round"/>` +
           cercle(X(40 - L), Y(435), 27 * k, 'fill="#e63a2c"') +
           cercle(X(40 - L * 0.55), Y(435), 40 * k, `fill="#f06a5c" stroke="#ffffff" stroke-width="${Math.max(1, 1.5 * k)}"`) +
           `<path d="${chemin([[40 - L * 0.55 - 22, 429], [40 - L * 0.55 + 22, 429], [40 - L * 0.55 + 22, 441], [40 - L * 0.55 - 22, 441]])}" fill="#ffffff"/>` +
           '</g>' + cercle(pivot.x, pivot.y, 45 * k, 'fill="#e63a2c"') + cercle(pivot.x, pivot.y, 12 * k, 'fill="#c0c4c8" stroke="#7a7f85"');
    return { svg, pads, pivot, bas: Y(580) };
}
/** ACCESS:bit cablee par des fils, dans un module : carte en T a l'echelle du montage, barriere vers l'exterieur.
    La place reservee (LARGEUR_ACCESSBIT) contient aussi la barriere : la carte est decalee du cote oppose au bras,
    pour que rien ne deborde sur le module voisin. */
const ECHELLE_ACCESSBIT = 150 / 325, LARGEUR_ACCESSBIT = 280;
function accessbitModule(m, cx, cy) {
    const haut = cy - MODULE.h / 2, miroir = m.cote === 'd';
    return accessbitT({ x0: cx - 75 + (miroir ? -50 : 50), y0: haut, k: ECHELLE_ACCESSBIT, miroir, bras: 115, police: 10, simplifie: true,
        v: idN('grove-accessbit-bras', m.ext ? numeroExt(m.ext) : 1) });
}
/** Pastilles d'une carte Kitronik : colonne le long du bord tourne vers la carte d'extension (ACCESS:bit : rangee en
    haut, comme sur la carte). */
function pastillesKitronik(m, cx, cy) {
    if (m.picto === 'accessbit') return accessbitModule(m, cx, cy).pads.map((p, i) => Object.assign({ t: PASTILLES_KITRONIK[i] }, p));
    const haut = cy - MODULE.h / 2, k = sensKitronik(m);
    return PASTILLES_KITRONIK.map((t, i) => ({ t, x: cx - k * 8, y: haut + 118 + i * 15 }));
}
/** Pastille d'arrivee de chaque fil : rouge -> 3V, noir -> GND, signaux dans l'ordre -> 0, 1, 2. */
function pastilleDuFil(m) {
    let signal = 0;
    return m.fils.map(f => (f.c === F.rouge ? 3 : f.c === F.noir ? 4 : Math.min(2, signal++)));
}
function dessinKitronik(m, cx, cy) {
    if (m.picto === 'accessbit') return accessbitModule(m, cx, cy).svg;   // inscriptions et pastilles comprises
    const haut = cy - MODULE.h / 2, k = sensKitronik(m);
    const X = dx => cx + k * dx, Y = dy => haut + dy;            // coordonnees locales : dx vers l'exterieur, dy depuis le haut
    const NOIR = '#1c1c1f', BLANC = '#f4f4f4';
    const ecrit = (dx, dy, t, taille, anc) => texte(X(dx), Y(dy), t,
        `fill="#e8e8e8" font-family="sans-serif" font-size="${taille || 7}" text-anchor="${anc === 'm' ? 'middle' : (k > 0) === (anc !== 'e') ? 'start' : 'end'}"`);
    const contour = `stroke="${CONTOUR_KITRONIK}" stroke-width="1.5"`;
    const pied = () => `<path d="M${X(-44)} ${Y(200)} L${X(-30)} ${Y(186)} H${X(30)} L${X(44)} ${Y(200)} Z" fill="${NOIR}" ${contour}/>` +
                       ecrit(0, 197, 'Kitronik', 8, 'm');
    let s = '';
    if (m.picto === 'stopbit') {
        s += r(cx - 15, Y(96), 30, 92, `fill="${NOIR}" ${contour}`) + pied() +
             r(cx - 34, Y(0), 68, 100, `rx="16" fill="#141416" stroke="${BLANC}" stroke-width="2"`);
        // Halo plat (sans flou) autour de chaque feu, sur la tete, visible quand il est allume (majVivant).
        ['#e2261f', '#ffc21a', '#25b356'].forEach((c, i) => {
            s += cercle(cx, Y(24 + i * 26), 16, `class="mv-khalo-feu" data-k="${['rouge', 'orange', 'vert'][i]}" data-v="${visuelFeu(m)}" fill="${c}" opacity="0"`);
        });
        [['#e2261f', '#4a1714', '#ffb3ad', 'rouge'], ['#ffc21a', '#4f4012', '#fff1b0', 'orange'], ['#25b356', '#123a22', '#a8f0c0', 'vert']]
            .forEach(([on, off, reflet, cle], i) => {
                const y = Y(24 + i * 26);
                s += cercle(cx, y, 12, `class="mv-kfeu" data-k="${cle}" data-v="${visuelFeu(m)}" data-on="${on}" data-off="${off}" fill="${off}"`) +
                     `<path d="M${cx - 8} ${y - 3} a9 9 0 0 1 8 -6" stroke="${reflet}" stroke-width="2.5" fill="none" opacity="0.7"/>`;
            });
        s += ecrit(0, 92, 'STOP:bit', 7, 'm');
    } else if (m.picto === 'lampbit') {
        // D'apres la photo (nov. 2026) : poteau etroit au sommet arrondi (capteur au bout), crosse effilee cerclee de
        // blanc vers l'exterieur, tete arrondie avec la LED (halo dessous quand elle est allumee), ovale « Kitronik ».
        const P = (dx, dy) => X(dx) + ' ' + Y(dy), tete = { x: X(80), y: Y(44) };
        const vL = idN('grove-lampbit-visuel', m.ext ? numeroExt(m.ext) : 1);
        s += `<ellipse class="mv-khalo" data-v="${vL}" cx="${tete.x}" cy="${tete.y + 14}" rx="20" ry="10" fill="#fff3b0" opacity="0"/>` +
             `<path d="M${P(-15, 188)} V${Y(24)} A15 15 0 0 ${k > 0 ? 1 : 0} ${X(15)} ${Y(24)} V${Y(188)} Z" fill="${NOIR}" ${contour}/>` + pied() +
             `<path d="M${P(15, 30)} C${P(36, 34)} ${P(50, 26)} ${P(66, 25)} C${P(78, 24)} ${P(84, 30)} ${P(87, 38)} L${P(87, 42)} ` +
             `C${P(80, 38)} ${P(74, 36)} ${P(66, 37)} C${P(48, 39)} ${P(34, 48)} ${P(15, 46)} Z" fill="${NOIR}" stroke="${BLANC}" stroke-width="1.5" stroke-linejoin="round"/>` +
             `<ellipse class="mv-klampe" data-v="${vL}" cx="${tete.x}" cy="${tete.y}" rx="7" ry="4.5" fill="#cfcabd" stroke="#9c978a" stroke-width="0.8"/>` +
             r(cx - 4, Y(12), 8, 6, 'rx="1.5" fill="#f2efe6" stroke="#9c978a" stroke-width="0.6"') +
             ecrit(0, 62, 'LAMP', 7, 'm') + ecrit(0, 71, ':bit', 7, 'm') +
             `<ellipse cx="${cx}" cy="${Y(92)}" rx="12" ry="5" fill="none" stroke="${BLANC}" stroke-width="1"/>`;
    }
    // (ACCESS:bit : dessinee par accessbitModule, retour en tete de fonction.)
    // Pastilles et inscriptions de la carte (les fils s'y terminent, voir le trace des fils).
    pastillesKitronik(m, cx, cy).forEach(({ x, y }, i) => {
        // Inscriptions agrandies (audit ui-ux-pro-max : 7 unites etaient illisibles une fois la scene reduite).
        s += cercle(x, y, 5, 'fill="#c9a54a" stroke="#8a6d22"') + cercle(x, y, 2, `fill="${NOIR}"`) +
             texte(x + k * 9, y + 3.5, INSCRIPTIONS_KITRONIK[m.picto][i],
                   `fill="#ffffff" font-family="sans-serif" font-size="10" font-weight="600" text-anchor="${k > 0 ? 'start' : 'end'}"`);
    });
    return s;
}

/** Dessin d'un module, centre sur (cx, cy), connecteur tourne vers la carte. */
function dessinModule(m, cx, cy) {
    const geo = geometrie(m);
    if (geo) {
        const dessin = geo.def.dessin(geo.cx - geo.w0 / 2, geo.cy - geo.h0 / 2, m);
        return geo.rot ? `<g transform="rotate(${geo.rot} ${geo.cx} ${geo.cy})">${dessin}</g>` : dessin;
    }
    const dessins = window.dessinsMoteursDfr;
    const imbrique = (svg, l, h) => svg.replace('<svg ', `<svg x="${cx - l / 2}" y="${cy - h / 2}" width="${l}" height="${h}" `);
    if (m.picto === 'moteur' && dessins) return imbrique(dessins.tt, 150, 80);
    if (m.picto === 'pas' && dessins) return imbrique(dessins.pas[m.modele] || dessins.pas['28BYJ-48'], 80, 80);
    if (m.picto === 'servo') {
        // Palonnier vers le haut a 90 degres, comme dans « Peripheriques » ; il tourne autour de l'axe (cx + 18, cy).
        return r(cx - 40, cy - 18, 80, 36, 'rx="4" fill="#2c64c4" stroke="#173f85"') + r(cx - 52, cy - 6, 104, 12, 'rx="3" fill="#2c64c4"') +
               cercle(cx + 18, cy, 12, 'fill="#e6e6e6"') +
               `<g class="mv-palonnier" style="transform-origin: ${cx + 18}px ${cy}px">` +
               r(cx + 14, cy - 34, 8, 40, 'rx="4" fill="#f5f5f5" stroke="#bbb"') + '</g>' + cercle(cx + 18, cy, 4, 'fill="#bbb"');
    }
    if (/^(stopbit|lampbit|accessbit)$/.test(m.picto)) return dessinKitronik(m, cx, cy);
    const l = largeurPcb(m), h = 74;
    let s = r(cx - l / 2, cy - h / 2, l, h, 'rx="6" fill="#3d8f4a" stroke="#2a6534"');
    s += cercle(cx - l / 2 + 9, cy - h / 2 + 9, 4, 'fill="#c9a54a"') + cercle(cx + l / 2 - 9, cy + h / 2 - 9, 4, 'fill="#c9a54a"');
    // Connecteur Grove blanc, sur le bord tourne vers la carte.
    if (m.cote === 'g') s += r(cx + l / 2 - 2, cy - 14, 10, 28, 'rx="2" fill="#f2f2f2" stroke="#b9b9b9"');
    else if (m.cote === 'd') s += r(cx - l / 2 - 8, cy - 14, 10, 28, 'rx="2" fill="#f2f2f2" stroke="#b9b9b9"');
    else s += r(cx - 14, cy - h / 2 - 8, 28, 10, 'rx="2" fill="#f2f2f2" stroke="#b9b9b9"');
    switch (m.picto) {
        case 'led': s += cercle(cx, cy, 24, 'class="mv-halo" fill="#ff3b30" opacity="0"') +
                         cercle(cx, cy, 15, 'class="mv-led" fill="#8e2f2c" stroke="#5c1715"') + cercle(cx - 5, cy - 5, 4, 'fill="#ff9d9a" opacity="0.6"'); break;
        case 'bouton': s += r(cx - 18, cy - 18, 36, 36, 'rx="3" fill="#202020"') + cercle(cx, cy, 11, 'class="mv-capuchon" fill="#3a3a3a" stroke="#555"'); break;
        // Repere du potentiometre : il tourne autour de son centre, de -150 a +150 degres (comme dans « Peripheriques »).
        case 'pot': s += r(cx - 18, cy - 18, 36, 36, 'rx="3" fill="#2c64c4"') + cercle(cx, cy, 12, 'fill="#e6e6e6"') +
                         `<g class="mv-pot" style="transform-origin: ${cx}px ${cy}px">` + r(cx - 2, cy - 12, 4, 10, 'fill="#555"') + '</g>'; break;
        // Manette du joystick : deplacee selon X et Y (512 au centre).
        case 'joystick': s += cercle(cx, cy, 24, 'fill="#262626"') + cercle(cx, cy, 13, 'class="mv-manette" fill="#4a4a4a" stroke="#777"'); break;
        // Capteur de pluie du kit pergola : carte bleue a pistes argentees
        case 'pluie': s += r(cx - 30, cy - 22, 60, 44, 'rx="3" fill="#1f5fbf"') +
                           [0, 1, 2, 3, 4, 5].map(i => r(cx - 24 + i * 9, cy - 18, 3, 36, 'fill="#d9d9d9"')).join(''); break;
        case 'lumiere': s += cercle(cx, cy, 13, 'fill="#e8913a" stroke="#a65d18"') + `<path d="M${cx - 8} ${cy - 3} h4 v6 h4 v-6 h4 v6 h4" stroke="#7a3f0a" stroke-width="2" fill="none"/>`; break;
        case 'pir': s += cercle(cx, cy, 24, 'class="mv-pir" fill="#f4f4f4" stroke="#c9c9c9"') + cercle(cx, cy, 14, 'fill="none" stroke="#dcdcdc"'); break;
        case 'buzzer': s += cercle(cx, cy, 20, 'fill="#1e1e1e"') + cercle(cx, cy, 4, 'fill="#555"') +
                            cercle(cx, cy, 28, 'class="mv-onde" fill="none" stroke="#f2c230" stroke-width="3"'); break;
        case 'relais': s += r(cx - 24, cy - 20, 48, 40, 'rx="3" fill="#2c64c4"') + texte(cx, cy + 5, 'RELAIS', 'class="montage-puce" text-anchor="middle"') +
                            cercle(cx + 30, cy + 24, 5, 'class="mv-voyant" fill="#5a1d1d" stroke="#222"'); break;
        case 'dht': s += r(cx - 18, cy - 24, 36, 48, 'rx="3" fill="#7fb3e6"') + [0, 1, 2, 3].map(i => r(cx - 12, cy - 18 + i * 10, 24, 4, 'fill="#4a7fb8"')).join(''); break;
        case 'ultrason': s += cercle(cx - 32, cy, 24, 'fill="#c9cfd6" stroke="#7f8790"') + cercle(cx + 32, cy, 24, 'fill="#c9cfd6" stroke="#7f8790"') +
                              cercle(cx - 32, cy, 15, 'fill="#3a3f45"') + cercle(cx + 32, cy, 15, 'fill="#3a3f45"'); break;
        case 'ruban': s += r(cx - 66, cy - 10, 132, 20, 'fill="#151515"') +
                           [0, 1, 2, 3, 4].map(i => r(cx - 58 + i * 25, cy - 6, 16, 12, `class="mv-ruban" data-i="${i}" fill="#2a2a2a" stroke="#444"`)).join(''); break;
        // Couleurs du module (comme dans « Peripheriques ») : LED 1 rouge, 2 orange, 3 a 10 vertes ; eteintes, en sombre.
        case 'barre': s += r(cx - 64, cy - 14, 128, 28, 'fill="#151515"') + Array.from({ length: 10 }, (_, i) =>
                           r(cx - 58 + i * 12, cy - 9, 8, 18, `class="mv-barre" data-i="${i}" data-couleur="${i === 0 ? '#ff3b30' : i === 1 ? '#ff9500' : '#34c759'}" fill="#2e3a2e"`)).join(''); break;
        case '4d': s += r(cx - 58, cy - 22, 116, 44, 'fill="#111"') + texte(cx, cy + 12, '88:88', 'class="montage-segments mv-4d-repos" text-anchor="middle"') +
                        `<foreignObject class="mv-4d" x="${cx - 56}" y="${cy - 20}" width="112" height="40"></foreignObject>`; break;
        // Ecran : image de l'OLED de « Peripheriques » (128 x 64, meme police que le pilote).
        case 'oled': s += r(cx - 50, cy - 26, 100, 52, 'fill="#05070a" stroke="#333"') +
                          `<image class="mv-oled" x="${cx - 48}" y="${cy - 24}" width="96" height="48" preserveAspectRatio="none"/>`; break;
        // Deux lignes de 16 caracteres, recopiees de l'ecran de « Peripheriques ».
        case 'lcd': s += r(cx - 64, cy - 22, 128, 44, 'class="mv-lcd-fond" fill="#2747c9" stroke="#13246b"') +
                         [0, 1].map(l => texte(cx - 58, cy - 4 + l * 16, '', `class="mv-lcd montage-lcd" data-l="${l}" fill="#f2f6fb"`)).join(''); break;
        case 'lcdrgb': s += r(cx - 64, cy - 22, 128, 44, 'class="mv-lcd-fond" fill="#3c8de0" stroke="#1d5aa0"') +
                            [0, 1].map(l => texte(cx - 58, cy - 4 + l * 16, '', `class="mv-lcd montage-lcd" data-l="${l}" fill="#f2f6fb"`)).join(''); break;
        case 'rtc': s += cercle(cx + 14, cy, 20, 'fill="#c0c4c8" stroke="#6b7075"') + r(cx - 28, cy - 10, 20, 20, 'fill="#111"'); break;
        case 'couleur': s += r(cx - 22, cy - 22, 44, 44, 'rx="4" class="mv-couleur" fill="none" stroke-width="4"') + r(cx - 12, cy - 12, 24, 24, 'fill="#111"') + cercle(cx - 24, cy, 6, 'fill="#fffbe6" stroke="#ccc"') + cercle(cx + 24, cy, 6, 'fill="#fffbe6" stroke="#ccc"'); break;
        case 'pca': s += r(cx - 14, cy - 14, 28, 28, 'fill="#111"') + Array.from({ length: 8 }, (_, i) => r(cx - 66 + i * 8, cy + 20, 6, 10, 'fill="#c9a54a"')).join(''); break;
        case 'pilote': s += r(cx - 16, cy - 16, 32, 32, 'fill="#111"') + r(cx - 30, cy - 30, 14, 14, 'fill="#2f9e5b"') + r(cx + 16, cy - 30, 14, 14, 'fill="#2f9e5b"'); break;
        default: s += r(cx - 14, cy - 14, 28, 28, 'fill="#111"') + r(cx - 10, cy - 10, 20, 20, 'fill="none" stroke="#444"');
    }
    return s;
}

/** Cable du ruban (fixe au-dessus de la carte) : il sort du port, contourne la carte par la gauche puis monte jusqu'a
    la prise du ruban (un fil par contact, ecartes pour ne pas se croiser). */
function routeRuban(f, i, p, basCarte) {
    const ecart = i * 7, xMontee = p.x;
    if (f.d[1] > 0) return Object.assign({}, f, { passage: [[f.x, basCarte + 24 + ecart], [xMontee, basCarte + 24 + ecart]] });
    if (f.d[0] < 0) return Object.assign({}, f, { passage: [[Math.min(f.x - 20 - ecart, xMontee + 40), f.y], [xMontee, f.y]] });
    // Port tourne vers la droite : on monte par la droite, puis on passe au-dessus de la carte
    const xDroite = LARGEUR - 200 + ecart, yHaut = CARTE.y - 20 + ecart;
    return Object.assign({}, f, { passage: [[xDroite, f.y], [xDroite, yHaut], [xMontee + 30, yHaut]] });
}

function dessinFil(f, fin, o) {
    // Courbe de Bezier : chaque extremite part dans sa direction de sortie, decalee le long du connecteur.
    // Un fil peut d'abord suivre des points de passage (le 3V3 de la Grove contourne la carte par le bas).
    const e = { x: fin.x - fin.d[1] * o, y: fin.y + fin.d[0] * o };
    // Coins des points de passage arrondis (rayon jusqu'a 22) : pas d'angle droit sur le trajet.
    let d = `M${f.x} ${f.y}`, depart = f, dir = f.d;
    const pts = f.passage || [];
    pts.forEach(([px, py], k) => {
        const n = Math.hypot(px - depart.x, py - depart.y) || 1;
        dir = [(px - depart.x) / n, (py - depart.y) / n];
        const suiv = pts[k + 1];
        if (suiv) {
            const n2 = Math.hypot(suiv[0] - px, suiv[1] - py) || 1, rayon = Math.min(22, n / 2, n2 / 2);
            d += ` L${px - dir[0] * rayon} ${py - dir[1] * rayon} Q${px} ${py} ${px + (suiv[0] - px) / n2 * rayon} ${py + (suiv[1] - py) / n2 * rayon}`;
        } else d += ` L${px} ${py}`;
        depart = { x: px, y: py };
    });
    // Tangentes moderees : courbes douces, sans « marche » en S entre la prise et le module.
    // f.arrondi (fils souples vers une prise laterale) : tangente d'arrivee plus longue, le fil contourne le module.
    const dist = Math.hypot(e.x - depart.x, e.y - depart.y), long = Math.max(30, dist * 0.33);
    const longFin = f.arrondi ? Math.max(long, dist * f.arrondi) : long;
    d += ` C${depart.x + dir[0] * long} ${depart.y + dir[1] * long} ${e.x - fin.d[0] * longFin} ${e.y - fin.d[1] * longFin} ${e.x} ${e.y}`;
    let s = `<path d="${d}" class="montage-fil-ombre" stroke-linejoin="round"/><path d="${d}" stroke="${f.c}" class="montage-fil" stroke-linejoin="round"/>`;
    if (f.pince) {
        // Pince crocodile serree sur la pastille, dans l'axe du fil.
        const a = Math.atan2(f.d[1], f.d[0]) * 180 / Math.PI;
        s += `<g transform="translate(${f.x} ${f.y}) rotate(${a})">` + r(-4, -6, 30, 12, `rx="5" fill="${f.c}" stroke="#555"`) +
             r(-8, -4, 10, 8, 'rx="2" fill="#c0c4c8" stroke="#6b7075"') + '</g>';
    }
    return s;
}

/** Fiche Grove enfoncee dans la prise d'un module dessine (variante A choisie par l'utilisateur, nov. 2026) : boitier
    blanc a l'ouverture de la prise, qui en depasse de FICHE_DEPASSE ; les fils arrivent a son dos. pts : bord de la
    prise au droit de chaque contact (dans l'ordre des contacts) ; d : sens d'arrivee du cable (vers le module). */
const FICHE_DEPASSE = 4.2 * K_MODULE, FICHE_ENFONCE = 1.6 * K_MODULE, FICHE_MARGE = 1.5 * K_MODULE;
function dessinFiche(pts, d) {
    const a0 = pts[0], a1 = pts[pts.length - 1], l = Math.hypot(a1.x - a0.x, a1.y - a0.y) || 1;
    const u = [(a1.x - a0.x) / l, (a1.y - a0.y) / l];
    const coin = (p, le, pr) => `${(p.x + u[0] * le + d[0] * pr).toFixed(1)},${(p.y + u[1] * le + d[1] * pr).toFixed(1)}`;
    const corps = [coin(a0, -FICHE_MARGE, FICHE_ENFONCE), coin(a1, FICHE_MARGE, FICHE_ENFONCE),
                   coin(a1, FICHE_MARGE, -FICHE_DEPASSE), coin(a0, -FICHE_MARGE, -FICHE_DEPASSE)].join(' ');
    // Nervure du verrou, au milieu du dos de la fiche, et trait au ras de la prise
    const loquet = [coin(a0, l * 0.3, -FICHE_DEPASSE * 0.55), coin(a1, -l * 0.3, -FICHE_DEPASSE * 0.55)];
    return `<g class="montage-fiche"><polygon points="${corps}" fill="#f1efe8" stroke="#a9a597" stroke-width="1" stroke-linejoin="round"/>` +
           `<polyline points="${coin(a0, -FICHE_MARGE, 0)} ${coin(a1, FICHE_MARGE, 0)}" fill="none" stroke="#c9c4b6" stroke-width="1"/>` +
           `<polyline points="${loquet.join(' ')}" fill="none" stroke="#d6d1c3" stroke-width="2" stroke-linecap="round"/></g>`;
}

function dessinerScene(etat) {
    if (etat.carte === 'aucune' && etat.vissee) return dessinVissee(etat.vissee);   // carte Kitronik vissee
    if (etat.carte === 'aucune') return { bas: '', hauteur: CARTE.y + CARTE.h + 20 };   // micro:bit seule
    const basCarte = etat.carte === 'dfr' ? DFR_BAS + 18 : etat.carte === 'motorbit' ? MB_BAS : etat.carte === 'iotbit' ? IOT_BAS : etat.carte === 'bitmaker' ? BM_BAS : GROVE_PCB.y + GROVE_PCB.l;
    let hauteur = disposer(etat.modules, basCarte);
    for (const m of etat.modules) m.couleur = COULEURS_MODULES[m.id] || 'rouge';
    // Modules deplaces par l'eleve (PLACES) : a leur place ; le cable arrive par le cote tourne vers la carte.
    for (const m of etat.modules) {
        const p = !m.surCarte && PLACES[m.id];
        if (!p) continue;
        // Ruban deplace par l'eleve (dec. 2026) : il n'est plus fixe au-dessus de la carte ; son cable et sa fiche
        // suivent comme pour les autres modules.
        m.fixe = false;
        [m.x, m.y] = p;
        m.cote = m.y + MODULE.h / 2 > basCarte ? 'b' : m.x + MODULE.l / 2 < LARGEUR / 2 ? 'g' : 'd';
        hauteur = Math.max(hauteur, m.y + hauteurModule(m) + 96);
    }
    relierHubs(etat.modules);
    // Effets communs des modules dessines (halo des LED), en tete de la scene
    let bas = defsModules() + { dfr: dessinCarteDfr, iotbit: dessinCarteIotbit, motorbit: dessinCarteMotorbit, bitmaker: dessinCarteBitmaker, grove: dessinCarteGrove }[etat.carte]();
    // Ruban sur les LED de la BitMaker : legende sous la carte, a la place du module et de son cable.
    const surCarte = etat.modules.find(m => m.surCarte);
    if (surCarte) hauteur = Math.max(hauteur, basCarte + 50);
    if (surCarte) bas += texte(LARGEUR / 2, basCarte + 30, echap(surCarte.nom + ' · ' + surCarte.etiquette +
                               (surCarte.note ? ' · ' + surCarte.note : '')), 'class="montage-note" text-anchor="middle"');
    let filsDessus = '', points = '', fiches = '';   // points des broches du hub et fiches Grove : par-dessus les fils
    for (const m of etat.modules) {
        if (m.x === undefined) continue;
        const fin = arrivee(m), n = m.fils.length;
        m.routeBas = false;
        const geo = geometrie(m), contacts = geo && geo.def.connecteur.contacts;
        // Hub I2C : le cable de la carte entre dans J1 et chaque fil finit sur sa broche, marquee d'un point ; dessine
        // par-dessus le hub (sinon le boitier de la prise le cacherait).
        if (m.hub && geo && n === 4) {
            const broches = brochesHub(geo, 1);
            m.fils.forEach((f, i) => { filsDessus += dessinFil(f, { x: broches[i].x, y: broches[i].y, d: fin.d }, 0); points += pointBroche(broches[i], f.c); });
            continue;
        }
        // Modules branches sur un hub : leurs fils partent des broches de J2 a J4, par-dessus le hub, avec un point.
        const depuisHub = m.fils.length && m.fils[0].surHub;
        if (depuisHub) for (const f of m.fils) points += pointBroche(f, f.c);
        // Module dessine (modele R4) : chaque fil arrive sur son contact de la prise (SIG, NC, VCC, GND), d'apres la serigraphie.
        // Moins de fils que de contacts (3 fils G/V/S de l'IoT:bit sur une prise Grove a 4 contacts) : chaque fil va sur
        // le contact de sa couleur, la place NC reste vide (dec. 2026 ; avant, courbes libres jusqu'au module).
        const cablage = choixCablage();
        const filsGrove = contacts && n > 0 && n < contacts.length && m.fils.every(f => GROVE.includes(f.c));
        if (contacts && (contacts.length === n || filsGrove)) {
            const conn = geo.def.connecteur, vertical = conn.sens === 'haut' || conn.sens === 'bas';
            // Rang de chaque fil parmi ceux presents, dans l'ordre des contacts : sert a espacer les fils de la nappe.
            const ordreContacts = m.fils.map((f, j) => { const c = GROVE.indexOf(f.c); return c >= 0 ? c : j; });
            const rangPresent = ordreContacts.map(c => ordreContacts.filter(x => x < c).length);
            const bordsFiche = [];   // bord de la prise au droit de chaque contact, pour dessiner la fiche
            m.fils.forEach((f, iFil) => {
                // Contact choisi par la couleur du fil (jaune SIG1, blanc SIG2, rouge VCC, noir GND) : l'ordre des fils
                // depend de la carte (inverse sur la BitMaker, ou le noir arrivait sur SCL ; nov. 2026).
                const iCouleur = GROVE.indexOf(f.c), i = iCouleur >= 0 ? iCouleur : iFil, iNappe = rangPresent[iFil];
                const p = vertical ? geo.point(contacts[i], conn.y) : geo.point(conn.x, contacts[i]);
                if (cablage === 'souple' && !m.fixe) {
                    // Fils souples : courbe directe jusqu'au dos de la fiche Grove.
                    bordsFiche[i] = p;
                    const bout = { x: p.x - fin.d[0] * FICHE_DEPASSE, y: p.y - fin.d[1] * FICHE_DEPASSE, d: fin.d };
                    // Prise ouverte sur le cote (ecrans LCD) : arrivee plus large, sans traverser l'ecran.
                    const fil = dessinFil(fin.d[0] !== 0 ? Object.assign({}, f, { arrondi: 0.9 }) : f, bout, 0);
                    if (geo.def.filsDessus || depuisHub) filsDessus += fil; else bas += fil;
                    return;
                }
                // Prise en bas a gauche du circuit, ouverte vers la gauche (ecrans LCD) : le cable contourne le module
                // par le cote le plus court (demande de l'utilisateur, nov. 2026 ; avant, toujours par le haut, meme
                // quand le cable arrivait a hauteur du module) : par le haut, ou sous le module puis par son coin bas
                // gauche (le texte du module descend alors sous les fils). Fils ranges pour ne pas se croiser au coin.
                // Le cable sort d'abord de sa prise dans le sens ou elle s'ouvre (vers le bas sous le shield Grove,
                // sur le cote pour les prises laterales), sans traverser la carte ni les prises voisines (nov. 2026).
                const haut = geo.cy - geo.h0 / 2, basM = geo.cy + geo.h0 / 2;
                let yDessus = haut - 28;
                const yDessous = basM + 12, xGauche = geo.cx - geo.w0 / 2 - 22;
                // Modules d'un hub (prises ouvertes vers le bas) : chaque prise a sa rangee, J2 la plus haute, J4 la plus
                // basse ; sinon les cables de J2 et J3 suivent la meme rangee et se croisent (nov. 2026). Jamais plus
                // haut que la sortie de la prise.
                let basHub;
                if (depuisHub) {
                    const hubM = etat.modules.find(x => x.id === m.source.hub), gh = hubM && geometrie(hubM);
                    if (gh) basHub = gh.cy + gh.h0 / 2;
                    // Module au-dessus du hub (deplace par l'eleve) : le cable descend sous le hub puis remonte ; la
                    // rangee de J2 est alors la plus basse (la plus eloignee des modules), sinon les cables se superposent.
                    // Multiplexeur (jusqu'a 8 canaux) : une rangee par canal utilise, et non par prise.
                    const freres = hubM && hubM.picto === 'mux' ? etat.modules.filter(x => x.source && x.source.hub === hubM.id).map(x => x.source.prise).sort((a, b) => a - b) : null;
                    const decal = freres ? (freres.length - 1 - freres.indexOf(m.source.prise)) * 26 : (4 - m.source.prise) * 26;
                    if (gh) yDessus = haut > basHub ? Math.max(yDessus - decal, basHub + 14) : basHub + 14 + decal;
                }
                const [sx, sy] = f.d, surCarte = !depuisHub;
                const sortie = { x: f.x + sx * 22, y: f.y + sy * 22 };
                if (surCarte && sy > 0) sortie.y = Math.max(sortie.y, basCarte + 14);
                if (surCarte && sy < 0) sortie.y = Math.min(sortie.y, CARTE.y - 14);
                // Rangee du passage (au-dessus ou au-dessous du module) : dans le prolongement de la sortie, et hors de
                // la carte si la prise s'ouvre a l'oppose du module ; la plus courte des rangees possibles.
                const opposee = sx !== 0 && (xGauche - sortie.x) * sx < 0;
                const permise = y => sy > 0 ? y >= sortie.y : sy < 0 ? y <= sortie.y
                    : !(surCarte && opposee) || y < CARTE.y - 14 || y > basCarte + 14;
                const cout = y => Math.abs(y - sortie.y) + Math.abs(p.y - y);
                const rangees = [yDessus, yDessous].filter(permise).sort((a, b) => cout(a) - cout(b));
                const rangee = rangees.length ? rangees[0] : sy !== 0 ? sortie.y : basCarte + 28;
                const parBas = rangee > p.y;
                if (parBas && rangee >= yDessous) m.routeBas = true;
                // Fils ranges pour ne pas se croiser : kd a l'arrivee (ordre des contacts de l'ecran), ks a la sortie
                // (ordre dans la prise de la carte). Les deux ordres different souvent : l'echange se fait une seule
                // fois, en biais, au milieu du trajet horizontal, comme un cable legerement vrille (nov. 2026).
                const kd = parBas ? iNappe : n - 1 - iNappe, v = parBas ? 1 : -1;
                const rang = cle => { const tri = m.fils.map((g, j) => j).sort((a, b) => cle(m.fils[b]) - cle(m.fils[a])); return tri.indexOf(iFil); };
                const xc = xGauche - kd * 7, yArrivee = rangee + v * kd * 6;
                const passage = [];
                let xDebut;
                if (sy !== 0) {
                    // Sortie verticale : le fil le plus proche du cote ou part le cable tourne le premier.
                    const ks = rang(g => g.x * Math.sign(xc - f.x));
                    // Rangees de rangee a rangee + v * 18 ; le premier a tourner prend celle la plus proche de la prise.
                    const yDepart = rangee + v * (Math.sign(sy) === v ? ks : n - 1 - ks) * 6;
                    passage.push([f.x, yDepart]);
                    xDebut = f.x;
                    if (yDepart !== yArrivee && Math.abs(xc - xDebut) > 90) {
                        const xm = (xDebut + xc) / 2, h = Math.sign(xc - xDebut), demi = Math.min(45, Math.abs(xc - xDebut) / 4);
                        passage.push([xm - h * demi, yDepart], [xm + h * demi, yArrivee]);
                    } else if (yDepart !== yArrivee) passage.push([xc + 30, yDepart], [xc + 30, yArrivee]);
                } else {
                    // Sortie laterale : le fil le plus proche du cote ou monte (ou descend) le cable tourne le premier,
                    // puis, au coin suivant, celui qui est le plus loin de la carte.
                    // t : sens dans lequel le cable monte ou descend vers sa rangee (pas forcement v).
                    const t = Math.sign(rangee - f.y) || v;
                    const ks1 = rang(g => g.y * t), xVoie = sortie.x + sx * ks1 * 6;
                    const memeSens = Math.sign(xc - xVoie) === sx;
                    const ordre = memeSens ? n - 1 - ks1 : ks1;   // ordre de passage au coin suivant
                    const yDepart = rangee + v * (t === v ? ordre : n - 1 - ordre) * 6;
                    passage.push([xVoie, f.y], [xVoie, yDepart]);
                    xDebut = sortie.x;
                    if (yDepart !== yArrivee && Math.abs(xc - xDebut) > 90) {
                        const xm = (xDebut + xc) / 2, h = Math.sign(xc - xDebut), demi = Math.min(45, Math.abs(xc - xDebut) / 4);
                        passage.push([xm - h * demi, yDepart], [xm + h * demi, yArrivee]);
                    } else if (yDepart !== yArrivee) passage.push([xc + 30, yDepart], [xc + 30, yArrivee]);
                }
                const yPassage = yArrivee;
                passage.push([xc, yPassage], [xc, p.y], [xc + 14, p.y]);
                const contour = geo.def.filsDessus && Object.assign({}, f, { passage });
                // Fiche Grove (sauf ruban fixe sur la carte) : le fil s'arrete au dos de la fiche, en dehors de la prise.
                const avecFiche = !m.fixe;
                if (avecFiche) bordsFiche[i] = p;
                const bout = avecFiche ? { x: p.x - fin.d[0] * FICHE_DEPASSE, y: p.y - fin.d[1] * FICHE_DEPASSE } : p;
                const fil = dessinFil(m.fixe ? routeRuban(f, iFil, p, basCarte) : contour || f, { x: bout.x, y: bout.y, d: fin.d }, 0);
                if (geo.def.filsDessus || depuisHub) filsDessus += fil; else bas += fil;
            });
            if (bordsFiche.filter(Boolean).length === n) fiches += dessinFiche(bordsFiche, fin.d);
            continue;
        }
        // Cartes Kitronik cablees : chaque fil finit sur sa pastille (0, 1, 2, 3V, GND), par-dessus la carte, avec un point.
        if (/^(stopbit|lampbit|accessbit)$/.test(m.picto)) {
            const cxK = m.x + MODULE.l / 2, pads = pastillesKitronik(m, cxK, m.y + MODULE.h / 2), cibles = pastilleDuFil(m);
            const k = sensKitronik(m), lateral = m.cote === 'd' || m.cote === 'g';
            m.fils.forEach((f, i) => {
                const p = pads[cibles[i]];
                // Fil qui sort VERS LE BAS (broches P3 a P11 a gauche de la Motor:bit) vers une carte placee sur le cote :
                // il descend sous la carte d'extension, la longe par le bas, puis remonte (nov. 2026) ; tout droit, il
                // traversait la carte en diagonale.
                const yDessous = basCarte + 16 + i * 5;
                const parDessous = lateral && f.d[1] > 0 ? x => [[f.x, yDessous], [x, yDessous]] : () => [];
                // Module sous la carte : le fil ne traverse pas le module (tete du feu, carte de l'ACCESS:bit) ; il
                // descend dans un couloir du cote des pastilles, hors du dessin (largeur 2 x 44), puis y entre a
                // l'horizontale. Fils decales de 5 unites pour ne pas se superposer.
                if (m.picto === 'accessbit') {
                    // Pastilles en rangee en haut de la carte : le fil passe au-dessus du module, puis descend sur sa pastille.
                    const yRang = m.y - 16 - i * 5;
                    // Couloir le long du bord de la carte tourne vers la carte d'extension (la carte est decalee dans sa place).
                    const xs = pads.map(q => q.x), bord = k > 0 ? Math.min(...xs) - 23 * ECHELLE_ACCESSBIT : Math.max(...xs) + 30 * ECHELLE_ACCESSBIT;
                    const xc = bord - k * (14 + i * 4);
                    const passage = lateral ? (f.d[1] > 0 ? parDessous(xc) : [[xc, f.y]]).concat([[xc, yRang], [p.x, yRang]])
                                            : [[f.x, yRang], [p.x, yRang]];
                    filsDessus += dessinFil(Object.assign({}, f, { passage }), { x: p.x, y: p.y, d: [0, 1] }, 0);
                } else if (!lateral) {
                    const xc = cxK - k * (52 + i * 5), yRang = m.y - 18 - i * 5;
                    const route = Object.assign({}, f, { passage: [[f.x, yRang], [xc, yRang], [xc, p.y - 12]] });
                    filsDessus += dessinFil(route, { x: p.x, y: p.y, d: [k, 0] }, 0);
                } else if (f.d[1] > 0) {
                    // Couloir le long du poteau, du cote des pastilles, puis entree a l'horizontale dans la pastille.
                    const xc = cxK - k * (30 + i * 4);
                    filsDessus += dessinFil(Object.assign({}, f, { passage: parDessous(xc).concat([[xc, p.y]]) }), { x: p.x, y: p.y, d: [k, 0] }, 0);
                } else filsDessus += dessinFil(f, { x: p.x, y: p.y, d: fin.d }, 0);
                points += cercle(p.x, p.y, 3, `fill="${f.c}" stroke="#333" stroke-width="0.8"`);
            });
            continue;
        }
        // Moteur C.C. (motoreducteur jaune, dec. 2026) : le fil rouge arrive sur la cosse du haut, le noir sur celle du bas,
        // au bout du moteur metallique (a droite du dessin), comme sur le visuel choisi par l'utilisateur.
        if (m.picto === 'moteur' && window.dessinsMoteursDfr && n === 2) {
            cossesMoteur(m).forEach((c, i) => { bas += dessinFil(m.fils[i], { x: c.x, y: c.y, d: [-1, 0] }, 0); });
            continue;
        }
        m.fils.forEach((f, i) => { const fil = dessinFil(f, fin, (i - (n - 1) / 2) * 6); if (depuisHub) filsDessus += fil; else bas += fil; });
    }
    for (const m of etat.modules) {
        if (m.x === undefined) continue;
        const hMod = hauteurModule(m), cx = m.x + MODULE.l / 2, cy = m.y + MODULE.h / 2;
        const vivant = m.vivant || VIVANT[m.nom] || m.picto;
        // Bouton poussoir et joystick : on appuie directement dessus (meme effet que dans « Peripheriques »).
        // Detecteur PIR dessine : un clic sur la lentille bascule le mouvement (comme le modele).
        const pirDessine = vivant === 'pir' && DESSINS_MODULES[m.picto];
        const appui = vivant === 'joystick' && DESSINS_MODULES[m.picto]
            ? ` role="button" tabindex="0" aria-label="${echap(m.nom)} ${echap(m.etiquette)} : glisser ou flèches pour pousser le manche, Espace pour appuyer"`
            : vivant === 'bouton' || vivant === 'joystick'
            ? ` role="button" tabindex="0" aria-label="${echap(m.nom)} ${echap(m.etiquette)} : maintenir pour appuyer"`
            : vivant === 'inter'
            ? ` role="switch" aria-checked="false" tabindex="0" aria-label="${echap(m.nom)} ${echap(m.etiquette)} : cliquer pour faire glisser le curseur (HIGH ou LOW)"`
            : vivant === 'infrarouge'
            ? ` role="switch" aria-checked="false" tabindex="0" aria-label="${echap(m.nom)} ${echap(m.etiquette)} : cliquer pour placer ou retirer une surface claire"`
            : pirDessine ? ` role="button" tabindex="0" aria-label="${echap(m.nom)} ${echap(m.etiquette)} : cliquer pour simuler un mouvement (un autre clic l'arrête)"` : '';
        // Potentiometre dessine : bouton noir tourne a la souris, fleches du clavier (role slider)
        const reglable = vivant === 'pot' && DESSINS_MODULES[m.picto]
            ? ` role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="1023" aria-label="${echap(m.nom)} ${echap(m.etiquette)} : tourner le bouton (flèches du clavier)"` : '';
        // Ruban fixe au-dessus de la carte : ses libelles au-dessus de lui (sous lui, il y a la carte)
        // Cable passe sous le module (ecrans LCD) : le texte descend sous les fils.
        const yLib = m.fixe ? m.y - 92 : m.y + hMod + (m.routeBas ? 34 : 0);
        if (m.routeBas) hauteur = Math.max(hauteur, yLib + 96);
        // Hub I2C : ses libelles a droite, les cables de ses modules partent par le bas
        const geoHub = m.hub && geometrie(m);
        // Multiplexeur (2 fois plus long que le hub) : libelles au-dessus de son bord droit, sinon ils touchent la carte.
        const muxLib = geoHub && m.hub === 'mux';
        const xLib = geoHub ? geoHub.cx + (geoHub.rot % 180 ? geoHub.h0 : geoHub.w0) / 2 + (muxLib ? 0 : 14) : cx;
        const ancreLib = muxLib ? 'end' : geoHub ? 'start' : 'middle', yLibH = muxLib ? geoHub.cy - geoHub.h0 / 2 - 56 : geoHub ? geoHub.cy - 30 : yLib;
        bas += `<g class="montage-module${appui ? ' montage-appui' : ''}" data-id="${echap(m.id || '')}" data-vivant="${vivant}" data-cle="${echap(m.cle || '')}" data-zone="${m.zone || ''}"${m.fixe ? ' data-fixe="1"' : ''}${appui}${reglable}>${dessinModule(m, cx, cy)}` +
               texte(xLib, yLibH + 22, echap(m.nom), `class="montage-libelle" text-anchor="${ancreLib}"`) +
               texte(xLib, yLibH + 42, echap(m.etiquette + (muxLib && m.note ? ' · ' + m.note : '')), `class="montage-note" text-anchor="${ancreLib}"`);
        if (m.conflit) {
            const g = geometrie(m), tourne = g && g.rot % 180;
            const l = g ? (tourne ? g.h0 : g.w0) : MODULE.l, h = g ? (tourne ? g.w0 : g.h0) : hMod;
            const x0 = g ? g.cx - l / 2 : m.x, y0 = g ? g.cy - h / 2 : m.y;
            bas += r(x0 - 8, y0 - 8, l + 16, h + 16, 'rx="10" class="montage-conflit"');
        }
        bas += texte(cx, yLib + 62, '', 'class="montage-valeur" text-anchor="middle"');
        // Une mention par ligne (nov. 2026) : sur une seule ligne, « hors port Grove, câblage automatique » debordait
        // sous le module voisin et les deux textes se superposaient.
        const morceaux = (t, alerte) => (t ? String(t).split(/\s*(?:,|·)\s*/).filter(Boolean).map(x => ({ x, alerte })) : []);
        // Multiplexeur : sa mention (hub I2C, J3) est sur la ligne de son etiquette, au-dessus ; dessous passent ses cables.
        const mentions = morceaux(m.alerte, true).concat(muxLib ? [] : morceaux(m.note, false));
        mentions.forEach(({ x: t, alerte }, i) => {
            bas += texte(cx, yLib + 82 + i * 18, echap(t), `class="montage-note${alerte ? ' alerte' : ''}${alerte && m.conflit ? ' conflit' : ''}" text-anchor="middle"`);
        });
        if (mentions.length > 1) hauteur = Math.max(hauteur, yLib + 82 + mentions.length * 18 + 10);
        bas += '</g>';
    }
    bas += filsDessus + fiches + points;
    // Variante B (menu « Carte d'extension ») : la carte Kitronik vissee est seulement signalee sous le montage.
    if (etat.mentionVissee) {
        const def = KITRONIK_MONTAGE[etat.mentionVissee], pins = window.cablageKitronik(etat.mentionVissee).map(p => 'P' + p.slice(3)).join(', ');
        const yMention = Math.max(hauteur, basCarte + 60);   // toujours sous la carte d'extension et ses fils
        bas += texte(LARGEUR / 2, yMention, echap(def.nom + ' ' + trTexte('vissée sur la micro:bit') + ' (' + pins + ') : ' + trTexte('non dessinée')),
                     'class="montage-note" text-anchor="middle"');
        hauteur = yMention + 26;
    }
    return { bas, hauteur };
}

// ---------- Panneau ----------
const panneau = $('montage-panneau'), scene = $('montage-scene'), bouton = $('btn-montage');
const svgBas = $('montage-svg-bas'), svgHaut = $('montage-svg-haut'), place = $('montage-carte');
const titre = $('montage-sous-titre'), resume = $('montage-resume'), fermer = $('montage-fermer');
// Barre de la simulation (index.html, nov. 2026) : menu « Carte d'extension » et bouton « Agrandir » / « Fermer ».
const choix = $('sim-carte'), choixAuto = $('montage-choix-auto'), nomCarteMenu = $('sim-carte-nom');
const colonne = $('montage-colonne'), zoneColonne = $('montage-colonne-zone');
const boutonAgrandir = $('sim-agrandir');
const NOMS_CARTES = { grove: 'Grove Shield v2.0', bitmaker: 'BitMaker V2', motorbit: 'Motor:bit V1.6', dfr: 'DFR0548', iotbit: 'IoT:bit' };
const ICONE_AGRANDIR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
    + 'stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/>'
    + '<line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
const ICONE_FERMER = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" '
    + 'aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';
const console_ = $('simulateur-console'), conteneur = $('simulator-container');
const zoneGrand = panneau ? panneau.querySelector('.montage-zone') : null;
const enteteGrand = panneau ? panneau.querySelector('.montage-entete') : null;
// mode : 'carte' (carte seule), 'colonne' (montage dans la colonne) ou 'grand' (par-dessus les blocs).
let mode = 'carte', grandDemande = false, utile = false, hauteurScene = 600, emplacement = null, attente = null;

// Carte Grove ou BitMaker, memorisee dans le navigateur (Grove par defaut, ou si le stockage est indisponible).
const CLE_CARTE = 'montageCarte';
function choixCarte() {
    try { const c = localStorage.getItem(CLE_CARTE); return c === 'bitmaker' || c === 'motorbit' ? c : 'grove'; } catch (erreur) { return 'grove'; }
}
// Carte Kitronik vissee avec une carte d'extension : « pinces » (variante A, par defaut) ou « mention » (variante B).
const CLE_VISSEE = 'montageKitronikVissee';
function choixVissee() {
    try { return localStorage.getItem(CLE_VISSEE) === 'mention' ? 'mention' : 'pinces'; } catch (erreur) { return 'pinces'; }
}
// Trace des cables des modules (dec. 2026, demande de l'utilisateur) : « nappe » (par defaut : fils paralleles, virages
// arrondis, contournement du module, comme les ecrans) ou « souple » (courbe directe de la broche a la prise).
const CLE_CABLAGE = 'montageCablage';
function choixCablage() {
    try { return localStorage.getItem(CLE_CABLAGE) === 'souple' ? 'souple' : 'nappe'; } catch (erreur) { return 'nappe'; }
}

// ---------- Vue de la simulation : un espace de travail, comme la zone des blocs ----------
// Comme la version Arduino R4 (VUE, zoomer, recentrerVue de r4-board-svg.js, nov. 2026) : ECHELLE FIXE (elargir la
// colonne donne de la place autour, la carte ne grossit pas) ; molette = zoom autour du pointeur (x 1,2 par cran, de
// 0,3 a 3 fois la taille normale) ; glisser le fond = se deplacer ; boutons Recentrer / + / − en bas a droite. Tant que
// l'eleve n'a ni zoome ni deplace la vue, elle se recentre seule (nouveau module, autre zone, autre taille).
// (VUE.cx, VUE.cy) = point de la scene (en unites, 1000 de large) affiche au centre du cadre ; VUE.s = pixels par unite.
const ECHELLE_NORMALE = 0.75;   // la micro:bit (280 unites) a la taille de l'ancienne carte seule (210 px)
const ZOOM_MINI = 0.3, ZOOM_MAXI = 3, PAS_ZOOM = 1.2;
const VUE = { s: ECHELLE_NORMALE, cx: LARGEUR / 2, cy: 300, touchee: false };
function cadreVue() { return scene.parentElement; }

function appliquerVue() {
    const cadre = cadreVue();
    if (!cadre) return;
    const l = cadre.clientWidth, h = cadre.clientHeight;
    scene.style.transform = `translate(${l / 2 - VUE.cx * VUE.s}px, ${h / 2 - VUE.cy * VUE.s}px) scale(${VUE.s})`;
}

/** Zoome d'un facteur f autour du point (px, py) du cadre, en pixels (le point sous le pointeur y reste). */
function zoomer(f, px, py) {
    const cadre = cadreVue();
    if (!cadre) return;
    if (px === undefined) { px = cadre.clientWidth / 2; py = cadre.clientHeight / 2; }
    const s0 = VUE.s, s1 = Math.max(ECHELLE_NORMALE * ZOOM_MINI, Math.min(ECHELLE_NORMALE * ZOOM_MAXI, s0 * f));
    const dx = px - cadre.clientWidth / 2, dy = py - cadre.clientHeight / 2;
    VUE.cx += dx / s0 - dx / s1;
    VUE.cy += dy / s0 - dy / s1;
    VUE.s = s1;
    VUE.touchee = true;
    appliquerVue();
}

/** Bornes du contenu de la scene (carte d'extension, modules, cables, etiquettes, micro:bit), en unites. */
function bornesContenu() {
    let x0 = CARTE.x, y0 = CARTE.y, x1 = CARTE.x + CARTE.l, y1 = CARTE.y + CARTE.h;
    try {
        const b = svgBas.getBBox();
        if (b && b.width) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
    } catch (erreur) { /* scene pas encore affichee */ }
    return { x0, y0, x1, y1 };
}

/** Recentrer : toute la simulation dans le cadre, sans depasser la taille normale. */
function recentrerVue() {
    const cadre = cadreVue();
    // Cadre pas encore affiche (taille nulle) : on ne calcule rien, sinon le zoom tomberait au minimum
    if (!cadre || cadre.clientWidth < 50 || cadre.clientHeight < 50) return;
    const b = bornesContenu(), marge = 20;
    const s = Math.min((cadre.clientWidth - 2 * marge) / (b.x1 - b.x0), (cadre.clientHeight - 2 * marge) / (b.y1 - b.y0));
    VUE.s = Math.max(ECHELLE_NORMALE * ZOOM_MINI, Math.min(ECHELLE_NORMALE, s));
    VUE.cx = (b.x0 + b.x1) / 2;
    VUE.cy = (b.y0 + b.y1) / 2;
    VUE.touchee = false;
    appliquerVue();
}

// Taille du cadre changee (colonne elargie, fenetre, vue agrandie) : meme echelle, recentrage si la vue n'a pas ete touchee.
function cadreRedimensionne() { if (!VUE.touchee) recentrerVue(); else appliquerVue(); }

const ICONES_VUE = {
    recentrer: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'
        + '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    moins: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
};
function installerVue() {
    const cadre = cadreVue();
    // Boutons Recentrer / + / − : dans le cadre, ils le suivent (colonne ou vue agrandie).
    const boutons = document.createElement('div');
    boutons.className = 'vue-boutons';
    [['recentrer', 'Recentrer la simulation', recentrerVue], ['plus', 'Zoomer', () => zoomer(PAS_ZOOM)],
     ['moins', 'Dézoomer', () => zoomer(1 / PAS_ZOOM)]].forEach(([nom, titreBouton, action]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = titreBouton;
        b.setAttribute('aria-label', titreBouton);
        b.innerHTML = ICONES_VUE[nom];
        b.addEventListener('click', action);
        boutons.appendChild(b);
    });
    cadre.appendChild(boutons);
    // Molette = zoom (pas le defilement de la colonne), autour du pointeur.
    cadre.addEventListener('wheel', e => {
        if (!e.deltaY) return;
        e.preventDefault();
        const r = cadre.getBoundingClientRect();
        zoomer(e.deltaY < 0 ? PAS_ZOOM : 1 / PAS_ZOOM, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    // Glisser le fond = se deplacer. La carte (boutons, logo, broches), les modules qu'on appuie et les boutons gardent
    // leur propre geste.
    cadre.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('#microbit-board, .montage-module, .vue-boutons, button, input, select')) return;
        const x0 = e.clientX, y0 = e.clientY, cx0 = VUE.cx, cy0 = VUE.cy;
        let bouge = false;
        const bouger = ev => {
            if (!bouge && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 4) return;   // simple clic tremble
            if (!bouge) { bouge = true; cadre.classList.add('vue-deplacee'); }
            VUE.cx = cx0 - (ev.clientX - x0) / VUE.s;
            VUE.cy = cy0 - (ev.clientY - y0) / VUE.s;
            VUE.touchee = true;
            appliquerVue();
        };
        const finir = () => {
            cadre.classList.remove('vue-deplacee');
            cadre.removeEventListener('pointermove', bouger);
            cadre.removeEventListener('pointerup', finir);
            cadre.removeEventListener('pointercancel', finir);
        };
        cadre.setPointerCapture(e.pointerId);
        cadre.addEventListener('pointermove', bouger);
        cadre.addEventListener('pointerup', finir);
        cadre.addEventListener('pointercancel', finir);
    });
    new ResizeObserver(cadreRedimensionne).observe(cadre);
}

function redessiner() {
    const etat = lireMontage();
    utile = etat.utile;
    if (window.majChampsPort) window.majChampsPort();   // menus « port » : libelles de la carte affichee (un.js)
    appliquerMode();
    if (mode === 'carte') return;
    dessinerSvg(etat);
    titre.textContent = { dfr: 'Carte moteurs DFRobot DFR0548', motorbit: 'Carte moteurs ELECFREAKS Motor:bit V1.6',
                          iotbit: 'Carte WiFi ELECFREAKS IoT:bit',
                          bitmaker: 'Carte BitMaker V2 (Seeed)', grove: 'Carte Grove Shield for micro:bit v2.0 (Seeed)',
                          aucune: 'Carte micro:bit V2' }[etat.carte] +
                         (etat.vissee ? ' vissée sur la carte ' + { stopbit: 'STOP:bit', lampbit: 'LAMP:bit', accessbit: 'ACCESS:bit' }[etat.vissee] : '');
    finirRedessin(etat);
}

/** Dessine la scene (carte d'extension, modules, cables) ; sert aussi pendant le deplacement d'un module. */
let dernierEtat = null;
// Tableau synchronise avec le montage : la pastille de « LED sur broche » prend la couleur de sa LED (rouge par defaut,
// comme le dessin). Regle de style par broche (data-broche, un.js) : elle survit a la reconstruction de la liste.
function couleursLedsTableau(etat) {
    let feuille = document.getElementById('couleurs-leds-tableau');
    if (!feuille) { feuille = document.createElement('style'); feuille.id = 'couleurs-leds-tableau'; document.head.appendChild(feuille); }
    feuille.textContent = etat.modules.filter(m => m.picto === 'led' && m.pins).map(m => {
        const c = COULEURS_LED[COULEURS_MODULES[m.id]] || COULEURS_LED.rouge;
        return `#grove-leds .led-broche[data-broche="${m.pins[0].replace('pin', '')}"] .led-pastille { ` +
               `background: radial-gradient(circle at 35% 30%, #ffffff, ${c.allumee} 45%, ${c.eteinte}); box-shadow: 0 0 7px ${c.halo}; }`;
    }).join('\n');
}

function dessinerSvg(etat) {
    dernierEtat = etat;
    couleursLedsTableau(etat);
    const { bas, hauteur } = dessinerScene(etat);
    hauteurScene = hauteur;
    scene.style.height = hauteur + 'px';
    for (const svg of [svgBas, svgHaut]) svg.setAttribute('viewBox', `0 0 ${LARGEUR} ${hauteur}`);
    svgBas.innerHTML = bas;
    const fente = { dfr: FENTE, iotbit: FENTE_IOTBIT, motorbit: FENTE_MOTORBIT, bitmaker: FENTE_BITMAKER, grove: FENTE_GROVE }[etat.carte];
    // Carte Kitronik vissee : micro:bit tournee d'un quart de tour (STOP:bit, LAMP:bit), vis sur les anneaux.
    const tournee = etat.vissee === 'stopbit' || etat.vissee === 'lampbit';
    place.classList.toggle('montage-carte-tournee', tournee);
    place.style.left = tournee ? VISSEE_TOURNEE.l + 'px' : '';
    place.style.top = tournee ? VISSEE_TOURNEE.t + 'px' : '';
    if (etat.vissee) {
        svgHaut.innerHTML = visVissee(etat.vissee);
    } else if (!fente) {
        svgHaut.innerHTML = '';   // micro:bit seule : pas de connecteur
    } else {
        // Connecteur en plastique gris fonce sur la BitMaker et la Motor:bit, noir sur les deux autres cartes.
        // Fente bleue sur l'IoT:bit (photo du fabricant).
        const plastique = etat.carte === 'iotbit' ? 'fill="#2f63c9" stroke="#1d4590"'
                        : etat.carte === 'bitmaker' || etat.carte === 'motorbit' ? 'fill="#3a3c42" stroke="#55585f"' : 'fill="#0b0b0b" stroke="#2b2b2b"';
        svgHaut.innerHTML = r(fente.x, fente.y, fente.l, fente.h, `rx="4" ${plastique} stroke-width="2"`) +
                            r(fente.x + 6, fente.y + 4, fente.l - 12, 3, 'fill="#2a2a2a"') +
                            // Pattes cuivrees du connecteur, visibles sous le boitier sur la Grove v2.0.
                            (etat.carte === 'dfr' ? '' : Array.from({ length: 40 }, (_, i) =>
                                r(fente.x + 10 + i * 7.3, fente.y + fente.h - 2, 3, 7, 'fill="#b87333"')).join(''));
    }
}

// ---------- Carte Kitronik vissee sur la micro:bit (nov. 2026, variante A choisie par l'utilisateur) ----------
// Programme sans carte d'extension qui utilise UNE carte Kitronik sur son brochage d'origine : la carte est vissee sur
// les cinq anneaux de la micro:bit (pastilles 0, 1, 2, 3V, GND), sans fils, comme sur les photos de Kitronik.
// STOP:bit et LAMP:bit : poteau debout, micro:bit tournee d'un quart de tour (sens horaire), son bord a anneaux le
// long du poteau, anneau 0 en haut ; l'ecran tourne avec elle, comme sur la vraie carte. ACCESS:bit : micro:bit droite,
// au-dessus de la carte. Le poteau est dessine DERRIERE la micro:bit (ses pastilles se voient par les trous des
// anneaux) ; les vis sont dessinees par-dessus (svgHaut). Place de la micro:bit (#montage-carte) : decalee et tournee
// par la classe montage-carte-tournee (index.html).
const VISSEE_TOURNEE = { l: 360, t: 150 };   // place de la micro:bit tournee (coin haut gauche avant rotation)
const ANNEAUX_X = [20.56, 76.84, 140, 203.16, 259.44], ANNEAU_Y = 193.1;   // trous des anneaux sur la carte (280 x 230)
/** Centres des cinq anneaux dans la scene, anneau 0 en premier. */
function anneauxVissee(ext) {
    if (ext === 'accessbit') return ANNEAUX_X.map(x => ({ x: CARTE.x + x, y: CARTE.y + ANNEAU_Y }));
    // Rotation d'un quart de tour horaire autour du centre de la place : X = l + 255 - y, Y = t + x - 25.
    const { l, t } = VISSEE_TOURNEE;
    return ANNEAUX_X.map(x => ({ x: l + 255 - ANNEAU_Y, y: t + x - 25 }));
}
function dessinVissee(ext) {
    const NOIR = '#1c1c1f', BLANC = '#f4f4f4', a = anneauxVissee(ext);
    const ecrit = (x, y, t, taille, anc) => texte(x, y, t, `fill="#e8e8e8" font-family="sans-serif" font-size="${taille || 10}" text-anchor="${anc || 'start'}"`);
    const pastille = p => cercle(p.x, p.y, 13, 'fill="#c9a54a" stroke="#8a6d22" stroke-width="1.5"');
    let s = '';
    if (ext === 'accessbit') {
        // Carte en T sous la micro:bit (dessin d'apres la photo) : echelle et position choisies pour que ses grosses
        // pastilles tombent sur les anneaux (ecart 0,7 unite au plus) ; barriere vers la gauche, assez courte pour
        // rester sous la micro:bit une fois levee.
        const kV = (a[4].x - a[0].x) / (PASTILLES_ACCESSBIT_U[4] - PASTILLES_ACCESSBIT_U[0]);
        const t = accessbitT({ x0: a[0].x - PASTILLES_ACCESSBIT_U[0] * kV, y0: a[0].y - PASTILLE_ACCESSBIT_V * kV, k: kV, bras: 290, police: 11 });
        // Etat ecrit sous la carte (« barriere levee »), comme la valeur des autres modules (majVivant).
        s += t.svg + r(CARTE.x, CARTE.y, CARTE.l, CARTE.h, 'fill="none"') +
             texte(CARTE.x + 140, t.bas + 30, '', 'class="montage-valeur mv-ketat" data-ext="accessbit" text-anchor="middle"');
        return { bas: s, hauteur: t.bas + 50 };
    }
    if (ext === 'lampbit') return dessinLampbitVisse(a);
    // Poteau debout a gauche de la micro:bit tournee : sa moitie droite passe sous la carte, ses pastilles sous les anneaux.
    // Poteau etroit comme celui du LAMP:bit (nov. 2026) : 30 unites visibles a gauche de la micro:bit, tete du feu et
    // pied centres sur le poteau, inscriptions centrees dans la bande visible.
    const px = a[0].x, gauche = VISSEE_TOURNEE.l - 5, droite = px + 14, milieu = (gauche + droite) / 2, haut = 120, bas = 412;
    const visible = (gauche + VISSEE_TOURNEE.l + 25) / 2;
    const contour = `stroke="${CONTOUR_KITRONIK}" stroke-width="1.5"`;
    s += r(gauche, haut, droite - gauche, bas - haut, `fill="${NOIR}" ${contour}`) + a.map(pastille).join('') +
         `<path d="M${milieu - 40} ${bas + 22} L${milieu - 28} ${bas} H${milieu + 28} L${milieu + 40} ${bas + 22} Z" fill="${NOIR}" ${contour}/>` +
         `<ellipse cx="${milieu}" cy="${bas + 12}" rx="22" ry="7" fill="none" stroke="${BLANC}" stroke-width="1.2"/>` +
         texte(milieu, bas + 15, 'Kitronik', 'fill="#ffffff" font-family="sans-serif" font-size="8" font-weight="600" text-anchor="middle"') +
         texte(milieu + 60, bas + 50, '', `class="montage-valeur mv-ketat" data-ext="${ext}" text-anchor="middle"`);
    s += ['RED', 'YLW', 'GRN', '3V', 'GND'].map((t, i) => texte(visible, a[i].y + 4, t,
        'fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="600" text-anchor="middle"')).join('');
    if (ext === 'stopbit') {
        s += r(milieu - 46, 6, 92, 112, `rx="20" fill="#141416" stroke="${BLANC}" stroke-width="3"`);   // finit au-dessus de la micro:bit
        ['#e2261f', '#ffc21a', '#25b356'].forEach((c, i) => {   // halo plat sur la tete, sous chaque feu
            s += cercle(milieu, 32 + i * 28, 19, `class="mv-khalo-feu" data-k="${['rouge', 'orange', 'vert'][i]}" fill="${c}" opacity="0"`);
        });
        [['#e2261f', '#4a1714', '#ffb3ad', 'rouge'], ['#ffc21a', '#4f4012', '#fff1b0', 'orange'], ['#25b356', '#123a22', '#a8f0c0', 'vert']]
            .forEach(([on, off, reflet, cle], i) => {
                const y = 32 + i * 28;
                s += cercle(milieu, y, 14, `class="mv-kfeu" data-k="${cle}" data-on="${on}" data-off="${off}" fill="${off}"`) +
                     `<path d="M${milieu - 9} ${y - 4} a11 11 0 0 1 9 -7" stroke="${reflet}" stroke-width="3" fill="none" opacity="0.7"/>`;
            });
        s += ecrit(milieu, 110, 'STOP:bit', 9, 'middle');   // dans la tete, sous les LED
    } else {
        // LAMP:bit : capteur transparent en haut du poteau, crosse vers la gauche (hors de la micro:bit), LED au bout.
        const lx = milieu - 104;
        s += `<ellipse class="mv-khalo" cx="${lx}" cy="104" rx="34" ry="18" fill="#fff3b0" opacity="0"/>` +
             `<path d="M${milieu - 10} 54 H${milieu - 60} L${milieu - 80} 40 H${lx - 14} V54 H${milieu - 86} L${milieu - 66} 68 H${milieu - 10} Z" fill="${NOIR}" stroke="${BLANC}" stroke-width="2"/>` +
             `<path class="mv-klampe" d="M${lx - 12} 56 H${lx + 12} V68 A12 12 0 0 1 ${lx - 12} 68 Z" fill="#cfcabd" stroke="#9c978a" stroke-width="1"/>` +
             r(milieu - 8, 14, 16, 30, 'rx="8" fill="#d9dde0" opacity="0.85"') +
             ecrit(milieu, 100, 'LAMP:bit', 10, 'middle');
    }
    // Place de la micro:bit tournee (pour le recadrage de la vue : la carte HTML n'est pas dans le dessin).
    const { l, t } = VISSEE_TOURNEE;
    s += r(l + 25, t - 25, 230, 280, 'fill="none"');
    return { bas: s, hauteur: bas + 64 };
}
/** LAMP:bit vissee, d'apres la photo du fabricant (nov. 2026, demande de l'utilisateur) : poteau etroit (30 unites
    visibles a gauche de la micro:bit ; les anneaux etant a 37 unites du bord de la carte, le reste passe dessous) au
    sommet arrondi, capteur au bout ; crosse effilee cerclee de blanc vers la gauche, terminee par une tete arrondie qui
    porte la LED ; « LAMP:bit » et ovale « Kitronik » au-dessus de la micro:bit ; inscriptions courtes P0, P1, P2, 3V,
    0V ; pied etroit. */
function dessinLampbitVisse(a) {
    const NOIR = '#1c1c1f', BLANC = '#f4f4f4', contour = `stroke="${CONTOUR_KITRONIK}" stroke-width="1.5"`;
    const gauche = VISSEE_TOURNEE.l - 5, droite = a[0].x + 14, centre = (gauche + droite) / 2, rayon = (droite - gauche) / 2;
    const haut = 52, bas = 412, visible = (gauche + VISSEE_TOURNEE.l + 25) / 2;   // milieu de la bande visible
    let s = `<path d="M${gauche} ${bas} V${haut} A${rayon} ${rayon} 0 0 1 ${droite} ${haut} V${bas} Z" fill="${NOIR}" ${contour}/>` +
            r(centre - 7, haut - rayon + 6, 14, 10, 'rx="2" fill="#f2efe6" stroke="#9c978a" stroke-width="0.8"') +
            texte(centre, haut + 14, 'LAMP:bit', 'fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="600" text-anchor="middle"') +
            `<ellipse cx="${centre}" cy="${haut + 40}" rx="26" ry="9" fill="none" stroke="${BLANC}" stroke-width="1.5"/>` +
            texte(centre, haut + 43.5, 'Kitronik', 'fill="#ffffff" font-family="sans-serif" font-size="9" font-weight="600" text-anchor="middle"');
    // Crosse effilee (forme relevee sur la photo) et tete arrondie avec la LED ; halo sous la LED allumee (majVivant).
    const x0 = gauche, y0 = haut + 2;
    const P = (dx, dy) => (x0 + dx) + ' ' + (y0 + dy);
    const tete = { x: x0 - 122, y: y0 + 10 };   // centre de la tete arrondie au bout de la crosse
    s += `<ellipse class="mv-khalo" cx="${tete.x}" cy="${tete.y + 30}" rx="30" ry="15" fill="#fff3b0" opacity="0"/>` +
         `<path d="M${P(0, 0)} C${P(-36, 8)} ${P(-58, -6)} ${P(-86, -8)} C${P(-104, -9)} ${P(-114, -4)} ${P(-120, 0)} L${P(-120, 20)} ` +
         `C${P(-110, 14)} ${P(-100, 9)} ${P(-86, 10)} C${P(-54, 14)} ${P(-30, 30)} ${P(0, 26)} Z" fill="${NOIR}" stroke="${BLANC}" stroke-width="2" stroke-linejoin="round"/>` +
         cercle(tete.x, tete.y, 14, `fill="${NOIR}" stroke="${BLANC}" stroke-width="2"`) +
         `<path class="mv-klampe" d="M${tete.x - 10} ${tete.y + 8} A10 10 0 0 0 ${tete.x + 10} ${tete.y + 8} Z" fill="#cfcabd" stroke="#9c978a" stroke-width="1"/>`;
    // Pastilles sous les anneaux, inscriptions dans la bande visible.
    s += a.map(p => cercle(p.x, p.y, 13, 'fill="#c9a54a" stroke="#8a6d22" stroke-width="1.5"')).join('') +
         ['P0', 'P1', 'P2', '3V', '0V'].map((t, i) => texte(visible, a[i].y + 4.5, t,
             'fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="600" text-anchor="middle"')).join('');
    // Pied etroit avec son ovale « Kitronik », et l'etat ecrit dessous.
    s += `<path d="M${centre - 40} ${bas + 22} L${centre - 28} ${bas} H${centre + 28} L${centre + 40} ${bas + 22} Z" fill="${NOIR}" ${contour}/>` +
         `<ellipse cx="${centre}" cy="${bas + 12}" rx="22" ry="7" fill="none" stroke="${BLANC}" stroke-width="1.2"/>` +
         texte(centre, bas + 15, 'Kitronik', 'fill="#ffffff" font-family="sans-serif" font-size="8" font-weight="600" text-anchor="middle"') +
         texte(centre + 60, bas + 50, '', 'class="montage-valeur mv-ketat" data-ext="lampbit" text-anchor="middle"');
    const { l, t } = VISSEE_TOURNEE;
    s += r(l + 25, t - 25, 230, 280, 'fill="none"');
    return { bas: s, hauteur: bas + 66 };
}
/** Vis argentees sur les anneaux (par-dessus la micro:bit). */
function visVissee(ext) {
    return anneauxVissee(ext).map(p => cercle(p.x, p.y, 7, 'fill="#b8bec4" stroke="#6b7075" stroke-width="1.2"') +
        `<path d="M${p.x - 4} ${p.y - 4} L${p.x + 4} ${p.y + 4}" stroke="#6b7075" stroke-width="1.6"/>`).join('');
}

// ---------- Cablage automatique de tout le programme (nov. 2026) ----------
// Bouton « Cabler automatiquement » du bandeau rouge, et clic droit sur un bloc qui a des broches. Les modules a
// broches au choix (Grove, servos, cartes Kitronik cablees par un bloc « cabler ») qui sont en conflit (meme broche ou
// meme port qu'un autre module) ou mal places (broche des moteurs ou du buzzer de la Motor:bit, broche sans port sur
// la BitMaker, P13 de ses LED...) recoivent d'autres broches, choisies dans les menus de LEURS blocs : un capteur
// analogique reste sur une entree analogique, un module a deux broches sur un port qui les porte. Regles de la carte
// d'extension du montage (memes fonctions branchement* que le dessin). Les modules bien places ne bougent pas
// (le premier de deux modules en conflit garde sa place) ; les modules fixes (I2C, moteurs, servos de la DFR0548,
// cartes Kitronik en cablage automatique) et les broches des autres blocs (entrees/sorties...) sont evites, comme
// P5 et P11 (boutons A et B). Entre deux solutions : la moins couteuse (sur un port Grove plutot qu'en pince
// crocodile, hors matrice de LED, P13 a P16 d'abord sur la Motor:bit, ordre des menus sinon). Une seule annulation.
const MATRICE_LED = ['pin3', 'pin4', 'pin6', 'pin7', 'pin9', 'pin10'];
const produit = listes => listes.reduce((acc, l) => acc.flatMap(a => l.map(v => a.concat([v]))), [[]]);
const valeursBroches = v => String(v).split(/\s*,\s*/).filter(Boolean);
let messageCablage = '';
// Compte rendu du rangement sur le multiplexeur : affiche 15 s dans le bandeau, quel que soit le nombre de redessins
// qui suivent (messageCablage, lui, ne survit qu'au premier : apres la notice, il etait efface avant d'etre lu).
let messageMux = '', messageMuxFin = 0, minuterieMux = 0;

/** Texte de l'ecran LCD d'un module branche sur un canal du multiplexeur (cle « … · canal n », un.js : lcdParCanal),
    sinon null (ecran sur le bus de la carte : celui de « Peripheriques »). */
function lignesDuCanal(g) {
    const m = /· canal (\d+)$/.exec(g.dataset.id || '');
    return m && window.lcdParCanal ? window.lcdParCanal(Number(m[1])) : null;
}

/** Modules I2C a ranger sur le multiplexeur : en conflit d'adresse et branches sur le bus de la carte (pas deja sur un
    canal). Deux modules en conflit sur un meme canal : rien a proposer, l'eleve change le canal de l'un des deux. */
function aRangerSurMultiplexeur(etat) {
    const ids = new Set((etat.conflitsI2c || []).flatMap(c => c.ids || []));
    return etat.modules.filter(m => ids.has(m.id) && m.canal === undefined && m.picto !== 'mux' && m.blocs && m.blocs.length);
}

/** Bouton « Utiliser le multiplexeur I2C » du bandeau rouge (choix A de l'utilisateur, dec. 2026) : chaque module en
    conflit d'adresse est range sur un canal libre (0, 1, 2...) ; ses instructions sont placees dans des blocs « sur le
    canal n du multiplexeur I2C », une suite d'instructions voisines dans un seul bloc. Un bloc valeur (mesure d'un
    capteur) range l'instruction qui le contient. Une instruction qui sert a deux modules en conflit n'est pas rangee
    (il faut passer par une variable) : le bandeau le dit. Un seul groupe d'evenements : Ctrl+Z annule tout. */
function rangerSurMultiplexeur() {
    const ws = window.workspace;
    if (!ws) return;
    const aRanger = aRangerSurMultiplexeur(lireMontage());
    if (aRanger.length) rangerSurCanaux(aRanger.map(m => ({ nom: m.nom, blocs: m.blocs })));
}
/** « Ajouter un autre module » de la notice, pour un bloc de module I2C qui a rejoint le module deja present : le bloc
    depose devient un deuxieme module, sur un canal libre du multiplexeur ; les blocs du premier passent aussi sur un
    canal s'ils etaient sur le bus de la carte (sinon les deux modules partageraient encore le bus). */
function ajouterSurMultiplexeur(ids) {
    const ws = window.workspace;
    if (!ws || !ids.length) return;
    const m = lireMontage().modules.find(x => x.i2c && x.blocs && x.blocs.some(b => ids.includes(b.id)));
    if (!m) return;
    const nouveaux = m.blocs.filter(b => ids.includes(b.id)), anciens = m.blocs.filter(b => !ids.includes(b.id));
    rangerSurCanaux((m.canal === undefined && anciens.length ? [{ nom: m.nom, blocs: anciens }] : []).concat({ nom: m.nom, blocs: nouveaux }));
}
/** Un deuxieme module I2C identique est possible avec le multiplexeur (pas pour le multiplexeur lui-meme). */
const autreI2c = p => p.nom !== 'Multiplexeur I2C' && (p.ids || []).length > 0;
/** Range chaque groupe { nom, blocs } sur un canal libre du multiplexeur (voir rangerSurMultiplexeur) et l'ecrit dans
    le bandeau. */
function rangerSurCanaux(groupes) {
    const ws = window.workspace, en = window.LANGUE === 'en';
    const aRanger = groupes;
    const pris = new Set(ws.getAllBlocks(false).filter(b => b.type === 'grove_mux_canal').map(b => Number(b.getFieldValue('CANAL'))));
    const libres = [0, 1, 2, 3, 4, 5, 6, 7].filter(c => !pris.has(c));
    const instruction = b => { let x = b; while (x && x.outputConnection) x = x.getParent(); return x && x.previousConnection ? x : null; };
    const parModule = aRanger.map(m => new Set(m.blocs.map(instruction).filter(Boolean)));
    const communes = new Set();
    parModule.forEach((e, i) => e.forEach(x => { if (parModule.some((f, j) => j !== i && f.has(x))) communes.add(x); }));
    const ranges = [], sansCanal = [];
    Blockly.Events.setGroup(true);
    try {
        aRanger.forEach((m, i) => {
            const ens = new Set([...parModule[i]].filter(x => !communes.has(x)));
            // Une instruction deja contenue dans une autre de l'ensemble (si ... alors) est rangee avec elle.
            for (const x of [...ens]) for (let p = x.getSurroundParent(); p; p = p.getSurroundParent()) if (ens.has(p)) { ens.delete(x); break; }
            if (!ens.size) return;
            if (!libres.length) { sansCanal.push(trTexte(m.nom)); return; }
            const canal = libres.shift(), vus = new Set();
            for (const x of ens) {
                if (vus.has(x)) continue;
                let debut = x;
                for (let p = debut.getPreviousBlock(); p && ens.has(p) && p.getNextBlock() === debut; p = debut.getPreviousBlock()) debut = p;
                let fin = debut;
                vus.add(debut);
                while (fin.getNextBlock() && ens.has(fin.getNextBlock())) { fin = fin.getNextBlock(); vus.add(fin); }
                envelopperCanal(ws, debut, fin, canal);
            }
            ranges.push(trTexte(m.nom) + (en ? ': channel ' : ' : canal ') + canal);
        });
    } finally { Blockly.Events.setGroup(false); }
    const phrases = [];
    if (ranges.length) phrases.push((en ? 'Moved to the I2C multiplexer (plug each module into its channel socket): '
                                        : 'Rangés sur le multiplexeur I2C (branchez chaque module sur la prise de son canal) : ') + ranges.join(', '));
    if (communes.size) phrases.push(en ? 'One instruction uses two modules with the same address: store the value in a variable first'
                                       : 'Une instruction utilise deux modules à la même adresse : passez d\'abord par une variable');
    if (sansCanal.length) phrases.push((en ? 'No free channel for: ' : 'Plus de canal libre pour : ') + sansCanal.join(', '));
    messageMux = phrases.join('. ');
    messageMuxFin = Date.now() + 15000;
    clearTimeout(minuterieMux);
    minuterieMux = setTimeout(redessiner, 15100);
}
/** Place les instructions debut ... fin (une suite) dans un nouveau bloc « sur le canal n du multiplexeur I2C », a
    leur place dans le programme. */
function envelopperCanal(ws, debut, fin, canal) {
    const parent = debut.previousConnection.targetConnection, apres = fin.getNextBlock();
    const xy = debut.getRelativeToSurfaceXY();
    if (apres) apres.previousConnection.disconnect();
    if (parent) debut.previousConnection.disconnect();
    const c = ws.newBlock('grove_mux_canal');
    c.setFieldValue(String(canal), 'CANAL');
    c.initSvg();
    c.render();
    if (parent) parent.connect(c.previousConnection);
    else c.moveBy(xy.x, xy.y);
    c.getInput('DO').connection.connect(debut.previousConnection);
    if (apres) c.nextConnection.connect(apres.previousConnection);
}
// options.forcer (dec. 2026, cablage d'office au depot d'un bloc) : identifiants des blocs deposes. Seuls leurs
// modules sont replaces, sur la meilleure place libre (la leur si c'est deja la meilleure) ; les autres modules,
// meme mal places, ne bougent pas. Retour : changements (pour « Annuler ») et places obtenues.
function cablerTout(options = {}) {
    if (!window.workspace) return { deplaces: 0, impossibles: [], changements: [], places: [] };
    const forcer = options.forcer || null;
    // options.nouveau : « Ajouter un autre module » (notice) : les blocs deposes ne rejoignent pas le module du meme nom.
    const etat = lireMontage();
    const brancher = etat.brancher;
    const mobiles = etat.modules.filter(m => m.blocs && m.blocs.length && m.champs && m.champs.length && !m.i2c);
    const idsMobiles = new Set(mobiles.flatMap(m => m.blocs.map(b => b.id)));
    const prisBroches = new Set(['pin5', 'pin11']), prisPlaces = new Set();
    const prendre = (pins, occupe) => { pins.forEach(p => prisBroches.add(p)); (occupe || []).forEach(o => prisPlaces.add(o)); };
    // Broches des autres blocs (hors cartes Kitronik, dont le champ COULEUR de « feu » n'est pas une broche).
    window.workspace.getAllBlocks(false)
        .filter(b => !idsMobiles.has(b.id) && !/^(stopbit|lampbit|accessbit)_/.test(b.type) && b.isEnabled())
        .forEach(b => b.inputList.forEach(en => en.fieldRow.forEach(ch => {
            const v = ch.getValue && ch.getValue();
            if (typeof v === 'string' && /^pin\d+$/.test(v)) prisBroches.add(v);
        })));
    // Modules fixes : leurs broches et leurs places sont prises d'office.
    etat.modules.filter(m => !mobiles.includes(m)).forEach(m => prendre(m.pins || [], m.occupe));
    // Modules mobiles bien places : ils gardent leurs broches (dans l'ordre du programme).
    const libre = (pins, occupe) => new Set(pins).size === pins.length && !pins.some(p => prisBroches.has(p)) &&
                                    !(occupe || []).some(o => prisPlaces.has(o));
    const aDeplacer = [], dejaRejoints = [];
    for (const m of mobiles) {
        if (forcer) {
            // Depot : le module depose (tous ses blocs viennent d'etre poses) cherche sa place ; les autres la gardent.
            const deposes = m.blocs.filter(b => forcer.has(b.id));
            if (deposes.length === m.blocs.length) { aDeplacer.push(m); continue; }
            prendre(m.pins, m.occupe);
            // « Ajouter un autre module » : les blocs deposes quittent le module qu'ils avaient rejoint.
            if (options.nouveau && deposes.length) aDeplacer.push(Object.assign({}, m, { blocs: deposes }));
            // Bloc depose deja sur les broches d'un module present (2e « LED » sur P0) : meme module, dit dans la notice.
            else if (deposes.length) dejaRejoints.push({ nom: m.nom, etiquette: m.etiquette, rejoint: true, ids: deposes.map(b => b.id) });
            continue;
        }
        // Alerte de la carte (broche des moteurs, sans port...) recalculee : « broche partagee » ne compte pas ici.
        if (!brancher(m.pins, m.servo, m.unCable).alerte && libre(m.pins, m.occupe)) prendre(m.pins, m.occupe);
        else aDeplacer.push(m);
    }
    const rang = (p, i) => {
        const n = Number(p.slice(3));
        return (MATRICE_LED.includes(p) ? 100 : 0) + (etat.carte === 'motorbit' && n >= 13 && n <= 16 ? 0 : 10) + i;
    };
    const impossibles = [], changements = [], places = [...dejaRejoints];
    // Modules I2C (ecrans LCD/OLED, capteurs…) deposes : port impose, rien a deplacer ; la notice dit ou il est branche,
    // ou que le bloc pilote le module deja present ; « Ajouter un autre module » : un canal du multiplexeur I2C chacun
    // (adresse I2C fixe ; dec. 2026, demande de l'utilisateur).
    if (forcer) for (const m of etat.modules) {
        if (!m.i2c || !m.blocs || !m.blocs.some(b => forcer.has(b.id))) continue;
        const tous = m.blocs.every(b => forcer.has(b.id));
        places.push({ nom: m.nom, etiquette: m.etiquette, i2c: true, rejoint: !tous, ids: m.blocs.filter(b => forcer.has(b.id)).map(b => b.id) });
    }
    let deplaces = 0;
    Blockly.Events.setGroup(true);
    try {
        for (const m of aDeplacer) {
            const bloc = m.blocs[0];
            if (forcer && !options.nouveau) {
                // Bloc depose alors que le programme a deja UN module de ce nom (2e bloc « lecteur MP3 », « LED »...) :
                // il pilote ce meme module, il en prend les broches au lieu d'un nouveau port.
                const memes = etat.modules.filter(x => x !== m && x.nom === m.nom && x.blocs && x.blocs.length &&
                                                       x.champs && !x.blocs.every(b => forcer.has(b.id)));
                if (memes.length === 1) {
                    const ref = memes[0].blocs[0];
                    const choix = m.champs.map(ch => ref.getField(ch) ? ref.getFieldValue(ch) : null);
                    if (choix.every(v => v !== null)) {
                        // Meme module : dit dans la notice (option 2 de l'utilisateur), avec « Ajouter un autre module »,
                        // meme quand les broches etaient deja les bonnes (l'eleve voulait peut-etre un 2e module).
                        m.blocs.forEach(b => m.champs.forEach((ch, k) => {
                            if (!b.getField(ch) || b.getFieldValue(ch) === choix[k]) return;
                            changements.push({ bloc: b, champ: ch, avant: b.getFieldValue(ch) });
                            b.setFieldValue(choix[k], ch);
                        }));
                        places.push({ nom: m.nom, etiquette: memes[0].etiquette, rejoint: true, ids: m.blocs.map(b => b.id) });
                        deplaces++;
                        continue;
                    }
                }
            }
            const menus = m.champs.map(ch => {
                const champ = bloc.getField(ch);
                const options = champ && champ.getOptions ? champ.getOptions(false).map(o => o[1]) : [];
                return options.filter(v => typeof v === 'string' && valeursBroches(v).every(p => /^pin\d+$/.test(p)));
            });
            if (menus.some(l => !l.length)) { impossibles.push(m.nom); continue; }
            let meilleur = null;
            for (const choix of produit(menus)) {
                const pins = [...new Set(choix.flatMap(valeursBroches))];
                if (pins.length !== choix.flatMap(valeursBroches).length) continue;   // deux champs sur la meme broche
                const res = brancher(pins, m.servo, m.unCable);
                if (res.alerte || !libre(pins, res.occupe)) continue;
                if (etat.carte === 'dfr' && res.fils.length === 0) continue;
                let cout = (res.note ? 50 : 0);
                choix.forEach((v, k) => valeursBroches(v).forEach(p => { cout += rang(p, menus[k].indexOf(v)); }));
                if (!meilleur || cout < meilleur.cout) meilleur = { cout, choix, pins, occupe: res.occupe };
            }
            if (!meilleur) { impossibles.push(m.nom); continue; }
            const actuel = m.champs.map(ch => bloc.getFieldValue(ch));
            if (forcer && actuel.every((v, k) => v === meilleur.choix[k])) { prendre(meilleur.pins, meilleur.occupe); continue; }
            m.blocs.forEach(b => m.champs.forEach((ch, k) => {
                if (!b.getField(ch)) return;
                changements.push({ bloc: b, champ: ch, avant: b.getFieldValue(ch) });
                b.setFieldValue(meilleur.choix[k], ch);
            }));
            places.push({ nom: m.nom, etiquette: brancher(meilleur.pins, m.servo, m.unCable).etiquette });
            prendre(meilleur.pins, meilleur.occupe);
            deplaces++;
        }
    } finally { Blockly.Events.setGroup(false); }
    // Traduit morceau par morceau (la ligne entiere ne correspond a aucune cle du dictionnaire anglais).
    // Depot : pas de message « pas de broche libre » (le bandeau rouge habituel signalera le conflit s'il y en a un).
    if (!forcer) messageCablage = impossibles.length
        ? trTexte('Pas de broche libre pour :') + ' ' + [...new Set(impossibles)].map(trTexte).join(', ') : '';
    clearTimeout(attente);
    attente = setTimeout(redessiner, 150);
    return { deplaces, impossibles, changements, places };
}
window.cablerTout = cablerTout;

// ---------- Cablage d'office au depot d'un bloc de module (dec. 2026, variante B choisie par l'utilisateur) ----------
// Un bloc de module (Grove, servo...) tire de la colonne et lache dans le programme : son module est place sur la
// meilleure place libre de la carte d'extension. Une notice verte dit ou, avec « Annuler » (Ctrl+Z marche aussi).
// Rien ne se passe au chargement d'un fichier, au collage, ni quand le module est deja a la meilleure place.
let noticeCablage = null, minuterieNotice = 0;
// Bloc tire de la colonne en cours de depot : le montage attend son cablage d'office avant de se redessiner.
let cablageEnAttente = false;
function montrerNoticeCablage(res) {
    if (!noticeCablage) {
        noticeCablage = document.createElement('p');
        noticeCablage.id = 'montage-notice';
        noticeCablage.setAttribute('role', 'status');
        noticeCablage.addEventListener('pointerenter', () => clearTimeout(minuterieNotice));
        noticeCablage.addEventListener('focusin', () => clearTimeout(minuterieNotice));
        noticeCablage.addEventListener('pointerleave', () => setTimeout(programmerFinNotice, 0));
        noticeCablage.addEventListener('focusout', () => setTimeout(programmerFinNotice, 0));
        noticeCablage.addEventListener('click', e => {
            const autre = e.target.closest('.montage-autre');
            if (autre) {
                // Le bloc devient un nouveau module, sur une place libre (Annuler de la nouvelle notice : retour au meme module).
                const place = (noticeCablage.places || [])[Number(autre.dataset.i)], ids = place?.ids || [];
                cacherNoticeCablage();
                if (place && place.i2c) { ajouterSurMultiplexeur(ids); return; }
                const res = cablerTout({ forcer: new Set(ids), nouveau: true });
                if (res.places.length) montrerNoticeCablage(res);
                else if (res.impossibles.length) { messageCablage = trTexte('Pas de broche libre pour :') + ' ' + trTexte(res.impossibles[0]); }
                return;
            }
            if (!e.target.closest('.montage-annuler')) return;
            const liste = noticeCablage.changements || [];
            Blockly.Events.setGroup(true);
            try { liste.forEach(c => { if (!c.bloc.isDisposed() && c.bloc.getField(c.champ)) c.bloc.setFieldValue(c.avant, c.champ); }); }
            finally { Blockly.Events.setGroup(false); }
            cacherNoticeCablage();
        });
    }
    if (noticeCablage.parentElement !== cadreVue()) cadreVue().appendChild(noticeCablage);
    const en = window.LANGUE === 'en';
    const phrase = p => p.rejoint
        ? trTexte(p.nom) + (en ? ': same module as the previous blocks (' : ' : même module que les blocs précédents (') + trTexte(p.etiquette) + ')' +
          (p.i2c && autreI2c(p) ? (en ? '; a second one needs the I2C multiplexer (fixed I2C address)' : ' ; un deuxième passe par le multiplexeur I2C (adresse I2C fixe)') : '')
        : trTexte(p.nom) + (en ? ' on ' : ' sur ') + trTexte(p.etiquette) + (en ? ' (automatic wiring)' : ' (câblage automatique)');   // sans accord (« LED », « Buzzer »)
    const texte = res.places.map(phrase).join(' · ');
    const boutonsAutre = res.places.map((p, i) => p.rejoint && (!p.i2c || autreI2c(p))
        ? '<button type="button" class="montage-autre" data-i="' + i + '">' + (en ? 'Add another module' : 'Ajouter un autre module') + '</button>' : '').join('');
    noticeCablage.changements = res.changements;
    noticeCablage.places = res.places;
    noticeCablage.innerHTML = '<span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' + echap(texte) + '</span>' +
        '<span class="montage-notice-boutons">' + boutonsAutre +
        (res.changements.length ? '<button type="button" class="montage-annuler">' + (en ? 'Undo' : 'Annuler') + '</button>' : '') + '</span>';
    noticeCablage.hidden = false;
    programmerFinNotice();
}
/** Notice de cablage : 2 s (dec. 2026, demande de l'utilisateur ; 15 s avant). Elle reste tant que la souris est dessus
    ou qu'un de ses boutons a le focus (Annuler, Ajouter un autre module), puis 2 s apres. */
const DUREE_NOTICE = 2000;
function programmerFinNotice() {
    clearTimeout(minuterieNotice);
    if (!noticeCablage || noticeCablage.hidden) return;
    if (noticeCablage.matches(':hover') || noticeCablage.contains(document.activeElement)) return;
    minuterieNotice = setTimeout(cacherNoticeCablage, DUREE_NOTICE);
}
function cacherNoticeCablage() {
    clearTimeout(minuterieNotice);
    if (noticeCablage) { noticeCablage.hidden = true; noticeCablage.changements = []; }
}
function installerCablageAuDepot() {
    // Blocs de module tires de la colonne, pas encore cables. Un bloc lache dans une pile est d'abord desactive (bloc
    // isole), puis reactive quand Blockly l'accroche : on attend qu'il fasse partie du programme (actif) pour le
    // cabler, une seule fois. Lache seul puis accroche plus tard : cable a ce moment-la.
    const enAttente = new Set();
    let minuterie = 0;
    // « Dupliquer ce bloc » (menu du clic droit, un.js) : la copie est traitee comme un bloc tire de la colonne. Elle
    // apparait a cote, isolee : elle est cablee des qu'on l'accroche au programme.
    window.cablageAuDepot = blocs => {
        for (const b of blocs) if (b && MODULES.some(d => d.motif.test(b.type))) enAttente.add(b.id);
        clearTimeout(minuterie);
        minuterie = setTimeout(traiter, 0);
    };
    const traiter = () => {
        const glisse = window.workspace.isDragging && window.workspace.isDragging();
        if (glisse) return;
        const prets = new Set();
        for (const id of [...enAttente]) {
            const b = window.workspace.getBlockById(id);
            if (!b) { enAttente.delete(id); continue; }
            // Dans le programme : actif ET accroche a une pile (ou bloc chapeau « lorsque… », sans connexion au-dessus).
            // Une copie isolee (« Dupliquer ce bloc ») est un instant active avant d'etre desactivee : elle attend.
            const accroche = !!b.getParent() || (!b.previousConnection && !b.outputConnection);
            if (accroche && b.isEnabled() && !(b.getInheritedDisabled && b.getInheritedDisabled())) { prets.add(id); enAttente.delete(id); }
        }
        cablageEnAttente = false;
        if (!prets.size) return;
        const res = cablerTout({ forcer: prets });
        if (res.places.length) montrerNoticeCablage(res);
    };
    window.workspace.addChangeListener(e => {
        // Bloc cree par un glisser depuis la colonne : seuls les blocs de module sont retenus.
        if (e.type === Blockly.Events.BLOCK_CREATE && e.group && window.workspace.isDragging && window.workspace.isDragging()) {
            for (const id of (e.ids || [e.blockId])) {
                const b = window.workspace.getBlockById(id);
                if (b && MODULES.some(d => d.motif.test(b.type))) { enAttente.add(id); cablageEnAttente = true; }
            }
            return;
        }
        if (!enAttente.size || (e.isUiEvent && e.type !== Blockly.Events.BLOCK_DRAG)) return;
        // Apres le lot d'evenements du depot (accrochage, reactivation du bloc).
        clearTimeout(minuterie);
        minuterie = setTimeout(traiter, 0);
    });
}
/** Montage a corriger : conflit, ou module a broches au choix mal place (alerte). */
function cablageAReparer(etat) {
    return (etat.conflits || []).length > 0 ||
        (etat.modules || []).some(m => m.alerte && m.blocs && m.champs && !m.i2c);
}
if (window.Blockly && Blockly.ContextMenuRegistry) {
    Blockly.ContextMenuRegistry.registry.register({
        id: 'cabler_automatiquement',
        scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
        displayText: () => trTexte('Câbler automatiquement (tout le programme)'),
        preconditionFn: scope => {
            const b = scope.block;
            if (!b || b.isInFlyout) return 'hidden';
            const aBroche = b.inputList.some(en => en.fieldRow.some(ch => { const v = ch.getValue && ch.getValue();
                return typeof v === 'string' && /^pin\d+/.test(v); }));
            return aBroche && (/_cablage$/.test(b.type) || MODULES.some(d => d.motif.test(b.type))) ? 'enabled' : 'hidden';
        },
        callback: () => cablerTout(),
        weight: 2,
    });
}

/** Bandeau rouge en haut du montage : deux modules (ou plus) sur la meme broche. */
function majBandeauConflit(etat) {
    let bandeau = $('montage-alerte');
    if (!bandeau) {
        bandeau = document.createElement('p');
        bandeau.id = 'montage-alerte';
        bandeau.setAttribute('role', 'status');
    }
    if (bandeau.parentElement !== cadreVue()) cadreVue().appendChild(bandeau);
    const en = window.LANGUE === 'en';
    const lignes = (etat.conflits || []).map(c => {
        const noms = c.noms.map(trTexte), fin = noms.pop();
        return en ? noms.join(', ') + ' and ' + fin + ' are on the same pin ' + c.port
                  : noms.join(', ') + ' et ' + fin + ' sont sur la même broche ' + c.port;
    });
    // Conflit, ou module a broches au choix mal place : bouton « Cabler automatiquement » (cablerTout, tout le programme).
    const aReparer = cablageAReparer(etat);
    if (aReparer && !lignes.length) {
        const m = etat.modules.find(x => x.alerte && x.blocs && x.champs && !x.i2c);
        lignes.push(trTexte(m.nom) + (en ? ': ' : ' : ') + trTexte(m.alerte));
    }
    // Conflit d'adresse avec un module sur le bus de la carte : bouton « Utiliser le multiplexeur I2C » (un canal chacun).
    const parMux = new Set(aRangerSurMultiplexeur(etat).map(m => m.id));
    (etat.conflitsI2c || []).forEach(c => {
        const noms = c.noms.map(trTexte), fin = noms.pop(), mux = (c.ids || []).some(id => parMux.has(id));
        lignes.push(en ? noms.join(', ') + ' and ' + fin + ' have the same I2C address ' + c.adresse + ': they cannot work together, ' +
                         (mux ? 'give each one its own multiplexer channel or keep only one' : 'put them on two different channels or keep only one')
                       : noms.join(', ') + ' et ' + fin + ' ont la même adresse I2C ' + c.adresse + ' : ils ne peuvent pas fonctionner ensemble, ' +
                         (mux ? 'un canal du multiplexeur chacun, ou n\'en garder qu\'un' : 'mettez-les sur deux canaux différents, ou n\'en garder qu\'un'));
    });
    if (messageCablage) { lignes.push(messageCablage); messageCablage = ''; }
    if (messageMux && Date.now() < messageMuxFin) lignes.push(messageMux);
    if (!bandeau.dataset.ecoute) {
        bandeau.dataset.ecoute = '1';
        bandeau.addEventListener('click', e => {
            if (e.target.closest('.montage-cabler-auto')) cablerTout();
            if (e.target.closest('.montage-multiplexeur')) rangerSurMultiplexeur();
        });
    }
    bandeau.hidden = !lignes.length;
    bandeau.innerHTML = lignes.map(t => '<span>' + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>' + echap(t) + '</span>').join('') +
        (aReparer ? '<button type="button" class="montage-cabler-auto">' + echap(trTexte('Câbler automatiquement')) + '</button>' : '') +
        (aRangerSurMultiplexeur(etat).length ? '<button type="button" class="montage-cabler-auto montage-multiplexeur">' + echap(trTexte('Utiliser le multiplexeur I2C')) + '</button>' : '');
}

function finirRedessin(etat) {
    majBandeauConflit(etat);
    // Menu « Carte d'extension » : seulement avec un montage ; carte imposee par les blocs (DFR0548, Motor:bit) :
    // les autres choix sont grises et une phrase dit pourquoi.
    if (choix) {
        choix.hidden = !etat.utile;
        if (nomCarteMenu) nomCarteMenu.textContent = NOMS_CARTES[etat.carte] || 'Carte';
        choix.querySelectorAll('[data-carte]').forEach(b => {
            b.classList.toggle('choisi', b.dataset.carte === etat.carte);
            b.disabled = !!etat.imposee && b.dataset.carte !== etat.carte;
        });
        // Rubrique « Carte Kitronik vissee » : seulement si une carte vissee cotoie une carte d'extension.
        const rubrique = $('sim-kitronik');
        if (rubrique) {
            rubrique.hidden = !etat.visseeAvecCarte;
            const actuel = choixVissee();
            rubrique.querySelectorAll('[data-vissee]').forEach(b => b.classList.toggle('choisi', b.dataset.vissee === actuel));
        }
        const cablage = choixCablage();
        choix.querySelectorAll('[data-cablage]').forEach(b => b.classList.toggle('choisi', b.dataset.cablage === cablage));
    }
    if (choixAuto) {
        choixAuto.hidden = !etat.imposee;
        choixAuto.textContent = ({ iotbit: 'Carte IoT:bit', motorbit: 'Carte Motor:bit', bitmaker: 'Carte BitMaker V2', grove: 'Carte Grove Shield V2.0' }[etat.imposee] ||
                                 'Carte DFR0548') + ' : choisie car le programme utilise ses blocs.';
    }
    resume.innerHTML = etat.modules.length
        // Chaque morceau traduit a part (en anglais) : la ligne entiere ne correspond a aucune cle du dictionnaire
        ? etat.modules.map(m => '<li>' + echap(trTexte(m.nom)) + (window.LANGUE === 'en' ? ': ' : ' : ') + echap(trTexte(m.etiquette)) + (m.note ? ' (' + echap(trTexte(m.note)) + ')' : '') +
                                (m.alerte ? ' — ' + echap(trTexte(m.alerte)) : '') + '</li>').join('')
        : '<li>Aucun module branché pour l\'instant.</li>';
    majReglages();
    rubanSurCarte = !!etat.modules.find(m => m.surCarte);
    copierLedsCarte();
    majVivant();
    // Echelle fixe : la vue garde son zoom et sa position ; tant que l'eleve n'y a pas touche, elle se recentre sur le
    // nouveau contenu (modules ajoutes ou retires).
    if (!VUE.touchee) recentrerVue(); else appliquerVue();
}

// LED de la BitMaker : elles reprennent les couleurs que « Peripheriques » donne au ruban (#grove-ruban, un.js),
// sans autre source d'etat : les deux affichages ne peuvent pas diverger.
let rubanSurCarte = false;
function copierLedsCarte() {
    const leds = document.querySelectorAll('#grove-ruban .grove-led');
    svgBas.querySelectorAll('.montage-pixel').forEach(pixel => {
        const led = rubanSurCarte && leds[Number(pixel.dataset.led)];
        const fond = led ? led.style.background : '';
        const allumee = fond && !/42, 42, 42|#2a2a2a/i.test(fond);
        pixel.style.fill = allumee ? fond : '';
        pixel.style.filter = allumee ? `drop-shadow(0 0 4px ${fond})` : '';
    });
}

// ---------- Actionneurs en direct ----------
// Chaque module dessine reprend l'etat que « Peripheriques » affiche (un.js), sans autre source : les deux
// affichages ne peuvent pas diverger. Lecture toutes les 200 ms tant que le montage est visible.
const $$ = (sel, base) => [...(base || document).querySelectorAll(sel)];
const apres = (texte, sep) => { const i = String(texte).lastIndexOf(sep); return i < 0 ? '' : texte.slice(i + sep.length).trim(); };
let derniereImageOled = '';

const LECTEURS = {
    moteur(g, cle) {
        const el = document.querySelector(`#${g.dataset.zone || 'dfr-moteurs'} [data-cle="${cle}"]`), roue = g.querySelector('.dfr-roue');
        if (roue) {
            const source = el && el.querySelector('.dfr-roue');
            roue.classList.toggle('tourne', !!source && source.classList.contains('tourne'));
            roue.classList.toggle('inverse', !!source && source.classList.contains('inverse'));
            if (source) roue.style.setProperty('--duree', source.style.getPropertyValue('--duree') || '1s');
        }
        return el ? apres(el.querySelector('.dfr-nom').textContent, '·') : '';
    },
    pas(g, cle) {
        const el = document.querySelector(`#dfr-pas [data-cle="${cle}"]`), axe = g.querySelector('.dfr-axe');
        if (!el) return '';
        const source = el.querySelector('.dfr-axe');
        if (axe && source) { axe.style.transition = source.style.transition; axe.style.transform = source.style.transform; }
        return apres(el.querySelector('.dfr-nom').textContent, '·');
    },
    servo(g, cle) {
        const el = $$('#grove-servos .servo').find(x => x.querySelector('.servo-nom').textContent === cle);
        const bras = g.querySelector('.mv-palonnier');
        if (!el) { if (bras) bras.classList.remove('mv-tourne', 'inverse'); else allumerServo(g, { angle: 90, tourne: false }); return ''; }
        const cadran = el.querySelector('.servo-cadran'), rotor = el.querySelector('.servo-rotor');
        const continu = cadran.classList.contains('continu');
        if (!bras) {
            // Dessin du modele : angle du cadran de « Peripheriques » (bras vers le haut a 90 degres : rotate(angle - 90))
            const a = /rotate\((-?[\d.]+)deg\)/.exec(rotor.style.transform || '');
            allumerServo(g, { angle: a ? Number(a[1]) + 90 : undefined, tourne: continu, inverse: cadran.classList.contains('inverse'),
                              duree: rotor.style.getPropertyValue('--duree') || '2s' });
            return el.querySelector('.servo-etat').textContent;
        }
        bras.classList.toggle('mv-tourne', continu);
        bras.classList.toggle('inverse', cadran.classList.contains('inverse'));
        bras.style.setProperty('--duree', rotor.style.getPropertyValue('--duree') || '2s');
        bras.style.transform = continu ? '' : rotor.style.transform;
        return el.querySelector('.servo-etat').textContent;
    },
    led(g, cle) {
        const el = $$('#grove-leds .led-broche').find(x => x.querySelector('.led-nom').textContent === cle);
        const eclat = el ? Number(el.querySelector('.led-pastille').style.opacity) || 0 : 0;
        allumerLed(g, eclat);
        if (!el) return '';
        const niveau = Number(el.querySelector('.led-val').textContent);
        return niveau === 0 ? 'éteinte' : niveau >= 1023 ? 'allumée' : 'luminosité ' + niveau;
    },
    ruban(g) {
        const leds = $$('#grove-ruban .grove-led');
        if (g.querySelector('.mv-ruban-led')) allumerRuban(g, leds.map(l => l.style.background && !/42, 42, 42/.test(l.style.background) ? l.style.background : ''));
        $$('.mv-ruban', g).forEach(c => {
            const fond = leds[Number(c.dataset.i)] ? leds[Number(c.dataset.i)].style.background : '';
            c.style.fill = fond && !/42, 42, 42/.test(fond) ? fond : '';
        });
        if (!leds.length) return '';
        const allumees = leds.filter(l => l.style.background && !/42, 42, 42/.test(l.style.background)).length;
        return allumees + ' LED allumée' + (allumees > 1 ? 's' : '') + ' sur ' + leds.length;
    },
    ledrgb: (g, cle) => ledsRgbVivantes(g, 'ledrgb|' + cle),
    baton: (g, cle) => ledsRgbVivantes(g, 'baton|' + cle),
    ledchaine: (g, cle) => ledsRgbVivantes(g, 'ledchaine|' + cle),
    infrarouge(g, cle) {
        const claire = !!(window.infrarouges && window.infrarouges.claire(cle));
        allumerPir(g, claire);   // meme anneau vert que le detecteur de mouvement
        g.setAttribute('aria-checked', String(claire));
        return claire ? 'surface claire' : 'surface sombre ou absente';
    },
    barre(g) {
        const leds = $$('#grove-barreled .barre-led');
        if (g.querySelector('.mv-segment')) allumerBarreLed(g, leds.map(l => l.classList.contains('on')));   // dessin du modele
        $$('.mv-barre', g).forEach(c => {
            const on = leds[Number(c.dataset.i)] && leds[Number(c.dataset.i)].classList.contains('on');
            c.setAttribute('fill', on ? c.dataset.couleur : '#2e3a2e');
        });
        return leds.length ? 'niveau ' + leds.filter(l => l.classList.contains('on')).length + ' / 10' : '';
    },
    buzzer(g, cle) {
        const ligne = $$('#grove-buzzer .grove-sortie').find(x => x.textContent.startsWith(cle + ' :'));
        // La classe, pas le mot « sonne » : le panneau peut etre traduit. Une note affiche sa frequence.
        const sonne = !!ligne && !!ligne.querySelector('.buzzer-pastille.on');
        const hertz = sonne && /\d+ Hz/.exec(ligne.textContent);
        g.querySelector('.mv-onde').classList.toggle('actif', sonne);
        return ligne ? (hertz ? hertz[0] : sonne ? 'sonne' : 'silencieux') : '';
    },
    relais(g, cle) {
        // Le texte du dessin (« RELAY ») precede celui de l'etat : seule l'etiquette compte.
        const el = $$('#grove-relais .relais-module').find(x => (x.querySelector('span') || x).textContent.startsWith(cle + ' :'));
        const ferme = !!el && el.classList.contains('actif');
        if (g.querySelector('.mv-lame')) allumerRelais(g, ferme);   // dessin du modele : contact, voyant D3 et halo
        else g.querySelector('.mv-voyant').setAttribute('fill', ferme ? '#ff3b30' : '#5a1d1d');
        return el ? (ferme ? 'fermé (marche)' : 'ouvert (arrêt)') : '';
    },
    oled(g) {
        const toile = $('grove-oled'), image = g.querySelector('.mv-oled');
        if (!toile || !image) return '';
        const donnees = toile.toDataURL();
        if (donnees !== derniereImageOled || image.getAttribute('href') !== donnees) {
            derniereImageOled = donnees;
            image.setAttribute('href', donnees);
        }
        return '';
    },
    lcd(g) {
        // Fond et caracteres repris de l'ecran de « Peripheriques » (bleu, retroeclairage RGB, ou eteint).
        const ecran = $('grove-lcd'), cellule = document.querySelector('#grove-lcd .lcd-cell'), fond = g.querySelector('.mv-lcd-fond');
        if (ecran && fond) { const c = getComputedStyle(ecran).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)') fond.setAttribute('fill', c); }
        const eteint = !!ecran && ecran.classList.contains('eteint');
        const encre = cellule ? getComputedStyle(cellule).color : '';
        const parCanal = lignesDuCanal(g);
        $$('.mv-lcd', g).forEach(t => {
            t.setAttribute('fill', eteint ? 'transparent' : encre || '#f2f6fb');
            const ligne = $('grove-lcd-l' + t.dataset.l);
            t.textContent = parCanal ? parCanal[t.dataset.l] : ligne ? $$('.lcd-cell', ligne).map(c => c.textContent || ' ').join('') : '';
        });
        return '';
    },
    lcdrgb(g) {
        if (!g.querySelector('.mv-lcd-vitre')) return LECTEURS.lcd(g);
        // Dessin du modele : meme texte et meme retroeclairage que le tableau de « Peripheriques » (un.js)
        const etat = window.etatLcdRgb ? window.etatLcdRgb() : null, ecran = $('grove-lcd');
        const lignes = lignesDuCanal(g) || [0, 1].map(l => { const z = $('grove-lcd-l' + l); return z ? $$('.lcd-cell', z).map(c => c.textContent || ' ').join('') : ''; });
        allumerLcdRgb(g, etat && etat.retro && etat.rgb ? etat.rgb : null, lignes, !(ecran && ecran.classList.contains('eteint')));
        return '';
    },
    '4d'(g) {
        const ecran = $('grove-4digit-ecran'), cible = g.querySelector('.mv-4d');
        if (ecran && g.querySelector('.mv-seg')) {
            // Dessin du modele : memes segments que le tableau de « Peripheriques » (a a g = bits 0 a 6)
            const codes = $$('svg.digit7', ecran).map(c => $$('.seg', c).reduce((v, p, bit) => v | (p.classList.contains('on') ? 1 << bit : 0), 0));
            const points = !!ecran.querySelector('.digit7-points.on');
            allumerQuatreDigits(g, codes, points, ecran.style.opacity === '' ? 1 : Number(ecran.style.opacity));
            return '';
        }
        if (!ecran || !cible) return '';
        const allume = !!ecran.querySelector('svg');
        g.querySelector('.mv-4d-repos').style.display = allume ? 'none' : '';
        if (allume) {
            const k = Math.min(112 / (ecran.scrollWidth || 112), 40 / (ecran.scrollHeight || 40));
            cible.innerHTML = `<div xmlns="http://www.w3.org/1999/xhtml" class="montage-4d" style="transform: scale(${k.toFixed(3)});` +
                              ` opacity: ${ecran.style.opacity || 1}">${ecran.innerHTML}</div>`;
        }
        return '';
    },
    servo16(g) {
        // Chaque servomoteur dessine suit son cadran « S0 » ... « S15 » de « Peripheriques » (simulateur : voie -> S + voie)
        const textes = [];
        $$('.mv-servo16', g).forEach(sg => {
            const nom = 'S' + sg.dataset.voie, el = $$('#grove-servos .servo').find(x => x.querySelector('.servo-nom').textContent === nom);
            if (!el) { allumerServo(sg, { angle: 90, tourne: false }); return; }
            const cadran = el.querySelector('.servo-cadran'), rotor = el.querySelector('.servo-rotor');
            const a = /rotate\((-?[\d.]+)deg\)/.exec(rotor.style.transform || '');
            allumerServo(sg, { angle: a ? Number(a[1]) + 90 : undefined, tourne: cadran.classList.contains('continu'),
                               inverse: cadran.classList.contains('inverse'), duree: rotor.style.getPropertyValue('--duree') || '2s' });
            textes.push(nom + ' : ' + el.querySelector('.servo-etat').textContent);
        });
        return textes.join(' · ');
    },
    pilote(g) {
        // Motoreducteurs du pilote (dec. 2026) : chaque roue suit la vignette de son canal dans « Peripheriques »
        // (#grove-moteurs, un.js). Le dessin est retourne (scale -1) : le sens affiche est inverse pour tourner juste.
        const z = $('grove-moteurs');
        const moteurs = $$('.mv-moteur-cc', g);
        if (!moteurs.length) return z ? z.textContent.trim() : '';
        return moteurs.map(mg => {
            const el = z && z.querySelector(`[data-cle="${mg.dataset.canal}"]`), roue = mg.querySelector('.dfr-roue');
            const source = el && el.querySelector('.dfr-roue'), tourne = !!source && source.classList.contains('tourne');
            if (roue) {
                roue.classList.toggle('tourne', tourne);
                roue.classList.toggle('inverse', tourne && !source.classList.contains('inverse'));
                if (source) roue.style.setProperty('--duree', source.style.getPropertyValue('--duree') || '1s');
            }
            return el ? el.querySelector('.dfr-nom').textContent : 'CH' + mg.dataset.canal + ' · arrêt';
        }).join(' · ');
    },

    // Capteurs : la valeur reglee dans « Peripheriques » (curseurs, cases), avec son unite.
    ultrason: () => texteDe('grove-distance-val') + ' cm',
    lumiere(g) {
        if (g.querySelector('.mv-lentille')) allumerLumiere(g, Number(($('grove-lumiere') || {}).value || 0));   // halo de la lentille
        return texteDe('grove-lumiere-val');
    },
    pot(g, cle) {
        // Un reglage par broche (dec. 2026) : chaque potentiometre dessine lit le sien.
        const P = window.potentiometres, v = P ? P.valeur(cle) : 512, repere = g.querySelector('.mv-pot');
        if (g.querySelector('.mv-repere')) { allumerPotentiometre(g, v); g.setAttribute('aria-valuenow', v); }   // dessin du modele
        if (repere) repere.style.transform = `rotate(${(v / 1023 * 300 - 150).toFixed(1)}deg)`;
        return P ? P.texte(cle) : texteDe('grove-pot-val');
    },
    pir(g) {
        const vu = !!($('grove-pir') || {}).checked;
        if (g.querySelector('.mv-appui')) allumerPir(g, vu);   // dessin du modele : cercle vert autour de la lentille
        else g.querySelector('.mv-pir').setAttribute('fill', vu ? '#ffe08a' : '#f4f4f4');
        return vu ? 'mouvement détecté' : 'rien ne bouge';
    },
    coeur(g) {
        // Capteur cardiaque (dec. 2026) : le coeur du couvercle bat au rythme de « Peripheriques » (sans pince : immobile).
        const bpm = window.rythmeCoeurSimule ? window.rythmeCoeurSimule() : 0, coeur = g.querySelector('.mv-coeur');
        if (coeur) {
            coeur.classList.toggle('bat', bpm > 0);
            coeur.style.setProperty('--periode', (bpm ? 60 / bpm : 1).toFixed(3) + 's');
        }
        return bpm ? bpm + ' battements/min' : 'pince retirée';
    },
    th: () => texteDe('grove-temp-val') + ' °C · ' + texteDe('grove-humi-val') + ' %',
    co2: () => texteDe('grove-co2-val') + ' ppm',
    pression: () => texteDe('grove-pression-val') + ' hPa',
    cov: () => texteDe('grove-cov-val') + ' ppb',
    couleur(g) {
        const c = ($('grove-couleur') || {}).value || '';
        const cadre = g.querySelector('.mv-couleur');
        if (cadre) cadre.setAttribute('stroke', c || 'none');
        return c ? 'couleur ' + c.toUpperCase() : '';
    },
    gestes(g) {
        allumerGestes(g, Date.now() < gesteEclaire);   // dessin du modele : fenetre eclairee juste apres un geste
        const l = $('grove-geste');
        return l && l.selectedOptions[0] ? l.selectedOptions[0].textContent.trim() : '';
    },
    rtc() { const z = $('grove-rtc'); return z ? z.textContent.trim().replace(/(\d{2}:\d{2}:\d{2})(?=\d)/, '$1 · ') : ''; },
    bouton(g) {
        const enfonce = boutonEnfonce || !!($('grove-bouton-maintenu') || {}).checked;
        if (g.querySelector('.mv-appui')) allumerBouton(g, enfonce);   // dessin du modele : touche et anneau vert
        else {
            g.querySelector('.mv-capuchon').setAttribute('fill', enfonce ? '#1a1a1a' : '#3a3a3a');
            g.querySelector('.mv-capuchon').setAttribute('r', enfonce ? 9 : 11);
        }
        return enfonce ? 'appuyé' : 'relâché';
    },
    inter(g) {
        // Interrupteur a glissiere (dec. 2026) : il garde sa position (case « curseur sur HIGH » de « Peripheriques »).
        const haut = !!($('grove-inter') || {}).checked;
        allumerInterrupteur(g, haut);
        g.setAttribute('aria-checked', String(haut));
        return haut ? 'HIGH' : 'LOW';
    },
    joystick(g) {
        const x = Number(($('grove-jx') || {}).value || 512), y = Number(($('grove-jy') || {}).value || 512);
        const enfonce = !!($('grove-jbtn') || {}).checked, manette = g.querySelector('.mv-manette');
        if (!manette) { allumerJoystick(g, x, y, enfonce); return 'X ' + x + ' · Y ' + y + (enfonce ? ' · appuyé' : ''); }   // dessin du modele
        manette.style.transform = `translate(${((x - 512) / 512 * 9).toFixed(1)}px, ${((512 - y) / 512 * 9).toFixed(1)}px)`;
        manette.setAttribute('fill', enfonce ? '#2a2a2a' : '#4a4a4a');
        return 'X ' + x + ' · Y ' + y + (enfonce ? ' · appuyé' : '');
    },
};
/** Couleurs d'un module de LED RGB, recopiees de « Peripheriques » ; texte « n LED allumee(s) sur n ». */
function ledsRgbVivantes(g, cle) {
    const couleurs = $$('#grove-ledsrgb .ledsrgb-module').filter(e => e.dataset.cle === cle).flatMap(e => $$('.grove-led', e)).map(l => l.dataset.couleur || '');
    allumerRuban(g, couleurs);
    const n = couleurs.filter(Boolean).length, total = Math.max(couleurs.length, g.querySelectorAll('.mv-ruban-led').length);
    if (total === 1) return n ? 'allumée' : 'éteinte';
    return n + ' LED allumée' + (n > 1 ? 's' : '') + ' sur ' + total;
}
const texteDe = id => { const e = $(id); return e ? e.textContent.trim() : ''; };

// Appui dans le montage : relaye au bouton de « Peripheriques » (bouton poussoir) ou a sa case (joystick).
let boutonEnfonce = false;
function appuyerModule(g, enfonce) {
    if (g.dataset.vivant === 'bouton') {
        const source = $('grove-bouton-appui');
        if (!source || boutonEnfonce === enfonce) return;
        boutonEnfonce = enfonce;
        source.dispatchEvent(new PointerEvent(enfonce ? 'pointerdown' : 'pointerup', { bubbles: true }));
    } else if (g.dataset.vivant === 'pir') {
        // Bascule : un appui change l'etat, le relachement ne fait rien (comme le modele)
        const casePir = $('grove-pir');
        if (!casePir || !enfonce) return;
        casePir.checked = !casePir.checked;
        casePir.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (g.dataset.vivant === 'infrarouge') {
        if (enfonce && window.infrarouges) window.infrarouges.basculer(g.dataset.cle);   // bascule : claire, ou sombre
    } else if (g.dataset.vivant === 'inter') {
        // Interrupteur : un appui fait glisser le curseur, le relachement ne fait rien
        const caseInter = $('grove-inter');
        if (!caseInter || !enfonce) return;
        caseInter.checked = !caseInter.checked;
        caseInter.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (g.dataset.vivant === 'joystick') {
        const caseBouton = $('grove-jbtn');
        if (!caseBouton || caseBouton.checked === enfonce) return;
        caseBouton.checked = enfonce;
        caseBouton.dispatchEvent(new Event('change', { bubbles: true }));
    }
    majVivant();
}
// ---------- Modules deplacables (comme la version Arduino R4, glisserModule, nov. 2026) ----------
// On deplace un module a la souris, son cable suit. Au premier deplacement, les autres modules restent a la place ou
// ils sont affiches (sinon le rangement automatique les reorganiserait). Les places sont enregistrees dans le programme
// .py / .hex (ligne « # montage : ... », un.js) et relues a l'import ; sans place, rangement automatique.
// Bouton et joystick : on appuie sur leur dessin, on les deplace par leurs libelles.
const PLACES = {};   // id du module -> [x, y] dans la scene
function figerLesAutres(id) {
    if (!dernierEtat) return;
    for (const m of dernierEtat.modules) {
        if (m.id === id || m.surCarte || m.fixe || PLACES[m.id] || m.x === undefined) continue;   // ruban fixe : sa place par defaut
        PLACES[m.id] = [Math.round(m.x), Math.round(m.y)];
    }
}
// Couleur d'un module (LED) : un clic sur le module, sans le deplacer, ouvre la liste des couleurs (comme le modele).
// Choix retenu par module et enregistre avec les places (ligne « # montage »).
const COULEURS_MODULES = {};   // id du module -> nom de couleur (COULEURS_LED)
function choisirCouleur(id, x, y) {
    const ancien = document.getElementById('menu-couleur-module');
    if (ancien) ancien.remove();
    const menu = document.createElement('div');
    menu.id = 'menu-couleur-module';
    menu.className = 'tb-dropdown-menu visible';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = '<div class="menu-titre">Couleur de la LED</div>' + Object.values(COULEURS_LED).map(c =>
        `<button type="button" role="menuitemradio" data-couleur="${c.nom}" class="${(COULEURS_MODULES[id] || 'rouge') === c.nom ? 'choisi' : ''}">` +
        `<span class="menu-pastille" style="background:${c.allumee}"></span>${c.nom}</button>`).join('');
    menu.style.cssText = `position:fixed;left:${Math.min(x, window.innerWidth - 180)}px;top:${Math.min(y, window.innerHeight - 220)}px;z-index:200200;`;
    document.body.appendChild(menu);
    const fermer = () => { menu.remove(); document.removeEventListener('pointerdown', dehors, true); document.removeEventListener('keydown', clavier, true); };
    const dehors = e => { if (!menu.contains(e.target)) fermer(); };
    const clavier = e => { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } };
    menu.addEventListener('click', e => {
        const b = e.target.closest('[data-couleur]');
        if (!b) return;
        COULEURS_MODULES[id] = b.dataset.couleur;
        fermer();
        if (dernierEtat) { dessinerSvg(dernierEtat); majVivant(); }
    });
    setTimeout(() => { document.addEventListener('pointerdown', dehors, true); document.addEventListener('keydown', clavier, true); }, 0);
    const premier = menu.querySelector('button.choisi') || menu.querySelector('button');
    if (premier) premier.focus();
}
// Capteur de gestes (comme le modele, choisirGeste) : un clic sur le module, sans le deplacer, ouvre la liste des gestes ;
// en choisir un le declenche, comme « Declencher le geste » de « Peripheriques » (meme liste, meme bouton). La fenetre
// du capteur s'eclaire un instant.
let gesteEclaire = 0;
function choisirGeste(x, y) {
    const liste = $('grove-geste'), declencher = $('grove-geste-btn');
    if (!liste || !declencher) return;
    const ancien = document.getElementById('menu-couleur-module');
    if (ancien) ancien.remove();
    const menu = document.createElement('div');
    menu.id = 'menu-couleur-module';
    menu.className = 'tb-dropdown-menu visible';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = '<div class="menu-titre">Geste devant le capteur</div>' + [...liste.options].map(o =>
        `<button type="button" role="menuitem" data-geste="${echap(o.value)}" class="${o.selected ? 'choisi' : ''}">${echap(o.textContent.trim())}</button>`).join('');
    menu.style.cssText = `position:fixed;left:${Math.min(x, window.innerWidth - 200)}px;top:${Math.min(y, window.innerHeight - 330)}px;z-index:200200;`;
    document.body.appendChild(menu);
    const fermer = () => { menu.remove(); document.removeEventListener('pointerdown', dehors, true); document.removeEventListener('keydown', clavier, true); };
    const dehors = e => { if (!menu.contains(e.target)) fermer(); };
    const clavier = e => { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } };
    menu.addEventListener('click', e => {
        const b = e.target.closest('[data-geste]');
        if (!b) return;
        liste.value = b.dataset.geste;
        liste.dispatchEvent(new Event('change', { bubbles: true }));
        fermer();
        declencher.click();
        gesteEclaire = Date.now() + 700;
        majVivant();
        setTimeout(majVivant, 750);
    });
    setTimeout(() => { document.addEventListener('pointerdown', dehors, true); document.addEventListener('keydown', clavier, true); }, 0);
    const premier = menu.querySelector('button.choisi') || menu.querySelector('button');
    if (premier) premier.focus();
}

// Capteur cardiaque (dec. 2026) : un clic sur le module, sans le deplacer, ouvre une petite fenetre de reglage : rythme
// de 40 a 180 battements/min et case « pince sur l'oreille ». Elle pilote le curseur et la case de « Peripheriques »
// (memes valeurs, meme simulation). Echap ou un clic a cote la ferme.
function reglerCoeur(x, y) {
    const curseur = $('grove-coeur'), pince = $('grove-coeur-pince');
    if (!curseur) return;
    const ancien = document.getElementById('menu-couleur-module');
    if (ancien) ancien.remove();
    const menu = document.createElement('div');
    menu.id = 'menu-couleur-module';
    menu.className = 'tb-dropdown-menu visible reglage-coeur';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', 'Rythme cardiaque');
    menu.innerHTML = '<div class="menu-titre">Rythme cardiaque</div>' +
        `<div class="reglage-ligne"><span aria-hidden="true">40</span><input type="range" min="40" max="180" value="${curseur.value}" ` +
        `aria-label="Fréquence cardiaque (40 à 180 battements/min)"><span aria-hidden="true">180</span></div>` +
        '<output class="reglage-valeur" aria-live="polite"></output>' +
        `<label class="reglage-case"><input type="checkbox" ${!pince || pince.checked ? 'checked' : ''}> pince sur l'oreille</label>`;
    menu.style.cssText = `position:fixed;left:${Math.min(x, window.innerWidth - 250)}px;top:${Math.min(y, window.innerHeight - 150)}px;z-index:200200;`;
    document.body.appendChild(menu);
    const r = menu.querySelector('input[type=range]'), c = menu.querySelector('input[type=checkbox]'), sortie = menu.querySelector('output');
    const maj = () => {
        sortie.textContent = c.checked ? r.value + ' battements/min' : 'pince retirée : aucun battement';
        r.disabled = !c.checked;
    };
    r.addEventListener('input', () => {
        curseur.value = r.value;
        curseur.dispatchEvent(new Event('input', { bubbles: true }));
        maj();
        majVivant();
    });
    c.addEventListener('change', () => {
        if (pince) { pince.checked = c.checked; pince.dispatchEvent(new Event('change', { bubbles: true })); }
        maj();
        majVivant();
    });
    maj();
    const fermer = () => { menu.remove(); document.removeEventListener('pointerdown', dehors, true); document.removeEventListener('keydown', clavier, true); };
    const dehors = e => { if (!menu.contains(e.target)) fermer(); };
    const clavier = e => { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } };
    setTimeout(() => { document.addEventListener('pointerdown', dehors, true); document.addEventListener('keydown', clavier, true); }, 0);
    r.focus();
}

// ---------- Loupe des ecrans (dec. 2026, demande de l'utilisateur, maquette A) ----------
// Souris sur un afficheur (OLED, LCD 16x2, LCD RGB, 4 chiffres) : une bulle au-dessus du module montre son ecran
// agrandi, recopie du dessin toutes les 150 ms (il suit la simulation). Sur ecran tactile : appui maintenu.
// Masquee pendant un deplacement de module ou quand le pointeur s'eloigne.
const ECRANS_LOUPE = '.mv-oled, .mv-lcd-fond, .mv-lcd-vitre, .mv-4d-affichage';
let loupe = null, loupeId = null, loupeMinuterie = null;
function ecranDuModule(g) { return g && g.querySelector(ECRANS_LOUPE); }
function cacherLoupe() {
    loupeId = null;
    clearInterval(loupeMinuterie);
    loupeMinuterie = null;
    if (loupe) loupe.hidden = true;
}
function majLoupe() {
    const g = loupeId && svgBas.querySelector(`.montage-module[data-id="${CSS.escape(loupeId)}"]`), ecran = ecranDuModule(g);
    if (!ecran || !svgBas.getClientRects().length || cadreVue().classList.contains('module-deplace')) { cacherLoupe(); return; }
    // Cadre de l'ecran dans le repere de svgBas (le module peut etre deplace) ; position de la bulle a l'ecran.
    const b = ecran.getBBox(), m = svgBas.getScreenCTM().inverse().multiply(ecran.getScreenCTM());
    const coins = [[b.x, b.y], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const vx = Math.min(coins[0].x, coins[1].x), vy = Math.min(coins[0].y, coins[1].y);
    const vl = Math.abs(coins[1].x - coins[0].x), vh = Math.abs(coins[1].y - coins[0].y);
    if (!vl || !vh) { cacherLoupe(); return; }
    const r = ecran.getBoundingClientRect();
    const largeur = Math.round(Math.max(240, Math.min(440, r.width * 4))), hauteur = Math.round(largeur * vh / vl);
    const svg = loupe.querySelector('svg');
    svg.setAttribute('viewBox', `${vx} ${vy} ${vl} ${vh}`);
    svg.setAttribute('width', largeur);
    svg.setAttribute('height', hauteur);
    svg.replaceChildren(g.cloneNode(true));
    loupe.hidden = false;
    const marge = 14, totalH = hauteur + 6 + 10;
    let gauche = r.left + r.width / 2 - largeur / 2 - 3;
    gauche = Math.max(8, Math.min(document.documentElement.clientWidth - largeur - 12 - 8, gauche));   // 12 = bord et marge interieure
    const dessous = r.top - totalH - marge < 8;
    loupe.classList.toggle('dessous', dessous);
    loupe.style.left = gauche + 'px';
    loupe.style.top = (dessous ? r.bottom + marge : r.top - totalH - marge + 10) + 'px';
    loupe.style.setProperty('--fleche', Math.max(16, Math.min(largeur - 16, r.left + r.width / 2 - gauche)) + 'px');
}
function montrerLoupe(g) {
    if (!ecranDuModule(g)) { cacherLoupe(); return; }
    if (!loupe) {
        loupe = document.createElement('div');
        loupe.id = 'montage-loupe';
        loupe.setAttribute('aria-hidden', 'true');
        loupe.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"></svg>';
        document.body.appendChild(loupe);
    }
    if (loupeId === g.dataset.id && !loupe.hidden) return;
    loupeId = g.dataset.id;
    majLoupe();
    clearInterval(loupeMinuterie);
    loupeMinuterie = setInterval(majLoupe, 150);
}
// ---------- Taille du cadre du montage dans la colonne (dec. 2026, demande de l'utilisateur) ----------
// Comme la vue 3D des cartes Kitronik (pergola-3d.js, preparerAgrandissement / preparerAngle) : barre sous le cadre pour
// la hauteur, poignee d'angle en bas a droite pour la largeur et la hauteur. Taille memorisee ; double-clic : taille
// d'origine ; clavier : fleches (Maj : pas de 80 px). Largeur bornee a celle de la colonne, cadre centre. Le
// ResizeObserver du cadre (installerDeplacement) recentre la scene tant que l'eleve n'a pas deplace la vue.
const CLE_TAILLE_H = 'montageColonneHauteur', CLE_TAILLE_L = 'montageColonneLargeur';
const TAILLE_H_MIN = 200, TAILLE_H_MAX = 1600, TAILLE_L_MIN = 240;
function installerTailleColonne() {
    if (!zoneColonne || !colonne) return;
    const tr = t => (window.tr ? window.tr(t) : t);
    const memoriser = (cle, v) => { try { localStorage.setItem(cle, String(v)); } catch (e) { /* stockage indisponible */ } };
    const oublier = () => { try { localStorage.removeItem(CLE_TAILLE_H); localStorage.removeItem(CLE_TAILLE_L); } catch (e) { /* rien */ } };
    // Colonne encore masquee (au chargement) : largeur inconnue, pas de borne (sinon la largeur memorisee retomberait a
    // 240 px) ; la CSS (max-width: 100 %) borne ensuite, et le ResizeObserver plus bas recale la largeur.
    const largeurMax = () => (colonne.clientWidth ? Math.max(TAILLE_L_MIN, colonne.clientWidth) : Infinity);
    const poignee = document.createElement('div');
    function fixerH(h, garder) {
        h = Math.max(TAILLE_H_MIN, Math.min(TAILLE_H_MAX, Math.round(h)));
        zoneColonne.style.height = h + 'px'; zoneColonne.style.maxHeight = 'none';
        poignee.setAttribute('aria-valuenow', String(h));
        if (garder) memoriser(CLE_TAILLE_H, h);
    }
    function fixerL(w, garder) {
        w = Math.max(TAILLE_L_MIN, Math.min(largeurMax(), Math.round(w)));
        zoneColonne.style.width = poignee.style.width = w + 'px'; zoneColonne.style.alignSelf = poignee.style.alignSelf = 'center';
        if (garder) memoriser(CLE_TAILLE_L, w);
    }
    function origine() {
        zoneColonne.style.height = zoneColonne.style.maxHeight = zoneColonne.style.width = zoneColonne.style.alignSelf = '';
        poignee.style.width = poignee.style.alignSelf = '';
        oublier();
    }
    // Barre du bas (hauteur)
    poignee.className = 'vue3d-poignee montage-poignee'; poignee.tabIndex = 0;
    poignee.setAttribute('role', 'separator'); poignee.setAttribute('aria-orientation', 'horizontal');
    poignee.setAttribute('aria-valuemin', String(TAILLE_H_MIN)); poignee.setAttribute('aria-valuemax', String(TAILLE_H_MAX));
    const texteH = tr('Hauteur du montage (glisser, ou flèches haut et bas ; double-clic : occuper la place libre)');
    poignee.title = texteH; poignee.setAttribute('aria-label', texteH);
    zoneColonne.insertAdjacentElement('afterend', poignee);
    poignee.addEventListener('pointerdown', e => {
        e.preventDefault();
        try { poignee.setPointerCapture(e.pointerId); } catch (err) { /* pointeur deja relache */ }
        const y0 = e.clientY, h0 = zoneColonne.clientHeight;
        const bouger = ev => fixerH(h0 + ev.clientY - y0, false);
        const lacher = () => {
            poignee.removeEventListener('pointermove', bouger); poignee.removeEventListener('pointerup', lacher);
            poignee.removeEventListener('pointercancel', lacher); fixerH(zoneColonne.clientHeight, true);
        };
        poignee.addEventListener('pointermove', bouger); poignee.addEventListener('pointerup', lacher); poignee.addEventListener('pointercancel', lacher);
    });
    // Double-clic : la vue occupe toute la hauteur libre de la colonne (dec. 2026, choix de l'utilisateur). S'il y a des
    // reglages de capteurs ou des peripheriques, une bande leur reste (120 px au plus, leur hauteur si elle est moindre).
    // La taille d'origine reste au double-clic sur la poignee d'angle.
    function hauteurOptimale() {
        const cont = document.getElementById('simulator-container'), console_ = document.getElementById('simulateur-console');
        const pan = document.getElementById('simulateur-panneaux');
        if (!cont || !console_) return zoneColonne.clientHeight;
        cont.scrollTop = 0;
        const cs = getComputedStyle(cont);
        const bas = cont.getBoundingClientRect().bottom - parseFloat(cs.paddingBottom || 0) - parseFloat(cs.borderBottomWidth || 0);
        let reserve = 0;
        if (pan && pan.getClientRects().length) {
            const haut = pan.getBoundingClientRect().top;
            const bas_ = [...pan.children].filter(e => e.getBoundingClientRect().height > 0)
                .reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), haut);
            const contenu = bas_ - haut + pan.scrollTop;
            if (contenu > 1) reserve = Math.min(contenu, 120) + Math.max(0, haut - console_.getBoundingClientRect().bottom);
        }
        return zoneColonne.clientHeight + (bas - reserve) - console_.getBoundingClientRect().bottom;
    }
    poignee.addEventListener('dblclick', () => {
        fixerH(hauteurOptimale(), true);
        requestAnimationFrame(() => recentrerVue());
    });
    // Double-clic sur la barre entre les blocs et le simulateur (un.js, dec. 2026, choix de l'utilisateur) : largeur du
    // simulateur juste suffisante pour voir tout le montage a sa taille normale (marges de recentrerVue comprises). La
    // largeur choisie a la poignee d'angle est oubliee : la vue reprend toute la largeur de la colonne. null : vue absente.
    window.montageLargeurIdeale = () => {
        const cadre = cadreVue(), sim = document.getElementById('simulator-container');
        if (!cadre || !sim || cadre.clientWidth < 50) return null;
        if (zoneColonne.style.width) {
            zoneColonne.style.width = poignee.style.width = zoneColonne.style.alignSelf = poignee.style.alignSelf = '';
            try { localStorage.removeItem(CLE_TAILLE_L); } catch (e) { /* rien */ }
        }
        const b = bornesContenu(), besoin = (b.x1 - b.x0) * ECHELLE_NORMALE + 2 * 20 + 2;
        return sim.getBoundingClientRect().width + besoin - cadre.clientWidth;
    };
    window.montageRecentrer = () => recentrerVue();
    poignee.addEventListener('keydown', e => {
        const pas = e.shiftKey ? 80 : 20;
        if (e.key === 'ArrowDown') { e.preventDefault(); fixerH(zoneColonne.clientHeight + pas, true); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); fixerH(zoneColonne.clientHeight - pas, true); }
    });
    // Poignee d'angle (largeur et hauteur)
    const angle = document.createElement('div');
    angle.className = 'vue3d-angle montage-angle'; angle.tabIndex = 0; angle.setAttribute('role', 'button');
    const texteA = tr('Taille du montage : glisser (double-clic : taille d\'origine ; flèches : largeur et hauteur)');
    angle.title = texteA; angle.setAttribute('aria-label', texteA);
    angle.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M14 6L6 14M14 10l-4 4M14 2L2 14"/></svg>';
    zoneColonne.appendChild(angle);
    // Le cadre de la scene est (re)place dans la zone par placer() : l'angle doit rester le dernier enfant (au-dessus).
    new MutationObserver(() => { if (zoneColonne.lastElementChild !== angle) zoneColonne.appendChild(angle); })
        .observe(zoneColonne, { childList: true });
    ['pointerdown', 'wheel'].forEach(t => angle.addEventListener(t, e => e.stopPropagation()));
    angle.addEventListener('pointerdown', e => {
        e.preventDefault();
        try { angle.setPointerCapture(e.pointerId); } catch (err) { /* pointeur deja relache */ }
        const x0 = e.clientX, y0 = e.clientY, w0 = zoneColonne.clientWidth, h0 = zoneColonne.clientHeight;
        const bouger = ev => { fixerL(w0 + ev.clientX - x0, false); fixerH(h0 + ev.clientY - y0, false); };
        const lacher = () => {
            angle.removeEventListener('pointermove', bouger); angle.removeEventListener('pointerup', lacher);
            angle.removeEventListener('pointercancel', lacher);
            fixerL(zoneColonne.getBoundingClientRect().width, true); fixerH(zoneColonne.clientHeight, true);
        };
        angle.addEventListener('pointermove', bouger); angle.addEventListener('pointerup', lacher); angle.addEventListener('pointercancel', lacher);
    });
    angle.addEventListener('dblclick', e => { e.stopPropagation(); origine(); });
    angle.addEventListener('keydown', e => {
        const pas = e.shiftKey ? 80 : 20, w = zoneColonne.getBoundingClientRect().width;
        if (e.key === 'ArrowRight') { e.preventDefault(); fixerL(w + pas, true); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); fixerL(w - pas, true); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); fixerH(zoneColonne.clientHeight + pas, true); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); fixerH(zoneColonne.clientHeight - pas, true); }
    });
    // Taille memorisee ; la largeur reste bornee a la colonne si on la retrecit ensuite.
    let h = 0, w = 0;
    try { h = Number(localStorage.getItem(CLE_TAILLE_H)) || 0; w = Number(localStorage.getItem(CLE_TAILLE_L)) || 0; } catch (e) { /* rien */ }
    if (h) fixerH(h, false);
    if (w) fixerL(w, false);
    new ResizeObserver(() => {
        if (zoneColonne.style.width && zoneColonne.getBoundingClientRect().width > largeurMax() + 1) fixerL(largeurMax(), false);
    }).observe(colonne);
}

function installerLoupe() {
    let appui = null;
    svgBas.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        const g = e.target.closest('.montage-module');
        if (g && ecranDuModule(g) && !cadreVue().classList.contains('module-deplace')) montrerLoupe(g);
        else if (loupeId) cacherLoupe();
    });
    svgBas.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') cacherLoupe(); });
    // Tactile : appui maintenu 0,4 s sur l'afficheur ; la loupe part quand le doigt se leve.
    svgBas.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch') { cacherLoupe(); return; }
        const g = e.target.closest('.montage-module');
        if (!ecranDuModule(g)) return;
        clearTimeout(appui);
        appui = setTimeout(() => montrerLoupe(g), 400);
    });
    const finAppui = () => { clearTimeout(appui); if (loupeId) cacherLoupe(); };
    ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => { if (e.pointerType === 'touch') finAppui(); }));
    window.addEventListener('scroll', cacherLoupe, true);
    cadreVue().addEventListener('wheel', cacherLoupe, { passive: true });
}

function installerDeplacement() {
    svgBas.addEventListener('pointerdown', e => {
        const g = e.target.closest('.montage-module');
        if (!g || e.button !== 0 || !g.dataset.id) return;
        if (g.classList.contains('montage-appui') && zoneAppui(g, e.target)) return;   // appui (installerAppuis)
        if (e.target.closest('.mv-tourner')) return;   // bouton du potentiometre : on le tourne (installerAppuis)
        const id = g.dataset.id, m = dernierEtat && dernierEtat.modules.find(x => x.id === id);
        if (!m || m.x === undefined) return;   // ruban compris : au-dessus de la carte par defaut, deplacable (dec. 2026)
        e.preventDefault();
        e.stopPropagation();
        const x0 = e.clientX, y0 = e.clientY, depart = [m.x, m.y];
        let bouge = false;
        const bouger = ev => {
            // 5 px a l'ecran : un clic un peu tremble n'est pas un deplacement
            if (!bouge && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 5) return;
            if (!bouge) { bouge = true; figerLesAutres(id); cadreVue().classList.add('module-deplace'); }
            VUE.touchee = true;   // pas de recentrage pendant qu'on deplace un module
            PLACES[id] = [Math.round(depart[0] + (ev.clientX - x0) / VUE.s), Math.round(depart[1] + (ev.clientY - y0) / VUE.s)];
            dessinerSvg(dernierEtat);
            majVivant();
        };
        const finir = ev => {
            cadreVue().classList.remove('module-deplace');
            const def = DESSINS_MODULES[m.picto];
            if (!bouge && ev.type === 'pointerup' && def && def.couleurs) choisirCouleur(id, ev.clientX, ev.clientY);
            if (!bouge && ev.type === 'pointerup' && def && def.gestes) choisirGeste(ev.clientX, ev.clientY);
            if (!bouge && ev.type === 'pointerup' && def && def.rythme) reglerCoeur(ev.clientX, ev.clientY);
            document.removeEventListener('pointermove', bouger);
            document.removeEventListener('pointerup', finir);
            document.removeEventListener('pointercancel', finir);
        };
        document.addEventListener('pointermove', bouger);
        document.addEventListener('pointerup', finir);
        document.addEventListener('pointercancel', finir);
    });
}
// Ligne ajoutee au programme exporte (.py, .hex) quand des modules ont ete deplaces ; la carte choisie voyage avec.
window.montageCommentaire = () => (Object.keys(PLACES).length || Object.keys(COULEURS_MODULES).length)
    ? '# montage : ' + JSON.stringify({ carte: choixCarte(), places: PLACES, couleurs: COULEURS_MODULES }) + '\n' : '';
// Import d'un programme (ou nouveau projet) : places relues dans la ligne « # montage », ou effacees (null).
window.montageRestaurer = donnees => {
    for (const k of Object.keys(PLACES)) delete PLACES[k];
    for (const k of Object.keys(COULEURS_MODULES)) delete COULEURS_MODULES[k];
    if (donnees && donnees.couleurs && typeof donnees.couleurs === 'object') {
        for (const [k, c] of Object.entries(donnees.couleurs)) if (COULEURS_LED[c]) COULEURS_MODULES[k] = c;
    }
    if (donnees && donnees.places && typeof donnees.places === 'object') {
        for (const [k, p] of Object.entries(donnees.places)) {
            if (Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite)) PLACES[k] = [Math.round(p[0]), Math.round(p[1])];
        }
    }
    if (donnees && ['grove', 'bitmaker', 'motorbit'].includes(donnees.carte)) {
        try { localStorage.setItem(CLE_CARTE, donnees.carte); } catch (erreur) { /* choix oublie au rechargement */ }
    }
    VUE.touchee = false;
    clearTimeout(attente);
    attente = setTimeout(redessiner, 150);
};

/** Zone ou l'on appuie : la touche dessinee (mv-appui) comme le modele, sinon tout le pictogramme sauf ses libelles.
    Ailleurs, on deplace le module (installerDeplacement). */
function zoneAppui(g, cible) {
    if (g.querySelector('.mv-manche')) return !!cible.closest('.mv-manche');   // joystick dessine : le dome
    return g.querySelector('.mv-appui') ? !!cible.closest('.mv-appui') : !cible.closest('text');
}

/** Regle le potentiometre de la broche cle (0 a 1023) : meme effet que son curseur des reglages des capteurs. */
function reglerPotentiometre(valeur, cle) {
    if (!window.potentiometres) return;
    window.potentiometres.regler(cle, valeur);
    majVivant();
}
/** Bouton du potentiometre tourne a la souris, comme le modele (tournerBouton) : l'angle autour de son centre, dans
    le repere du module (qui peut etre tourne), de -150 a +150 degres, donne 0 a 1023 ; au-dela, il reste en butee. */
function tournerPotentiometre(g, e) {
    e.preventDefault();
    e.stopPropagation();
    const bouton = g.querySelector('.mv-tourner circle'), r = bouton.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const m = dernierEtat && dernierEtat.modules.find(x => x.id === g.dataset.id), geo = m && geometrie(m);
    const rotModule = geo ? geo.rot : 0;
    const cle = g.dataset.cle;
    let dernier = window.potentiometres ? window.potentiometres.valeur(cle) : 0;
    const bouger = ev => {
        let a = Math.atan2(ev.clientX - cx, cy - ev.clientY) * 180 / Math.PI - rotModule;   // 0 = haut du module
        a = ((a + 540) % 360) - 180;
        if (a > 150 || a < -150) a = dernier > 511 ? 150 : -150;
        dernier = Math.round((a + 150) / 300 * 1023);
        reglerPotentiometre(dernier, cle);
    };
    const finir = () => {
        cadreVue().classList.remove('module-tourne');
        document.removeEventListener('pointermove', bouger);
        document.removeEventListener('pointerup', finir);
        document.removeEventListener('pointercancel', finir);
    };
    cadreVue().classList.add('module-tourne');
    document.addEventListener('pointermove', bouger);
    document.addEventListener('pointerup', finir);
    document.addEventListener('pointercancel', finir);
    bouger(e);
}

/** Regle les axes du joystick (0 a 1023) : meme effet que les curseurs X et Y de « Peripheriques ». */
function reglerJoystick(vx, vy) {
    [['grove-jx', vx], ['grove-jy', vy]].forEach(([id, v]) => {
        const c = $(id);
        if (!c) return;
        c.value = Math.max(0, Math.min(1023, Math.round(v)));
        c.dispatchEvent(new Event('input', { bubbles: true }));
    });
    majVivant();
}
/** Pousse le manche dans une direction de l'ecran (nx, ny de -1 a 1, course circulaire) : ramenee dans le repere du
    module (qui peut etre tourne), dans le sens du vrai module (X baisse vers la prise, Y vers la droite du dessin). */
function pousserVers(g, nx, ny) {
    const m = dernierEtat && dernierEtat.modules.find(x => x.id === g.dataset.id), geo = m && geometrie(m);
    const a = (geo ? geo.rot : 0) * Math.PI / 180;
    const mx = Math.cos(a) * nx + Math.sin(a) * ny, my = -Math.sin(a) * nx + Math.cos(a) * ny;
    reglerJoystick(512 - my * 511.5, 512 - mx * 511.5);
}
/** Joystick manipule a la souris, comme le modele (pousserJoystick) : glisser le dome pousse le manche (au bout de la
    course a mi-rayon de la jupe, sur un cercle), il revient au centre au relachement (ressort) ; un clic rapide sans
    glisser appuie sur le bouton pendant une demi-seconde. Plage 0 a 1023 (choix du professeur, nov. 2026). */
function pousserJoystick(g, e) {
    e.preventDefault();
    e.stopPropagation();
    const r = g.querySelector('.mv-manche circle').getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, course = r.width / 4;
    const x0 = e.clientX, y0 = e.clientY, t0 = Date.now();
    let bouge = false;
    const bouger = ev => {
        if (!bouge && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 4) return;
        bouge = true;
        const dx = (ev.clientX - cx) / course, dy = (ev.clientY - cy) / course, d = Math.hypot(dx, dy), f = d > 1 ? 1 / d : 1;
        pousserVers(g, dx * f, dy * f);
    };
    const finir = () => {
        cadreVue().classList.remove('module-tourne');
        document.removeEventListener('pointermove', bouger);
        document.removeEventListener('pointerup', finir);
        document.removeEventListener('pointercancel', finir);
        if (bouge) { reglerJoystick(512, 512); return; }        // le ressort ramene le manche au centre
        if (Date.now() - t0 > 600) return;                      // appui long sans bouger : rien
        appuyerModule(g, true);
        setTimeout(() => appuyerModule(g, false), 500);
    };
    cadreVue().classList.add('module-tourne');
    document.addEventListener('pointermove', bouger);
    document.addEventListener('pointerup', finir);
    document.addEventListener('pointercancel', finir);
}

function installerAppuis() {
    svgBas.addEventListener('pointerdown', e => {
        const manche = e.button === 0 && e.target.closest('.mv-manche');
        if (manche) { pousserJoystick(manche.closest('.montage-module'), e); return; }
        const potentiometre = e.button === 0 && e.target.closest('.mv-tourner');
        if (potentiometre) { tournerPotentiometre(potentiometre.closest('.montage-module'), e); return; }
        const g = e.target.closest('.montage-appui');
        if (!g || !zoneAppui(g, e.target)) return;
        e.preventDefault();
        appuyerModule(g, true);
        const relacher = () => { appuyerModule(g, false); document.removeEventListener('pointerup', relacher); document.removeEventListener('pointercancel', relacher); };
        document.addEventListener('pointerup', relacher);
        document.addEventListener('pointercancel', relacher);
    });
    // Clavier : Espace ou Entree maintenus, comme un vrai bouton.
    svgBas.addEventListener('keydown', e => {
        const reglable = e.target.closest && e.target.closest('.montage-module[role="slider"]');
        if (reglable) {
            const pas = { ArrowUp: 32, ArrowRight: 32, ArrowDown: -32, ArrowLeft: -32, PageUp: 128, PageDown: -128 }[e.key];
            const cle = reglable.dataset.cle, v = window.potentiometres ? window.potentiometres.valeur(cle) : 0;
            if (pas) { e.preventDefault(); reglerPotentiometre(v + pas, cle); }
            else if (e.key === 'Home') { e.preventDefault(); reglerPotentiometre(0, cle); }
            else if (e.key === 'End') { e.preventDefault(); reglerPotentiometre(1023, cle); }
            return;
        }
        const g = e.target.closest && e.target.closest('.montage-appui');
        // Joystick dessine : les fleches poussent le manche dans leur direction a l'ecran (relache : retour au centre)
        const fleche = g && g.querySelector('.mv-manche') && { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
        if (fleche) { e.preventDefault(); pousserVers(g, fleche[0], fleche[1]); return; }
        if (g && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); appuyerModule(g, true); }
    });
    svgBas.addEventListener('keyup', e => {
        const g = e.target.closest && e.target.closest('.montage-appui');
        if (g && g.querySelector('.mv-manche') && /^Arrow/.test(e.key)) { e.preventDefault(); reglerJoystick(512, 512); return; }
        if (g && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); appuyerModule(g, false); }
    });
}

/** Dessin du feu dans « Peripheriques » dont un module STOP:bit du montage recopie l'etat (feu 1 ou feu 2). */
function visuelFeu(m) { return idN('grove-stopbit-visuel', m && m.ext ? numeroExt(m.ext) : 1); }
/** Etat d'une carte Kitronik, lu dans « Peripheriques » : ecrit sous la carte dans le montage. */
function etatKitronik(ext) {
    const n = numeroExt(ext);
    if (baseExt(ext) === 'stopbit') {
        const allumes = ['rouge', 'orange', 'vert'].filter(k => {
            const feu = document.querySelector('#' + visuelFeu({ ext }) + ' .stopbit-feu.' + k);
            return feu && feu.classList.contains('allume');
        });
        const texte = !allumes.length ? 'feux éteints' : allumes.length === 1 ? 'feu ' + allumes[0] : allumes.join(' et ');
        return trTexte(texte);
    }
    if (baseExt(ext) === 'lampbit') {
        const lampe = $(idN('grove-lampbit-visuel', n));
        return trTexte(lampe && lampe.classList.contains('allume') ? 'lampe allumée' : 'lampe éteinte');
    }
    // Angle du bras de « Peripheriques » (rotate(-90) = levee), independant de la langue de la legende.
    const bras = $(idN('grove-accessbit-bras', n)), a = bras ? /rotate\((-?[\d.]+)/.exec(bras.getAttribute('transform') || '') : null;
    return trTexte(a && Number(a[1]) < -45 ? 'barrière levée' : 'barrière baissée');
}
// Cartes Kitronik cablees : leur etat s'ecrit sous le module, comme la valeur des autres modules (data-vivant).
// Servomoteurs des kits pergola et portail (dec. 2026) : leur angle ne passe pas par le panneau des servos (blocs du kit,
// simu_pergola / simu_portail) ; on le lit dans l'etat du kit (un.js : pergolaTest, portailTest).
function servoKit(g, test, n) {
    const etat = test && test.etat ? test.etat(n || 1) : null;
    const angle = etat ? Math.max(0, Math.min(180, Number(etat.angle) || 0)) : 0;
    allumerServo(g, { angle, tourne: false, duree: '0.6s' });
    return etat ? Math.round(angle) + '°' : '';
}
// Plusieurs exemplaires (dec. 2026) : un lecteur par numero (servoPergola2, stopbit3...).
[1, 2, 3].forEach(n => {
    const suf = n > 1 ? String(n) : '';
    LECTEURS['servoPergola' + suf] = g => servoKit(g, window.pergolaTest, n);
    LECTEURS['servoPortail' + suf] = g => servoKit(g, window.portailTest, n);
    ['stopbit', 'lampbit', 'accessbit'].forEach(e => { LECTEURS[e + suf] = () => etatKitronik(e + suf); });
});

function majVivant() {
    if (mode === 'carte') return;
    for (const g of $$('#montage-svg-bas .montage-module[data-vivant]')) {
        const lire = LECTEURS[g.dataset.vivant];
        if (!lire) continue;
        let valeur = '';
        try { valeur = lire(g, g.dataset.cle) || ''; } catch (erreur) { valeur = ''; }
        const t = g.querySelector('.montage-valeur');
        if (t && t.textContent !== valeur) t.textContent = valeur;
    }
    // Cartes Kitronik cablees (nov. 2026) : feu, lampe et barriere recopies de « Peripheriques ».
    for (const c of $$('#montage-svg-bas .mv-kfeu')) {
        const feu = document.querySelector('#' + (c.dataset.v || 'grove-stopbit-visuel') + ' .stopbit-feu.' + c.dataset.k);
        c.setAttribute('fill', feu && feu.classList.contains('allume') ? c.dataset.on : c.dataset.off);
    }
    // Halo plat derriere le feu allume, et etat ecrit sous une carte vissee (pas la couleur seule : audit ui-ux-pro-max).
    for (const c of $$('#montage-svg-bas .mv-khalo-feu')) {
        const feu = document.querySelector('#' + (c.dataset.v || 'grove-stopbit-visuel') + ' .stopbit-feu.' + c.dataset.k);
        c.setAttribute('opacity', feu && feu.classList.contains('allume') ? '0.35' : '0');
    }
    for (const t of $$('#montage-svg-bas .mv-ketat')) {
        const v = etatKitronik(t.dataset.ext);
        if (t.textContent !== v) t.textContent = v;
    }
    // Chaque lampe et chaque barriere lit son exemplaire (data-v ; sans data-v : carte vissee, exemplaire 1)
    const lampeAllumee = c => { const l = $(c.dataset.v || 'grove-lampbit-visuel'); return !!(l && l.classList.contains('allume')); };
    for (const c of $$('#montage-svg-bas .mv-klampe')) c.setAttribute('fill', lampeAllumee(c) ? '#fffbe6' : '#cfcabd');
    for (const c of $$('#montage-svg-bas .mv-khalo')) c.setAttribute('opacity', lampeAllumee(c) ? '0.45' : '0');
    // Barriere levee (-90 deg dans « Peripheriques ») : elle monte, quel que soit le cote ou elle pointe (data-s).
    for (const g of $$('#montage-svg-bas .mv-kbras')) {
        const bras = $(g.dataset.v || 'grove-accessbit-bras'), angle = bras ? /rotate\((-?[\d.]+)/.exec(bras.getAttribute('transform') || '') : null;
        g.style.transform = 'rotate(' + (angle ? Number(angle[1]) : 0) * Number(g.dataset.s || 1) + 'deg)';
    }
}

// ---------- « Peripheriques » pendant le montage dans la colonne ----------
// Les actionneurs ne s'affichent plus que dans le montage ; la liste garde les reglages des capteurs, sous le
// titre « Reglages des capteurs », qui la replie ou la deplie (memorise, depliee par defaut). Les sections
// cachees restent a jour (un.js) : le montage les recopie.
const SECTIONS_REGLAGES = ['grove-sec-ultrason', 'grove-sec-infrarouge', 'grove-sec-joystick', 'grove-sec-potentiometre', 'grove-sec-bouton', 'grove-sec-inter',
    'grove-sec-lumiere', 'grove-sec-pir', 'grove-sec-coeur', 'grove-sec-pression', 'grove-sec-cov', 'grove-sec-gestes', 'grove-sec-th',
    'grove-sec-co2', 'grove-sec-couleur', 'grove-sec-radio'];
// Extensions Kitronik : hors du volet repliable, toujours visibles (index.html les place avant le volet).
const SECTIONS_EXTENSIONS = ['grove-sec-kitronik', 'grove-sec-stopbit', 'grove-sec-lampbit', 'grove-sec-accessbit', 'grove-sec-maquettes', 'grove-sec-pergola', 'grove-sec-portail', 'grove-sec-porte', 'grove-sec-iotbit'];
const CLE_REGLAGES = 'montageReglagesReplies';
let basculeReglages = null;
function reglagesReplies() { try { return localStorage.getItem(CLE_REGLAGES) === '1'; } catch (erreur) { return false; } }
function majReglages() {
    const liste = $('grove-panneau');
    if (!liste) return;
    const actif = mode === 'colonne';
    if (actif && !basculeReglages) {
        basculeReglages = document.createElement('button');
        basculeReglages.type = 'button';
        basculeReglages.id = 'montage-reglages-bascule';
        basculeReglages.className = 'montage-reglages-bascule';
        basculeReglages.addEventListener('click', () => {
            try { localStorage.setItem(CLE_REGLAGES, reglagesReplies() ? '0' : '1'); } catch (erreur) { /* oublie au rechargement */ }
            majReglages();
        });
        liste.insertBefore(basculeReglages, liste.firstChild);
    }
    liste.classList.toggle('montage-reglages', actif);
    if (!basculeReglages) return;
    const replie = reglagesReplies();
    liste.classList.toggle('reglages-replies', actif && replie);
    // Aucun capteur a regler (seulement des actionneurs) : la liste disparait.
    const presente = id => { const e = $(id); return e && !e.classList.contains('replie'); };
    const visibles = SECTIONS_REGLAGES.filter(presente);
    const extensions = SECTIONS_EXTENSIONS.filter(presente);
    liste.classList.toggle('reglages-vides', actif && !visibles.length && !extensions.length);
    // Le bouton replie tout le tableau, cartes Kitronik comprises (nov. 2026, demande de l'utilisateur) : leur feu,
    // lampadaire et barriere sont aussi dessines en direct dans le montage quand elles sont cablees.
    basculeReglages.hidden = !actif || (!visibles.length && !extensions.length);
    basculeReglages.setAttribute('aria-expanded', String(!replie));
    const titre = visibles.length && extensions.length ? 'Périphériques et réglages des capteurs'
                : extensions.length ? 'Périphériques' : 'Réglages des capteurs';
    basculeReglages.textContent = (replie ? '▸ ' : '▾ ') + trTexte(titre);
    rangerBientot();   // extensions Kitronik a placer avant (ou a remettre dans) les colonnes
}

// ---------- Capture de la simulation agrandie (comme la version Arduino R4, capturerSimulation, nov. 2026) ----------
// Le bouton « Capture » du bandeau (un.js), simulation agrandie : image de la simulation TELLE QU'ON LA VOIT (zoom et
// position du moment ; carte, carte d'extension, modules, cables, etiquettes, dans leur etat du moment), sans le tableau
// ni les boutons poses dessus. La micro:bit etant dessinee en HTML, la scene est recopiee dans un <foreignObject>, avec
// les styles de la page et la police Inter rangee dans l'image. Fichier « <nom du programme> - simulation.png ».
window.simulationAgrandie = () => mode === 'grand';
window.capturerSimulation = async function () {
    const cadre = cadreVue();
    if (!cadre || cadre.clientWidth < 2 || cadre.clientHeight < 2) return false;
    try {
        const largeur = cadre.clientWidth, hauteur = cadre.clientHeight, finesse = 2;
        let fond = 'rgb(247, 247, 247)';
        for (let e = cadre; e; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { fond = c; break; }
        }
        const copie = scene.cloneNode(true);   // garde ses id : les regles de la page (#montage-scene, #microbit-board...) s'appliquent
        // Les toiles (ecran OLED...) ne se recopient pas : leur image du moment les remplace.
        const toiles = scene.querySelectorAll('canvas'), copies = copie.querySelectorAll('canvas');
        toiles.forEach((t, i) => {
            try {
                const img = document.createElement('img');
                img.src = t.toDataURL();
                img.style.cssText = getComputedStyle(t).cssText || '';
                img.width = t.width; img.height = t.height;
                img.className = t.className;
                copies[i].replaceWith(img);
            } catch (erreur) { /* toile illisible : laissee vide */ }
        });
        const racineHtml = document.documentElement;
        const html = new XMLSerializer().serializeToString(copie);
        // Masque de la carte (trous du connecteur, image data: dans le CSS) : il ne se charge pas dans une image SVG et
        // rendait la micro:bit invisible ; sur la capture, la carte est donc pleine (trous non decoupes).
        const css = (typeof window.policeInterCss === 'function' ? await window.policeInterCss() : '') +
                    (typeof window.collecterCssCapture === 'function' ? window.collecterCssCapture() : '') +
                    '#microbit-board { -webkit-mask-image: none !important; mask-image: none !important; }\n';
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + largeur + '" height="' + hauteur + '"' +
            ' data-theme="' + (racineHtml.dataset.theme || '') + '" data-contrast="' + (racineHtml.dataset.contrast || '') + '"' +
            (racineHtml.dataset.saison ? ' data-saison="' + racineHtml.dataset.saison + '"' : '') +
            (racineHtml.dataset.meteo ? ' data-meteo="' + racineHtml.dataset.meteo + '"' : '') + '>' +
            '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style>' +
            '<rect width="100%" height="100%" fill="' + fond + '"/>' +
            '<foreignObject x="0" y="0" width="' + largeur + '" height="' + hauteur + '">' +
            '<div xmlns="http://www.w3.org/1999/xhtml" class="montage-cadre-echelle" style="position:relative;width:' + largeur +
            'px;height:' + hauteur + 'px;overflow:hidden;font-family:var(--font);">' + html + '</div></foreignObject></svg>';
        // Adresse data: et non blob: : Chrome considere une image SVG a <foreignObject> chargee depuis un blob comme non sure
        // (toile « teintee », export PNG refuse).
        const source = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        const image = new Image();
        await new Promise((ok, ko) => { image.onload = ok; image.onerror = () => ko(new Error('image SVG illisible')); image.src = source; });
        const toile = document.createElement('canvas');
        toile.width = Math.ceil(largeur * finesse);
        toile.height = Math.ceil(hauteur * finesse);
        const ctx = toile.getContext('2d');
        ctx.fillStyle = fond;
        ctx.fillRect(0, 0, toile.width, toile.height);
        ctx.drawImage(image, 0, 0, toile.width, toile.height);
        const png = await new Promise(ok => toile.toBlob(ok, 'image/png'));
        if (!png) throw new Error('conversion en PNG impossible');
        const base = (typeof window.nomFichierPour === 'function' ? window.nomFichierPour('programme.png') : 'programme.png').replace(/\.png$/i, '');
        const lien = document.createElement('a');
        lien.href = URL.createObjectURL(png);
        lien.download = base + ' - simulation.png';
        document.body.appendChild(lien);
        lien.click();
        lien.remove();
        setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
        return true;
    } catch (erreur) {
        console.error('Capture de la simulation :', erreur);
        return false;
    }
};

// ---------- Tableau range en colonnes (comme la version Arduino R4, r4RangerTableau, nov. 2026) ----------
// Autant de colonnes (190 px au moins) que la largeur du panneau le permet ; les panneaux visibles, du plus haut au plus
// petit, vont chacun dans la colonne la moins haute ; chaque colonne garde l'ordre habituel des panneaux, et la colonne
// du premier est a gauche. Rien ne bouge tant que la liste des panneaux visibles et le nombre de colonnes restent les
// memes, ni pendant que l'eleve modifie un champ (curseur tenu, texte en cours de saisie) : on range des qu'il a fini.
const LARGEUR_PANNEAU = 190, ECART_PANNEAUX = 18;
let ordrePanneaux = null, signatureTableau = '';
function enSaisie(liste) {
    const champ = document.activeElement;
    return !!champ && liste.contains(champ) && /^(INPUT|SELECT|TEXTAREA)$/.test(champ.tagName) && champ.type !== 'checkbox' && champ.type !== 'radio';
}
function rangerTableau() {
    const liste = $('grove-panneau');
    if (!liste) return;
    if (!ordrePanneaux) ordrePanneaux = [...liste.querySelectorAll('.grove-bloc')];
    const largeur = liste.clientWidth;
    const visible = p => getComputedStyle(p).display !== 'none';
    if (!largeur) { signatureTableau = ''; return; }   // tableau cache : rien a mesurer
    const n = Math.max(1, Math.floor((largeur + ECART_PANNEAUX) / (LARGEUR_PANNEAU + ECART_PANNEAUX)));
    // Montage dans la colonne : les extensions Kitronik (feu, lampadaire, barriere) vont AU-DESSUS du volet « Reglages
    // des capteurs », dans leur propre rangee, et non dans les colonnes que ce volet replie.
    const aPart = liste.classList.contains('montage-reglages');
    const estExtension = p => aPart && SECTIONS_EXTENSIONS.includes(p.id);
    const pleins = ordrePanneaux.filter(p => visible(p) && !estExtension(p));
    const signature = n + '|' + aPart + '|' + pleins.map(p => p.id).join(',');
    if (signature === signatureTableau && liste.querySelector(':scope > .tab-colonnes')) return;
    if (enSaisie(liste)) return;   // champ en cours de modification : on rangera quand il sera quitte (focusout)
    signatureTableau = signature;
    const hauteur = new Map(pleins.map(p => [p, p.offsetHeight]));   // mesurees avant de deplacer quoi que ce soit
    const cols = Array.from({ length: n }, () => ({ h: 0, panneaux: [] }));
    pleins.slice().sort((a, b) => hauteur.get(b) - hauteur.get(a)).forEach(p => {
        const c = cols.reduce((m, x) => (x.h < m.h ? x : m), cols[0]);
        c.panneaux.push(p);
        c.h += hauteur.get(p) + 12;
    });
    const rang = p => ordrePanneaux.indexOf(p);
    cols.forEach(c => c.panneaux.sort((a, b) => rang(a) - rang(b)));
    cols.sort((a, b) => (a.panneaux.length ? rang(a.panneaux[0]) : 1e6) - (b.panneaux.length ? rang(b.panneaux[0]) : 1e6));
    ordrePanneaux.filter(p => !visible(p) && !estExtension(p)).forEach(p => cols[0].panneaux.push(p));   // panneaux caches : premiere colonne
    const bloc = document.createElement('div');
    bloc.className = 'tab-colonnes';
    cols.forEach(c => {
        const d = document.createElement('div');
        d.className = 'tab-col';
        c.panneaux.forEach(p => d.appendChild(p));
        bloc.appendChild(d);
    });
    const ancien = liste.querySelector(':scope > .tab-colonnes');
    if (ancien) ancien.remove();
    liste.appendChild(bloc);
    const ancienneRangee = liste.querySelector(':scope > .tab-extensions');
    if (ancienneRangee) ancienneRangee.remove();
    const extensions = ordrePanneaux.filter(estExtension);
    if (extensions.length) {
        const rangee = document.createElement('div');
        rangee.className = 'tab-extensions';
        extensions.forEach(p => rangee.appendChild(p));
        // Juste sous le bouton qui replie le tableau (il replie aussi cette rangee).
        const bascule = $('montage-reglages-bascule');
        liste.insertBefore(rangee, bascule && bascule.parentNode === liste ? bascule.nextSibling : liste.firstChild);
    }
}
// Minuterie courte (comme le modele) plutot que requestAnimationFrame, suspendu quand l'onglet n'est pas affiche.
let minuterieTableau = null;
function rangerBientot() { clearTimeout(minuterieTableau); minuterieTableau = setTimeout(rangerTableau, 30); }
function installerTableau() {
    const liste = $('grove-panneau');
    if (!liste) return;
    rangerTableau();
    new ResizeObserver(rangerBientot).observe(liste);
    window.addEventListener('resize', rangerBientot);
    liste.addEventListener('focusout', rangerBientot);   // rangement retenu pendant une saisie : fait des qu'elle est finie
    // Un panneau apparait ou disparait (blocs poses ou retires, reglages replies...) : classes qui changent.
    new MutationObserver(rangerBientot).observe(liste, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
}

/** Place la carte, la scene et le choix de la carte d'extension selon le mode voulu. */
function appliquerMode() {
    const carte = $('microbit-board'), cadreCarte = $('carte-cadre'), cadreScene = scene.parentElement;
    if (!carte) return;
    // Simulation comme espace de travail (nov. 2026) : la scene (micro:bit seule ou montage) est TOUJOURS affichee,
    // dans la colonne ou agrandie ; plus de seuil de largeur (on zoome et on se deplace dans la vue).
    const enColonne = true;
    const voulu = grandDemande ? 'grand' : 'colonne';
    const ancien = mode;
    if (voulu !== ancien) {
        mode = voulu;
        if (voulu === 'carte') {
            if (emplacement) emplacement.parent.insertBefore(carte, emplacement.suivant);
        } else if (carte.parentNode !== place) {
            // La carte change de parent : ses ecouteurs et identifiants la suivent.
            emplacement = { parent: carte.parentNode, suivant: carte.nextSibling };
            place.appendChild(carte);
        }
        // Scene : dans la colonne, ou dans la vue agrandie (par-dessus les colonnes de categories et de blocs).
        if (voulu === 'grand') zoneGrand.appendChild(cadreScene);
        else if (voulu === 'colonne') zoneColonne.appendChild(cadreScene);
    }
    // Vue agrandie (comme le modele) : la simulation passe par-dessus les blocs ; la colonne ne garde que la barre, les
    // boutons d'action et le tableau, qui prend toute la hauteur.
    panneau.hidden = mode !== 'grand';
    colonne.hidden = mode === 'grand';
    conteneur.classList.toggle('simulation-agrandie', mode === 'grand');
    colonne.classList.toggle('agrandi', mode === 'grand');
    console_.classList.toggle('montage-en-colonne', !colonne.hidden);
    cadreCarte.classList.toggle('montage-carte-absente', mode === 'grand' && !enColonne);
    bouton.hidden = true;   // « Voir le montage » : la scene est toujours visible dans la colonne
    bouton.setAttribute('aria-expanded', String(mode === 'grand'));
    bouton.innerHTML = window.icone('prise') + (mode === 'grand' ? 'Fermer le montage' : 'Voir le montage');
    if (boutonAgrandir) {
        const grand = mode === 'grand';
        boutonAgrandir.innerHTML = (grand ? ICONE_FERMER : ICONE_AGRANDIR) + '<span class="sim-lib">' + (grand ? 'Fermer' : 'Agrandir') + '</span>';
        boutonAgrandir.title = grand ? 'Fermer la simulation agrandie (Échap)' : 'Agrandir la simulation';
        boutonAgrandir.setAttribute('aria-expanded', String(grand));
    }
    majReglages();
    if (voulu !== ancien) {
        if (boutonAgrandir && (voulu === 'grand' || ancien === 'grand')) boutonAgrandir.focus();
        if (voulu !== 'carte') { Blockly.svgResize(window.workspace); requestAnimationFrame(() => { redessiner(); recentrerVue(); }); }
        else Blockly.svgResize(window.workspace);
    }
}

function ouvrirGrand(ouvrir) {
    grandDemande = ouvrir;
    appliquerMode();
}

function installer() {
    if (!panneau || !bouton || !colonne || !boutonAgrandir || !window.workspace) return false;
    bouton.addEventListener('click', () => ouvrirGrand(mode !== 'grand'));
    fermer.addEventListener('click', () => ouvrirGrand(false));
    boutonAgrandir.addEventListener('click', () => ouvrirGrand(mode !== 'grand'));
    installerVue();
    if (choix) {
        choix.querySelectorAll('[data-carte]').forEach(b => b.addEventListener('click', () => {
            try { localStorage.setItem(CLE_CARTE, b.dataset.carte); } catch (erreur) { /* choix oublie au rechargement */ }
            redessiner();
        }));
        choix.querySelectorAll('[data-vissee]').forEach(b => b.addEventListener('click', () => {
            try { localStorage.setItem(CLE_VISSEE, b.dataset.vissee); } catch (erreur) { /* choix oublie au rechargement */ }
            redessiner();
        }));
        choix.querySelectorAll('[data-cablage]').forEach(b => b.addEventListener('click', () => {
            try { localStorage.setItem(CLE_CABLAGE, b.dataset.cablage); } catch (erreur) { /* choix oublie au rechargement */ }
            redessiner();
        }));
    }
    // Echap ferme la vue agrandie, sauf si une fenetre (nom du programme...) est ouverte par-dessus : elle se ferme d'abord.
    document.addEventListener('keydown', e => {
        if (mode !== 'grand' || e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.fen-voile')) return;
        e.preventDefault();
        ouvrirGrand(false);
    });
    // Pendant un glisser, le montage attend le depot (dec. 2026) : un bloc tire de la colonne n'affiche plus un bref
    // conflit avant d'etre cable d'office (installerCablageAuDepot).
    let attentesDepot = 0;
    const redessinerApresGlisser = () => {
        const glisse = window.workspace.isDragging && window.workspace.isDragging();
        // Securite : un depot dont la fin n'arrive pas (glisser interrompu) ne bloque pas le montage plus d'une seconde.
        if (!glisse && cablageEnAttente && ++attentesDepot > 6) cablageEnAttente = false;
        if (glisse || cablageEnAttente) { attente = setTimeout(redessinerApresGlisser, 150); return; }
        attentesDepot = 0;
        redessiner();
    };
    window.workspace.addChangeListener(e => {
        if (e.isUiEvent) return;
        clearTimeout(attente);
        attente = setTimeout(redessinerApresGlisser, 150);
    });
    // Taille du cadre de la vue : surveillee par installerVue (meme echelle, recentrage tant que la vue n'est pas touchee).
    const ruban = $('grove-ruban');
    if (ruban) new MutationObserver(() => { if (mode !== 'carte' && rubanSurCarte) copierLedsCarte(); })
        .observe(ruban, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    // Actionneurs en direct : lecture periodique tant que le montage est visible (l'OLED est une toile, sans
    // mutation a observer).
    setInterval(() => { if (mode !== 'carte' && document.visibilityState === 'visible') majVivant(); }, 200);
    installerAppuis();
    installerDeplacement();
    installerLoupe();
    installerTailleColonne();
    installerTableau();
    installerCablageAuDepot();
    redessiner();
    return true;
}

// un.js cree l'espace de travail : on attend qu'il existe (une minute au plus, onglet visible). Minuterie et non
// requestAnimationFrame : un onglet en arriere-plan (ouvert depuis le Lanceur, par exemple) suspend les images, et la
// vue montage ne s'installait alors jamais ; une minuterie continue, ralentie, et rattrape des que l'onglet s'affiche.
(function attendre(essais) {
    if (!installer() && essais > 0) setTimeout(() => attendre(essais - 1), 50);
})(1200);
