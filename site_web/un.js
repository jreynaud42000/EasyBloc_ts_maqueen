// un.js : Interface complète avec Animation du Texte
import { genererFichierHexFinal, extraireCodeDepuisHex } from './deux.js';

try {
    // ==========================================
    // 0. OUTILS COMMUNS AUX GÉNÉRATEURS
    // ==========================================

    const P = Blockly.Python;

    // Le panneau Grove est câblé en section 5 ; tant que ce n'est pas fait, le
    // premier appel à updatePythonCode ne doit pas essayer de le rafraîchir.
    let panneauGrovePret = false;
    let panneauMaqueenPret = false;
    let panneauKitrobotPret = false;
    let panneauLidarPret = false;
    let panneauMaqueenLitePret = false;

    /**
     * Déclare `from microbit import *`.
     *
     * À appeler dans TOUT générateur qui produit du code touchant à l'API de la
     * carte (display, Image, button_a, accelerometer, compass, microphone,
     * SoundEvent, Sound, pin_logo, pinN, temperature(), running_time(), sleep(),
     * reset()). Sans cet import, le programme s'arrête au démarrage sur un
     * NameError.
     */
    function importerMicrobit() {
        P.definitions_['import_microbit'] = 'from microbit import *';
    }

    /** Déclare un module supplémentaire (audio, music, speech, radio, math, time, random). */
    function importerModule(nom) {
        P.definitions_['import_' + nom] = 'import ' + nom;
    }

    /** Une entrée convertie en texte : display et radio n'acceptent que des chaînes. */
    function versTexte(block, nomEntree, defaut) {
        return 'str(' + (P.valueToCode(block, nomEntree, P.ORDER_NONE) || (defaut || '""')) + ')';
    }

    // ==========================================
    // 1. CRÉATION DE TOUS LES BLOCS MICRO:BIT
    // ==========================================

    // ---------- Temps ----------

    Blockly.Blocks['attendre_temps'] = { init: function() {
        this.appendValueInput("TEMPS").setCheck("Number").appendField("attendre");
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([
            ["seconde.s", "s"], ["milliseconde.s", "ms"]
        ]), "UNITE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(230);
    }};
    P.forBlock['attendre_temps'] = function(block) {
        importerMicrobit();
        const temps = P.valueToCode(block, 'TEMPS', P.ORDER_ATOMIC) || '0';
        return block.getFieldValue('UNITE') === 's'
            ? 'sleep(' + temps + ' * 1000)\n'
            : 'sleep(' + temps + ')\n';
    };

    Blockly.Blocks['attendre_jusqua'] = { init: function() {
        this.appendValueInput("CONDITION").setCheck("Boolean").appendField("attendre jusqu'à");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(230);
    }};
    P.forBlock['attendre_jusqua'] = function(block) {
        importerMicrobit();
        const condition = P.valueToCode(block, 'CONDITION', P.ORDER_ATOMIC) || 'False';
        return 'while not (' + condition + '):\n' + P.INDENT + 'sleep(10)\n';
    };

    // Champs répartis sur trois lignes : sur une seule, le bloc faisait 539 px
    // et imposait à lui seul la largeur du tiroir de la catégorie.
    Blockly.Blocks['repeter_toutes_les'] = { init: function() {
        this.appendDummyInput().appendField("répéter toutes les");
        this.appendDummyInput()
            .appendField(new Blockly.FieldNumber(0, 0), "H").appendField("h")
            .appendField(new Blockly.FieldNumber(0, 0), "M").appendField("min");
        this.appendDummyInput()
            .appendField(new Blockly.FieldNumber(1, 0), "S").appendField("s")
            .appendField(new Blockly.FieldNumber(0, 0), "MS").appendField("ms");
        this.appendStatementInput("DO").setCheck(null);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(230);
    }};
    P.forBlock['repeter_toutes_les'] = function(block) {
        importerMicrobit();
        const h = block.getFieldValue('H') || 0;
        const m = block.getFieldValue('M') || 0;
        const s = block.getFieldValue('S') || 0;
        const ms = block.getFieldValue('MS') || 0;
        const total = (h * 3600000) + (m * 60000) + (s * 1000) + Number(ms);
        const branche = P.statementToCode(block, 'DO') || P.INDENT + 'pass\n';
        return 'while True:\n' + branche + P.INDENT + 'sleep(' + total + ')\n';
    };

    Blockly.Blocks['reset_chrono'] = { init: function() {
        this.appendDummyInput().appendField("remettre le chronomètre à zéro");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(230);
    }};
    P.forBlock['reset_chrono'] = function(block) {
        importerMicrobit();
        if (chronoAvecPause(block)) { definirFonctionsChrono(); return 'chrono_zero()\n'; }
        return '_timer_start = running_time()\n';
    };

    // « mettre en pause / relancer le chronomètre » (comme EasyBloc R4 WiFi, dec. 2026). Le chronometre fige sa valeur
    // pendant la pause et repart de la ou il s'etait arrete. Les fonctions chrono_… ne sont ecrites dans le programme
    // que s'il contient ce bloc : le code des programmes qui ne l'utilisent pas reste celui d'avant.
    Blockly.Blocks['chrono_pause'] = { init: function() {
        this.appendDummyInput()
            .appendField(new Blockly.FieldDropdown([["mettre en pause", "PAUSE"], ["relancer", "RELANCER"]]), "ACTION")
            .appendField("le chronomètre");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(230);
        this.setTooltip("Met le chronomètre en pause (il ne compte plus) ou le relance : il repart de là où il s'était arrêté, sans revenir à 0.");
    }};
    function chronoAvecPause(block) {
        const ws = block.workspace;
        return !!(ws && ws.getBlocksByType('chrono_pause', false).some(b => b.isEnabled()));
    }
    function definirFonctionsChrono() {
        importerMicrobit();
        P.definitions_['chrono_pause'] =
            '_chrono_arret = None\n' +
            'def chrono_zero():\n' +
            '    global _timer_start, _chrono_arret\n' +
            '    _timer_start = running_time()\n' +
            '    _chrono_arret = None\n' +
            'def chrono_pause():\n' +
            '    global _chrono_arret\n' +
            '    if _chrono_arret is None:\n' +
            '        _chrono_arret = running_time()\n' +
            'def chrono_relancer():\n' +
            '    global _timer_start, _chrono_arret\n' +
            '    if _chrono_arret is not None:\n' +
            '        _timer_start = globals().get("_timer_start", 0) + running_time() - _chrono_arret\n' +
            '        _chrono_arret = None\n' +
            'def chrono_ms():\n' +
            '    fin = running_time() if _chrono_arret is None else _chrono_arret\n' +
            '    return fin - globals().get("_timer_start", 0)';
    }
    P.forBlock['chrono_pause'] = function(block) {
        definirFonctionsChrono();
        return block.getFieldValue('ACTION') === 'PAUSE' ? 'chrono_pause()\n' : 'chrono_relancer()\n';
    };

    Blockly.Blocks['valeur_chrono'] = { init: function() {
        this.appendDummyInput().appendField("chronomètre")
            .appendField(new Blockly.FieldDropdown([["(s)", "s"], ["(ms)", "ms"]]), "UNITE");
        this.setOutput(true, "Number");
        this.setColour(230);
    }};
    P.forBlock['valeur_chrono'] = function(block) {
        importerMicrobit();
        let code = '(running_time() - globals().get("_timer_start", 0))';
        if (chronoAvecPause(block)) { definirFonctionsChrono(); code = 'chrono_ms()'; }
        if (block.getFieldValue('UNITE') === 's') code += ' / 1000';
        return [code, P.ORDER_ATOMIC];
    };

    // ---------- Affichage ----------

    Blockly.Blocks['afficher_valeur'] = { init: function() {
        this.appendValueInput("VALEUR").appendField("matrice LED : afficher");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(160);
    }};
    P.forBlock['afficher_valeur'] = function(block) {
        importerMicrobit();
        return 'display.show(' + versTexte(block, 'VALEUR') + ')\n';
    };

    Blockly.Blocks['faire_defiler'] = { init: function() {
        this.appendValueInput("VALEUR").appendField("matrice LED : faire défiler");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(160);
    }};
    P.forBlock['faire_defiler'] = function(block) {
        importerMicrobit();
        return 'display.scroll(' + versTexte(block, 'VALEUR') + ')\n';
    };

    Blockly.Blocks['afficher_icone'] = { init: function() {
        this.appendDummyInput().appendField("matrice LED : afficher le motif")
            .appendField(new Blockly.FieldDropdown([
                ["cœur", "HEART"], ["heureux", "HAPPY"], ["triste", "SAD"], ["fantôme", "GHOST"]
            ]), "ICONE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(160);
    }};
    P.forBlock['afficher_icone'] = function(block) {
        importerMicrobit();
        return 'display.show(Image.' + block.getFieldValue('ICONE') + ')\n';
    };

    Blockly.Blocks['afficher_image_matrice'] = { init: function() {
        this.appendDummyInput().appendField("matrice LED : afficher l'image");
        for (let y = 0; y < 5; y++) {
            const ligne = this.appendDummyInput().setAlign(Blockly.inputs.Align.CENTRE);   // matrice centree sous le titre
            for (let x = 0; x < 5; x++) {
                ligne.appendField(new Blockly.FieldCheckbox("FALSE"), "LED_" + x + "_" + y);
            }
        }
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(160);
    }};
    P.forBlock['afficher_image_matrice'] = function(block) {
        importerMicrobit();
        let image = "";
        for (let y = 0; y < 5; y++) {
            for (let x = 0; x < 5; x++) {
                image += block.getFieldValue("LED_" + x + "_" + y) === 'TRUE' ? "9" : "0";
            }
            if (y < 4) image += ":";
        }
        return 'display.show(Image("' + image + '"))\n';
    };

    Blockly.Blocks['effacer_ecran'] = { init: function() {
        this.appendDummyInput().appendField("matrice LED : effacer la matrice");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(160);
    }};
    P.forBlock['effacer_ecran'] = function(block) {
        importerMicrobit();
        return 'display.clear()\n';
    };

    // print() : sur la carte, la sortie part sur le port serie USB ; dans le
    // simulateur, elle va dans la console de la barre du bas (voir CONSOLE).
    Blockly.Blocks['afficher_console'] = { init: function() {
        this.appendValueInput("VALEUR").appendField("afficher");
        this.appendDummyInput().appendField("dans la console");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(160);
        this.setTooltip("Écrit la valeur dans la console, sur une nouvelle ligne.");
    }};
    P.forBlock['afficher_console'] = function(block) {
        importerMicrobit();
        return 'print(' + (P.valueToCode(block, 'VALEUR', P.ORDER_NONE) || '""') + ')\n';
    };

    // ---------- Graphique (blocs de l'editeur R4, nov. 2026) ----------
    // Chaque bloc ecrit une ligne de commande dans la console (print : port USB sur la carte, console du simulateur),
    // lue par l'onglet Graphique et masquee dans la console :
    //     #G|P|<courbe>|<x>|<y>   point (« tracer » : x = secondes depuis le demarrage de la carte)
    //     #G|A|<nom X>|<nom Y>    noms des axes
    //     #G|E                    effacer le graphique
    //     #G|S  /  #G|R           arreter / reprendre la mesure (points ignores entre les deux)
    // Le separateur « | » est retire des noms saisis par l'eleve.
    const nomGraphique = (block, champ, defaut) =>
        String(block.getFieldValue(champ) || defaut).replace(/\|/g, '/').replace(/[\r\n]+/g, ' ').trim() || defaut;

    Blockly.Blocks['graph_tracer'] = { init: function() {
        this.appendValueInput("VAL").setCheck("Number").appendField("tracer");
        this.appendDummyInput().appendField("dans la courbe").appendField(new Blockly.FieldTextInput("Courbe 1"), "COURBE");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Ajoute un point au graphique : la valeur en hauteur (Y) et, en largeur (X), le temps écoulé " +
                        "depuis le démarrage de la carte, en secondes. Donnez un nom différent à chaque courbe.");
    }};
    P.forBlock['graph_tracer'] = function(block) {
        importerMicrobit();
        const v = P.valueToCode(block, 'VAL', P.ORDER_NONE) || '0';
        return 'print(' + P.quote_('#G|P|' + nomGraphique(block, 'COURBE', 'Courbe 1') + '|') + ' + str(running_time() / 1000) + \'|\' + str(' + v + '))\n';
    };

    Blockly.Blocks['graph_point'] = { init: function() {
        this.appendValueInput("X").setCheck("Number").appendField("ajouter le point X");
        this.appendValueInput("Y").setCheck("Number").appendField("Y");
        this.appendDummyInput().appendField("à la courbe").appendField(new Blockly.FieldTextInput("Courbe 1"), "COURBE");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Ajoute un point dont vous choisissez les deux valeurs : par exemple la distance (Y) en " +
                        "fonction de l'angle (X). Donnez un nom différent à chaque courbe.");
    }};
    P.forBlock['graph_point'] = function(block) {
        importerMicrobit();
        const x = P.valueToCode(block, 'X', P.ORDER_NONE) || '0';
        const y = P.valueToCode(block, 'Y', P.ORDER_NONE) || '0';
        return 'print(' + P.quote_('#G|P|' + nomGraphique(block, 'COURBE', 'Courbe 1') + '|') + ' + str(' + x + ') + \'|\' + str(' + y + '))\n';
    };

    Blockly.Blocks['graph_axes'] = { init: function() {
        this.appendDummyInput().appendField("nommer les axes : X")
            .appendField(new Blockly.FieldTextInput("Temps (s)"), "NOM_X")
            .appendField("Y").appendField(new Blockly.FieldTextInput("Température (°C)"), "NOM_Y");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Écrit le nom (et l'unité) de chaque axe du graphique. À placer une fois, dans « au démarrage ».");
    }};
    P.forBlock['graph_axes'] = function(block) {
        return 'print(' + P.quote_('#G|A|' + nomGraphique(block, 'NOM_X', 'X') + '|' + nomGraphique(block, 'NOM_Y', 'Y')) + ')\n';
    };

    [['graph_effacer', "effacer le graphique", 'E', "Efface toutes les courbes et toutes les mesures du graphique."],
     ['graph_arreter', "arrêter la mesure", 'S', "Arrête la mesure : les blocs « tracer » et « ajouter le point » ne " +
         "tracent plus rien. Le graphique reste affiché : vous pouvez l'analyser ou exporter les mesures. Le reste du " +
         "programme continue."],
     ['graph_reprendre', "reprendre la mesure", 'R', "Fait repartir une mesure arrêtée : les points sont de nouveau " +
         "tracés, à la suite des courbes (sans trait pendant la pause)."]].forEach(([type, texte, code, aide]) => {
        Blockly.Blocks[type] = { init: function() {
            this.appendDummyInput().appendField(texte);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip(aide);
        }};
        P.forBlock[type] = () => 'print(' + P.quote_('#G|' + code) + ')\n';
    });

    // ---------- IA : vision et son (Teachable Machine) ----------
    //
    // La reconnaissance tourne dans le NAVIGATEUR (camera / micro, panneau IA,
    // ia.js). La carte n'a pas de camera : elle recoit seulement le RESULTAT,
    // une ligne de texte par l'USB, que lit son `uart` (par defaut relie a
    // l'USB sur micro:bit) :
    //     IA:<vision|son>:<classe>:<confiance 0-100>\n
    // <classe> est le nom de la classe passe par slugIA() (minuscules, sans
    // accents, lettres/chiffres/_ seulement) : c'est aussi le nom du
    // gestionnaire genere on_ia_<type>_<classe>. Le navigateur envoie une ligne
    // a chaque CHANGEMENT de classe (classe vide quand la confiance retombe sous
    // le seuil), puis la RENVOIE toutes les 500 ms : un resultat qui n'a pas ete
    // revu depuis 1,5 s est oublie (navigateur ferme, cable debranche, ligne
    // perdue). Le simulateur recoit les memes lignes par un faux `uart`.
    // Genre "qr" (ia-immediat.js) : IA:qr:<texte>:100 tant qu'un QR code est vu ;
    // le texte peut contenir des « : », recolles ici. on_ia_qr_lu a chaque
    // nouveau code, _ia_qr_texte garde le dernier lu.

    /** Nom de classe -> identifiant sur : "Chat noir !" devient "chat_noir". */
    function slugIA(texte) {
        const s = String(texte == null ? '' : texte).normalize('NFD').replace(/[̀-ͯ]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return s || 'x';
    }
    window.slugIA = slugIA;

    function piloteIA() {
        importerMicrobit();
        pilote('ia', [
            '_ia_dernier = {"vision": "", "son": "", "qr": ""}',
            '_ia_proba = {"vision": 0, "son": 0, "qr": 0}',
            '_ia_vu = {"vision": 0, "son": 0, "qr": 0}',
            '_ia_qr_texte = ""',
            '_ia_tampon = ""',
            'uart.init(115200)',
            '',
            'def _ia_traiter():',
            '    global _ia_tampon, _ia_qr_texte',
            '    while uart.any():',
            '        morceau = uart.read()',
            '        if morceau:',
            '            try:',
            '                _ia_tampon = _ia_tampon + str(morceau, "utf-8")',
            '            except Exception:',
            '                pass',
            '    if len(_ia_tampon) > 200 and "\\n" not in _ia_tampon:',
            '        _ia_tampon = ""                        # pas de ligne complete : on repart de zero',
            '    while "\\n" in _ia_tampon:',
            '        coupe = _ia_tampon.split("\\n", 1)',
            '        _ia_tampon = coupe[1]',
            '        try:',
            '            champs = coupe[0].strip().split(":")',
            '            if len(champs) >= 3 and champs[0] == "IA" and champs[1] in _ia_dernier:',
            '                genre = champs[1]',
            '                if genre == "qr" and len(champs) > 4:',
            '                    champs = [champs[0], genre, ":".join(champs[2:-1]), champs[-1]]',
            '                classe = champs[2]',
            '                _ia_vu[genre] = running_time()',
            '                _ia_proba[genre] = int(champs[3]) if len(champs) > 3 else 100',
            '                if classe != _ia_dernier[genre]:',
            '                    _ia_dernier[genre] = classe',
            '                    if genre == "qr":',
            '                        action = None',
            '                        if classe:',
            '                            _ia_qr_texte = classe',
            '                            action = globals().get("on_ia_qr_lu")',
            '                    else:',
            '                        action = globals().get("on_ia_" + genre + "_" + classe)',
            '                    if action:',
            '                        action()',
            '        except Exception:',
            '            pass',
            '    for genre in _ia_dernier:',
            '        if _ia_dernier[genre] != "" and running_time() - _ia_vu[genre] > 1500:',
            '            _ia_dernier[genre] = ""                # resultat trop ancien : plus rien de reconnu',
            '            _ia_proba[genre] = 0',
        ]);
    }

    const TYPES_IA = [["vision", "vision"], ["son", "son"]];

    // Choix de la classe : menu des classes connues du panneau IA (modele charge,
    // classes en creation, apprentissage immediat : window.iaClassesConnues, ia.js),
    // plus « ✎ autre nom… » pour un modele pas encore charge. La valeur reste un
    // texte libre : un programme ouvert avant le modele garde ses noms de classes,
    // meme absents du menu (Blockly refuserait sinon toute valeur hors du menu).
    const AUTRE_CLASSE_IA = '__autre__';
    class ChampClasseIA extends Blockly.FieldDropdown {
        constructor(valeur) {
            super(function () {
                const actuelle = this.getValue() || valeur;
                const bloc = this.getSourceBlock();
                const genre = bloc ? bloc.getFieldValue('TYPE') : 'vision';
                const noms = typeof window.iaClassesConnues === 'function' ? window.iaClassesConnues(genre) : [];
                const options = noms.map(n => [n, n]);
                if (!noms.some(n => slugIA(n) === slugIA(actuelle))) options.unshift([actuelle, actuelle]);
                options.push(['✎ autre nom…', AUTRE_CLASSE_IA]);
                return options;
            }, function (nouvelle) {
                if (nouvelle !== AUTRE_CLASSE_IA) return nouvelle;
                Blockly.dialog.prompt('Nom de la classe (comme dans le panneau IA) :', this.getValue() || '', reponse => {
                    if (reponse && reponse.trim()) this.setValue(reponse.trim());
                });
                return null;
            });
            this.setValue(valeur);
        }
        doClassValidation_(nouvelle) {
            return typeof nouvelle === 'string' && nouvelle.trim() ? nouvelle : null;
        }
        // Le menu en cache peut ignorer une valeur qui vient d'arriver : on le regenere.
        doValueUpdate_(nouvelle) {
            super.doValueUpdate_(nouvelle);
            this.selectedOption = this.getOptions(false).find(o => o[1] === nouvelle) || [nouvelle, nouvelle];
        }
    }

    Blockly.Blocks['ia_lorsque_reconnu'] = { init: function() {
        this.appendDummyInput().appendField("lorsque l'IA")
            .appendField(new Blockly.FieldDropdown(TYPES_IA), "TYPE")
            .appendField("reconnaît")
            .appendField(new ChampClasseIA("classe"), "CLASSE");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(330);
        this.setTooltip("S'exécute quand l'IA passe à cette classe. Choisissez la classe dans la liste (classes du " +
                        "panneau IA) ou « ✎ autre nom… » (accents et majuscules sans importance).");
    }};
    P.forBlock['ia_lorsque_reconnu'] = function(block) {
        piloteIA();
        return declarerGestionnaire('on_ia_' + block.getFieldValue('TYPE') + '_' + slugIA(block.getFieldValue('CLASSE')),
                                    P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['ia_classe_est'] = { init: function() {
        this.appendDummyInput().appendField("l'IA")
            .appendField(new Blockly.FieldDropdown(TYPES_IA), "TYPE")
            .appendField("reconnaît")
            .appendField(new ChampClasseIA("classe"), "CLASSE");
        this.setOutput(true, "Boolean");
        this.setColour(330);
        this.setTooltip("Vrai tant que la classe reconnue par l'IA est celle-ci.");
    }};
    P.forBlock['ia_classe_est'] = function(block) {
        piloteIA();
        return ['(_ia_dernier["' + block.getFieldValue('TYPE') + '"] == "' + slugIA(block.getFieldValue('CLASSE')) + '")',
                P.ORDER_RELATIONAL];
    };

    Blockly.Blocks['ia_derniere_classe'] = { init: function() {
        this.appendDummyInput().appendField("classe reconnue par l'IA")
            .appendField(new Blockly.FieldDropdown(TYPES_IA), "TYPE");
        this.setOutput(true, "String");
        this.setColour(330);
        this.setTooltip("Nom de la classe sans accents ni majuscules (« chat_noir »), ou texte vide si rien n'est reconnu.");
    }};
    P.forBlock['ia_derniere_classe'] = function(block) {
        piloteIA();
        return ['_ia_dernier["' + block.getFieldValue('TYPE') + '"]', P.ORDER_MEMBER];
    };

    Blockly.Blocks['ia_confiance'] = { init: function() {
        this.appendDummyInput().appendField("confiance de l'IA")
            .appendField(new Blockly.FieldDropdown(TYPES_IA), "TYPE")
            .appendField("(%)");
        this.setOutput(true, "Number");
        this.setColour(330);
        this.setTooltip("De 0 à 100 : certitude de la dernière classe reconnue.");
    }};
    P.forBlock['ia_confiance'] = function(block) {
        piloteIA();
        return ['_ia_proba["' + block.getFieldValue('TYPE') + '"]', P.ORDER_MEMBER];
    };

    // QR codes et codes-barres lus par la camera du PC (colonne « 🔳 QR codes », ia-immediat.js).
    Blockly.Blocks['ia_qr_lorsque_lu'] = { init: function() {
        this.appendDummyInput().appendField("lorsqu'un QR code est lu");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(330);
        this.setTooltip("S'exécute à chaque nouveau QR code ou code-barres lu par la caméra (panneau IA, « Lire les codes »).");
    }};
    P.forBlock['ia_qr_lorsque_lu'] = function(block) {
        piloteIA();
        return declarerGestionnaire('on_ia_qr_lu', P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['ia_qr_visible'] = { init: function() {
        this.appendDummyInput().appendField("un QR code ou code-barres est lu");
        this.setOutput(true, "Boolean");
        this.setColour(330);
        this.setTooltip("Vrai tant que la caméra voit un QR code ou un code-barres.");
    }};
    P.forBlock['ia_qr_visible'] = function(block) {
        piloteIA();
        return ['(_ia_dernier["qr"] != "")', P.ORDER_RELATIONAL];
    };

    Blockly.Blocks['ia_qr_texte'] = { init: function() {
        this.appendDummyInput().appendField("texte du code lu");
        this.setOutput(true, "String");
        this.setColour(330);
        this.setTooltip("Texte du dernier QR code ou code-barres lu, sans accents (texte vide si aucun).");
    }};
    P.forBlock['ia_qr_texte'] = function(block) {
        piloteIA();
        return ['_ia_qr_texte', P.ORDER_ATOMIC];
    };

    // Camera et micro du PC pilotes par le programme (dec. 2026). La carte ecrit « #IA|camera|1 » sur sa sortie
    // (simulateur ou cable USB) ; la console lit cette ligne, la masque et demande au panneau IA (ia-immediat.js)
    // de lancer ou d'arreter la reconnaissance.
    [['ia_camera', 'la caméra', 'camera', "Allume la caméra de l'ordinateur et lance la reconnaissance du panneau IA (objets, signes de la main ou positions des bras), ou l'arrête. Avec la vraie carte, la console doit être connectée."],
     ['ia_micro', 'le micro', 'micro', "Allume le micro de l'ordinateur et lance la reconnaissance des sons du panneau IA, ou l'arrête. Avec la vraie carte, la console doit être connectée."]].forEach(([type, nom, code, aide]) => {
        Blockly.Blocks[type] = { init: function() {
            this.appendDummyInput()
                .appendField(new Blockly.FieldDropdown([['allumer', '1'], ['éteindre', '0']]), 'ETAT')
                .appendField(nom);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(330);
            this.setTooltip(aide);
        }};
        P.forBlock[type] = block => 'print(' + P.quote_('#IA|' + code + '|' + block.getFieldValue('ETAT')) + ')\n';
    });

    // ---------- Blocs « lorsque … » ----------
    //
    // MicroPython n'a pas de système d'événements : ces blocs produisent une
    // fonction, que la boucle construite en section 4 vient appeler. Tout nom
    // `on_…` défini ici DOIT avoir son entrée correspondante dans GESTIONNAIRES,
    // sans quoi le bloc reste sans effet.

    /**
     * Declare une fonction de gestionnaire en tete de programme.
     *
     * Les blocs « lorsque ... » se posent n'importe ou, et Blockly genere les
     * blocs de premier niveau dans l'ordre de leur position. Une fonction posee
     * sous la boucle serait donc definie apres l'appel qui l'utilise, d'ou un
     * NameError a l'execution. En passant par definitions_, elle remonte avant
     * tout le code executable, quelle que soit la disposition des blocs.
     */
    function declarerGestionnaire(nom, corps) {
        const contenu = corps.replace(/\s+$/, '');
        P.definitions_['gestionnaire_' + nom] =
            'def ' + nom + '():' + '\n' + (contenu ? contenu : P.INDENT + 'pass');
        return '';
    }
    Blockly.Blocks['lorsque_bouton'] = { init: function() {
        this.appendDummyInput().appendField("lorsque le bouton")
            .appendField(new Blockly.FieldDropdown([["A", "a"], ["B", "b"], ["A+B", "ab"]]), "BOUTON")
            .appendField("est pressé");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    // Un declenchement par appui (comme MakeCode), pas a chaque tour tant que le bouton reste enfonce : sur la carte,
    // la scrutation par is_pressed() rappelait le gestionnaire en boucle (message radio envoye sans fin, bouton B
    // noye). A et B : was_pressed(), memorise par la carte. A+B : front montant de « les deux enfonces », qui
    // consomme aussi les appuis de A et de B pour ne pas declencher en plus « lorsque A » et « lorsque B ».
    P.forBlock['lorsque_bouton'] = function(block) {
        importerMicrobit();
        if (block.getFieldValue('BOUTON') === 'ab') {
            pilote('boutons', [
                '_boutons_ab_avant = [False]',
                '',
                'def _boutons_ab():',
                '    appuye = button_a.is_pressed() and button_b.is_pressed()',
                '    front = appuye and not _boutons_ab_avant[0]',
                '    _boutons_ab_avant[0] = appuye',
                '    if front:',
                '        button_a.was_pressed()',
                '        button_b.was_pressed()',
                '    return front',
            ]);
        }
        return declarerGestionnaire('on_button_pressed_' + block.getFieldValue('BOUTON'), P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['lorsque_geste'] = { init: function() {
        this.appendDummyInput().appendField("lorsque")
            .appendField(new Blockly.FieldDropdown([
                ["secouer", "shake"], ["logo vers le haut", "up"], ["logo vers le bas", "down"]
            ]), "GESTE");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_geste'] = function(block) {
        importerMicrobit();
        return declarerGestionnaire('on_gesture_' + block.getFieldValue('GESTE'), P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['lorsque_broche'] = { init: function() {
        this.appendDummyInput().appendField("lorsque la broche")
            .appendField(new Blockly.FieldDropdown([["P0", "pin0"], ["P1", "pin1"], ["P2", "pin2"]]), "BROCHE")
            .appendField("est")
            .appendField(new Blockly.FieldDropdown([["activée", "touched"], ["relâchée", "released"]]), "ETAT");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_broche'] = function(block) {
        importerMicrobit();
        activerToucheCapacitive(block.getFieldValue('BROCHE'));
        return declarerGestionnaire('on_pin_' + block.getFieldValue('BROCHE') + '_' + block.getFieldValue('ETAT'), P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['lorsque_son_detecte'] = { init: function() {
        this.appendDummyInput().appendField("lorsque le son")
            .appendField(new Blockly.FieldDropdown([["bruyant", "LOUD"], ["faible", "QUIET"]]), "SON")
            .appendField("est détecté");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_son_detecte'] = function(block) {
        importerMicrobit();
        return declarerGestionnaire('on_sound_' + block.getFieldValue('SON'), P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['lorsque_logo'] = { init: function() {
        this.appendDummyInput().appendField("sur le logo")
            .appendField(new Blockly.FieldDropdown([["appuyé", "touched"], ["relâché", "released"]]), "ACTION");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_logo'] = function(block) {
        importerMicrobit();
        return declarerGestionnaire('on_logo_' + block.getFieldValue('ACTION'), P.statementToCode(block, 'DO'));
    };

    // ---------- Entrées / Sorties ----------

    /** Condition « bouton pressé », commune à deux blocs. */
    function conditionBouton(bouton) {
        if (bouton === 'a') return 'button_a.is_pressed()';
        if (bouton === 'b') return 'button_b.is_pressed()';
        return '(button_a.is_pressed() and button_b.is_pressed())';
    }

    /**
     * P0/P1/P2 (PAS le logo, qui a son propre capteur capacitif dedie) : par
     * defaut, is_touched() utilise une detection RESISTIVE sur la vraie
     * carte - il faut toucher la broche ET une broche GND en meme temps,
     * sinon rien ne se declenche. Le simulateur, lui, considere un simple
     * clic sur la broche comme "touchee", sans notion de circuit GND - d'ou
     * un ecart signale par l'utilisateur ("simulation fonctionne mais pas
     * le reel"). set_touch_mode(CAPACITIVE), disponible sur la carte V2,
     * fait qu'un seul doigt suffit sur la vraie carte aussi, comme dans le
     * simulateur. Appelee une seule fois par broche (P.definitions_ dedup
     * par cle), avant toute lecture de cette broche.
     */
    function activerToucheCapacitive(broche) {
        importerMicrobit();
        P.definitions_['touche_capacitive_' + broche] =
            broche + '.set_touch_mode(' + broche + '.CAPACITIVE)';
    }

    Blockly.Blocks['si_bouton_appuye'] = { init: function() {
        this.appendDummyInput().appendField("si le bouton")
            .appendField(new Blockly.FieldDropdown([["A", "a"], ["B", "b"], ["A+B", "ab"]]), "BOUTON")
            .appendField("est appuyé alors");
        this.appendStatementInput("DO").setCheck(null);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(210);
    }};
    P.forBlock['si_bouton_appuye'] = function(block) {
        importerMicrobit();
        const branche = P.statementToCode(block, 'DO') || P.INDENT + 'pass\n';
        return 'if ' + conditionBouton(block.getFieldValue('BOUTON')) + ':\n' + branche;
    };

    Blockly.Blocks['si_logo_touche'] = { init: function() {
        this.appendDummyInput().appendField("si LOGO est touché alors");
        this.appendStatementInput("DO").setCheck(null);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(210);
    }};
    P.forBlock['si_logo_touche'] = function(block) {
        importerMicrobit();
        const branche = P.statementToCode(block, 'DO') || P.INDENT + 'pass\n';
        return 'if pin_logo.is_touched():\n' + branche;
    };

    Blockly.Blocks['si_secoue_alors'] = { init: function() {
        this.appendDummyInput().appendField("si secoué alors");
        this.appendStatementInput("DO").setCheck(null);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(210);
    }};
    P.forBlock['si_secoue_alors'] = function(block) {
        importerMicrobit();
        const branche = P.statementToCode(block, 'DO') || P.INDENT + 'pass\n';
        return 'if accelerometer.was_gesture("shake"):\n' + branche;
    };

    Blockly.Blocks['bouton_est_appuye'] = { init: function() {
        this.appendDummyInput().appendField("bouton")
            .appendField(new Blockly.FieldDropdown([["A", "a"], ["B", "b"], ["A+B", "ab"]]), "BOUTON")
            .appendField("est appuyé");
        this.setOutput(true, "Boolean");
        this.setColour(300);
    }};
    P.forBlock['bouton_est_appuye'] = function(block) {
        importerMicrobit();
        return [conditionBouton(block.getFieldValue('BOUTON')), P.ORDER_ATOMIC];
    };

    Blockly.Blocks['broche_est_pressee'] = { init: function() {
        this.appendDummyInput().appendField("broche")
            .appendField(new Blockly.FieldDropdown([["P0", "pin0"], ["P1", "pin1"], ["P2", "pin2"]]), "BROCHE")
            .appendField("est pressée");
        this.setOutput(true, "Boolean");
        this.setColour(300);
    }};
    P.forBlock['broche_est_pressee'] = function(block) {
        importerMicrobit();
        activerToucheCapacitive(block.getFieldValue('BROCHE'));
        return [block.getFieldValue('BROCHE') + '.is_touched()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['geste_est_actif'] = { init: function() {
        this.appendDummyInput().appendField("geste")
            .appendField(new Blockly.FieldDropdown([
                ["secouer", "shake"], ["logo vers le haut", "up"], ["logo vers le bas", "down"]
            ]), "GESTE")
            .appendField("est actif");
        this.setOutput(true, "Boolean");
        this.setColour(300);
    }};
    P.forBlock['geste_est_actif'] = function(block) {
        importerMicrobit();
        return ['accelerometer.is_gesture("' + block.getFieldValue('GESTE') + '")', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['logo_est_touche'] = { init: function() {
        this.appendDummyInput().appendField("le logo est appuyé");
        this.setOutput(true, "Boolean");
        this.setColour(300);
    }};
    P.forBlock['logo_est_touche'] = function(block) {
        importerMicrobit();
        return ['pin_logo.is_touched()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['nombre_clics_bouton'] = { init: function() {
        this.appendDummyInput().appendField("nombre de clics du bouton")
            .appendField(new Blockly.FieldDropdown([["A", "a"], ["B", "b"]]), "BOUTON");
        this.setOutput(true, "Number");
        this.setColour(210);
    }};
    P.forBlock['nombre_clics_bouton'] = function(block) {
        importerMicrobit();
        const bouton = block.getFieldValue('BOUTON');
        // button_x.get_presses() est une lecture CONSOMMATRICE sur la vraie
        // carte : elle renvoie le nombre de clics depuis le DERNIER appel puis
        // se remet a zero. Utilisee telle quelle, « si nombre de clics == 10 »
        // ne peut quasiment jamais se declencher — a chaque tour de boucle,
        // l'appel remet le compteur a zero avant d'avoir pu en accumuler 10.
        // Signale par l'utilisateur : marchait dans le simulateur (corrige a
        // part, voir plus bas) mais jamais sur la vraie carte, ou le
        // programme tourne en continu et appelle donc get_presses() bien
        // plus souvent qu'un simple clic. Un compteur global qui CUMULE
        // (+=) au lieu de remplacer redonne le total cumule attendu par
        // l'utilisateur, identique en simulation et sur la vraie carte
        // puisque c'est le MEME code Python qui tourne dans les deux cas.
        P.definitions_['clics_' + bouton] =
            '_clics_' + bouton + ' = 0\n' +
            'def _lire_clics_' + bouton + '():\n' +
            P.INDENT + 'global _clics_' + bouton + '\n' +
            P.INDENT + '_clics_' + bouton + ' += button_' + bouton + '.get_presses()\n' +
            P.INDENT + 'return _clics_' + bouton;
        return ['_lire_clics_' + bouton + '()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['reinitialiser_microbit'] = { init: function() {
        this.appendDummyInput().appendField("[Micro:bit] réinitialiser la carte");
        this.setPreviousStatement(true, null);
        this.setColour(210);
    }};
    P.forBlock['reinitialiser_microbit'] = function(block) {
        importerMicrobit();
        return 'reset()\n';
    };

    // ---------- Capteurs ----------

    Blockly.Blocks['capteur_acceleration'] = { init: function() {
        this.appendDummyInput().appendField("accélération (mg)")
            .appendField(new Blockly.FieldDropdown([["x", "x"], ["y", "y"], ["z", "z"], ["force", "strength"]]), "AXIS");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['capteur_acceleration'] = function(block) {
        importerMicrobit();
        const axe = block.getFieldValue('AXIS');
        const code = axe === 'strength' ? 'accelerometer.get_strength()' : 'accelerometer.get_' + axe + '()';
        return [code, P.ORDER_ATOMIC];
    };

    Blockly.Blocks['capteur_luminosite'] = { init: function() {
        this.appendDummyInput().appendField("niveau d'intensité lumineuse");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['capteur_luminosite'] = function(block) {
        importerMicrobit();
        return ['display.read_light_level()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['capteur_boussole_direction'] = { init: function() {
        this.appendDummyInput().appendField("direction de la boussole (°)");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['capteur_boussole_direction'] = function(block) {
        importerMicrobit();
        return ['compass.heading()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['capteur_boussole_force'] = { init: function() {
        this.appendDummyInput().appendField("force magnétique (µT)")
            .appendField(new Blockly.FieldDropdown([["x", "x"], ["y", "y"], ["z", "z"], ["force", "strength"]]), "AXIS");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['capteur_boussole_force'] = function(block) {
        importerMicrobit();
        const axe = block.getFieldValue('AXIS');
        const code = axe === 'strength' ? 'compass.get_field_strength()' : 'compass.get_' + axe + '()';
        return [code, P.ORDER_ATOMIC];
    };

    Blockly.Blocks['capteur_boussole_calibrer'] = { init: function() {
        this.appendDummyInput().appendField("calibrer la boussole");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(300);
    }};
    P.forBlock['capteur_boussole_calibrer'] = function(block) {
        importerMicrobit();
        return 'compass.calibrate()\n';
    };

    Blockly.Blocks['capteur_temperature'] = { init: function() {
        this.appendDummyInput().appendField("température (° C)");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['capteur_temperature'] = function(block) {
        importerMicrobit();
        return ['temperature()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['capteur_rotation'] = { init: function() {
        this.appendDummyInput().appendField("rotation (°)")
            .appendField(new Blockly.FieldDropdown([["pitch", "pitch"], ["roll", "roll"]]), "AXIS");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['capteur_rotation'] = function(block) {
        importerMicrobit();
        importerModule('math');
        if (block.getFieldValue('AXIS') === 'pitch') {
            P.definitions_['def_pitch'] =
                'def get_pitch():\n' +
                '    x, y, z = accelerometer.get_values()\n' +
                '    return int(math.atan2(y, math.sqrt(x*x + z*z)) * 180 / math.pi)';
            return ['get_pitch()', P.ORDER_ATOMIC];
        }
        P.definitions_['def_roll'] =
            'def get_roll():\n' +
            '    x, y, z = accelerometer.get_values()\n' +
            '    return int(math.atan2(-x, z) * 180 / math.pi)';
        return ['get_roll()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['temps_execution'] = { init: function() {
        this.appendDummyInput().appendField("temps écoulé depuis le démarrage")
            .appendField(new Blockly.FieldDropdown([["(ms)", "ms"], ["(micros)", "us"]]), "UNITE");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['temps_execution'] = function(block) {
        importerMicrobit();
        if (block.getFieldValue('UNITE') === 'ms') {
            return ['running_time()', P.ORDER_ATOMIC];
        }
        importerModule('time');
        return ['time.ticks_us()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['gamme_accelerometre'] = { init: function() {
        this.appendDummyInput().appendField("spécifier la gamme de l'accéléromètre")
            .appendField(new Blockly.FieldDropdown([["1g", "1"], ["2g", "2"], ["4g", "4"], ["8g", "8"]]), "GAMME");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(300);
    }};
    P.forBlock['gamme_accelerometre'] = function(block) {
        importerMicrobit();
        return 'accelerometer.set_range(' + block.getFieldValue('GAMME') + ')\n';
    };

    Blockly.Blocks['micro_intensite_son'] = { init: function() {
        this.appendDummyInput().appendField("niveau sonore");
        this.setOutput(true, "Number");
        this.setColour(300);
    }};
    P.forBlock['micro_intensite_son'] = function(block) {
        importerMicrobit();
        return ['microphone.sound_level()', P.ORDER_ATOMIC];
    };

    Blockly.Blocks['micro_definir_seuil'] = { init: function() {
        this.appendDummyInput().appendField("définit le seuil du son")
            .appendField(new Blockly.FieldDropdown([["bruyant", "LOUD"], ["faible", "QUIET"]]), "SON")
            .appendField("à");
        this.appendValueInput("SEUIL").setCheck("Number");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(300);
        this.setInputsInline(true);
    }};
    P.forBlock['micro_definir_seuil'] = function(block) {
        importerMicrobit();
        const seuil = P.valueToCode(block, 'SEUIL', P.ORDER_ATOMIC) || '128';
        return 'microphone.set_threshold(SoundEvent.' + block.getFieldValue('SON') + ', ' + seuil + ')\n';
    };

    // ---------- Actionneurs (audio) ----------

    Blockly.Blocks['audio_jouer'] = { init: function() {
        this.appendDummyInput().appendField("[Audio] jouer la musique")
            .appendField(new Blockly.FieldDropdown([
                ["Giggle", "GIGGLE"], ["Happy", "HAPPY"], ["Hello", "HELLO"],
                ["Sad", "SAD"], ["Twinkle", "TWINKLE"]
            ]), "SON");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(330);
    }};
    P.forBlock['audio_jouer'] = function(block) {
        importerMicrobit();          // `Sound` appartient au module microbit
        importerModule('audio');
        return 'audio.play(Sound.' + block.getFieldValue('SON') + ')\n';
    };

    Blockly.Blocks['audio_arreter'] = { init: function() {
        this.appendDummyInput().appendField("[Audio] arrêter la musique");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(330);
    }};
    P.forBlock['audio_arreter'] = function(block) {
        importerModule('audio');
        return 'audio.stop()\n';
    };

    Blockly.Blocks['music_jouer_melodie'] = { init: function() {
        this.appendDummyInput().appendField("[Music] jouer la mélodie")
            .appendField(new Blockly.FieldDropdown([
                ["Dadadadum", "DADADADUM"], ["Punchline", "PUNCHLINE"], ["Entertainer", "ENTERTAINER"]
            ]), "MELODY");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(330);
    }};
    P.forBlock['music_jouer_melodie'] = function(block) {
        importerModule('music');
        return 'music.play(music.' + block.getFieldValue('MELODY') + ')\n';
    };

    Blockly.Blocks['speech_dire'] = { init: function() {
        this.appendValueInput("TEXT").setCheck("String").appendField("[Speech] dire");
        this.appendDummyInput()
            .appendField("vitesse").appendField(new Blockly.FieldNumber(100, 0, 255), "SPEED");
        this.appendDummyInput()
            .appendField("hauteur").appendField(new Blockly.FieldNumber(100, 0, 255), "PITCH");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(330);
    }};
    P.forBlock['speech_dire'] = function(block) {
        importerModule('speech');
        const texte = P.valueToCode(block, 'TEXT', P.ORDER_ATOMIC) || '""';
        return 'speech.say(' + texte + ', speed=' + block.getFieldValue('SPEED') +
               ', pitch=' + block.getFieldValue('PITCH') + ')\n';
    };

    // ---------- Communication ----------

    Blockly.Blocks['radio_activer'] = { init: function() {
        this.appendDummyInput().appendField("allumer la radio");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(120);
    }};
    P.forBlock['radio_activer'] = function(block) {
        importerModule('radio');
        return 'radio.on()\n';
    };

    // Pas de setCheck sur l'entrée : on veut pouvoir envoyer un nombre (une
    // température, un compteur). La conversion est faite par le générateur, car
    // radio.send() n'accepte que des chaînes.
    Blockly.Blocks['radio_envoyer_texte'] = { init: function() {
        this.appendValueInput("MESSAGE").appendField("envoyer msg radio");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(120);
    }};
    P.forBlock['radio_envoyer_texte'] = function(block) {
        importerModule('radio');
        return 'radio.send(' + versTexte(block, 'MESSAGE') + ')\n';
    };

    // Bloc de demarrage : son contenu s'execute une fois, avant tout le reste.
    // Ni encoche du dessus ni du dessous — il vit seul, comme dans MakeCode.
    Blockly.Blocks['au_demarrage'] = { init: function() {
        this.appendDummyInput().appendField("au démarrage");
        this.appendStatementInput("DO").setCheck(null);
        // Encoche du bas seulement (pas du haut) : "Au démarrage" reste
        // toujours le bloc le plus haut — rien ne s'accroche AU-DESSUS —
        // mais peut désormais s'emboîter avec "Répéter indéfiniment" en
        // dessous, comme dans MakeCode, plutôt que de rester deux blocs
        // simplement juxtaposés sans lien physique. Purement visuel : le
        // code généré ne change pas (l'ordre suivait déjà la position
        // verticale, voir readme.txt), c'est juste que la position devient
        // garantie par l'accrochage plutôt que laissée au hasard.
        this.setNextStatement(true, null);
        this.setColour(120);
        this.setTooltip("Exécuté une seule fois au démarrage de la carte, avant les boucles.");
    }};
    P.forBlock['au_demarrage'] = function(block) {
        const branche = P.statementToCode(block, 'DO');
        if (!branche.trim()) return '';
        // statementToCode indente d'un cran ; ce code est de premier niveau,
        // on le remet donc a plat.
        return branche.replace(new RegExp('^' + P.INDENT, 'gm'), '');
    };

    // ---------- Radio ----------
    //
    // MicroPython n'envoie que du texte : radio.send(chaine). MakeCode, lui,
    // encode des paquets binaires types. Les deux ne s'entendent donc PAS sur
    // les ondes. On adopte une convention texte simple, lisible et symetrique :
    //   un nombre      -> "42"
    //   un couple      -> "temperature=21"
    //   une chaine     -> "bonjour"
    // La reception decide du type d'apres la forme du message recu.

    const COULEUR_RADIO = 120;

    function piloteRadio() {
        importerMicrobit();
        importerModule('radio');
        pilote('radio', [
            '_radio_dernier = ["", "", "", 0]   # texte, nom, valeur, force du signal',
            '',
            'def _radio_nombre(texte):',
            '    try:',
            '        return int(texte)',
            '    except:',
            '        pass',
            '    try:',
            '        return float(texte)',
            '    except:',
            '        return None',
            '',
            'def _radio_traiter():',
            '    paquet = radio.receive_full()',
            '    if paquet is None:',
            '        return',
            // receive_full() rend les octets bruts : radio.send() les fait preceder d'un en-tete de 3 octets
            // (sur la carte, le message s'affichait « ?salut »). receive() fait la meme chose : str(...)[3:].
            '    message = str(paquet[0][3:], "utf-8")',
            '    _radio_dernier[0] = message',
            '    _radio_dernier[3] = paquet[1]',
            '    g = globals()',
            '    if "=" in message:',
            '        nom, _, valeur = message.partition("=")',
            '        _radio_dernier[1] = nom',
            '        _radio_dernier[2] = valeur',
            '        if "on_radio_valeur" in g:',
            '            g["on_radio_valeur"]()',
            '            return',
            '    nombre = _radio_nombre(message)',
            '    if nombre is not None and "on_radio_nombre" in g:',
            '        g["on_radio_nombre"]()',
            '        return',
            '    if "on_radio_texte" in g:',
            '        g["on_radio_texte"]()',
        ]);
    }

    Blockly.Blocks['radio_groupe'] = { init: function() {
        this.appendValueInput("GROUPE").setCheck("Number").appendField("radio : définir le groupe");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_RADIO);
        this.setTooltip("De 0 à 255. Seules les cartes du même groupe s'entendent.");
    }};
    P.forBlock['radio_groupe'] = function(block) {
        piloteRadio();
        return 'radio.config(group=' + (P.valueToCode(block, 'GROUPE', P.ORDER_NONE) || '1') + ')\n';
    };

    Blockly.Blocks['radio_envoyer_nombre'] = { init: function() {
        this.appendValueInput("NOMBRE").setCheck("Number").appendField("envoyer le nombre");
        this.appendDummyInput().appendField("par radio");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_RADIO);
    }};
    P.forBlock['radio_envoyer_nombre'] = function(block) {
        piloteRadio();
        return 'radio.send(str(' + (P.valueToCode(block, 'NOMBRE', P.ORDER_NONE) || '0') + '))\n';
    };

    Blockly.Blocks['radio_envoyer_valeur'] = { init: function() {
        this.appendValueInput("NOM").appendField("envoyer la valeur");
        this.appendValueInput("VALEUR").appendField("=");
        this.appendDummyInput().appendField("par radio");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_RADIO);
        this.setTooltip("Envoie « nom=valeur », que la réception sait relire.");
    }};
    P.forBlock['radio_envoyer_valeur'] = function(block) {
        piloteRadio();
        return 'radio.send(' + versTexte(block, 'NOM') + ' + "=" + ' +
               versTexte(block, 'VALEUR') + ')\n';
    };

    // --- Reception ---

    const TYPES_RADIO = [
        ["un nombre", "nombre"], ["une valeur nommée", "valeur"], ["du texte", "texte"]
    ];

    Blockly.Blocks['radio_quand_recu'] = { init: function() {
        this.appendDummyInput().appendField("quand la radio reçoit")
            .appendField(new Blockly.FieldDropdown(TYPES_RADIO), "TYPE");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(COULEUR_RADIO);
        this.setTooltip("Le type est déduit du message reçu : « 42 » est un nombre, " +
                        "« nom=valeur » une valeur nommée, le reste du texte.");
    }};
    P.forBlock['radio_quand_recu'] = function(block) {
        piloteRadio();
        return declarerGestionnaire('on_radio_' + block.getFieldValue('TYPE'),
                                    P.statementToCode(block, 'DO'));
    };

    // Valeurs distinctes obligatoires : deux options de meme valeur rendent le
    // menu ambigu, Blockly resolvant toujours vers la premiere.
    const LECTURES_RADIO = [
        ["le nombre reçu", "nombre"], ["le nom reçu", "nom"],
        ["la valeur reçue", "valeur"], ["le texte reçu", "texte"],
        ["la force du signal", "force"]
    ];
    const RANGS_RADIO = { texte: 0, nom: 1, valeur: 2, force: 3 };

    Blockly.Blocks['radio_lecture'] = { init: function() {
        this.appendDummyInput().appendField("radio :")
            .appendField(new Blockly.FieldDropdown(LECTURES_RADIO), "QUOI");
        this.setOutput(true, null);
        this.setColour(COULEUR_RADIO);
        this.setTooltip("À utiliser dans un bloc « quand la radio reçoit ».");
    }};
    P.forBlock['radio_lecture'] = function(block) {
        piloteRadio();
        const quoi = block.getFieldValue('QUOI');
        // Le message circule en texte : le nombre est reconverti a la lecture.
        if (quoi === 'nombre') return ['_radio_nombre(_radio_dernier[0])', P.ORDER_FUNCTION_CALL];
        return ['_radio_dernier[' + RANGS_RADIO[quoi] + ']', P.ORDER_MEMBER];
    };

    // --- Reglages avances ---

    Blockly.Blocks['radio_puissance'] = { init: function() {
        this.appendValueInput("NIVEAU").setCheck("Number")
            .appendField("radio : puissance d'émission");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_RADIO);
        this.setTooltip("De 0 (portée minimale) à 7 (maximale).");
    }};
    P.forBlock['radio_puissance'] = function(block) {
        piloteRadio();
        return 'radio.config(power=' + (P.valueToCode(block, 'NIVEAU', P.ORDER_NONE) || '7') + ')\n';
    };

    Blockly.Blocks['radio_canal'] = { init: function() {
        this.appendValueInput("CANAL").setCheck("Number")
            .appendField("radio : bande de fréquence");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_RADIO);
        this.setTooltip("De 0 à 83. Deux bandes différentes ne se gênent pas.");
    }};
    P.forBlock['radio_canal'] = function(block) {
        piloteRadio();
        return 'radio.config(channel=' + (P.valueToCode(block, 'CANAL', P.ORDER_NONE) || '7') + ')\n';
    };

    Blockly.Blocks['boucle_infinie'] = { init: function() {
        this.appendDummyInput().appendField("répéter indéfiniment");
        this.appendStatementInput("DO").setCheck(null);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(120);
    }};
    P.forBlock['boucle_infinie'] = function(block) {
        const branche = P.statementToCode(block, 'DO') || P.INDENT + 'pass\n';
        return 'while True:\n' + branche;
    };

    // ---------- Maths ----------

    Blockly.Blocks['math_min_max'] = { init: function() {
        this.appendValueInput("A").setCheck("Number")
            .appendField(new Blockly.FieldDropdown([["min", "min"], ["max", "max"]]), "OP").appendField("de");
        this.appendValueInput("B").setCheck("Number").appendField("et");
        this.setOutput(true, "Number");
        this.setColour(280);
    }};
    P.forBlock['math_min_max'] = function(block) {
        const a = P.valueToCode(block, 'A', P.ORDER_NONE) || '0';
        const b = P.valueToCode(block, 'B', P.ORDER_NONE) || '0';
        return [block.getFieldValue('OP') + '(' + a + ', ' + b + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['math_absolue'] = { init: function() {
        this.appendValueInput("NUM").setCheck("Number").appendField("valeur absolue de");
        this.setOutput(true, "Number");
        this.setColour(280);
    }};
    P.forBlock['math_absolue'] = function(block) {
        const num = P.valueToCode(block, 'NUM', P.ORDER_NONE) || '0';
        return ['abs(' + num + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['math_racine'] = { init: function() {
        this.appendValueInput("NUM").setCheck("Number")
            .appendField(new Blockly.FieldDropdown([["racine carrée", "sqrt"], ["ln", "ln"], ["log10", "log10"], ["e^", "exp"], ["10^", "pow10"]]), "OP");
        this.setTooltip("Racine carrée, logarithme népérien (ln), logarithme décimal (log10), exponentielle (e^) ou puissance de 10 (10^) d'un nombre.");
        this.setOutput(true, "Number");
        this.setColour(280);
    }};
    P.forBlock['math_racine'] = function(block) {
        importerModule('math');
        const num = P.valueToCode(block, 'NUM', P.ORDER_NONE) || '0';
        switch (block.getFieldValue('OP')) {
            case 'ln': return ['math.log(' + num + ')', P.ORDER_FUNCTION_CALL];
            // Le MicroPython de la micro:bit n'a pas math.log10 : la fonction log10() du programme l'utilise s'il
            // existe (simulateur, resultat exact), sinon calcule ln(x) / ln(10).
            case 'log10':
                P.definitions_['def_log10'] =
                    'def log10(x):\n' +
                    '    if hasattr(math, "log10"):\n' +
                    '        return math.log10(x)\n' +
                    '    return math.log(x) / math.log(10)';
                return ['log10(' + num + ')', P.ORDER_FUNCTION_CALL];
            case 'exp': return ['math.exp(' + num + ')', P.ORDER_FUNCTION_CALL];
            case 'pow10': return ['math.pow(10, ' + num + ')', P.ORDER_FUNCTION_CALL];
            default: return ['math.sqrt(' + num + ')', P.ORDER_FUNCTION_CALL];
        }
    };

    Blockly.Blocks['math_arrondi_custom'] = { init: function() {
        this.appendValueInput("NUM").setCheck("Number")
            .appendField(new Blockly.FieldDropdown([
                ["arrondir", "round"], ["arrondi supérieur", "ceil"], ["arrondi inférieur", "floor"]
            ]), "OP");
        this.setOutput(true, "Number");
        this.setColour(280);
    }};
    P.forBlock['math_arrondi_custom'] = function(block) {
        const op = block.getFieldValue('OP');
        const num = P.valueToCode(block, 'NUM', P.ORDER_NONE) || '0';
        if (op === 'round') return ['round(' + num + ')', P.ORDER_FUNCTION_CALL];
        importerModule('math');
        return ['math.' + op + '(' + num + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['math_random_bool'] = { init: function() {
        this.appendDummyInput().appendField("choisir au hasard vrai ou faux");
        this.setOutput(true, "Boolean");
        this.setColour(280);
    }};
    P.forBlock['math_random_bool'] = function(block) {
        importerModule('random');
        return ['random.choice([True, False])', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['math_convert'] = { init: function() {
        // Libelles en francais (ils etaient restes en anglais) ; la traduction anglaise est dans langue-en.js
        this.appendValueInput("NUM").setCheck("Number").appendField("convertir");
        this.appendDummyInput()
            .appendField(new Blockly.FieldDropdown([
                ["des degrés en radians", "radians"], ["des radians en degrés", "degrees"]
            ]), "OP");
        this.setOutput(true, "Number");
        this.setColour(280);
        this.setInputsInline(false);
    }};
    P.forBlock['math_convert'] = function(block) {
        importerModule('math');
        const num = P.valueToCode(block, 'NUM', P.ORDER_NONE) || '0';
        return ['math.' + block.getFieldValue('OP') + '(' + num + ')', P.ORDER_FUNCTION_CALL];
    };

    // « nombre de caracteres de … » (dec. 2026). « … est vide » est le bloc text_isEmpty de Blockly.
    Blockly.Blocks['texte_nb_caracteres'] = { init: function() {
        this.appendValueInput("TEXTE").appendField("nombre de caractères de");
        this.setInputsInline(true);
        this.setOutput(true, "Number");
        this.setColour(160);
        this.setTooltip("Compte le nombre de caractères d'un texte, espaces et ponctuation compris. Par exemple, « Bonjour ! » en compte 9.");
    }};
    P.forBlock['texte_nb_caracteres'] = function(block) {
        const texte = P.valueToCode(block, 'TEXTE', P.ORDER_NONE) || "''";
        return ['len(str(' + texte + '))', P.ORDER_FUNCTION_CALL];
    };

    // « convertir le texte … en nombre » (comme EasyBloc R4 WiFi, dec. 2026)
    Blockly.Blocks['texte_en_nombre'] = { init: function() {
        this.appendValueInput("TEXTE").appendField("convertir le texte");
        this.appendDummyInput().appendField("en nombre");
        this.setInputsInline(true);
        this.setOutput(true, "Number");
        this.setColour(280);
        this.setTooltip("Convertit un texte (par exemple « 3.14 » ou un message reçu) en nombre décimal, pour pouvoir le comparer ou faire des calculs avec.");
    }};
    P.forBlock['texte_en_nombre'] = function(block) {
        const texte = P.valueToCode(block, 'TEXTE', P.ORDER_NONE) || '"0"';
        return ['float(' + texte + ')', P.ORDER_FUNCTION_CALL];
    };

    // Conversion entre les bases 10, 16 et 2 (dec. 2026). Le resultat est un texte, sans prefixe 0x / 0b.
    const BASES = [["10 (décimal)", "10"], ["16 (hexadécimal)", "16"], ["2 (binaire)", "2"]];
    Blockly.Blocks['conversion_base'] = { init: function() {
        this.appendValueInput("VALEUR").appendField("convertir");
        this.appendDummyInput().appendField("de la base")
            .appendField(new Blockly.FieldDropdown(BASES), "DE");
        this.appendDummyInput().appendField("vers la base")
            .appendField(new Blockly.FieldDropdown([["2 (binaire)", "2"], ["16 (hexadécimal)", "16"], ["10 (décimal)", "10"]]), "VERS");
        this.setInputsInline(false);
        this.setOutput(true, "String");
        this.setColour(280);
        this.setTooltip("Convertit un nombre d'une base à une autre : 10 (décimal), 16 (hexadécimal) ou 2 (binaire). Le résultat est un texte (par exemple « FF » ou « 11111111 »).");
    }};
    P.forBlock['conversion_base'] = function(block) {
        P.definitions_['def_convertir_base'] =
            'def convertir_base(valeur, de, vers):\n' +
            '    if isinstance(valeur, (int, float)):\n' +
            '        n = int(valeur)\n' +
            '    else:\n' +
            '        n = int(str(valeur).strip(), de)\n' +
            '    if vers == 10:\n' +
            '        return str(n)\n' +
            '    signe = "-" if n < 0 else ""\n' +
            '    n = abs(n)\n' +
            '    texte = ""\n' +
            '    while n > 0:\n' +
            '        texte = "0123456789ABCDEF"[n % vers] + texte\n' +
            '        n = n // vers\n' +
            '    return signe + (texte or "0")';
        const valeur = P.valueToCode(block, 'VALEUR', P.ORDER_NONE) || '0';
        return ['convertir_base(' + valeur + ', ' + block.getFieldValue('DE') + ', ' + block.getFieldValue('VERS') + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['math_map'] = { init: function() {
        this.appendValueInput("VAL").setCheck("Number").appendField("transformer la valeur");
        this.appendValueInput("FROMLOW").setCheck("Number").appendField("de");
        this.appendValueInput("FROMHIGH").setCheck("Number").appendField("à");
        this.appendValueInput("TOLOW").setCheck("Number").appendField("vers");
        this.appendValueInput("TOHIGH").setCheck("Number").appendField("à");
        this.setOutput(true, "Number");
        this.setColour(280);
        this.setInputsInline(false);
    }};
    P.forBlock['math_map'] = function(block) {
        P.definitions_['def_map'] =
            'def map_val(value, from_low, from_high, to_low, to_high):\n' +
            '    return (value - from_low) * (to_high - to_low) / (from_high - from_low) + to_low';
        const val = P.valueToCode(block, 'VAL', P.ORDER_NONE) || '0';
        const fromL = P.valueToCode(block, 'FROMLOW', P.ORDER_NONE) || '0';
        const fromH = P.valueToCode(block, 'FROMHIGH', P.ORDER_NONE) || '1023';
        const toL = P.valueToCode(block, 'TOLOW', P.ORDER_NONE) || '0';
        const toH = P.valueToCode(block, 'TOHIGH', P.ORDER_NONE) || '4';
        return ['map_val(' + val + ', ' + fromL + ', ' + fromH + ', ' + toL + ', ' + toH + ')',
                P.ORDER_FUNCTION_CALL];
    };

    // ---------- Servomoteurs ----------
    //
    // Conventions reprises de MakeCode (pxt-common-packages, libs/servo) :
    // angle 0-180 correspondant a une impulsion de 500 a 2500 us dans une
    // periode de 20 ms, soit 50 Hz. L'intervalle borne l'angle, le mini restant
    // entre 0 et 90 et le maxi entre 90 et 180.

    const COULEUR_SERVO = 140;
    const BROCHES_SERVO = [["P0", "pin0"], ["P1", "pin1"], ["P2", "pin2"]];
    const menuBrocheServo = () => new Blockly.FieldDropdown(BROCHES_SERVO);
    /** Nom lisible de la broche, qui sert de clé d'état côté MicroPython. */
    const nomBroche = block => block.getFieldValue('BROCHE').replace('pin', 'P');

    function piloteServo() {
        importerMicrobit();
        P.definitions_['servo_pilote'] =
            '# >>> pilote servo\n' + [
            '# Un servomoteur attend une impulsion de 500 a 2500 us toutes les 20 ms.',
            '# write_analog prend un rapport cyclique sur 1023 : d ou la conversion.',
            '_SERVO_ETAT = {}',
            '',
            'def _servo_etat(nom):',
            '    if nom not in _SERVO_ETAT:',
            '        _SERVO_ETAT[nom] = [0, 180, False]   # angle mini, maxi, arret au neutre',
            '    return _SERVO_ETAT[nom]',
            '',
            'def _servo_impulsion(broche, microsecondes, nom=""):',
            '    microsecondes = max(500, min(2500, int(microsecondes)))',
            '    broche.set_analog_period(20)',
            '    broche.write_analog(int(microsecondes * 1023 / 20000))',
            '',
            'def _servo_angle(broche, nom, angle):',
            '    etat = _servo_etat(nom)',
            '    angle = max(etat[0], min(etat[1], int(angle)))',
            '    _servo_impulsion(broche, 500 + angle * 2000 / 180, nom)',
            '',
            'def _servo_arreter(broche, nom):',
            '    # On cesse d envoyer des impulsions : le servo reste ou il est.',
            '    broche.write_analog(0)',
            '',
            'def _servo_continu(broche, nom, vitesse):',
            '    etat = _servo_etat(nom)',
            '    vitesse = max(-100, min(100, int(vitesse)))',
            '    angle = etat[0] + (vitesse + 100) * (etat[1] - etat[0]) / 200',
            '    angle = max(etat[0], min(etat[1], int(angle)))',
            '    # Neutre calcule comme dans MakeCode : (maxi - mini) // 2.',
            '    if etat[2] and angle == (etat[1] - etat[0]) // 2:',
            '        _servo_arreter(broche, nom)',
            '    else:',
            '        _servo_angle(broche, nom, angle)',
            '',
            'def _servo_intervalle(nom, mini, maxi):',
            '    etat = _servo_etat(nom)',
            '    etat[0] = max(0, min(90, int(mini)))',
            '    etat[1] = max(90, min(180, int(maxi)))',
            '',
            'def _servo_arret_neutre(nom, actif):',
            '    _servo_etat(nom)[2] = bool(actif)',
        ].join('\n') + '\n# <<< pilote servo';
    }

    Blockly.Blocks['servo_angle'] = { init: function() {
        this.appendDummyInput().appendField("régler l'angle du servomoteur")
            .appendField(menuBrocheServo(), "BROCHE").appendField("à");
        this.appendValueInput("ANGLE").setCheck("Number");
        this.appendDummyInput().appendField("°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_SERVO);
        this.setTooltip("De 0 à 180°, borné par l'intervalle défini pour cette broche.");
    }};
    P.forBlock['servo_angle'] = function(block) {
        piloteServo();
        const angle = P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '90';
        return '_servo_angle(' + block.getFieldValue('BROCHE') +
               ', "' + nomBroche(block) + '", ' + angle + ')\n';
    };

    Blockly.Blocks['servo_continu'] = { init: function() {
        this.appendDummyInput().appendField("servomoteur")
            .appendField(menuBrocheServo(), "BROCHE")
            .appendField("à rotation continue fonctionne à");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("%");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_SERVO);
        this.setTooltip("De -100 à 100 %. 0 correspond à l'arrêt du mouvement.");
    }};
    P.forBlock['servo_continu'] = function(block) {
        piloteServo();
        const vitesse = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        return '_servo_continu(' + block.getFieldValue('BROCHE') +
               ', "' + nomBroche(block) + '", ' + vitesse + ')\n';
    };

    Blockly.Blocks['servo_arreter'] = { init: function() {
        this.appendDummyInput().appendField("arrêter le servomoteur")
            .appendField(menuBrocheServo(), "BROCHE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_SERVO);
        this.setTooltip("Cesse d'envoyer des impulsions : le servomoteur reste où il est.");
    }};
    P.forBlock['servo_arreter'] = function(block) {
        piloteServo();
        return '_servo_arreter(' + block.getFieldValue('BROCHE') +
               ', "' + nomBroche(block) + '")\n';
    };

    Blockly.Blocks['servo_arret_neutre'] = { init: function() {
        this.appendDummyInput().appendField("mettre l'arrêt au neutre du servomoteur")
            .appendField(menuBrocheServo(), "BROCHE").appendField("à")
            .appendField(new Blockly.FieldDropdown([["ON", "True"], ["OFF", "False"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_SERVO);
        this.setTooltip("Si actif, une vitesse nulle arrête le servomoteur au lieu de le maintenir.");
    }};
    P.forBlock['servo_arret_neutre'] = function(block) {
        piloteServo();
        return '_servo_arret_neutre("' + nomBroche(block) + '", ' +
               block.getFieldValue('ETAT') + ')\n';
    };

    Blockly.Blocks['servo_intervalle'] = { init: function() {
        this.appendDummyInput().appendField("définir l'intervalle du servomoteur")
            .appendField(menuBrocheServo(), "BROCHE").appendField("de");
        this.appendValueInput("MINI").setCheck("Number");
        this.appendValueInput("MAXI").setCheck("Number").appendField("à");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_SERVO);
        this.setTooltip("Le mini est ramené entre 0 et 90, le maxi entre 90 et 180.");
    }};
    P.forBlock['servo_intervalle'] = function(block) {
        piloteServo();
        const mini = P.valueToCode(block, 'MINI', P.ORDER_NONE) || '0';
        const maxi = P.valueToCode(block, 'MAXI', P.ORDER_NONE) || '180';
        return '_servo_intervalle("' + nomBroche(block) + '", ' + mini + ', ' + maxi + ')\n';
    };

    Blockly.Blocks['servo_impulsion'] = { init: function() {
        this.appendDummyInput().appendField("régler la largeur d'impulsion du servomoteur")
            .appendField(menuBrocheServo(), "BROCHE").appendField("à");
        this.appendValueInput("MICROS").setCheck("Number");
        this.appendDummyInput().appendField("µs");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_SERVO);
        this.setTooltip("Bornée entre 500 et 2500 µs. 1500 µs correspond à la position centrale.");
    }};
    P.forBlock['servo_impulsion'] = function(block) {
        piloteServo();
        const micros = P.valueToCode(block, 'MICROS', P.ORDER_NONE) || '1500';
        return '_servo_impulsion(' + block.getFieldValue('BROCHE') + ', ' + micros +
               ', "' + nomBroche(block) + '")\n';
    };

    // ---------- Carte moteurs DFRobot DFR0548 (micro:bit Driver Expansion Board) ----------
    //
    // Une PCA9685 a l'adresse I2C 0x40, a 50 Hz, pilote 8 servos (S1 a S8) et 4 moteurs a courant continu
    // (M1 a M4), ou 2 moteurs pas a pas (M1-M2, M3-M4). Canaux, impulsions, sequences des pas a pas et durees
    // repris tels quels de la bibliotheque MakeCode officielle (DFRobot/pxt-motor, main.ts) :
    //  - servo Sn sur le canal 16 - n, impulsion de 600 a 2400 us pour 0 a 180 degres ;
    //  - moteur Mn sur les canaux (4 - n) x 2 (sens antihoraire) et (4 - n) x 2 + 1 (sens horaire), vitesse 0 a 255 x 16 ;
    //  - pas a pas : la PCA9685 produit la sequence elle-meme (4 canaux decales en phase) ; l'angle n'est
    //    obtenu que par la duree avant l'arret (42BYGH : 50000 x degres / 36000 ms ; 28BYJ-48 : 1000 x degres / 360 ms).
    // Pas verifie sur une vraie carte.

    const MENU_SERVOS_DFR = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ['S' + n, String(n)]);
    const MENU_MOTEURS_DFR = [1, 2, 3, 4].map(n => ['M' + n, String(n)]);
    const MENU_SENS_DFR = [["↻ horaire", "1"], ["↺ antihoraire", "-1"]];

    function piloteDfr0548() {
        importerMicrobit();
        piloteRegistre();
        pilote('dfr0548', [
            'class _CarteDFR0548:',
            '    # Sequences des pas a pas (valeurs ON/OFF de la PCA9685), bibliotheque DFRobot pxt-motor',
            '    STP = ((2047, 4095), (1, 2047), (1023, 3071), (3071, 1023))     # 28BYJ-48',
            '    BYG = ((3071, 1023), (1023, 3071), (4095, 2047), (2047, 4095))  # 42BYGH',
            '',
            '    def __init__(self, adresse=0x40):',
            '        self.adr = adresse',
            '        i2c.init()',
            '        self._ecrire(0x00, 0x00)',
            '        ancien = self._lire(0x00)',
            '        self._ecrire(0x00, (ancien & 0x7F) | 0x10)   # veille, pour changer la frequence',
            '        self._ecrire(0xFE, 121)                      # 50 Hz : 25 MHz / (4096 x 50) - 1',
            '        self._ecrire(0x00, ancien)',
            '        sleep(5)',
            '        self._ecrire(0x00, ancien | 0xA1)            # redemarrage, auto-increment',
            '',
            '    def _ecrire(self, registre, valeur):',
            '        i2c.write(self.adr, bytes([registre, valeur]))',
            '',
            '    def _lire(self, registre):',
            '        i2c.write(self.adr, bytes([registre]))',
            '        return i2c.read(self.adr, 1)[0]',
            '',
            '    def _pwm(self, canal, debut, fin):',
            '        i2c.write(self.adr, bytes([0x06 + 4 * canal, debut & 0xFF, (debut >> 8) & 0xFF, fin & 0xFF, (fin >> 8) & 0xFF]))',
            '',
            '    def servo(self, numero, angle):',
            '        numero = max(1, min(8, int(numero)))',
            '        angle = max(0, min(180, angle))',
            '        self._pwm(16 - numero, 0, int((angle * 1800 / 180 + 600) * 4096 / 20000))',
            '',
            '    def moteur(self, numero, sens, vitesse):',
            '        numero = max(1, min(4, int(numero)))',
            '        v = max(-4095, min(4095, int(max(0, min(255, vitesse)) * 16 * sens)))',
            '        voie = (4 - numero) * 2',
            '        if v >= 0:',
            '            self._pwm(voie + 1, 0, v)',
            '            self._pwm(voie, 0, 0)',
            '        else:',
            '            self._pwm(voie + 1, 0, 0)',
            '            self._pwm(voie, 0, -v)',
            '',
            '    def arreter(self, numero):',
            '        voie = (4 - int(numero)) * 2',
            '        self._pwm(voie, 0, 0)',
            '        self._pwm(voie + 1, 0, 0)',
            '',
            '    def arreter_tout(self):',
            '        for numero in range(1, 5):',
            '            self.arreter(numero)',
            '',
            '    def pas_a_pas(self, modele, paire, sens, degres):',
            '        # paire 1 = M1-M2 (canaux 4 a 7), paire 2 = M3-M4 (canaux 0 a 3)',
            '        degres = abs(degres)',
            '        if degres == 0:',
            '            return',
            '        b = 4 if paire == 1 else 0',
            '        if modele == 28:',
            '            ordre = (b, b + 2, b + 1, b + 3) if sens > 0 else (b + 3, b + 1, b + 2, b)',
            '            for canal, (debut, fin) in zip(ordre, self.STP):',
            '                self._pwm(canal, debut, fin)',
            '            sleep(int(1000 * degres / 360))',
            '        else:',
            '            if sens > 0:',
            '                ordre = ((b + 3, 0), (b + 2, 1), (b + 1, 2), (b, 3))',
            '            else:',
            '                ordre = ((b + 3, 2), (b + 2, 3), (b + 1, 0), (b, 1))',
            '            for canal, i in ordre:',
            '                self._pwm(canal, self.BYG[i][0], self.BYG[i][1])',
            '            sleep(int(50000 * degres / 36000))',
            '        if paire == 1:',
            '            self.arreter(1)',
            '            self.arreter(2)',
            '        else:',
            '            self.arreter(3)',
            '            self.arreter(4)',
            '',
            'def _dfr0548():',
            '    return _grove_obj("dfr0548", _CarteDFR0548)',
        ]);
    }

    // Carte moteurs ELECFREAKS Motor:bit V1.6 : puce TB6612, deux moteurs a courant continu. Brochage de la
    // documentation ELECFREAKS et du paquet MakeCode pxt-motorbit : M1 vitesse P1 (MLI) et sens P8, M2 vitesse
    // P2 et sens P12 (niveau haut = sens horaire). Pas verifie sur une vraie carte.
    const MENU_MOTEURS_MOTORBIT = [['M1', '1'], ['M2', '2']];
    function piloteMotorbit() {
        importerMicrobit();
        piloteRegistre();
        pilote('motorbit', [
            'class _CarteMotorbit:',
            '    def _broches(self, numero):',
            '        return (pin1, pin8) if int(numero) == 1 else (pin2, pin12)',
            '',
            '    def moteur(self, numero, sens, vitesse):',
            '        vit, sens_broche = self._broches(numero)',
            '        sens_broche.write_digital(1 if sens > 0 else 0)',
            '        vit.write_analog(max(0, min(255, int(vitesse))) * 1023 // 255)',
            '',
            '    def arreter(self, numero):',
            '        self._broches(numero)[0].write_analog(0)',
            '',
            '    def arreter_tout(self):',
            '        self.arreter(1)',
            '        self.arreter(2)',
            '',
            'def _motorbit():',
            '    return _grove_obj("motorbit", _CarteMotorbit)',
        ]);
    }

    Blockly.Blocks['motorbit_moteur'] = { init: function() {
        this.appendDummyInput().appendField("Motor:bit : moteur").appendField(new Blockly.FieldDropdown(MENU_MOTEURS_MOTORBIT), "MOTEUR")
            .appendField("sens").appendField(new Blockly.FieldDropdown(MENU_SENS_DFR), "SENS").appendField("vitesse");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("(0 à 255)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Fait tourner le moteur à courant continu branché sur M1 ou M2 de la carte Motor:bit, dans le sens choisi, " +
                        "à la vitesse voulue (0 à 255). Le moteur tourne jusqu'à un autre ordre.");
    }};
    P.forBlock['motorbit_moteur'] = function(block) {
        piloteMotorbit();
        return '_motorbit().moteur(' + block.getFieldValue('MOTEUR') + ', ' + block.getFieldValue('SENS') + ', ' +
               (P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0') + ')\n';
    };

    Blockly.Blocks['motorbit_moteur_arreter'] = { init: function() {
        this.appendDummyInput().appendField("Motor:bit : arrêter")
            .appendField(new Blockly.FieldDropdown([["le moteur M1", "1"], ["le moteur M2", "2"], ["les deux moteurs", "tous"]]), "MOTEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Arrête un moteur de la carte Motor:bit, ou les deux.");
    }};
    P.forBlock['motorbit_moteur_arreter'] = function(block) {
        piloteMotorbit();
        const m = block.getFieldValue('MOTEUR');
        return m === 'tous' ? '_motorbit().arreter_tout()\n' : '_motorbit().arreter(' + m + ')\n';
    };

    // ---------- Grove Shield V2.0 et BitMaker V2 (nov. 2026) ----------
    // Bloc « carte d'extension : … » : dit au montage quelle carte dessiner (montage.js, cartesImposees), comme les blocs
    // de la DFR0548 ; il ne produit qu'un commentaire, ces cartes ne font que relier les broches aux prises Grove.
    // BitMaker V2 : 4 LED RGB soudees, pilotees par P13 (WS2812 : module neopixel), numerotees 1 a 4 pour l'eleve.
    [['carte_grove_shield', 'Grove Shield V2.0', "Indique que le programme utilise la carte d'extension Grove Shield V2.0 " +
         "(Seeed) : le montage la dessine. Ce bloc ne produit aucun code pour la carte."],
     ['carte_bitmaker', 'BitMaker V2', "Indique que le programme utilise la carte d'extension BitMaker V2 (Seeed) : le " +
         "montage la dessine. Ce bloc ne produit aucun code pour la carte."]].forEach(([type, nom, aide]) => {
        Blockly.Blocks[type] = { init: function() {
            this.appendDummyInput().appendField("carte d'extension :").appendField(nom);
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setTooltip(aide);
        }};
        P.forBlock[type] = () => '# Carte d\'extension : ' + nom + '\n';
    });

    function piloteLedsBitmaker() {
        piloteRuban();
        pilote('leds_bitmaker', [
            '# BitMaker V2 : 4 LED RGB soudees sur la carte, pilotees par P13.',
            'def _bitmaker_leds():',
            '    return _grove_obj("leds_bitmaker", lambda: neopixel.NeoPixel(pin13, 4))',
        ]);
    }
    Blockly.Blocks['bitmaker_led'] = { init: function() {
        this.appendDummyInput().appendField("BitMaker : LED n°")
            .appendField(new Blockly.FieldDropdown([["1", "0"], ["2", "1"], ["3", "2"], ["4", "3"]]), "LED")
            .appendField("de la carte en").appendField(menuCouleur(), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Allume une des 4 LED RGB soudées sur la carte BitMaker V2 dans la couleur choisie (noir : éteinte).");
    }};
    P.forBlock['bitmaker_led'] = function(block) {
        piloteLedsBitmaker();
        return '_bitmaker_leds()[' + block.getFieldValue('LED') + '] = _grove_teinte(' + block.getFieldValue('COULEUR') + ')\n' +
               '_bitmaker_leds().show()\n';
    };
    Blockly.Blocks['bitmaker_leds'] = { init: function() {
        this.appendDummyInput().appendField("BitMaker : toutes les LED de la carte en").appendField(menuCouleur(), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Allume les 4 LED RGB de la carte BitMaker V2 dans la même couleur.");
    }};
    P.forBlock['bitmaker_leds'] = function(block) {
        piloteLedsBitmaker();
        return '_bitmaker_leds().fill(_grove_teinte(' + block.getFieldValue('COULEUR') + '))\n_bitmaker_leds().show()\n';
    };
    Blockly.Blocks['bitmaker_leds_eteindre'] = { init: function() {
        this.appendDummyInput().appendField("BitMaker : éteindre les LED de la carte");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Éteint les 4 LED RGB de la carte BitMaker V2.");
    }};
    P.forBlock['bitmaker_leds_eteindre'] = function(block) {
        piloteLedsBitmaker();
        return '_bitmaker_leds().clear()\n';
    };

    Blockly.Blocks['dfr_servo'] = { init: function() {
        this.appendDummyInput().appendField("DFR0548 : servo").appendField(new Blockly.FieldDropdown(MENU_SERVOS_DFR), "SERVO")
            .appendField("à");
        this.appendValueInput("ANGLE").setCheck("Number");
        this.appendDummyInput().appendField("°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Place le servomoteur branché sur la sortie choisie (S1 à S8) de la carte DFR0548 à l'angle voulu (0 à 180°).");
    }};
    P.forBlock['dfr_servo'] = function(block) {
        piloteDfr0548();
        return '_dfr0548().servo(' + block.getFieldValue('SERVO') + ', ' + (P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '90') + ')\n';
    };

    Blockly.Blocks['dfr_moteur'] = { init: function() {
        this.appendDummyInput().appendField("DFR0548 : moteur").appendField(new Blockly.FieldDropdown(MENU_MOTEURS_DFR), "MOTEUR")
            .appendField("sens").appendField(new Blockly.FieldDropdown(MENU_SENS_DFR), "SENS").appendField("vitesse");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("(0 à 255)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Fait tourner le moteur à courant continu branché sur la sortie choisie (M1 à M4), dans le sens choisi, " +
                        "à la vitesse voulue (0 à 255). Le moteur tourne jusqu'à un autre ordre.");
    }};
    P.forBlock['dfr_moteur'] = function(block) {
        piloteDfr0548();
        return '_dfr0548().moteur(' + block.getFieldValue('MOTEUR') + ', ' + block.getFieldValue('SENS') + ', ' +
               (P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0') + ')\n';
    };

    Blockly.Blocks['dfr_moteur_arreter'] = { init: function() {
        this.appendDummyInput().appendField("DFR0548 : arrêter")
            .appendField(new Blockly.FieldDropdown([["le moteur M1", "1"], ["le moteur M2", "2"], ["le moteur M3", "3"],
                                                    ["le moteur M4", "4"], ["tous les moteurs", "tous"]]), "MOTEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Arrête un moteur de la carte DFR0548, ou les quatre.");
    }};
    P.forBlock['dfr_moteur_arreter'] = function(block) {
        piloteDfr0548();
        const m = block.getFieldValue('MOTEUR');
        return m === 'tous' ? '_dfr0548().arreter_tout()\n' : '_dfr0548().arreter(' + m + ')\n';
    };

    Blockly.Blocks['dfr_pas_a_pas'] = { init: function() {
        this.appendDummyInput().appendField("DFR0548 : moteur pas à pas")
            .appendField(new Blockly.FieldDropdown([["28BYJ-48", "28"], ["42BYGH", "42"]]), "MODELE")
            .appendField("sur").appendField(new Blockly.FieldDropdown([["M1-M2", "1"], ["M3-M4", "2"]]), "PAIRE")
            .appendField("sens").appendField(new Blockly.FieldDropdown(MENU_SENS_DFR), "SENS").appendField("de");
        this.appendValueInput("QUANTITE").setCheck("Number");
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([["degrés", "degres"], ["tours", "tours"]]), "UNITE");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setTooltip("Fait tourner un moteur pas à pas (28BYJ-48 ou 42BYGH) branché sur deux sorties moteur de la carte DFR0548, " +
                        "puis l'arrête. Le programme attend la fin du mouvement. L'angle est obtenu par une durée (bibliothèque " +
                        "DFRobot) : à vérifier sur le vrai moteur.");
    }};
    P.forBlock['dfr_pas_a_pas'] = function(block) {
        piloteDfr0548();
        let quantite = P.valueToCode(block, 'QUANTITE', P.ORDER_MULTIPLICATIVE) || '90';
        if (block.getFieldValue('UNITE') === 'tours') quantite = quantite + ' * 360';
        return '_dfr0548().pas_a_pas(' + block.getFieldValue('MODELE') + ', ' + block.getFieldValue('PAIRE') + ', ' +
               block.getFieldValue('SENS') + ', ' + quantite + ')\n';
    };

    // ---------- Grove ----------
    //
    // Les pilotes de ces modules ne sont pas dans le firmware : ils sont écrits
    // dans le programme généré, via definitions_. Chacun est encadré par
    //     # >>> pilote grove   …   # <<< pilote grove
    // pour que le simulateur puisse les retirer et leur substituer ses propres
    // objets : sur la carte on pilote de vraies broches, ici on dessine.

    const COULEUR_GROVE = 285;

    const BROCHES_GROVE = [
        ["P0", "pin0"], ["P1", "pin1"], ["P2", "pin2"], ["P8", "pin8"],
        ["P12", "pin12"], ["P13", "pin13"], ["P14", "pin14"],
        ["P15", "pin15"], ["P16", "pin16"]
    ];

    const COULEURS_GROVE = [
        ["rouge", "0xFF0000"], ["orange", "0xFF7F00"], ["jaune", "0xFFFF00"],
        ["vert", "0x00FF00"], ["bleu", "0x0000FF"], ["indigo", "0x4B0082"],
        ["violet", "0x8B00FF"], ["blanc", "0xFFFFFF"], ["noir", "0x000000"]
    ];

    const menuBroche = () => new Blockly.FieldDropdown(BROCHES_GROVE);
    const menuCouleur = () => new Blockly.FieldDropdown(COULEURS_GROVE);

    // --- LED simple sur une broche ---
    //
    // Aucun pilote ici : une LED se commande directement par la broche, et
    // c'est justement ce qu'il faut montrer a l'eleve. Le code produit est
    // celui qu'on ecrirait a la main.

    Blockly.Blocks['grove_led_etat'] = { init: function() {
        this.appendDummyInput().appendField("[LED] contrôler la LED à")
            .appendField(new Blockly.FieldDropdown([
                ["HAUT (1)", "1"], ["BAS (0)", "0"]
            ]), "ETAT")
            .appendField("sur la broche").appendField(menuBroche(), "BROCHE");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Allume (HAUT) ou éteint (BAS) la LED. Tout ou rien.");
    }};
    P.forBlock['grove_led_etat'] = function(block) {
        importerMicrobit();
        return block.getFieldValue('BROCHE') + '.write_digital(' +
               block.getFieldValue('ETAT') + ')\n';
    };

    Blockly.Blocks['grove_led_luminosite'] = { init: function() {
        this.appendValueInput("NIVEAU").setCheck("Number")
            .appendField("[LED] régler la luminosité à");
        this.appendDummyInput().appendField("sur la broche")
            .appendField(menuBroche(), "BROCHE");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("De 0 (éteinte) à 1023 (au maximum). La broche est " +
                        "pilotée en modulation de largeur d'impulsion.");
    }};
    P.forBlock['grove_led_luminosite'] = function(block) {
        importerMicrobit();
        const niveau = P.valueToCode(block, 'NIVEAU', P.ORDER_NONE) || '1023';
        // Bornage : write_analog leve une exception hors de 0-1023, ce qui
        // arreterait le programme sur la carte sans rien afficher.
        return block.getFieldValue('BROCHE') +
               '.write_analog(max(0, min(1023, ' + niveau + ')))\n';
    };

    /** Enrobe un pilote des marqueurs que le simulateur reconnaît. */
    function pilote(nom, lignes) {
        // Le nom figure dans le marqueur : c'est lui qui sert d'intitule au
        // resume replie de la transcription.
        P.definitions_['grove_' + nom] =
            '# >>> pilote ' + nom + '\n' + lignes.join('\n') + '\n# <<< pilote ' + nom;
    }

    /**
     * Registre des périphériques, créés à la première utilisation.
     *
     * Sans cela, oublier le bloc « définir … » donnait un NameError à
     * l'exécution — invisible tant qu'on n'avait pas lancé le programme, et
     * muet sur la carte. Chaque module a donc un accesseur qui le fabrique au
     * besoin ; le bloc « définir … » ne sert plus qu'à choisir d'autres
     * broches, et devient facultatif.
     *
     * Le registre est un dictionnaire : on peut y écrire depuis une fonction
     * sans avoir à déclarer `global`.
     */
    function piloteRegistre() {
        pilote('objets', [
            '_grove_objets = {}',
            '',
            'def _grove_obj(nom, fabrique):',
            '    if nom not in _grove_objets:',
            '        _grove_objets[nom] = fabrique()',
            '    return _grove_objets[nom]',
        ]);
    }

    // --- Ruban RGB WS2813 (module neopixel intégré au firmware) ---

    function piloteRuban() {
        importerMicrobit();
        importerModule('neopixel');
        piloteRegistre();
        // La luminosité est rangée dans une liste : on peut alors la changer
        // depuis une fonction sans avoir à déclarer `global`.
        pilote('teinte', [
            '_grove_lum = [100]',
            '',
            'def _grove_teinte(couleur):',
            '    f = _grove_lum[0] / 100',
            '    return (int(((couleur >> 16) & 255) * f),',
            '            int(((couleur >> 8) & 255) * f),',
            '            int((couleur & 255) * f))',
            '',
            '# Par defaut : broche P1, 16 LED.',
            'def _grove_ruban():',
            '    return _grove_obj("ruban", lambda: neopixel.NeoPixel(pin1, 16))',
        ]);
    }

    Blockly.Blocks['grove_ruban_definir'] = { init: function() {
        this.appendDummyInput().appendField("définir le ruban RGB sur")
            .appendField(menuBroche(), "BROCHE")
            .appendField("avec").appendField(new Blockly.FieldNumber(16, 1, 64), "NB")
            .appendField("LED(s)");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Facultatif : sans ce bloc, le ruban est pris sur P1 avec 16 LED.");
    }};
    P.forBlock['grove_ruban_definir'] = function(block) {
        piloteRuban();
        return '_grove_objets["ruban"] = neopixel.NeoPixel(' + block.getFieldValue('BROCHE') +
               ', ' + block.getFieldValue('NB') + ')\n';
    };

    Blockly.Blocks['grove_ruban_couleur'] = { init: function() {
        this.appendDummyInput().appendField("colorer tout le ruban en")
            .appendField(menuCouleur(), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ruban_couleur'] = function(block) {
        piloteRuban();
        return '_grove_ruban().fill(_grove_teinte(' + block.getFieldValue('COULEUR') + '))\n_grove_ruban().show()\n';
    };

    Blockly.Blocks['grove_ruban_effacer'] = { init: function() {
        this.appendDummyInput().appendField("éteindre le ruban");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ruban_effacer'] = function(block) {
        piloteRuban();
        return '_grove_ruban().clear()\n';
    };

    Blockly.Blocks['grove_ruban_couleur_index'] = { init: function() {
        this.appendValueInput("INDEX").setCheck("Number").appendField("colorer la LED n°");
        this.appendDummyInput().appendField("en").appendField(menuCouleur(), "COULEUR");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ruban_couleur_index'] = function(block) {
        piloteRuban();
        const index = P.valueToCode(block, 'INDEX', P.ORDER_NONE) || '0';
        return '_grove_ruban()[' + index + '] = _grove_teinte(' + block.getFieldValue('COULEUR') + ')\n_grove_ruban().show()\n';
    };

    Blockly.Blocks['grove_ruban_effacer_index'] = { init: function() {
        this.appendValueInput("INDEX").setCheck("Number").appendField("éteindre la LED n°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ruban_effacer_index'] = function(block) {
        piloteRuban();
        const index = P.valueToCode(block, 'INDEX', P.ORDER_NONE) || '0';
        return '_grove_ruban()[' + index + '] = (0, 0, 0)\n_grove_ruban().show()\n';
    };

    // Composante verte des couleurs R V B : « G » en anglais (pas de cle « V » dans le dictionnaire : la serigraphie
    // « V » des cartes, dans le montage, ne doit pas changer).
    const VERT_RGB = window.LANGUE === 'en' ? 'G' : 'V';
    Blockly.Blocks['grove_ruban_perso'] = { init: function() {
        this.appendDummyInput().appendField("colorer tout le ruban en R");
        this.appendValueInput("R").setCheck("Number");
        this.appendValueInput("V").setCheck("Number").appendField(VERT_RGB);
        this.appendValueInput("B").setCheck("Number").appendField("B");
        this.setInputsInline(false);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ruban_perso'] = function(block) {
        piloteRuban();
        const r = P.valueToCode(block, 'R', P.ORDER_NONE) || '0';
        const v = P.valueToCode(block, 'V', P.ORDER_NONE) || '0';
        const b = P.valueToCode(block, 'B', P.ORDER_NONE) || '0';
        return '_grove_ruban().fill(_grove_teinte(((' + r + ') << 16) + ((' + v + ') << 8) + (' + b + ')))\n_grove_ruban().show()\n';
    };

    Blockly.Blocks['grove_ruban_perso_index'] = { init: function() {
        this.appendValueInput("INDEX").setCheck("Number").appendField("colorer la LED n°");
        this.appendValueInput("R").setCheck("Number").appendField("en R");
        this.appendValueInput("V").setCheck("Number").appendField(VERT_RGB);
        this.appendValueInput("B").setCheck("Number").appendField("B");
        this.setInputsInline(false);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ruban_perso_index'] = function(block) {
        piloteRuban();
        const index = P.valueToCode(block, 'INDEX', P.ORDER_NONE) || '0';
        const r = P.valueToCode(block, 'R', P.ORDER_NONE) || '0';
        const v = P.valueToCode(block, 'V', P.ORDER_NONE) || '0';
        const b = P.valueToCode(block, 'B', P.ORDER_NONE) || '0';
        return '_grove_ruban()[' + index + '] = _grove_teinte(((' + r + ') << 16) + ((' + v + ') << 8) + (' + b + '))\n_grove_ruban().show()\n';
    };

    Blockly.Blocks['grove_ruban_luminosite'] = { init: function() {
        this.appendValueInput("NIVEAU").setCheck("Number").appendField("luminosité du ruban à");
        this.appendDummyInput().appendField("%");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Le module neopixel n'a pas de réglage de luminosité : les couleurs sont atténuées avant envoi.");
    }};
    P.forBlock['grove_ruban_luminosite'] = function(block) {
        piloteRuban();
        const niveau = P.valueToCode(block, 'NIVEAU', P.ORDER_NONE) || '100';
        return '_grove_lum[0] = max(0, min(100, ' + niveau + '))\n';
    };

    // --- Afficheur 4 digits (TM1637, protocole 2 fils) ---

    function piloteAfficheur() {
        importerMicrobit();
        piloteRegistre();
        pilote('tm1637', [
            '_TM_SEG = (0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F)',
            '',
            'class _Afficheur4:',
            '    def __init__(self, clk, dio):',
            '        self.clk = clk',
            '        self.dio = dio',
            '        self.lum = 7',
            '        self.pts = False',
            '        self.tampon = [0, 0, 0, 0]',
            '',
            '    def _debut(self):',
            '        self.dio.write_digital(1)',
            '        self.clk.write_digital(1)',
            '        self.dio.write_digital(0)',
            '        self.clk.write_digital(0)',
            '',
            '    def _fin(self):',
            '        self.clk.write_digital(0)',
            '        self.dio.write_digital(0)',
            '        self.clk.write_digital(1)',
            '        self.dio.write_digital(1)',
            '',
            '    def _octet(self, valeur):',
            '        for i in range(8):',
            '            self.clk.write_digital(0)',
            '            self.dio.write_digital((valeur >> i) & 1)',
            '            self.clk.write_digital(1)',
            '        # neuvieme front : acquittement de l afficheur',
            '        self.clk.write_digital(0)',
            '        self.dio.write_digital(1)',
            '        self.clk.write_digital(1)',
            '        self.clk.write_digital(0)',
            '',
            '    def _envoyer(self):',
            '        self._debut(); self._octet(0x40); self._fin()',
            '        self._debut(); self._octet(0xC0)',
            '        for i in range(4):',
            '            v = self.tampon[i]',
            '            if i == 1 and self.pts:',
            '                v = v | 0x80',
            '            self._octet(v)',
            '        self._fin()',
            '        self._debut(); self._octet(0x88 | (self.lum & 7)); self._fin()',
            '',
            '    def effacer(self):',
            '        self.tampon = [0, 0, 0, 0]',
            '        self._envoyer()',
            '',
            '    def chiffre(self, position, valeur):',
            '        position = max(0, min(3, int(position)))',
            '        valeur = int(valeur)',
            '        self.tampon[position] = _TM_SEG[valeur % 10] if 0 <= valeur <= 9 else 0',
            '        self._envoyer()',
            '',
            '    def nombre(self, valeur):',
            '        valeur = int(valeur)',
            '        negatif = valeur < 0',
            '        valeur = abs(valeur) % 10000',
            '        for i in range(3, -1, -1):',
            '            self.tampon[i] = _TM_SEG[valeur % 10]',
            '            valeur = valeur // 10',
            '        if negatif:',
            '            self.tampon[0] = 0x40',
            '        self._envoyer()',
            '',
            '    def points(self, actif):',
            '        self.pts = bool(actif)',
            '        self._envoyer()',
            '',
            '    def luminosite(self, niveau):',
            '        self.lum = max(0, min(7, int(niveau)))',
            '        self._envoyer()',
            '',
            '# Par defaut : CLK sur P0, DIO sur P1.',
            'def _grove_afficheur():',
            '    return _grove_obj("afficheur", lambda: _Afficheur4(pin0, pin1))',
        ]);
    }

    Blockly.Blocks['grove_4d_definir'] = { init: function() {
        this.appendDummyInput().appendField("définir l'afficheur 4 digits : CLK")
            .appendField(menuBroche(), "CLK")
            .appendField("DIO").appendField(menuBroche(), "DIO");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Facultatif : sans ce bloc, CLK est pris sur P0 et DIO sur P1.");
    }};
    P.forBlock['grove_4d_definir'] = function(block) {
        piloteAfficheur();
        return '_grove_objets["afficheur"] = _Afficheur4(' + block.getFieldValue('CLK') +
               ', ' + block.getFieldValue('DIO') + ')\n';
    };

    Blockly.Blocks['grove_4d_nombre'] = { init: function() {
        this.appendValueInput("VALEUR").setCheck("Number").appendField("afficher le nombre");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_4d_nombre'] = function(block) {
        piloteAfficheur();
        return '_grove_afficheur().nombre(' + (P.valueToCode(block, 'VALEUR', P.ORDER_NONE) || '0') + ')\n';
    };

    Blockly.Blocks['grove_4d_chiffre'] = { init: function() {
        this.appendValueInput("VALEUR").setCheck("Number").appendField("afficher le chiffre");
        this.appendValueInput("POSITION").setCheck("Number").appendField("à la position");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_4d_chiffre'] = function(block) {
        piloteAfficheur();
        const valeur = P.valueToCode(block, 'VALEUR', P.ORDER_NONE) || '0';
        const position = P.valueToCode(block, 'POSITION', P.ORDER_NONE) || '0';
        return '_grove_afficheur().chiffre(' + position + ', ' + valeur + ')\n';
    };

    Blockly.Blocks['grove_4d_points'] = { init: function() {
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([
            ["allumer", "True"], ["éteindre", "False"]
        ]), "ETAT").appendField("les deux points");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_4d_points'] = function(block) {
        piloteAfficheur();
        return '_grove_afficheur().points(' + block.getFieldValue('ETAT') + ')\n';
    };

    Blockly.Blocks['grove_4d_luminosite'] = { init: function() {
        this.appendValueInput("NIVEAU").setCheck("Number").appendField("luminosité de l'afficheur à");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("De 0 (le plus faible) à 7 (le plus fort).");
    }};
    P.forBlock['grove_4d_luminosite'] = function(block) {
        piloteAfficheur();
        return '_grove_afficheur().luminosite(' + (P.valueToCode(block, 'NIVEAU', P.ORDER_NONE) || '7') + ')\n';
    };

    Blockly.Blocks['grove_4d_effacer'] = { init: function() {
        this.appendDummyInput().appendField("effacer l'afficheur");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_4d_effacer'] = function(block) {
        piloteAfficheur();
        return '_grove_afficheur().effacer()\n';
    };

    // --- Télémètre à ultrasons (un seul fil, déclenchement puis écho) ---

    function piloteUltrason() {
        importerMicrobit();
        importerModule('machine');
        importerModule('utime');
        pilote('ultrason', [
            'def _grove_echo_us(broche):',
            '    broche.write_digital(0)',
            '    utime.sleep_us(2)',
            '    broche.write_digital(1)',
            '    utime.sleep_us(10)',
            '    broche.write_digital(0)',
            '    broche.set_pull(broche.NO_PULL)',
            '    # 30 ms de patience : au-dela, plus rien ne revient (~5 m)',
            '    return machine.time_pulse_us(broche, 1, 30000)',
            '',
            'def _grove_distance_cm(broche):',
            '    duree = _grove_echo_us(broche)',
            '    return 0 if duree < 0 else duree // 58',
            '',
            'def _grove_distance_pouces(broche):',
            '    duree = _grove_echo_us(broche)',
            '    return 0 if duree < 0 else duree // 148',
        ]);
    }

    Blockly.Blocks['grove_ultrason_cm'] = { init: function() {
        this.appendDummyInput().appendField("distance (cm) sur").appendField(menuBroche(), "BROCHE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ultrason_cm'] = function(block) {
        piloteUltrason();
        return ['_grove_distance_cm(' + block.getFieldValue('BROCHE') + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_ultrason_pouces'] = { init: function() {
        this.appendDummyInput().appendField("distance (pouces) sur").appendField(menuBroche(), "BROCHE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_ultrason_pouces'] = function(block) {
        piloteUltrason();
        return ['_grove_distance_pouces(' + block.getFieldValue('BROCHE') + ')', P.ORDER_FUNCTION_CALL];
    };

    // --- Joystick (deux axes analogiques, appui = axe X au plancher) ---

    function piloteJoystick() {
        importerMicrobit();
        pilote('joystick', [
            'def _grove_joystick(bx, by, direction):',
            '    x = bx.read_analog()',
            '    y = by.read_analog()',
            '    if direction == "gauche":',
            '        return x < 350',
            '    if direction == "droite":',
            '        return x > 700',
            '    if direction == "bas":',
            '        return y < 350',
            '    if direction == "haut":',
            '        return y > 700',
            '    return 350 <= x <= 700 and 350 <= y <= 700',
        ]);
    }

    Blockly.Blocks['grove_joystick_valeur'] = { init: function() {
        this.appendDummyInput().appendField("valeur du joystick sur").appendField(menuBroche(), "BROCHE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("De 0 à 1023. Un axe par broche.");
    }};
    P.forBlock['grove_joystick_valeur'] = function(block) {
        importerMicrobit();
        return [block.getFieldValue('BROCHE') + '.read_analog()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_joystick_direction'] = { init: function() {
        this.appendDummyInput().appendField("joystick X").appendField(menuBroche(), "X")
            .appendField("Y").appendField(menuBroche(), "Y")
            .appendField("vers").appendField(new Blockly.FieldDropdown([
                ["le haut", "haut"], ["le bas", "bas"],
                ["la gauche", "gauche"], ["la droite", "droite"], ["le centre", "centre"]
            ]), "DIRECTION");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_joystick_direction'] = function(block) {
        piloteJoystick();
        return ['_grove_joystick(' + block.getFieldValue('X') + ', ' + block.getFieldValue('Y') +
                ', "' + block.getFieldValue('DIRECTION') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_joystick_bouton'] = { init: function() {
        this.appendDummyInput().appendField("bouton du joystick sur")
            .appendField(menuBroche(), "BROCHE").appendField("pressé");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("L'appui sur le manche tire l'axe X presque à zéro.");
    }};
    P.forBlock['grove_joystick_bouton'] = function(block) {
        importerMicrobit();
        return ['(' + block.getFieldValue('BROCHE') + '.read_analog() < 250)', P.ORDER_ATOMIC];
    };

    // --- Potentiometre (Grove Rotary Angle Sensor) : une tension sur une broche analogique ---
    //
    // Le module donne 0 a 3,3 V sur 300° de course : read_analog() rend 0 a 1023.
    // Une fonction a part (et pas read_analog() directement) pour que le simulateur
    // la remplace par son curseur sans la confondre avec le joystick.

    function pilotePotentiometre() {
        importerMicrobit();
        pilote('potentiometre', [
            'def _grove_potentiometre(broche, unite):',
            '    v = broche.read_analog()',
            '    if unite == "angle":',
            '        return round(v * 300 / 1023)',
            '    if unite == "pourcent":',
            '        return round(v * 100 / 1023)',
            '    return v',
        ]);
    }

    const UNITES_POTENTIOMETRE = [
        ["valeur (0 à 1023)", "brut"], ["angle (0 à 300°)", "angle"], ["pourcentage (0 à 100 %)", "pourcent"]
    ];

    Blockly.Blocks['grove_potentiometre'] = { init: function() {
        this.appendDummyInput().appendField("potentiomètre sur").appendField(menuBroche(), "BROCHE")
            .appendField("en").appendField(new Blockly.FieldDropdown(UNITES_POTENTIOMETRE), "UNITE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Position du bouton du potentiomètre Grove : valeur brute de 0 à 1023, angle de 0 à 300° " +
                        "ou pourcentage de 0 à 100 %. À brancher sur P0, P1 ou P2 (entrées analogiques).");
    }};
    P.forBlock['grove_potentiometre'] = function(block) {
        pilotePotentiometre();
        return ['_grove_potentiometre(' + block.getFieldValue('BROCHE') + ', "' + block.getFieldValue('UNITE') + '")',
                P.ORDER_FUNCTION_CALL];
    };

    // ======================================================================
    // PREMIER LOT GROVE (oct. 2026) : bouton poussoir, capteur de lumiere,
    // detecteur de mouvement PIR, buzzer, relais, ecran OLED 0,96".
    // ======================================================================
    // Chaque module passe par une fonction de pilote a son nom (_grove_bouton,
    // _grove_relais...) plutot que par read_digital()/write_digital() directs :
    // le simulateur remplace ces fonctions par ses commandes (panneau Grove)
    // sans les confondre avec une LED ou un joystick sur la meme broche.

    // --- Bouton poussoir (Grove Button : niveau haut quand il est enfonce) ---

    function piloteBouton() {
        importerMicrobit();
        pilote('bouton', [
            '_grove_bouton_avant = {}',
            '',
            'def _grove_bouton(broche):',
            '    return broche.read_digital() == 1',
            '',
            '# Vrai une seule fois par appui (front montant) : pour « lorsque le bouton est appuye ».',
            'def _grove_bouton_front(broche):',
            '    etat = broche.read_digital() == 1',
            '    avant = _grove_bouton_avant.get(id(broche), False)',
            '    _grove_bouton_avant[id(broche)] = etat',
            '    return etat and not avant',
        ]);
    }

    Blockly.Blocks['grove_bouton_appuye'] = { init: function() {
        this.appendDummyInput().appendField("bouton poussoir sur").appendField(menuBroche(), "BROCHE")
            .appendField("appuyé");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Vrai tant que le bouton poussoir Grove est enfoncé.");
    }};
    P.forBlock['grove_bouton_appuye'] = function(block) {
        piloteBouton();
        return ['_grove_bouton(' + block.getFieldValue('BROCHE') + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_bouton_lorsque'] = { init: function() {
        this.appendDummyInput().appendField("lorsque le bouton poussoir sur").appendField(menuBroche(), "BROCHE")
            .appendField("est appuyé");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("S'exécute une fois à chaque appui sur le bouton poussoir Grove.");
    }};
    P.forBlock['grove_bouton_lorsque'] = function(block) {
        piloteBouton();
        return declarerGestionnaire('on_grove_bouton_' + block.getFieldValue('BROCHE'), P.statementToCode(block, 'DO'));
    };

    // --- Capteur de lumiere (Grove Light Sensor : tension plus haute quand il y a plus de lumiere) ---

    function piloteLumiere() {
        importerMicrobit();
        pilote('lumiere', [
            'def _grove_lumiere(broche, unite):',
            '    v = broche.read_analog()',
            '    if unite == "pourcent":',
            '        return round(v * 100 / 1023)',
            '    return v',
        ]);
    }

    Blockly.Blocks['grove_lumiere'] = { init: function() {
        this.appendDummyInput().appendField("luminosité sur").appendField(menuBroche(), "BROCHE")
            .appendField("en").appendField(new Blockly.FieldDropdown([
                ["valeur (0 à 1023)", "brut"], ["pourcentage (0 à 100 %)", "pourcent"]
            ]), "UNITE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Lumière reçue par le capteur de lumière Grove : plus il y a de lumière, plus la valeur " +
                        "est grande. À brancher sur P0, P1 ou P2 (entrées analogiques).");
    }};
    P.forBlock['grove_lumiere'] = function(block) {
        piloteLumiere();
        return ['_grove_lumiere(' + block.getFieldValue('BROCHE') + ', "' + block.getFieldValue('UNITE') + '")',
                P.ORDER_FUNCTION_CALL];
    };

    // --- Detecteur de mouvement PIR (Grove mini PIR : niveau haut quand un mouvement est vu) ---

    function pilotePir() {
        importerMicrobit();
        pilote('pir', [
            'def _grove_pir(broche):',
            '    return broche.read_digital() == 1',
        ]);
    }

    Blockly.Blocks['grove_pir'] = { init: function() {
        this.appendDummyInput().appendField("mouvement détecté sur").appendField(menuBroche(), "BROCHE");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Vrai quand le détecteur de mouvement PIR Grove voit bouger une personne ou un animal.");
    }};
    P.forBlock['grove_pir'] = function(block) {
        pilotePir();
        return ['_grove_pir(' + block.getFieldValue('BROCHE') + ')', P.ORDER_FUNCTION_CALL];
    };

    // --- Buzzer (Grove Buzzer, actif : il sonne tant que sa broche est au niveau haut) ---

    function piloteBuzzer() {
        importerMicrobit();
        pilote('buzzer', [
            'def _grove_buzzer(broche, etat):',
            '    broche.write_digital(1 if etat else 0)',
            '',
            'def _grove_buzzer_bip(broche, duree):',
            '    broche.write_digital(1)',
            '    sleep(int(duree))',
            '    broche.write_digital(0)',
        ]);
    }

    Blockly.Blocks['grove_buzzer_etat'] = { init: function() {
        this.appendDummyInput().appendField("buzzer sur").appendField(menuBroche(), "BROCHE")
            .appendField(new Blockly.FieldDropdown([["marche", "1"], ["arrêt", "0"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Fait sonner le buzzer Grove (marche) ou le fait taire (arrêt).");
    }};
    P.forBlock['grove_buzzer_etat'] = function(block) {
        piloteBuzzer();
        return '_grove_buzzer(' + block.getFieldValue('BROCHE') + ', ' + block.getFieldValue('ETAT') + ')\n';
    };

    Blockly.Blocks['grove_buzzer_bip'] = { init: function() {
        this.appendValueInput("DUREE").setCheck("Number").appendField("bip du buzzer sur")
            .appendField(menuBroche(), "BROCHE").appendField("pendant");
        this.appendDummyInput().appendField("ms");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Fait sonner le buzzer Grove pendant la durée indiquée (en millisecondes), puis l'arrête.");
    }};
    P.forBlock['grove_buzzer_bip'] = function(block) {
        piloteBuzzer();
        return '_grove_buzzer_bip(' + block.getFieldValue('BROCHE') + ', ' +
               (P.valueToCode(block, 'DUREE', P.ORDER_NONE) || '200') + ')\n';
    };

    // --- Lecteur MP3 Grove v3.0 (puce WT2003S, liaison serie 9600 bauds ; nov. 2026) ---
    //
    // Trames de la bibliotheque Seeed (Seeed_Serial_MP3_Player, WT2003S_Player.cpp) :
    //     7E <longueur> <commande> <parametres...> <somme> EF
    // longueur = nombre d'octets de commande et de parametres + 2 ; somme = longueur + ces octets, sur 8 bits.
    // La micro:bit n'a qu'un uart, relie aussi a l'USB (console, graphique, IA) : il est envoye vers le module le temps
    // d'une trame, puis rendu a l'USB. Les reponses du module sont donc ignorees (etat et volume non lus). 100 ms au
    // moins entre deux ordres, comme la bibliotheque. Port Grove : fil jaune (1re broche) = TX du module, fil blanc
    // (2e broche) = RX du module ; la carte emet donc sur la 2e broche.
    function piloteMp3() {
        importerMicrobit();
        pilote('mp3', [
            '_mp3_vol = 20',
            '_mp3_temps = -1000',
            '',
            'def _mp3_envoyer(rx, tx, octets):',
            '    global _mp3_temps',
            '    attente = 100 - (running_time() - _mp3_temps)',
            '    if attente > 0:',
            '        sleep(attente)',
            '    n = len(octets) + 2',
            '    trame = bytes([0x7E, n] + octets + [(n + sum(octets)) & 0xFF, 0xEF])',
            '    uart.init(9600, tx=tx, rx=rx)',
            '    uart.write(trame)',
            '    sleep(15)',
            '    uart.init(115200)',
            '    _mp3_temps = running_time()',
            '',
            'def _mp3_volume(rx, tx, v):',
            '    global _mp3_vol',
            '    _mp3_vol = max(0, min(31, int(v)))',
            '    _mp3_envoyer(rx, tx, [0xAE, _mp3_vol])',
            '',
            'def _mp3_ordre(rx, tx, ordre):',
            '    if ordre == "volume+":',
            '        _mp3_volume(rx, tx, _mp3_vol + 2)',
            '    elif ordre == "volume-":',
            '        _mp3_volume(rx, tx, _mp3_vol - 2)',
            '    else:',
            '        _mp3_envoyer(rx, tx, [{"lecture_pause": 0xAA, "stop": 0xAB, "suivant": 0xAC, "precedent": 0xAD}[ordre]])',
            '',
            'def _mp3_piste(rx, tx, n):',
            '    n = max(1, int(n))',
            '    _mp3_envoyer(rx, tx, [0xA2, (n >> 8) & 0xFF, n & 0xFF])',
            '',
            'def _mp3_mode(rx, tx, mode):',
            '    _mp3_envoyer(rx, tx, [0xAF, int(mode)])',
        ]);
    }
    // Menu du port d'un module a deux fils de signal (lecteur MP3, barre de LED ; dec. 2026) : les paires de la carte
    // d'extension du montage. Sur la BitMaker, un cable Grove porte ~P0/~P1, ~P1/~P2, ~P2/P12, P8/P14 ou P15/P16 :
    // les paires du Grove Shield (P1 / P15...) y demanderaient deux cables. Une valeur deja choisie reste dans le menu.
    function champPortGrove() {
        const PAIRES = {
            grove: [["P0 / P14", "pin0, pin14"], ["P1 / P15", "pin1, pin15"], ["P2 / P16", "pin2, pin16"], ["P8 / P12", "pin8, pin12"]],
            bitmaker: [["~P0 / ~P1 (port ~P0)", "pin0, pin1"], ["~P1 / ~P2 (port ~P1)", "pin1, pin2"], ["~P2 / P12 (port ~P2)", "pin2, pin12"],
                       ["P8 / P14 (port P8)", "pin8, pin14"], ["P15 / P16 (port P15)", "pin15, pin16"]],
        };
        const champ = new Blockly.FieldDropdown(function () {
            let carte = 'grove';
            try { carte = window.montageRegles ? window.montageRegles().carte : 'grove'; } catch (e) { /* montage pas encore pret */ }
            const liste = (PAIRES[carte] || PAIRES.grove).map(o => [window.tr ? window.tr(o[0]) : o[0], o[1]]);
            const v = this && this.getValue ? this.getValue() : null;
            if (v && !liste.some(o => o[1] === v)) {
                const nom = String(v).split(',').map(p => 'P' + p.trim().slice(3)).join(' / ');
                liste.push([nom, v]);
            }
            return liste;
        });
        champ.ebPortGrove = true;
        return champ;
    }
    // Carte d'extension changee (montage.js, a chaque dessin) : le texte affiche dans les menus « port » suit la carte
    // (« ~P0 / ~P1 (port ~P0) » sur la BitMaker, « P0 / P1 » sur le Grove Shield), sans changer la valeur ni le code.
    window.majChampsPort = () => {
        if (!window.workspace) return;
        for (const b of workspace.getAllBlocks(false)) {
            const f = b.getField && b.getField('PORT');
            if (!f || !f.ebPortGrove) continue;
            const opt = f.getOptions(false).find(o => o[1] === f.getValue());
            if (opt && f.selectedOption && f.selectedOption[0] !== opt[0]) { f.selectedOption = opt; f.forceRerender(); }
        }
    };
    const debutMp3 = (bloc, texte) => bloc.appendField("lecteur MP3 sur")
        .appendField(champPortGrove(), "PORT").appendField(texte);
    const portMp3 = block => block.getFieldValue('PORT');   // « pin0, pin14 » : rx (fil jaune), tx (fil blanc)

    Blockly.Blocks['grove_mp3_ordre'] = { init: function() {
        debutMp3(this.appendDummyInput(), ":").appendField(new Blockly.FieldDropdown([
            ["Lecture / Pause", "lecture_pause"], ["Stop", "stop"], ["Suivant", "suivant"], ["Précédent", "precedent"],
            ["Volume +", "volume+"], ["Volume −", "volume-"]]), "ORDRE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Commande le lecteur MP3 Grove (v3.0) : « Lecture / Pause » met en pause ou relance, « Stop » " +
                        "arrête, « Suivant » et « Précédent » changent de piste, « Volume + » et « Volume − » changent le volume.");
    }};
    P.forBlock['grove_mp3_ordre'] = function(block) {
        piloteMp3();
        return '_mp3_ordre(' + portMp3(block) + ', "' + block.getFieldValue('ORDRE') + '")\n';
    };

    Blockly.Blocks['grove_mp3_piste'] = { init: function() {
        debutMp3(this.appendValueInput("PISTE").setCheck("Number"), ": jouer la piste n°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Joue la piste choisie de la carte microSD : 1 pour le premier fichier MP3 copié à la racine " +
                        "de la carte, 2 pour le deuxième, etc.");
    }};
    P.forBlock['grove_mp3_piste'] = function(block) {
        piloteMp3();
        return '_mp3_piste(' + portMp3(block) + ', ' + (P.valueToCode(block, 'PISTE', P.ORDER_NONE) || '1') + ')\n';
    };

    Blockly.Blocks['grove_mp3_volume'] = { init: function() {
        debutMp3(this.appendValueInput("VOLUME").setCheck("Number"), ": régler le volume à");
        this.appendDummyInput().appendField("(0 à 31)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Règle le volume du lecteur MP3, de 0 (muet) à 31 (le plus fort).");
    }};
    P.forBlock['grove_mp3_volume'] = function(block) {
        piloteMp3();
        return '_mp3_volume(' + portMp3(block) + ', ' + (P.valueToCode(block, 'VOLUME', P.ORDER_NONE) || '20') + ')\n';
    };

    Blockly.Blocks['grove_mp3_mode'] = { init: function() {
        debutMp3(this.appendDummyInput(), ": mode de lecture").appendField(new Blockly.FieldDropdown([
            ["une fois", "0"], ["répéter la piste", "1"], ["tout répéter", "2"], ["aléatoire", "3"]]), "MODE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Choisit ce que fait le lecteur MP3 à la fin d'une piste : s'arrêter (une fois), rejouer la " +
                        "même piste, jouer toutes les pistes en boucle, ou les jouer au hasard.");
    }};
    P.forBlock['grove_mp3_mode'] = function(block) {
        piloteMp3();
        return '_mp3_mode(' + portMp3(block) + ', ' + block.getFieldValue('MODE') + ')\n';
    };

    // --- Relais (Grove Relay : contact ferme tant que la broche est au niveau haut) ---

    function piloteRelais() {
        importerMicrobit();
        pilote('relais', [
            'def _grove_relais(broche, etat):',
            '    broche.write_digital(1 if etat else 0)',
        ]);
    }

    Blockly.Blocks['grove_relais'] = { init: function() {
        this.appendDummyInput().appendField("relais sur").appendField(menuBroche(), "BROCHE")
            .appendField(new Blockly.FieldDropdown([["fermé (marche)", "1"], ["ouvert (arrêt)", "0"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Ferme le contact du relais Grove (l'appareil branché dessus fonctionne) ou l'ouvre (arrêt).");
    }};
    P.forBlock['grove_relais'] = function(block) {
        piloteRelais();
        return '_grove_relais(' + block.getFieldValue('BROCHE') + ', ' + block.getFieldValue('ETAT') + ')\n';
    };

    // ======================================================================
    // EXTENSION KITRONIK STOP:BIT (nov. 2026, menu Fichier > Extensions) : feu tricolore relie a la carte.
    // ======================================================================
    // Brochage de la bibliotheque Kitronik (pxt-kitronik-stopbit) : rouge = P0, orange = P1, vert = P2, LED allumee
    // au niveau haut. Les quatre etats reprennent ceux de Kitronik (Stop, Get Ready, Go, Ready To Stop).
    // Le pilote est du Python pur qui ecrit sur ces broches : le simulateur le GARDE (comme le pilote "ia") et dessine
    // le feu d'apres l'etat de P0, P1 et P2 (dessinerStopbit) ; un bloc « ecrire sur la broche » allume donc le feu
    // aussi, comme sur la vraie carte.

    // ======================================================================
    // CABLAGE DES CARTES KITRONIK (nov. 2026) : STOP:bit, LAMP:bit, ACCESS:bit sur d'autres broches.
    // ======================================================================
    // Enfichees directement, les trois cartes utilisent P0 a P2 : impossible de les avoir ensemble, ni avec la
    // Motor:bit (P0 = son buzzer, P1 / P8 = moteur M1, P2 / P12 = moteur M2). Reliees par des fils (pinces crocodile
    // ou cavaliers depuis les broches G-V-S de la Motor:bit vers les pastilles 0, 1, 2, 3V et GND de la carte
    // Kitronik), elles peuvent prendre d'autres broches : un bloc « cabler » par carte, facultatif. Sans lui, brochage
    // d'origine de Kitronik. Les pilotes sont ecrits avec les broches choisies (cablageKitronik, lu au moment de
    // generer le code) ; le simulateur et le montage lisent les memes (window.simu_kitronikBroche, montage.js).
    // Broches de la matrice de LED (P3, P4, P6, P7, P9, P10) : le programme eteint la matrice (display.off()).
    // P5 et P11 (boutons A et B) ne sont pas proposees.
    const BROCHES_KITRONIK = ['0', '1', '2', '3', '4', '6', '7', '8', '9', '10', '12', '13', '14', '15', '16'].map(n => ['P' + n, 'pin' + n]);
    const BROCHES_ANALOGIQUES_KITRONIK = ['0', '1', '2', '3', '4', '10'].map(n => ['P' + n, 'pin' + n]);
    const BROCHES_MATRICE = ['pin3', 'pin4', 'pin6', 'pin7', 'pin9', 'pin10'];
    const CABLAGE_KITRONIK = {
        stopbit:   { bloc: 'stopbit_cablage',   champs: ['ROUGE', 'ORANGE', 'VERT'], defaut: ['pin0', 'pin1', 'pin2'] },
        lampbit:   { bloc: 'lampbit_cablage',   champs: ['LAMPE', 'CAPTEUR'],        defaut: ['pin0', 'pin1'] },
        accessbit: { bloc: 'accessbit_cablage', champs: ['SERVO', 'BUZZER'],         defaut: ['pin0', 'pin1'] },
        // Kit pergola Technologie Services (dec. 2026) : servomoteur, ruban de LED, capteur de pluie (analogique).
        pergola:   { bloc: 'pergola_cablage',   champs: ['SERVO', 'LED', 'PLUIE'],   defaut: ['pin2', 'pin1', 'pin0'] },
        // Kit portail a bras articule Technologie Services (dec. 2026) : un servomoteur Grove (P0 sur la notice).
        portail:   { bloc: 'portail_cablage',   champs: ['SERVO'],                   defaut: ['pin0'] },
        // Kit porte d'entree Technologie Services (dec. 2026) : detecteur de mouvement PIR Grove (prise P1/P15 sur la notice).
        porte:     { bloc: 'porte_cablage',     champs: ['PIR'],                     defaut: ['pin1'] },
    };
    // PLUSIEURS EXEMPLAIRES (dec. 2026, demande de l'utilisateur) : jusqu'a 3 exemplaires de chaque carte Kitronik et de
    // chaque kit Technologie Services. Exemplaire n >= 2 : cle « ext + n » (stopbit2, lampbit3, pergola2...), memes
    // blocs, numero du bloc (numeroModule : champ FEU de la STOP:bit, NUM des autres) = n.
    const MAX_EXEMPLAIRES = 3;
    const EXTS_MULTI = ['stopbit', 'lampbit', 'accessbit', 'pergola', 'portail', 'porte'];
    const cleExemplaire = (ext, n) => (Number(n) > 1 ? ext + Number(n) : ext);
    const extDeCle = cle => String(cle).replace(/\d+$/, '');
    const numeroDeCle = cle => Number((/(\d+)$/.exec(cle) || [0, 1])[1]);
    EXTS_MULTI.forEach(e => {
        for (let n = 2; n <= MAX_EXEMPLAIRES; n++) CABLAGE_KITRONIK[e + n] = Object.assign({}, CABLAGE_KITRONIK[e], { num: String(n) });
    });
    /** Numero d'exemplaire d'un bloc (1 sans champ : anciens programmes, blocs de la porte lus par la boussole). */
    function numeroModule(b) {
        const c = b && b.getField && (b.getField('FEU') || b.getField('NUM'));
        return c ? String(c.getValue()) : '1';
    }
    window.numeroModule = numeroModule;
    // CABLAGE AUTOMATIQUE (nov. 2026) : des que deux ou trois cartes Kitronik sont utilisees, ou une seule avec des
    // blocs Motor:bit, chaque carte SANS bloc « cabler » recoit des
    // broches libres : ni celles des autres blocs du programme, ni celles d'un bloc « cabler », ni P0 / P1 / P2 / P8 /
    // P12 avec la Motor:bit (buzzer, moteurs), ni P5 / P11 (boutons A et B). Ordre de preference : P13 a P16 (G-VCC-S
    // de la Motor:bit, le servo en premier), P8, P12, P0 a P2, puis les broches de la matrice de LED en dernier recours
    // (P3, P4, P10, P6, P7, P9 ; display.off()). Le capteur du LAMP:bit prend une entree analogique (P0, P1, P2, puis P3,
    // P4, P10). Attribution dans un ordre fixe (LAMP:bit, ACCESS:bit, STOP:bit) : le meme programme donne toujours le
    // meme cablage ; ajouter un bloc qui prend une broche peut le changer. Un bloc « cabler » fige le cablage d'une carte.
    const ORDRE_AUTO_KITRONIK = ['13', '14', '15', '16', '8', '12', '0', '1', '2', '3', '4', '10', '6', '7', '9'].map(n => 'pin' + n);
    const ANALOGIQUES_AUTO_KITRONIK = ['0', '1', '2', '3', '4', '10'].map(n => 'pin' + n);
    const RESERVEES_MOTORBIT_KITRONIK = ['pin0', 'pin1', 'pin2', 'pin8', 'pin12'];
    let cacheCablage = null;
    function calculerCablageKitronik() {
        const blocs = (window.workspace ? window.workspace.getAllBlocks(false) : [])
            .filter(b => b.isEnabled() && !(b.getInheritedDisabled && b.getInheritedDisabled()));
        const types = blocs.map(b => b.type);
        let choix = '';
        try { choix = localStorage.getItem('montageCarte') || ''; } catch (erreur) { choix = ''; }
        // Le choix du menu du montage (« Motor:bit V1.6 ») ne regle que l'affichage : il ne declenche pas le cablage
        // automatique (une carte Kitronik seule reste vissee sur la micro:bit, P0 a P2) ; quand celui-ci est deja
        // declenche (deux cartes), il fait seulement eviter les broches de la Motor:bit dessinee.
        const blocsMotorbit = types.some(t => /^motorbit_/.test(t));
        const motorbit = blocsMotorbit || choix === 'motorbit';
        // Cle du cache : blocs actifs et valeurs de leurs champs (une broche changee change le cablage).
        const cle = blocs.map(b => b.id + ':' + b.inputList.map(en => en.fieldRow.map(ch => (ch.getValue ? ch.getValue() : '')).join('/')).join('/')).join(',') + '|' + choix;
        if (cacheCablage && cacheCablage.cle === cle) return cacheCablage.res;
        const exts = Object.keys(CABLAGE_KITRONIK);
        // Chaque exemplaire compte comme une carte (numero des blocs : numeroModule).
        const utilisees = exts.filter(e => {
            const base = extDeCle(e), num = String(numeroDeCle(e));
            return blocs.some(b => b.type.startsWith(base + '_') && numeroModule(b) === num);
        });
        // Un exemplaire n >= 2 est toujours relie par des fils (une seule carte peut etre vissee sur la micro:bit).
        const auto = utilisees.length >= 2 || (utilisees.length >= 1 && blocsMotorbit) || utilisees.some(e => numeroDeCle(e) > 1);
        const occupees = new Set(['pin5', 'pin11']);
        // Carte Grove Shield (carte du montage par defaut) : P0 / P14, P1 / P15 et P2 / P16 sortent sur le MEME port ;
        // une broche prise reserve aussi sa partenaire (sinon deux cartes se retrouvaient sur un port partage).
        const grove = !motorbit && choix !== 'bitmaker' && !types.some(t => /^dfr_/.test(t));
        const PARTENAIRE_GROVE = { pin0: 'pin14', pin14: 'pin0', pin1: 'pin15', pin15: 'pin1', pin2: 'pin16', pin16: 'pin2' };
        const occuper = p => { occupees.add(p); if (grove && PARTENAIRE_GROVE[p]) occupees.add(PARTENAIRE_GROVE[p]); };
        if (motorbit) RESERVEES_MOTORBIT_KITRONIK.forEach(p => occupees.add(p));
        // Broches des autres blocs (Grove, servos, entrees/sorties...) : tout champ dont la valeur est « pinN ».
        blocs.filter(b => !/^(stopbit|lampbit|accessbit|pergola|portail|porte)_/.test(b.type)).forEach(b => b.inputList.forEach(entree =>
            entree.fieldRow.forEach(champ => { const v = champ.getValue && champ.getValue(); if (typeof v === 'string' && /^pin\d+$/.test(v)) occuper(v); })));
        const res = {};
        exts.forEach(e => {
            const c = CABLAGE_KITRONIK[e];
            const bloc = blocs.find(b => b.type === c.bloc && numeroModule(b) === (c.num || '1'));
            if (bloc) { res[e] = { pins: c.champs.map(ch => bloc.getFieldValue(ch)), mode: 'manuel', utilisee: true }; res[e].pins.forEach(occuper); }
        });
        // Les broches d'une meme carte peuvent partager un port (elles vont au meme module) : on reserve les
        // partenaires seulement une fois la carte entierement cablee.
        let enCours = [];
        const prendre = (liste, defaut) => { const p = liste.find(x => !occupees.has(x)) || defaut; occupees.add(p); enCours.push(p); return p; };
        const finirCarte = () => { enCours.forEach(occuper); enCours = []; };
        // Regles de la carte d'extension du montage (nov. 2026, montage.js : window.montageRegles) : ports et broches de
        // la BitMaker, de la Grove Shield, de la Motor:bit ou de la DFR0548, comme le dessin. Places (ports) deja prises
        // par les autres blocs et par les cartes cablees a la main.
        const regles = window.montageRegles ? window.montageRegles() : null;
        const places = new Set();
        if (regles) [...occupees].filter(p => /^pin\d+$/.test(p) && p !== 'pin5' && p !== 'pin11')
            .forEach(p => (regles.brancher([p]).occupe || []).forEach(o => places.add(o)));
        const produit = listes => listes.reduce((acc, l) => acc.flatMap(a => l.map(v => a.concat([v]))), [[]]);
        /** Meilleure combinaison pour une carte : broches libres et distinctes, sans alerte de la carte d'extension
            (broche sans port, moteur, LED de la BitMaker...) ni port deja pris ; la moins couteuse (sur un port
            plutot qu'en pince crocodile, puis l'ordre de preference, matrice de LED en dernier). */
        const choisir = listes => {
            let meilleur = null;
            for (const choix of produit(listes)) {
                if (new Set(choix).size !== choix.length || choix.some(p => occupees.has(p))) continue;
                const r = regles.brancher(choix);
                if (r.alerte || !regles.valide(choix) || (r.occupe || []).some(o => places.has(o))) continue;
                let cout = r.note ? 50 : 0;
                choix.forEach((p, k) => { cout += listes[k].indexOf(p); });
                if (!meilleur || cout < meilleur.cout) meilleur = { cout, choix, occupe: r.occupe || [] };
            }
            return meilleur;
        };
        // Kit pergola (dec. 2026) : il arrive avec sa propre carte a prises Grove, que le montage remplace par la carte
        // d'extension choisie. Sans bloc « cabler », son brochage (P2, P1, P0) reste tant que cette carte le permet ;
        // sinon (Motor:bit : P0 = buzzer, P1 / P2 = moteurs ; BitMaker, IoT:bit, DFR0548...) cablage automatique.
        const brochageImpossible = pins => !!regles && (!!regles.brancher(pins).alerte || !regles.valide(pins));
        // Ordre fixe : le plus contraint d'abord (capteur analogique), puis le servo (P13 a P16 de preference).
        // Kit portail (dec. 2026) : meme regle que la pergola (sa carte Grove est remplacee par celle du montage).
        // Kit porte d'entree (dec. 2026) : meme regle (une entree numerique).
        ['lampbit', 'pergola', 'portail', 'porte', 'accessbit', 'stopbit']
            .flatMap(x => Array.from({ length: MAX_EXEMPLAIRES }, (y, k) => cleExemplaire(x, k + 1))).forEach(e => {
            if (res[e]) return;
            const c = CABLAGE_KITRONIK[e], base = extDeCle(e);
            const autoCarte = auto || ((base === 'pergola' || base === 'portail' || base === 'porte') && brochageImpossible(c.defaut));
            if (!autoCarte || !utilisees.includes(e)) { res[e] = { pins: c.defaut.slice(), mode: 'kitronik', utilisee: utilisees.includes(e) }; return; }
            const listes = base === 'lampbit' ? [ORDRE_AUTO_KITRONIK, ANALOGIQUES_AUTO_KITRONIK]
                         : base === 'pergola' ? [ORDRE_AUTO_KITRONIK, ORDRE_AUTO_KITRONIK, ANALOGIQUES_AUTO_KITRONIK]
                         : c.defaut.map(() => ORDRE_AUTO_KITRONIK);
            const meilleur = regles && choisir(listes);
            let pins;
            if (meilleur) {
                pins = meilleur.choix;
                pins.forEach(p => occupees.add(p));
                meilleur.occupe.forEach(o => places.add(o));
            } else {
                // Sans montage (ou sans solution) : attribution simple dans l'ordre de preference.
                pins = base === 'lampbit'
                    ? (() => { const capteur = prendre(ANALOGIQUES_AUTO_KITRONIK, 'pin1'); return [prendre(ORDRE_AUTO_KITRONIK, 'pin0'), capteur]; })()
                    : base === 'pergola'
                    ? (() => { const capteur = prendre(ANALOGIQUES_AUTO_KITRONIK, 'pin0');
                               return [prendre(ORDRE_AUTO_KITRONIK, 'pin2'), prendre(ORDRE_AUTO_KITRONIK, 'pin1'), capteur]; })()
                    : c.defaut.map(d => prendre(ORDRE_AUTO_KITRONIK, d));
                finirCarte();
            }
            res[e] = { pins, mode: 'auto', utilisee: true };
        });
        cacheCablage = { cle, res };
        return res;
    }
    // (« Cabler automatiquement » : montage.js, cablerTout, pour tous les modules, cartes Kitronik comprises.)
    /** Broches d'une carte Kitronik : bloc « cabler », sinon cablage automatique, sinon celles de Kitronik. */
    function cablageKitronik(ext) { return calculerCablageKitronik()[ext].pins.slice(); }
    function modeCablageKitronik(ext) { return calculerCablageKitronik()[ext].mode; }
    // n : numero d'exemplaire (1 par defaut ; le simulateur le passe pour les exemplaires 2 et 3)
    window.simu_kitronikBroche = (ext, i, n) => String(cablageKitronik(cleExemplaire(String(ext), n || 1))[Number(i)] || 'pin0').replace('pin', '');
    /** Nombre d'exemplaires d'un module : le plus grand numero utilise (1 a 3). */
    function nombreExemplaires(ext) {
        const res = calculerCablageKitronik();
        let nb = 1;
        for (let n = 2; n <= MAX_EXEMPLAIRES; n++) if (res[cleExemplaire(ext, n)] && res[cleExemplaire(ext, n)].utilisee) nb = n;
        return nb;
    }
    window.nombreExemplaires = nombreExemplaires;
    window.cleExemplaire = cleExemplaire;
    const suffixeAuto = cle => (modeCablageKitronik(cle) === 'auto' ? ' (cablage automatique)' : '');
    /** Code des pilotes a plusieurs exemplaires : une ligne de broches par exemplaire (_NOM, _NOM2, _NOM3, dans l'ordre des
        champs du bloc « cabler »), puis le tuple _NOMS ; matrice de LED eteinte si une broche en fait partie. */
    function lignesExemplaires(ext, nom, nb, legende, contenu) {
        const lignes = [], res = calculerCablageKitronik();
        for (let n = 1; n <= nb; n++) {
            const cle = cleExemplaire(ext, n), p = cablageKitronik(cle);
            // Numero sans aucun bloc (ex. seule la barriere 3 est utilisee) : pas de broche, pour ne rien occuper
            if (!(res[cle] && res[cle].utilisee)) { lignes.push('_' + nom + (n > 1 ? n : '') + ' = None   # ' + legende + ' ' + n + ' : inutilise'); continue; }
            matriceKitronik(p);
            lignes.push('_' + nom + (n > 1 ? n : '') + ' = (' + p.join(', ') + (p.length === 1 ? ',' : '') + ')   # ' + legende + ' ' + n +
                ' : ' + contenu + suffixeAuto(cle));
        }
        lignes.push('_' + nom + 'S = (' + Array.from({ length: nb }, (x, k) => '_' + nom + (k ? k + 1 : '')).join(', ') + (nb === 1 ? ',' : '') + ')', '');
        return lignes;
    }
    /** Numero ajoute en dernier argument des fonctions des pilotes (rien pour l'exemplaire 1 : code inchange). */
    const argNum = block => (numeroModule(block) !== '1' ? ', ' + numeroModule(block) : '');
    const argNumSeul = block => (numeroModule(block) !== '1' ? numeroModule(block) : '');
    window.cablageKitronik = cablageKitronik;
    window.cablageKitronikEtat = () => calculerCablageKitronik();
    /** Cartes vissees sur la micro:bit (brochage de Kitronik, utilisees dans le programme) : le montage les dessine
        fixees a la carte, sans fils. */
    window.kitronikVissees = () => {
        const res = calculerCablageKitronik();
        return Object.keys(res).filter(e => !/^(pergola|portail|porte)/.test(e) && res[e].mode === 'kitronik' && res[e].utilisee);   // kits TS : montage.js
    };
    /** Cartes reliees par des fils (bloc « cabler » ou cablage automatique) : le montage les dessine. */
    window.kitronikCables = () => {
        const res = calculerCablageKitronik();
        return Object.keys(res).filter(e => !/^(pergola|portail|porte)/.test(e) && res[e].mode !== 'kitronik' && res[e].utilisee).map(e => ({ ext: e, pins: res[e].pins.slice(), mode: res[e].mode }));
    };
    function matriceKitronik(broches) {
        if (broches.some(p => BROCHES_MATRICE.includes(p))) {
            importerMicrobit();
            // Dans un pilote : l'import d'un .py le retire avec les autres (sinon il revenait en « code personnalise »).
            pilote('matrice', ['# Une carte Kitronik utilise une broche de la matrice de LED : matrice eteinte', 'display.off()']);
        }
    }
    function blocCablage(type, titre, morceaux, aide) {
        Blockly.Blocks[type] = { init: function() {
            const ligne = this.appendDummyInput().appendField(titre);
            morceaux.forEach(([libelle, champ, liste, defaut]) => {
                const menu = new Blockly.FieldDropdown(liste);
                menu.setValue(defaut);
                ligne.appendField(libelle).appendField(menu, champ);
            });
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour('#6B7280');
            this.setTooltip(aide);
        }};
        P.forBlock[type] = function(block) {
            const texte = morceaux.map(([libelle, champ]) => libelle.trim() + ' P' + block.getFieldValue(champ).slice(3)).join(', ');
            const nom = titre.replace(/ :.*$/, '') + (numeroModule(block) !== '1' ? ' ' + numeroModule(block) : '');
            return 'pass  # ' + nom + ' : ' + texte + '\n';
        };
    }
    const AIDE_CABLAGE = " À poser dans « au démarrage », une seule fois. Sans ce bloc, la carte garde les broches de Kitronik. " +
        "Une broche de la matrice de LED (P3, P4, P6, P7, P9, P10) éteint la matrice. Avec la Motor:bit, éviter P0 (son buzzer), " +
        "P1, P8 (moteur M1), P2 et P12 (moteur M2).";
    // Clic droit « Cabler automatiquement (tout le programme) » : montage.js (cablerTout), pour tous les modules.
    blocCablage('stopbit_cablage', "STOP:bit : câbler",
        [["rouge sur", 'ROUGE', BROCHES_KITRONIK, 'pin0'], [" orange sur", 'ORANGE', BROCHES_KITRONIK, 'pin1'], [" vert sur", 'VERT', BROCHES_KITRONIK, 'pin2']],
        "Choisit les broches reliées aux pastilles 0 (rouge), 1 (orange) et 2 (vert) de la STOP:bit." + AIDE_CABLAGE);
    blocCablage('lampbit_cablage', "LAMP:bit : câbler",
        [["lampe sur", 'LAMPE', BROCHES_KITRONIK, 'pin0'], [" capteur de lumière sur", 'CAPTEUR', BROCHES_ANALOGIQUES_KITRONIK, 'pin1']],
        "Choisit les broches reliées aux pastilles 0 (lampe) et 1 (capteur de lumière) du LAMP:bit. Le capteur a besoin " +
        "d'une entrée analogique : P0, P1, P2, P3, P4 ou P10." + AIDE_CABLAGE);
    blocCablage('accessbit_cablage', "ACCESS:bit : câbler",
        [["servomoteur sur", 'SERVO', BROCHES_KITRONIK, 'pin0'], [" buzzer sur", 'BUZZER', BROCHES_KITRONIK, 'pin1']],
        "Choisit les broches reliées aux pastilles 0 (servomoteur de la barrière) et 1 (buzzer) de l'ACCESS:bit." + AIDE_CABLAGE);

    const COULEUR_STOPBIT = '#6B7280';
    // PLUSIEURS STOP:bit (dec. 2026) : numero du feu sur chaque bloc (champ FEU, numerotation commune a tous les modules :
    // « NUMERO D'EXEMPLAIRE », plus bas). Un programme a un seul feu garde exactement le meme code Python qu'avant.
    function piloteStopbit() {
        importerMicrobit();
        const nb = nombreExemplaires('stopbit');
        if (nb < 2) {
            const p = cablageKitronik('stopbit');
            matriceKitronik(p);
            pilote('stopbit', [
                '_STOPBIT = (' + p.join(', ') + ')   # rouge, orange, vert' + suffixeAuto('stopbit'),
                '',
                'def _stopbit_feu(rouge, orange, vert):',
                '    _STOPBIT[0].write_digital(rouge)',
                '    _STOPBIT[1].write_digital(orange)',
                '    _STOPBIT[2].write_digital(vert)',
                '',
                'def _stopbit_led(broche, etat):',
                '    broche.write_digital(1 if etat else 0)',
            ]);
            return;
        }
        pilote('stopbit', lignesExemplaires('stopbit', 'STOPBIT', nb, 'feu', 'rouge, orange, vert').concat([
            'def _stopbit_feu(rouge, orange, vert, feu=1):',
            '    broches = _STOPBITS[feu - 1]',
            '    broches[0].write_digital(rouge)',
            '    broches[1].write_digital(orange)',
            '    broches[2].write_digital(vert)',
            '',
            'def _stopbit_led(broche, etat):',
            '    broche.write_digital(1 if etat else 0)',
        ]));
    }
    const ETATS_STOPBIT = [
        ["Stop (rouge)", "1, 0, 0"],
        ["Prêt à démarrer (rouge et orange)", "1, 1, 0"],
        ["Passez (vert)", "0, 0, 1"],
        ["Prêt à s'arrêter (orange)", "0, 1, 0"],
    ];
    Blockly.Blocks['stopbit_etat'] = { init: function() {
        this.appendDummyInput().appendField("STOP:bit : mettre le feu sur")
            .appendField(new Blockly.FieldDropdown(ETATS_STOPBIT), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_STOPBIT);
        this.setTooltip("Allume les feux de la STOP:bit selon l'état choisi et éteint les autres (rouge P0, orange P1, vert P2).");
    }};
    P.forBlock['stopbit_etat'] = function(block) {
        piloteStopbit();
        return '_stopbit_feu(' + block.getFieldValue('ETAT') + argNum(block) + ')\n';
    };
    Blockly.Blocks['stopbit_led'] = { init: function() {
        this.appendDummyInput().appendField("STOP:bit : feu")
            .appendField(new Blockly.FieldDropdown([["rouge", "pin0"], ["orange", "pin1"], ["vert", "pin2"]]), "COULEUR")
            .appendField(new Blockly.FieldDropdown([["allumé", "1"], ["éteint", "0"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_STOPBIT);
        this.setTooltip("Allume ou éteint un seul feu de la STOP:bit ; les deux autres ne changent pas.");
    }};
    P.forBlock['stopbit_led'] = function(block) {
        piloteStopbit();
        // Champ COULEUR : pin0 / pin1 / pin2 = rouge / orange / vert, ramene a la broche cablee du bon feu.
        const broche = cablageKitronik(cleExemplaire('stopbit', numeroModule(block)))[Number(block.getFieldValue('COULEUR').slice(3))] || block.getFieldValue('COULEUR');
        return '_stopbit_led(' + broche + ', ' + block.getFieldValue('ETAT') + ')\n';
    };
    Blockly.Blocks['stopbit_eteindre'] = { init: function() {
        this.appendDummyInput().appendField("STOP:bit : éteindre les trois feux");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_STOPBIT);
        this.setTooltip("Éteint le rouge, l'orange et le vert.");
    }};
    P.forBlock['stopbit_eteindre'] = function(block) {
        piloteStopbit();
        return '_stopbit_feu(0, 0, 0' + argNum(block) + ')\n';
    };
    // EXTENSION ELECFREAKS IOT:BIT (nov. 2026) : carte d'extension WiFi, buzzer et horloge.
    // ======================================================================
    // Carte EF03426 (fiche produit et wiki ELECFREAKS) : module WiFi Ai-WB2-12F (ESP-12F jusqu'a la V1.4) relie a la
    // micro:bit par P8 (envoi vers le module) et P12 (reception), 115 200 bauds, commandes AT ; buzzer passif sur P0
    // (blocs Musique) ; horloge DS1307 sur l'I2C (blocs Horloge RTC Grove, meme puce) ; toutes les broches en G/V/S.
    // Commandes AT reprises de la bibliotheque MicroPython officielle (EF_Produce_MicroPython, IoTbit.py) : RESTORE, RST,
    // CWMODE=1, CWJAP ; ThingSpeak par CIPSTART + CIPSEND (GET /update) ; MQTT par MQTTUSERCFG / MQTTCONN / MQTTPUB /
    // MQTTSUB, reception +MQTTSUBRECV. L'uart est prete au module le temps de chaque echange puis rendue a l'USB
    // (comme le lecteur MP3) : un message MQTT n'est lu que pendant un echange ou une lecture (« dernier message »).
    // Non verifie sur une vraie carte. Le simulateur remplace ces fonctions (index.html : _iot_*).
    const COULEUR_IOTBIT = '#5C5C1E';   // olive des Cartes d'extension (variante A choisie par l'utilisateur, nov. 2026)
    function piloteIotbit() {
        importerMicrobit();
        pilote('iotbit', [
            '_iot_etat = {"wifi": False, "mqtt": False, "msg": "", "sujet": ""}',
            '',
            'def _iot_recu(rep):',
            '    for ligne in rep.split("\\n"):',
            '        if ligne.startswith("+MQTTSUBRECV:"):',
            '            champs = ligne[13:].strip().split(",", 3)',
            '            if len(champs) == 4:',
            '                _iot_etat["sujet"] = champs[1].strip(\'"\')',
            '                _iot_etat["msg"] = champs[3]',
            '',
            'def _iot_ligne(cmd, attente, mots):',
            '    uart.init(115200, tx=pin8, rx=pin12)',
            '    if cmd:',
            '        uart.write(cmd + "\\r\\n")',
            '    debut = running_time()',
            '    rep = ""',
            '    while running_time() - debut < attente:',
            '        if uart.any():',
            '            morceau = uart.read()',
            '            if morceau:',
            '                try:',
            '                    rep = rep + str(morceau, "utf-8")',
            '                except Exception:',
            '                    pass',
            '            if any(m in rep for m in mots):',
            '                break',
            '        sleep(10)',
            '    uart.init(115200)',
            '    _iot_recu(rep)',
            '    return rep',
            '',
            'def _iot_wifi(ssid, mdp):',
            '    _iot_ligne("AT+RESTORE", 1000, ["ready"])',
            '    _iot_ligne("AT+RST", 1000, ["ready"])',
            '    _iot_ligne("AT+CWMODE=1", 500, ["OK"])',
            '    rep = _iot_ligne(\'AT+CWJAP="\' + str(ssid) + \'","\' + str(mdp) + \'"\', 8000, ["GOT IP", "FAIL", "ERROR"])',
            '    _iot_etat["wifi"] = "GOT IP" in rep',
            '',
            'def _iot_thingspeak(cle, valeurs):',
            '    requete = "GET /update?api_key=" + str(cle)',
            '    for i in range(len(valeurs)):',
            '        if valeurs[i] is not None:',
            '            requete = requete + "&field" + str(i + 1) + "=" + str(valeurs[i])',
            '    _iot_ligne(\'AT+CIPSTART="TCP","api.thingspeak.com",80\', 3000, ["CONNECT", "ERROR"])',
            '    _iot_ligne("AT+CIPSEND=" + str(len(requete) + 2), 1000, [">"])',
            '    _iot_ligne(requete, 3000, ["SEND OK", "CLOSED", "ERROR"])',
            '',
            'def _iot_mqtt(hote, port):',
            '    ident = "easybloc" + str(running_time())',
            '    _iot_ligne(\'AT+MQTTUSERCFG=0,1,"\' + ident + \'","","",0,0,""\', 1000, ["OK", "ERROR"])',
            '    rep = _iot_ligne(\'AT+MQTTCONN=0,"\' + str(hote) + \'",\' + str(int(port)) + ",0", 5000, ["OK", "ERROR"])',
            '    _iot_etat["mqtt"] = "OK" in rep',
            '',
            'def _iot_publier(msg, sujet):',
            '    _iot_ligne(\'AT+MQTTPUB=0,"\' + str(sujet) + \'","\' + str(msg) + \'",0,0\', 1000, ["OK", "ERROR"])',
            '',
            'def _iot_abonner(sujet):',
            '    _iot_ligne(\'AT+MQTTSUB=0,"\' + str(sujet) + \'",0\', 1000, ["OK", "ERROR"])',
            '',
            'def _iot_message():',
            '    _iot_ligne("", 200, ["+MQTTSUBRECV"])',
            '    return _iot_etat["msg"]',
        ]);
    }
    const texteIot = (bloc, nom, defaut) => P.valueToCode(bloc, nom, P.ORDER_NONE) || defaut;
    Blockly.Blocks['iotbit_wifi'] = { init: function() {
        this.appendValueInput("SSID").appendField("IoT:bit : se connecter au WiFi  nom");
        this.appendValueInput("MDP").appendField("mot de passe");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Met en route le module WiFi de l'IoT:bit et le connecte au réseau (jusqu'à 8 secondes).");
    }};
    P.forBlock['iotbit_wifi'] = function(block) {
        piloteIotbit();
        return '_iot_wifi(' + texteIot(block, 'SSID', '""') + ', ' + texteIot(block, 'MDP', '""') + ')\n';
    };
    Blockly.Blocks['iotbit_wifi_ok'] = { init: function() {
        this.appendDummyInput().appendField("IoT:bit : WiFi connecté ?");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Vrai si la dernière connexion au WiFi a réussi.");
    }};
    P.forBlock['iotbit_wifi_ok'] = function() {
        piloteIotbit();
        return ['_iot_etat["wifi"]', P.ORDER_ATOMIC];
    };
    Blockly.Blocks['iotbit_thingspeak'] = { init: function() {
        this.appendValueInput("CLE").appendField("IoT:bit : envoyer à ThingSpeak  clé");
        this.appendValueInput("V1").appendField("champ 1");
        this.appendValueInput("V2").appendField("champ 2");
        this.appendValueInput("V3").appendField("champ 3");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Envoie jusqu'à 3 valeurs à un canal ThingSpeak (clé d'écriture « Write API key »). Un champ vide n'est pas envoyé.");
    }};
    P.forBlock['iotbit_thingspeak'] = function(block) {
        piloteIotbit();
        const v = ['V1', 'V2', 'V3'].map(n => P.valueToCode(block, n, P.ORDER_NONE) || 'None');
        return '_iot_thingspeak(' + texteIot(block, 'CLE', '""') + ', [' + v.join(', ') + '])\n';
    };
    Blockly.Blocks['iotbit_mqtt'] = { init: function() {
        this.appendValueInput("HOTE").appendField("IoT:bit : se connecter au serveur MQTT  hôte");
        this.appendValueInput("PORT").setCheck("Number").appendField("port");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Se connecte à un serveur (« broker ») MQTT, par exemple broker.hivemq.com sur le port 1883.");
    }};
    P.forBlock['iotbit_mqtt'] = function(block) {
        piloteIotbit();
        return '_iot_mqtt(' + texteIot(block, 'HOTE', '""') + ', ' + (P.valueToCode(block, 'PORT', P.ORDER_NONE) || '1883') + ')\n';
    };
    Blockly.Blocks['iotbit_publier'] = { init: function() {
        this.appendValueInput("MSG").appendField("IoT:bit : publier");
        this.appendValueInput("SUJET").appendField("sur le sujet");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Publie un message MQTT sur un sujet (« topic »), par exemple classe/temperature.");
    }};
    P.forBlock['iotbit_publier'] = function(block) {
        piloteIotbit();
        return '_iot_publier(' + texteIot(block, 'MSG', '""') + ', ' + texteIot(block, 'SUJET', '""') + ')\n';
    };
    Blockly.Blocks['iotbit_abonner'] = { init: function() {
        this.appendValueInput("SUJET").appendField("IoT:bit : s'abonner au sujet");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Demande au serveur MQTT d'envoyer à la carte les messages publiés sur ce sujet.");
    }};
    P.forBlock['iotbit_abonner'] = function(block) {
        piloteIotbit();
        return '_iot_abonner(' + texteIot(block, 'SUJET', '""') + ')\n';
    };
    Blockly.Blocks['iotbit_message'] = { init: function() {
        this.appendDummyInput().appendField("IoT:bit : dernier message MQTT reçu");
        this.setOutput(true, "String");
        this.setColour(COULEUR_IOTBIT);
        this.setTooltip("Dernier message reçu sur un sujet auquel la carte est abonnée (texte vide s'il n'y en a pas encore).");
    }};
    P.forBlock['iotbit_message'] = function() {
        piloteIotbit();
        return ['_iot_message()', P.ORDER_FUNCTION_CALL];
    };

    // ======================================================================
    // EXTENSION KITRONIK LAMP:BIT (nov. 2026) : lampadaire a LED et capteur de lumiere.
    // ======================================================================
    // Brochage de pxt-kitronik-lampbit : LED de la lampe = P0 (allumee au niveau haut), capteur de lumiere
    // (phototransistor) = P1 en entree analogique, 0 a 1023 ; une valeur BASSE veut dire qu'il fait sombre
    // (exemple Kitronik : lampe allumee sous 350). Le simulateur remplace les deux fonctions du pilote (lampe
    // dessinee, curseur « lumiere ambiante »).
    const COULEUR_LAMPBIT = '#6B7280';
    function piloteLampbit() {
        importerMicrobit();
        const nb = nombreExemplaires('lampbit');
        if (nb > 1) {
            pilote('lampbit', lignesExemplaires('lampbit', 'LAMPBIT', nb, 'lampadaire', 'lampe, capteur de lumiere').concat([
                'def _lampbit_lampe(etat, n=1):',
                '    _LAMPBITS[n - 1][0].write_digital(1 if etat else 0)',
                '',
                'def _lampbit_lumiere(n=1):',
                '    return _LAMPBITS[n - 1][1].read_analog()',
            ]));
            return;
        }
        const p = cablageKitronik('lampbit');
        matriceKitronik(p);
        pilote('lampbit', [
            '# Lampe ' + p[0].replace('pin', 'P') + ', capteur de lumiere ' + p[1].replace('pin', 'P') +
                (modeCablageKitronik('lampbit') === 'auto' ? ' (cablage automatique)' : ''),
            'def _lampbit_lampe(etat):',
            '    ' + p[0] + '.write_digital(1 if etat else 0)',
            '',
            'def _lampbit_lumiere():',
            '    return ' + p[1] + '.read_analog()',
        ]);
    }
    Blockly.Blocks['lampbit_lampe'] = { init: function() {
        this.appendDummyInput().appendField("LAMP:bit : lampe")
            .appendField(new Blockly.FieldDropdown([["allumée", "1"], ["éteinte", "0"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_LAMPBIT);
        this.setTooltip("Allume ou éteint la lampe du lampadaire LAMP:bit (P0).");
    }};
    P.forBlock['lampbit_lampe'] = function(block) {
        piloteLampbit();
        return '_lampbit_lampe(' + block.getFieldValue('ETAT') + argNum(block) + ')\n';
    };
    Blockly.Blocks['lampbit_lumiere'] = { init: function() {
        this.appendDummyInput().appendField("LAMP:bit : niveau de lumière");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_LAMPBIT);
        this.setTooltip("Lumière mesurée par le capteur du LAMP:bit (P1), de 0 (noir) à 1023 (très éclairé).");
    }};
    P.forBlock['lampbit_lumiere'] = function(block) {
        piloteLampbit();
        return ['_lampbit_lumiere(' + argNumSeul(block) + ')', P.ORDER_FUNCTION_CALL];
    };
    Blockly.Blocks['lampbit_sombre'] = { init: function() {
        this.appendValueInput("SEUIL").setCheck("Number").appendField("LAMP:bit : il fait sombre (lumière sous");
        this.appendDummyInput().appendField(")");
        this.setInputsInline(true);
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_LAMPBIT);
        this.setTooltip("Vrai quand la lumière mesurée (0 à 1023) est inférieure au seuil. Kitronik propose 350.");
    }};
    P.forBlock['lampbit_sombre'] = function(block) {
        piloteLampbit();
        const seuil = P.valueToCode(block, 'SEUIL', P.ORDER_RELATIONAL) || '350';
        return ['_lampbit_lumiere(' + argNumSeul(block) + ') < ' + seuil, P.ORDER_RELATIONAL];
    };

    // ======================================================================
    // EXTENSION KITRONIK ACCESS:BIT (nov. 2026) : barriere d'acces et buzzer.
    // ======================================================================
    // Brochage de pxt-kitronik-accessbit : servomoteur 180 deg de la barriere = P0 (levee = 0 deg, baissee = 90 deg ;
    // apres 1 s de mouvement, la broche repasse a 0 pour ne plus tenir le servo), buzzer = P1, note de 1025 Hz,
    // bip court 200 ms ou long 800 ms suivi d'un silence de meme duree, 1 a 10 bips. Le simulateur remplace les deux
    // fonctions du pilote (barriere dessinee, bip joue par le navigateur).
    const COULEUR_ACCESSBIT = '#6B7280';
    function piloteAccessbit() {
        importerMicrobit();
        importerModule('music');
        const nb = nombreExemplaires('accessbit');
        if (nb > 1) {
            pilote('accessbit', lignesExemplaires('accessbit', 'ACCESSBIT', nb, 'barriere', 'servomoteur, buzzer').concat([
                'def _accessbit_barriere(angle, n=1):',
                '    servo = _ACCESSBITS[n - 1][0]',
                '    servo.set_analog_period(20)',
                '    servo.write_analog(int((500 + angle * 2000 / 180) * 1023 / 20000))',
                '    sleep(1000)',
                '    servo.write_digital(0)',
                '',
                'def _accessbit_bip(duree, nombre, n=1):',
                '    for _ in range(max(1, min(10, int(nombre)))):',
                '        music.pitch(1025, duree, pin=_ACCESSBITS[n - 1][1])',
                '        sleep(duree)',
            ]));
            return;
        }
        const [servo, buzzer] = cablageKitronik('accessbit');
        matriceKitronik([servo, buzzer]);
        pilote('accessbit', [
            '# Servomoteur ' + servo.replace('pin', 'P') + ', buzzer ' + buzzer.replace('pin', 'P') +
                (modeCablageKitronik('accessbit') === 'auto' ? ' (cablage automatique)' : ''),
            'def _accessbit_barriere(angle):',
            '    ' + servo + '.set_analog_period(20)',
            '    ' + servo + '.write_analog(int((500 + angle * 2000 / 180) * 1023 / 20000))',
            '    sleep(1000)',
            '    ' + servo + '.write_digital(0)',
            '',
            'def _accessbit_bip(duree, nombre):',
            '    for _ in range(max(1, min(10, int(nombre)))):',
            '        music.pitch(1025, duree, pin=' + buzzer + ')',
            '        sleep(duree)',
        ]);
    }
    Blockly.Blocks['accessbit_barriere'] = { init: function() {
        this.appendDummyInput().appendField("ACCESS:bit :")
            .appendField(new Blockly.FieldDropdown([["lever", "0"], ["baisser", "90"]]), "POSITION")
            .appendField("la barrière");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_ACCESSBIT);
        this.setTooltip("Lève (0°) ou baisse (90°) la barrière de l'ACCESS:bit (servomoteur sur P0). Le mouvement dure 1 seconde.");
    }};
    P.forBlock['accessbit_barriere'] = function(block) {
        piloteAccessbit();
        return '_accessbit_barriere(' + block.getFieldValue('POSITION') + argNum(block) + ')\n';
    };
    Blockly.Blocks['accessbit_bip'] = { init: function() {
        this.appendValueInput("NOMBRE").setCheck("Number").appendField("ACCESS:bit :")
            .appendField(new Blockly.FieldDropdown([["bip court", "200"], ["bip long", "800"]]), "DUREE");
        this.appendDummyInput().appendField("fois");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_ACCESSBIT);
        this.setTooltip("Fait sonner le buzzer de l'ACCESS:bit (P1) de 1 à 10 fois : bip court (0,2 s) ou long (0,8 s).");
    }};
    P.forBlock['accessbit_bip'] = function(block) {
        piloteAccessbit();
        const nombre = P.valueToCode(block, 'NOMBRE', P.ORDER_NONE) || '1';
        return '_accessbit_bip(' + block.getFieldValue('DUREE') + ', ' + nombre + argNum(block) + ')\n';
    };

    // ======================================================================
    // EXTENSION TECHNOLOGIE SERVICES : KIT PERGOLA MICRO:BIT (dec. 2026, ref. 277922 / 277925)
    // ======================================================================
    // Pergola en bois a 4 lames orientables (servomoteur SG90), ruban de 10 LED (WS2812, sur le mur de la maison) et
    // capteur d'eau (pistes, sortie analogique), sur une carte d'extension a prises Grove. Brochage par defaut, choisi
    // avec l'utilisateur : servomoteur P2 et ruban P1 comme le programme MakeCode du kit (la notice, elle, branche le
    // servo sur P0), capteur de pluie P0 (broche non indiquee dans la notice). Lames : fermees a 0 deg, ouvertes a 85 deg
    // (valeurs du programme du kit). Le mode « RGB » de neopixel dans MakeCode est l'ordre GRB habituel : le module
    // neopixel de MicroPython convient tel quel. Un bloc « cabler », facultatif, change les broches.
    // Le simulateur remplace les fonctions du pilote (index.html, _pergola_*) et dessine la pergola (dessinerPergola).
    const COULEUR_PERGOLA = '#C2410C';
    const CABLAGE_PERGOLA_DEFAUT = ['pin2', 'pin1', 'pin0'];   // servomoteur, ruban de LED, capteur de pluie
    const SEUIL_PLUIE_PERGOLA = 300;                            // « il pleut » : niveau d'eau au-dessus de ce seuil
    /** Broches du kit pergola : bloc « Pergola : câbler », sinon brochage du kit (P2, P1, P0), sinon cablage automatique
        quand la carte d'extension du montage ne le permet pas (calculerCablageKitronik). */
    // n : numero d'exemplaire (plusieurs pergolas, dec. 2026)
    function cablagePergola(n) {
        try { return cablageKitronik(cleExemplaire('pergola', n || 1)); } catch (erreur) { return CABLAGE_PERGOLA_DEFAUT.slice(); }
    }
    window.cablagePergola = cablagePergola;
    window.modeCablagePergola = n => modeCablageKitronik(cleExemplaire('pergola', n || 1));
    window.simu_pergolaBroche = (i, n) => String(cablagePergola(n)[Number(i)] || 'pin0').replace('pin', '');
    function pilotePergola() {
        importerMicrobit();
        importerModule('neopixel');
        const nb = nombreExemplaires('pergola');
        if (nb > 1) {
            pilote('pergola', ['# Kits pergola Technologie Services'].concat(
                lignesExemplaires('pergola', 'PERGOLA', nb, 'pergola', 'servomoteur, ruban de 10 LED, capteur de pluie'), [
                '_pergola_rubans = [neopixel.NeoPixel(p[1], 10) if p else None for p in _PERGOLAS]',
                '',
                'def _pergola_lames(angle, n=1):',
                '    angle = max(0, min(180, int(angle)))',
                '    servo = _PERGOLAS[n - 1][0]',
                '    servo.set_analog_period(20)',
                '    servo.write_analog(int((500 + angle * 2000 / 180) * 1023 / 20000))',
                '',
                'def _pergola_rvb(couleur):',
                '    return ((couleur >> 16) & 255, (couleur >> 8) & 255, couleur & 255)',
                '',
                'def _pergola_eclairage(couleur, n=1):',
                '    _pergola_rubans[n - 1].fill(_pergola_rvb(couleur))',
                '    _pergola_rubans[n - 1].show()',
                '',
                'def _pergola_led(numero, couleur, n=1):',
                '    i = int(numero) - 1',
                '    if 0 <= i < 10:',
                '        _pergola_rubans[n - 1][i] = _pergola_rvb(couleur)',
                '        _pergola_rubans[n - 1].show()',
                '',
                'def _pergola_eteindre(n=1):',
                '    _pergola_rubans[n - 1].clear()',
                '',
                'def _pergola_eau(n=1):',
                '    return _PERGOLAS[n - 1][2].read_analog()',
            ]));
            return;
        }
        const [servo, led, pluie] = cablagePergola();
        matriceKitronik([servo, led, pluie]);
        pilote('pergola', [
            '# Kit pergola Technologie Services : servomoteur ' + servo.replace('pin', 'P') + ', ruban de 10 LED ' +
                led.replace('pin', 'P') + ', capteur de pluie ' + pluie.replace('pin', 'P') +
                (modeCablageKitronik('pergola') === 'auto' ? ' (cablage automatique)' : ''),
            '_pergola_ruban = neopixel.NeoPixel(' + led + ', 10)',
            '',
            'def _pergola_lames(angle):',
            '    angle = max(0, min(180, int(angle)))',
            '    ' + servo + '.set_analog_period(20)',
            '    ' + servo + '.write_analog(int((500 + angle * 2000 / 180) * 1023 / 20000))',
            '',
            'def _pergola_rvb(couleur):',
            '    return ((couleur >> 16) & 255, (couleur >> 8) & 255, couleur & 255)',
            '',
            'def _pergola_eclairage(couleur):',
            '    _pergola_ruban.fill(_pergola_rvb(couleur))',
            '    _pergola_ruban.show()',
            '',
            'def _pergola_led(numero, couleur):',
            '    n = int(numero) - 1',
            '    if 0 <= n < 10:',
            '        _pergola_ruban[n] = _pergola_rvb(couleur)',
            '        _pergola_ruban.show()',
            '',
            'def _pergola_eteindre():',
            '    _pergola_ruban.clear()',
            '',
            'def _pergola_eau():',
            '    return ' + pluie + '.read_analog()',
        ]);
    }
    Blockly.Blocks['pergola_lames'] = { init: function() {
        this.appendDummyInput().appendField("Pergola :")
            .appendField(new Blockly.FieldDropdown([["ouvrir", "85"], ["fermer", "0"]]), "POSITION")
            .appendField("les lames");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Ouvre (85°) ou ferme (0°) les lames de la pergola, actionnées par le servomoteur (P2).");
    }};
    P.forBlock['pergola_lames'] = function(block) {
        pilotePergola();
        return '_pergola_lames(' + block.getFieldValue('POSITION') + argNum(block) + ')\n';
    };
    Blockly.Blocks['pergola_angle'] = { init: function() {
        this.appendValueInput("ANGLE").setCheck("Number").appendField("Pergola : orienter les lames à");
        this.appendDummyInput().appendField("°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Incline les lames de 0° (fermées) à 85° (ouvertes) ; le servomoteur accepte 0 à 180°.");
    }};
    P.forBlock['pergola_angle'] = function(block) {
        pilotePergola();
        return '_pergola_lames(' + (P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '0') + argNum(block) + ')\n';
    };
    Blockly.Blocks['pergola_eclairage'] = { init: function() {
        this.appendDummyInput().appendField("Pergola : éclairage en").appendField(menuCouleur(), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Allume les 10 LED du ruban (P1) dans la couleur choisie.");
    }};
    P.forBlock['pergola_eclairage'] = function(block) {
        pilotePergola();
        return '_pergola_eclairage(' + block.getFieldValue('COULEUR') + argNum(block) + ')\n';
    };
    Blockly.Blocks['pergola_led'] = { init: function() {
        this.appendValueInput("NUMERO").setCheck("Number").appendField("Pergola : LED n°");
        this.appendDummyInput().appendField("en").appendField(menuCouleur(), "COULEUR");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Allume une seule LED du ruban, numérotée de 1 à 10 ; les autres gardent leur couleur.");
    }};
    P.forBlock['pergola_led'] = function(block) {
        pilotePergola();
        return '_pergola_led(' + (P.valueToCode(block, 'NUMERO', P.ORDER_NONE) || '1') + ', ' + block.getFieldValue('COULEUR') + argNum(block) + ')\n';
    };
    Blockly.Blocks['pergola_eteindre'] = { init: function() {
        this.appendDummyInput().appendField("Pergola : éteindre l'éclairage");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Éteint les 10 LED du ruban.");
    }};
    P.forBlock['pergola_eteindre'] = function(block) {
        pilotePergola();
        return '_pergola_eteindre(' + argNumSeul(block) + ')\n';
    };
    Blockly.Blocks['pergola_pluie'] = { init: function() {
        this.appendDummyInput().appendField("Pergola : il pleut");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Vrai quand le capteur de pluie (P0) est mouillé : niveau d'eau au-dessus de " + SEUIL_PLUIE_PERGOLA + ".");
    }};
    P.forBlock['pergola_pluie'] = function(block) {
        pilotePergola();
        return ['_pergola_eau(' + argNumSeul(block) + ') > ' + SEUIL_PLUIE_PERGOLA, P.ORDER_RELATIONAL];
    };
    Blockly.Blocks['pergola_eau'] = { init: function() {
        this.appendDummyInput().appendField("Pergola : niveau d'eau");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Mesure du capteur de pluie (P0), de 0 (sec) à 1023 (très mouillé).");
    }};
    P.forBlock['pergola_eau'] = function(block) {
        pilotePergola();
        return ['_pergola_eau(' + argNumSeul(block) + ')', P.ORDER_FUNCTION_CALL];
    };
    Blockly.Blocks['pergola_cablage'] = { init: function() {
        const menu = (liste, defaut) => { const m = new Blockly.FieldDropdown(liste); m.setValue(defaut); return m; };
        this.appendDummyInput().appendField("Pergola : câbler").appendField("servomoteur sur").appendField(menu(BROCHES_KITRONIK, 'pin2'), 'SERVO')
            .appendField(" LED sur").appendField(menu(BROCHES_KITRONIK, 'pin1'), 'LED')
            .appendField(" capteur de pluie sur").appendField(menu(BROCHES_ANALOGIQUES_KITRONIK, 'pin0'), 'PLUIE');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PERGOLA);
        this.setTooltip("Facultatif, dans « au démarrage » : sans ce bloc, servomoteur P2, LED P1 et capteur de pluie P0. " +
            "Le capteur a besoin d'une entrée analogique (P0, P1, P2, P3, P4 ou P10).");
    }};
    P.forBlock['pergola_cablage'] = function(block) {
        const p = c => 'P' + block.getFieldValue(c).slice(3);
        return 'pass  # Pergola' + (numeroModule(block) !== '1' ? ' ' + numeroModule(block) : '') + ' : servomoteur ' + p('SERVO') + ', LED ' + p('LED') + ', capteur de pluie ' + p('PLUIE') + '\n';
    };

    // ======================================================================
    // EXTENSION TECHNOLOGIE SERVICES : KIT PORTAIL A BRAS ARTICULE (dec. 2026, ref. 277914 / 277939, pieces 3D 277940)
    // ======================================================================
    // Un servomoteur SG90 (Grove) entraine un pignon de 16 dents, qui fait tourner un grand secteur dente ; le bras du
    // secteur pousse le vantail par une biellette. Shield Grove micro:bit V2, servomoteur sur P0 (notice). Programme
    // MakeCode du kit : bouton A -> servomoteur a 175 deg, bouton B -> 0 deg (175 ouvre, 0 ferme : a verifier sur le kit).
    // Le servo ne renvoie pas sa position : le pilote retient le dernier angle demande (_portail_a).
    // Le simulateur remplace les fonctions du pilote (index.html, _portail_*) et anime la vue 3D (portail-3d.js).
    const COULEUR_PORTAIL = '#C2410C';
    const CABLAGE_PORTAIL_DEFAUT = ['pin0'];
    const ANGLE_PORTAIL_OUVERT = 175;
    function cablagePortail(n) {
        try { return cablageKitronik(cleExemplaire('portail', n || 1)); } catch (erreur) { return CABLAGE_PORTAIL_DEFAUT.slice(); }
    }
    window.cablagePortail = cablagePortail;
    window.modeCablagePortail = n => modeCablageKitronik(cleExemplaire('portail', n || 1));
    window.simu_portailBroche = n => String(cablagePortail(n)[0] || 'pin0').replace('pin', '');
    function pilotePortail() {
        importerMicrobit();
        const nb = nombreExemplaires('portail');
        if (nb > 1) {
            pilote('portail', ['# Kits portail a bras articule Technologie Services'].concat(
                lignesExemplaires('portail', 'PORTAIL', nb, 'portail', 'servomoteur'), [
                '_portail_a = [0] * ' + nb,
                '',
                'def _portail_servo(angle, n=1):',
                '    _portail_a[n - 1] = max(0, min(180, int(angle)))',
                '    servo = _PORTAILS[n - 1][0]',
                '    servo.set_analog_period(20)',
                '    servo.write_analog(int((500 + _portail_a[n - 1] * 2000 / 180) * 1023 / 20000))',
                '',
                'def _portail_angle(n=1):',
                '    return _portail_a[n - 1]',
            ]));
            return;
        }
        const [servo] = cablagePortail();
        matriceKitronik([servo]);
        pilote('portail', [
            '# Kit portail a bras articule Technologie Services : servomoteur ' + servo.replace('pin', 'P') +
                (modeCablageKitronik('portail') === 'auto' ? ' (cablage automatique)' : ''),
            '_portail_a = 0',
            '',
            'def _portail_servo(angle):',
            '    global _portail_a',
            '    _portail_a = max(0, min(180, int(angle)))',
            '    ' + servo + '.set_analog_period(20)',
            '    ' + servo + '.write_analog(int((500 + _portail_a * 2000 / 180) * 1023 / 20000))',
            '',
            'def _portail_angle():',
            '    return _portail_a',
        ]);
    }
    Blockly.Blocks['portail_mouvement'] = { init: function() {
        this.appendDummyInput().appendField("Portail :")
            .appendField(new Blockly.FieldDropdown([["ouvrir", String(ANGLE_PORTAIL_OUVERT)], ["fermer", "0"]]), "POSITION")
            .appendField("le portail");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PORTAIL);
        this.setTooltip("Ouvre (servomoteur à 175°) ou ferme (0°) le portail. Ce sont les angles du programme du kit.");
    }};
    P.forBlock['portail_mouvement'] = function(block) {
        pilotePortail();
        return '_portail_servo(' + block.getFieldValue('POSITION') + argNum(block) + ')\n';
    };
    Blockly.Blocks['portail_angle'] = { init: function() {
        this.appendValueInput("ANGLE").setCheck("Number").appendField("Portail : servomoteur à");
        this.appendDummyInput().appendField("°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PORTAIL);
        this.setTooltip("Tourne le servomoteur du portail à l'angle voulu (0 à 180°) : 0° portail fermé, 175° portail ouvert.");
    }};
    P.forBlock['portail_angle'] = function(block) {
        pilotePortail();
        return '_portail_servo(' + (P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '0') + argNum(block) + ')\n';
    };
    Blockly.Blocks['portail_ouvert'] = { init: function() {
        this.appendDummyInput().appendField("Portail : ouvert");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_PORTAIL);
        this.setTooltip("Vrai quand le dernier angle demandé au servomoteur est d'au moins 90° (portail à moitié ouvert ou plus).");
    }};
    P.forBlock['portail_ouvert'] = function(block) {
        pilotePortail();
        return ['_portail_angle(' + argNumSeul(block) + ') >= 90', P.ORDER_RELATIONAL];
    };
    Blockly.Blocks['portail_angle_valeur'] = { init: function() {
        this.appendDummyInput().appendField("Portail : angle du servomoteur");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_PORTAIL);
        this.setTooltip("Dernier angle demandé au servomoteur du portail (0 à 180°).");
    }};
    P.forBlock['portail_angle_valeur'] = function(block) {
        pilotePortail();
        return ['_portail_angle(' + argNumSeul(block) + ')', P.ORDER_FUNCTION_CALL];
    };
    Blockly.Blocks['portail_cablage'] = { init: function() {
        const m = new Blockly.FieldDropdown(BROCHES_KITRONIK); m.setValue('pin0');
        this.appendDummyInput().appendField("Portail : câbler").appendField("servomoteur sur").appendField(m, 'SERVO');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PORTAIL);
        this.setTooltip("Facultatif, dans « au démarrage » : sans ce bloc, le servomoteur est sur P0, comme sur la notice du kit.");
    }};
    P.forBlock['portail_cablage'] = function(block) {
        return 'pass  # Portail' + (numeroModule(block) !== '1' ? ' ' + numeroModule(block) : '') + ' : servomoteur P' + block.getFieldValue('SERVO').slice(3) + '\n';
    };

    // ======================================================================
    // EXTENSION TECHNOLOGIE SERVICES : KIT SYSTEME DOMOTIQUE PORTE D'ENTREE (dec. 2026, ref. 277864 / 277867)
    // ======================================================================
    // Mur et porte imprimes en 3D, Shield Grove micro:bit V2, capteur de mouvement PIR Grove (prise P1/P15 sur la notice ;
    // le programme MakeCode du kit lit P0, d'ou le bloc « cabler »), aimant colle dans le coin de la porte. Il n'y a pas
    // d'ILS : la boussole de la micro:bit mesure le champ de l'aimant, porte fermee quand il depasse 100 µT sur l'axe x
    // (programme du kit : input.magneticForce(Dimension.X) > 100). MicroPython donne compass.get_x() en nanotesla.
    // Le simulateur remplace les fonctions du pilote (index.html, _porte_*) : boutons Fermee / Ouverte et Passage.
    const COULEUR_PORTE = '#C2410C';
    const CABLAGE_PORTE_DEFAUT = ['pin1'];
    const SEUIL_AIMANT_PORTE = 100;
    function cablagePorte(n) {
        try { return cablageKitronik(cleExemplaire('porte', n || 1)); } catch (erreur) { return CABLAGE_PORTE_DEFAUT.slice(); }
    }
    window.cablagePorte = cablagePorte;
    window.modeCablagePorte = n => modeCablageKitronik(cleExemplaire('porte', n || 1));
    window.simu_porteBroche = n => String(cablagePorte(n)[0] || 'pin1').replace('pin', '');
    function pilotePorte() {
        importerMicrobit();
        const nb = nombreExemplaires('porte');
        if (nb > 1) {
            // La boussole ne mesure que l'aimant de la porte 1 (la seule pres de la micro:bit)
            pilote('porte', ["# Kits porte d'entree Technologie Services ; aimant de la porte 1 mesure par la boussole"].concat(
                lignesExemplaires('porte', 'PORTE', nb, 'porte', 'detecteur de mouvement'), [
                'def _porte_mouvement(n=1):',
                '    return _PORTES[n - 1][0].read_digital() == 1',
                '',
                'def _porte_force():',
                '    return compass.get_x() / 1000',
            ]));
            return;
        }
        const [pir] = cablagePorte();
        matriceKitronik([pir]);
        pilote('porte', [
            "# Kit porte d'entree Technologie Services : detecteur de mouvement " + pir.replace('pin', 'P') +
                (modeCablageKitronik('porte') === 'auto' ? ' (cablage automatique)' : '') + ", aimant mesure par la boussole",
            'def _porte_mouvement():',
            '    return ' + pir + '.read_digital() == 1',
            '',
            'def _porte_force():',
            '    return compass.get_x() / 1000',
        ]);
    }
    Blockly.Blocks['porte_fermee'] = { init: function() {
        this.appendDummyInput().appendField("Porte : fermée");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_PORTE);
        this.setTooltip("Vrai quand l'aimant de la porte est contre la micro:bit : champ magnétique de plus de 100 µT sur l'axe x. " +
            "Avec plusieurs portes, seule la porte 1 est mesurée : la micro:bit n'a qu'une boussole.");
    }};
    P.forBlock['porte_fermee'] = function() {
        pilotePorte();
        return ['_porte_force() > ' + SEUIL_AIMANT_PORTE, P.ORDER_RELATIONAL];
    };
    Blockly.Blocks['porte_force'] = { init: function() {
        this.appendDummyInput().appendField("Porte : champ de l'aimant (µT)");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_PORTE);
        this.setTooltip("Champ magnétique mesuré par la boussole de la micro:bit sur l'axe x, en microteslas (µT).");
    }};
    P.forBlock['porte_force'] = function() {
        pilotePorte();
        return ['_porte_force()', P.ORDER_FUNCTION_CALL];
    };
    Blockly.Blocks['porte_mouvement'] = { init: function() {
        this.appendDummyInput().appendField("Porte : mouvement détecté");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_PORTE);
        this.setTooltip("Vrai quand le détecteur de mouvement PIR voit passer quelqu'un devant la porte.");
    }};
    P.forBlock['porte_mouvement'] = function(block) {
        pilotePorte();
        return ['_porte_mouvement(' + argNumSeul(block) + ')', P.ORDER_FUNCTION_CALL];
    };
    Blockly.Blocks['porte_cablage'] = { init: function() {
        const m = new Blockly.FieldDropdown(BROCHES_KITRONIK); m.setValue('pin1');
        this.appendDummyInput().appendField("Porte : câbler").appendField("détecteur de mouvement sur").appendField(m, 'PIR');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_PORTE);
        this.setTooltip("Facultatif, dans « au démarrage » : sans ce bloc, le détecteur est sur P1, comme sur la notice du kit.");
    }};
    P.forBlock['porte_cablage'] = function(block) {
        return 'pass  # Porte' + (numeroModule(block) !== '1' ? ' ' + numeroModule(block) : '') + ' : detecteur de mouvement P' + block.getFieldValue('PIR').slice(3) + '\n';
    };


    // ======================================================================
    // NUMERO D'EXEMPLAIRE DES CARTES KITRONIK ET DES KITS (dec. 2026, demande de l'utilisateur : jusqu'a 3 exemplaires)
    // ======================================================================
    // Chaque bloc de ces modules recoit un menu « numero » (1 a 3 ; champ FEU pour la STOP:bit, NUM pour les autres),
    // place juste apres le nom du module : « LAMP:bit [2] : lampe ». Il n'est montre que si le programme a plusieurs
    // exemplaires de ce module (deux blocs « cabler », ou un bloc deja sur le numero 2 ou 3). Un bloc « cabler » pose a cote
    // d'un autre du meme numero prend le premier numero libre ; au-dela de trois, avertissement.
    // « Porte : fermee » et « Porte : champ de l'aimant » n'ont pas de numero : la boussole de la micro:bit ne mesure que la
    // porte 1 (choix de l'utilisateur).
    const BLOCS_SANS_NUMERO = /^porte_(fermee|force)$/;
    const extDuBloc = type => EXTS_MULTI.find(e => type.startsWith(e + '_')) || '';
    const nomChampNumero = ext => (ext === 'stopbit' ? 'FEU' : 'NUM');
    function plusieursExemplaires(ws, ext) {
        const blocs = ws.getAllBlocks(false).filter(b => extDuBloc(b.type) === ext);
        return blocs.filter(b => b.type === ext + '_cablage').length >= 2 || blocs.some(b => numeroModule(b) !== '1');
    }
    Object.keys(Blockly.Blocks).filter(t => extDuBloc(t) && !BLOCS_SANS_NUMERO.test(t)).forEach(type => {
        const init = Blockly.Blocks[type].init;
        Blockly.Blocks[type].init = function() {
            init.call(this);
            const ext = extDuBloc(type), entree = this.inputList[0];
            const i = entree ? entree.fieldRow.findIndex(ch => ch instanceof Blockly.FieldLabel) : -1;
            if (i < 0) return;
            // « LAMP:bit : lampe » -> « LAMP:bit » + numero + « : lampe » (les deux-points du nom, « LAMP:bit », restent)
            const libelle = entree.fieldRow[i], m = /^(.+?)(\s?:(?:\s.*)?)$/.exec(String(libelle.getValue()));
            const menu = new Blockly.FieldDropdown(Array.from({ length: MAX_EXEMPLAIRES }, (x, k) => [String(k + 1), String(k + 1)]));
            if (m) libelle.setValue(m[1]);
            entree.insertFieldAt(i + 1, menu, nomChampNumero(ext));
            if (m && m[2].trim()) entree.insertFieldAt(i + 2, new Blockly.FieldLabel(m[2].trim()));
            menu.setVisible(!!(window.workspace && plusieursExemplaires(window.workspace, ext)));
        };
    });
    let majNumerosPrevue = false, dernierNumeroChange = '';
    function majChampsNumeros() {
        majNumerosPrevue = false;
        const ws = window.workspace;
        if (!ws || (ws.isDragging && ws.isDragging())) return;
        EXTS_MULTI.forEach(ext => {
            const champ = nomChampNumero(ext);
            // Le bloc dont l'eleve vient de changer le numero garde son choix ; un doublon prend le premier numero libre.
            const cablages = ws.getAllBlocks(true).filter(b => b.type === ext + '_cablage')
                .sort((a, b) => (b.id === dernierNumeroChange) - (a.id === dernierNumeroChange));
            const pris = new Set();
            cablages.forEach(b => {
                let n = numeroModule(b);
                if (pris.has(n)) {
                    const libre = Array.from({ length: MAX_EXEMPLAIRES }, (x, k) => String(k + 1)).find(x => !pris.has(x));
                    if (libre) { b.setFieldValue(libre, champ); n = libre; }
                }
                pris.add(n);
            });
            const plusieurs = plusieursExemplaires(ws, ext);
            ws.getAllBlocks(false).filter(b => extDuBloc(b.type) === ext).forEach(b => {
                const f = b.getField(champ);
                if (f && f.isVisible() !== plusieurs) { f.setVisible(plusieurs); if (b.rendered) { if (b.queueRender) b.queueRender(); else b.render(); } }
            });
            ws.getAllBlocks(true).filter(b => b.type === ext + '_cablage').forEach((b, k) => {
                if (b.setWarningText) b.setWarningText(k >= MAX_EXEMPLAIRES ? "Trois exemplaires au plus : ce bloc « câbler » est ignoré." : null);
            });
        });
        dernierNumeroChange = '';
    }
    // L'espace de travail est cree plus loin (Blockly.inject) : l'ecouteur s'installe des qu'il existe.
    (function ecouterNumeros() {
        if (!window.workspace || !window.workspace.addChangeListener) { setTimeout(ecouterNumeros, 100); return; }
        window.workspace.addChangeListener(e => {
            if (e.isUiEvent) return;
            if (e.type === Blockly.Events.BLOCK_CHANGE && (e.name === 'FEU' || e.name === 'NUM')) dernierNumeroChange = e.blockId;
            if (majNumerosPrevue) return;
            majNumerosPrevue = true;
            setTimeout(majChampsNumeros, 0);
        });
    })();

    // --- Ecran OLED 0,96" 128x64 (Grove OLED Display 0.96", SSD1315 / SSD1306, I2C 0x3C) ---
    //
    // Mode texte, sans memoire d'image (la carte V1 n'a que 16 Ko) : chaque caractere est
    // ecrit directement dans l'ecran, 21 colonnes de 6 points sur 8 lignes de 8 points.
    // Police 5x7 classique (ASCII 32 a 126), la meme que le simulateur dessine (POLICE_OLED).
    // Les accents courants sont ramenes a la lettre simple, le reste devient « ? ».

    const POLICE_OLED = [
        0x00,0x00,0x00,0x00,0x00, 0x00,0x00,0x5F,0x00,0x00, 0x00,0x07,0x00,0x07,0x00, 0x14,0x7F,0x14,0x7F,0x14,
        0x24,0x2A,0x7F,0x2A,0x12, 0x23,0x13,0x08,0x64,0x62, 0x36,0x49,0x56,0x20,0x50, 0x00,0x05,0x03,0x00,0x00,
        0x00,0x1C,0x22,0x41,0x00, 0x00,0x41,0x22,0x1C,0x00, 0x14,0x08,0x3E,0x08,0x14, 0x08,0x08,0x3E,0x08,0x08,
        0x00,0x50,0x30,0x00,0x00, 0x08,0x08,0x08,0x08,0x08, 0x00,0x60,0x60,0x00,0x00, 0x20,0x10,0x08,0x04,0x02,
        0x3E,0x51,0x49,0x45,0x3E, 0x00,0x42,0x7F,0x40,0x00, 0x42,0x61,0x51,0x49,0x46, 0x21,0x41,0x45,0x4B,0x31,
        0x18,0x14,0x12,0x7F,0x10, 0x27,0x45,0x45,0x45,0x39, 0x3C,0x4A,0x49,0x49,0x30, 0x01,0x71,0x09,0x05,0x03,
        0x36,0x49,0x49,0x49,0x36, 0x06,0x49,0x49,0x29,0x1E, 0x00,0x36,0x36,0x00,0x00, 0x00,0x56,0x36,0x00,0x00,
        0x08,0x14,0x22,0x41,0x00, 0x14,0x14,0x14,0x14,0x14, 0x00,0x41,0x22,0x14,0x08, 0x02,0x01,0x51,0x09,0x06,
        0x32,0x49,0x79,0x41,0x3E, 0x7E,0x11,0x11,0x11,0x7E, 0x7F,0x49,0x49,0x49,0x36, 0x3E,0x41,0x41,0x41,0x22,
        0x7F,0x41,0x41,0x22,0x1C, 0x7F,0x49,0x49,0x49,0x41, 0x7F,0x09,0x09,0x09,0x01, 0x3E,0x41,0x49,0x49,0x7A,
        0x7F,0x08,0x08,0x08,0x7F, 0x00,0x41,0x7F,0x41,0x00, 0x20,0x40,0x41,0x3F,0x01, 0x7F,0x08,0x14,0x22,0x41,
        0x7F,0x40,0x40,0x40,0x40, 0x7F,0x02,0x0C,0x02,0x7F, 0x7F,0x04,0x08,0x10,0x7F, 0x3E,0x41,0x41,0x41,0x3E,
        0x7F,0x09,0x09,0x09,0x06, 0x3E,0x41,0x51,0x21,0x5E, 0x7F,0x09,0x19,0x29,0x46, 0x46,0x49,0x49,0x49,0x31,
        0x01,0x01,0x7F,0x01,0x01, 0x3F,0x40,0x40,0x40,0x3F, 0x1F,0x20,0x40,0x20,0x1F, 0x3F,0x40,0x38,0x40,0x3F,
        0x63,0x14,0x08,0x14,0x63, 0x07,0x08,0x70,0x08,0x07, 0x61,0x51,0x49,0x45,0x43, 0x00,0x7F,0x41,0x41,0x00,
        0x02,0x04,0x08,0x10,0x20, 0x00,0x41,0x41,0x7F,0x00, 0x04,0x02,0x01,0x02,0x04, 0x40,0x40,0x40,0x40,0x40,
        0x00,0x01,0x02,0x04,0x00, 0x20,0x54,0x54,0x54,0x78, 0x7F,0x48,0x44,0x44,0x38, 0x38,0x44,0x44,0x44,0x20,
        0x38,0x44,0x44,0x48,0x7F, 0x38,0x54,0x54,0x54,0x18, 0x08,0x7E,0x09,0x01,0x02, 0x0C,0x52,0x52,0x52,0x3E,
        0x7F,0x08,0x04,0x04,0x78, 0x00,0x44,0x7D,0x40,0x00, 0x20,0x40,0x44,0x3D,0x00, 0x7F,0x10,0x28,0x44,0x00,
        0x00,0x41,0x7F,0x40,0x00, 0x7C,0x04,0x18,0x04,0x78, 0x7C,0x08,0x04,0x04,0x78, 0x38,0x44,0x44,0x44,0x38,
        0x7C,0x14,0x14,0x14,0x08, 0x08,0x14,0x14,0x18,0x7C, 0x7C,0x08,0x04,0x04,0x08, 0x48,0x54,0x54,0x54,0x20,
        0x04,0x3F,0x44,0x40,0x20, 0x3C,0x40,0x40,0x20,0x7C, 0x1C,0x20,0x40,0x20,0x1C, 0x3C,0x40,0x30,0x40,0x3C,
        0x44,0x28,0x10,0x28,0x44, 0x0C,0x50,0x50,0x50,0x3C, 0x44,0x64,0x54,0x4C,0x44, 0x00,0x08,0x36,0x41,0x00,
        0x00,0x00,0x7F,0x00,0x00, 0x00,0x41,0x36,0x08,0x00, 0x10,0x08,0x08,0x10,0x08,
    ];
    window.POLICE_OLED = POLICE_OLED;
    // Accents courants -> lettre simple (meme table dans le pilote et dans le simulateur).
    const OLED_ACCENTS = 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ';
    const OLED_SANS_ACCENTS = 'aaaeeeeiioouuucAAAEEEEIIOOUUUC';
    window.oledAscii = function (texte) {
        return Array.from(String(texte)).map(c => {
            const i = OLED_ACCENTS.indexOf(c);
            if (i >= 0) c = OLED_SANS_ACCENTS[i];
            const o = c.charCodeAt(0);
            return o >= 32 && o <= 126 ? c : '?';
        }).join('');
    };

    function piloteOled() {
        importerMicrobit();
        piloteRegistre();
        const octets = POLICE_OLED.map(o => '\\x' + o.toString(16).padStart(2, '0')).join('');
        const lignesPolice = [];
        for (let i = 0; i < octets.length; i += 80) lignesPolice.push("    b'" + octets.slice(i, i + 80) + "'");
        pilote('oled', [
            '_OLED_POLICE = (',
            ...lignesPolice,
            ')',
            '_OLED_ACCENTS = "' + OLED_ACCENTS + '"',
            '_OLED_SANS = "' + OLED_SANS_ACCENTS + '"',
            '',
            'def _oled_ascii(texte):',
            '    r = ""',
            '    for c in texte:',
            '        i = _OLED_ACCENTS.find(c)',
            '        if i >= 0:',
            '            c = _OLED_SANS[i]',
            '        r += c if 32 <= ord(c) <= 126 else "?"',
            '    return r',
            '',
            'class _EcranOLED:',
            '    ADR = 0x3C',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        for c in (0xAE, 0xD5, 0x80, 0xA8, 0x3F, 0xD3, 0x00, 0x40, 0x8D, 0x14, 0x20, 0x00,',
            '                  0xA1, 0xC8, 0xDA, 0x12, 0x81, 0xCF, 0xD9, 0xF1, 0xDB, 0x40, 0xA4, 0xA6, 0xAF):',
            '            self._commande(c)',
            '        self.effacer()',
            '',
            '    def _commande(self, valeur):',
            '        i2c.write(self.ADR, bytes([0x00, valeur]))',
            '',
            '    def _zone(self, x0, x1, page0, page1):',
            '        for c in (0x21, x0, x1, 0x22, page0, page1):',
            '            self._commande(c)',
            '',
            '    def effacer(self):',
            '        self._zone(0, 127, 0, 7)',
            '        vide = bytearray(17)',
            '        vide[0] = 0x40',
            '        for i in range(64):',
            '            i2c.write(self.ADR, vide)',
            '',
            '    def texte(self, message, x, y):',
            '        x = max(0, min(20, int(x)))',
            '        y = max(0, min(7, int(y)))',
            '        s = _oled_ascii(str(message))[:21 - x]',
            '        if not s:',
            '            return',
            '        self._zone(x * 6, x * 6 + len(s) * 6 - 1, y, y)',
            '        d = bytearray(1 + 6 * len(s))',
            '        d[0] = 0x40',
            '        for i in range(len(s)):',
            '            o = (ord(s[i]) - 32) * 5',
            '            for k in range(5):',
            '                d[1 + 6 * i + k] = _OLED_POLICE[o + k]',
            '        i2c.write(self.ADR, d)',
            '',
            'def _grove_oled():',
            '    return _grove_obj("oled", _EcranOLED)',
        ]);
    }

    Blockly.Blocks['grove_oled_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser l'écran OLED 0,96\"");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Adresse I²C 0x3C. Facultatif : l'écran s'initialise à la première utilisation.");
    }};
    P.forBlock['grove_oled_init'] = function(block) {
        piloteOled();
        return '_grove_objets["oled"] = _EcranOLED()\n';
    };

    Blockly.Blocks['grove_oled_texte'] = { init: function() {
        this.appendValueInput("TEXTE").appendField("OLED : afficher");
        this.appendValueInput("X").setCheck("Number").appendField("en colonne");
        this.appendValueInput("Y").setCheck("Number").appendField("ligne");
        this.setInputsInline(false);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Colonne de 0 à 20, ligne de 0 à 7 (21 caractères sur 8 lignes).");
    }};
    P.forBlock['grove_oled_texte'] = function(block) {
        piloteOled();
        const x = P.valueToCode(block, 'X', P.ORDER_NONE) || '0';
        const y = P.valueToCode(block, 'Y', P.ORDER_NONE) || '0';
        return '_grove_oled().texte(' + versTexte(block, 'TEXTE') + ', ' + x + ', ' + y + ')\n';
    };

    Blockly.Blocks['grove_oled_effacer'] = { init: function() {
        this.appendDummyInput().appendField("OLED : effacer l'écran");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_oled_effacer'] = function(block) {
        piloteOled();
        return '_grove_oled().effacer()\n';
    };

    // ======================================================================
    // DEUXIEME LOT GROVE (oct. 2026) : barre de LED, BMP280, SGP30, horloge
    // temps reel, pilote 16 servos. Meme principe que le premier lot : chaque
    // module passe par une classe ou une fonction de pilote a son nom, que le
    // simulateur remplace par ses commandes (index.html).
    // ======================================================================

    // Ports Grove a deux broches (carte d'extension Grove pour micro:bit) : broche jaune / broche blanche.
    const PORTS_GROVE = [
        ["P0 / P14", "pin0, pin14"], ["P1 / P15", "pin1, pin15"], ["P2 / P16", "pin2, pin16"], ["P8 / P12", "pin8, pin12"]
    ];

    // --- Barre de 10 LED (Grove LED Bar v2.0, puce MY9221, liaison donnees + horloge) ---
    //
    // Protocole repris de la bibliotheque Seeed (Grove_LED_Bar) : 16 bits de commande (0), puis 16 bits par
    // sortie (10 LED + 2 inutilisees), l'horloge CHANGE d'etat a chaque bit ; verrouillage par 4 impulsions
    // sur la ligne de donnees apres un temps au repos. Broche jaune = donnees (DI), blanche = horloge (DCKI).

    function piloteBarreLed() {
        importerMicrobit();
        piloteRegistre();
        pilote('barreled', [
            'class _BarreLED:',
            '    def __init__(self, donnee, horloge):',
            '        self.d = donnee',
            '        self.h = horloge',
            '        self.etat_h = 0',
            '        self.h.write_digital(0)',
            '        self.leds = [0] * 10',
            '        self._afficher()',
            '',
            '    def _envoyer(self, valeur):',
            '        for i in range(16):',
            '            self.d.write_digital((valeur >> (15 - i)) & 1)',
            '            self.etat_h = 1 - self.etat_h',
            '            self.h.write_digital(self.etat_h)',
            '',
            '    def _afficher(self):',
            '        self._envoyer(0)',
            '        for i in range(10):',
            '            self._envoyer(0xFF if self.leds[i] else 0)',
            '        self._envoyer(0)',
            '        self._envoyer(0)',
            '        self.d.write_digital(0)',
            '        sleep(1)',
            '        for i in range(4):',
            '            self.d.write_digital(1)',
            '            self.d.write_digital(0)',
            '',
            '    def niveau(self, n):',
            '        n = max(0, min(10, int(n)))',
            '        self.leds = [1 if i < n else 0 for i in range(10)]',
            '        self._afficher()',
            '',
            '    def led(self, numero, etat):',
            '        numero = int(numero)',
            '        if 1 <= numero <= 10:',
            '            self.leds[numero - 1] = 1 if etat else 0',
            '            self._afficher()',
            '',
            'def _grove_barre(donnee, horloge):',
            '    return _grove_obj("barre" + str(id(donnee)), lambda: _BarreLED(donnee, horloge))',
        ]);
    }

    Blockly.Blocks['grove_barre_niveau'] = { init: function() {
        this.appendValueInput("NIVEAU").setCheck("Number").appendField("barre de LED sur")
            .appendField(champPortGrove(), "PORT").appendField("niveau");
        this.appendDummyInput().appendField("(0 à 10)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Allume les LED de la barre de 1 jusqu'au niveau indiqué (0 : toutes éteintes, 10 : toutes allumées).");
    }};
    P.forBlock['grove_barre_niveau'] = function(block) {
        piloteBarreLed();
        return '_grove_barre(' + block.getFieldValue('PORT') + ').niveau(' +
               (P.valueToCode(block, 'NIVEAU', P.ORDER_NONE) || '0') + ')\n';
    };

    Blockly.Blocks['grove_barre_led'] = { init: function() {
        this.appendValueInput("LED").setCheck("Number").appendField("barre de LED sur")
            .appendField(champPortGrove(), "PORT").appendField("LED n°");
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([["allumée", "1"], ["éteinte", "0"]]), "ETAT");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Allume ou éteint une seule LED de la barre (numéro de 1 à 10).");
    }};
    P.forBlock['grove_barre_led'] = function(block) {
        piloteBarreLed();
        return '_grove_barre(' + block.getFieldValue('PORT') + ').led(' +
               (P.valueToCode(block, 'LED', P.ORDER_NONE) || '1') + ', ' + block.getFieldValue('ETAT') + ')\n';
    };

    // --- Pression et temperature (Grove Barometer BMP280, I2C 0x77) ---
    //
    // Formules de compensation en virgule flottante de la fiche technique Bosch (BMP280, §8.1).

    function piloteBmp280() {
        importerMicrobit();
        piloteRegistre();
        pilote('bmp280', [
            'class _CapteurBMP280:',
            '    ADR = 0x77',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        i2c.write(self.ADR, bytes([0x88]))',
            '        c = i2c.read(self.ADR, 24)',
            '        mots = [c[2 * i] | (c[2 * i + 1] << 8) for i in range(12)]',
            '        s = lambda v: v - 65536 if v > 32767 else v',
            '        self.t = [mots[0], s(mots[1]), s(mots[2])]',
            '        self.p = [mots[3]] + [s(v) for v in mots[4:12]]',
            '        i2c.write(self.ADR, bytes([0xF5, 0x00]))',
            '        i2c.write(self.ADR, bytes([0xF4, 0x27]))      # x1 temperature, x1 pression, mode normal',
            '        sleep(10)',
            '',
            '    def _lire(self):',
            '        i2c.write(self.ADR, bytes([0xF7]))',
            '        d = i2c.read(self.ADR, 6)',
            '        adc_p = (d[0] << 12) | (d[1] << 4) | (d[2] >> 4)',
            '        adc_t = (d[3] << 12) | (d[4] << 4) | (d[5] >> 4)',
            '        T1, T2, T3 = self.t',
            '        v1 = (adc_t / 16384 - T1 / 1024) * T2',
            '        v2 = (adc_t / 131072 - T1 / 8192) ** 2 * T3',
            '        fin = v1 + v2',
            '        temperature = fin / 5120',
            '        P1, P2, P3, P4, P5, P6, P7, P8, P9 = self.p',
            '        v1 = fin / 2 - 64000',
            '        v2 = v1 * v1 * P6 / 32768 + v1 * P5 * 2',
            '        v2 = v2 / 4 + P4 * 65536',
            '        v1 = (P3 * v1 * v1 / 524288 + P2 * v1) / 524288',
            '        v1 = (1 + v1 / 32768) * P1',
            '        if v1 == 0:',
            '            return temperature, 0',
            '        p = (1048576 - adc_p - v2 / 4096) * 6250 / v1',
            '        p = p + (P9 * p * p / 2147483648 + p * P8 / 32768 + P7) / 16',
            '        return temperature, p / 100',
            '',
            '    def mesure(self, grandeur):',
            '        temperature, pression = self._lire()',
            '        if grandeur == "temperature":',
            '            return round(temperature, 1)',
            '        if grandeur == "altitude":',
            '            return round(44330 * (1 - (pression / 1013.25) ** (1 / 5.255)), 1)',
            '        return round(pression, 1)',
            '',
            'def _grove_bmp280():',
            '    return _grove_obj("bmp280", _CapteurBMP280)',
        ]);
    }

    Blockly.Blocks['grove_bmp280'] = { init: function() {
        this.appendDummyInput().appendField("BMP280 :").appendField(new Blockly.FieldDropdown([
            ["pression (hPa)", "pression"], ["température (°C)", "temperature"], ["altitude (m)", "altitude"]
        ]), "GRANDEUR");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Capteur de pression Grove BMP280 (port I²C) : pression de l'air en hectopascals, température en °C, " +
                        "ou altitude estimée en mètres (à partir d'une pression de 1013,25 hPa au niveau de la mer).");
    }};
    P.forBlock['grove_bmp280'] = function(block) {
        piloteBmp280();
        return ['_grove_bmp280().mesure("' + block.getFieldValue('GRANDEUR') + '")', P.ORDER_FUNCTION_CALL];
    };

    // --- Qualite de l'air (Grove VOC and eCO2 Gas Sensor, SGP30, I2C 0x58) ---
    //
    // Commandes Sensirion : 0x2003 demarre l'algorithme, 0x2008 mesure (reponse apres 12 ms : eCO2, CRC, COV, CRC).
    // Les 15 premieres secondes, le capteur rend 400 ppm et 0 ppb (chauffe).

    function piloteSgp30() {
        importerMicrobit();
        piloteRegistre();
        pilote('sgp30', [
            'class _CapteurSGP30:',
            '    ADR = 0x58',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        i2c.write(self.ADR, bytes([0x20, 0x03]))',
            '        sleep(10)',
            '',
            '    def mesure(self, grandeur):',
            '        i2c.write(self.ADR, bytes([0x20, 0x08]))',
            '        sleep(12)',
            '        d = i2c.read(self.ADR, 6)',
            '        if grandeur == "cov":',
            '            return (d[3] << 8) | d[4]',
            '        return (d[0] << 8) | d[1]',
            '',
            'def _grove_sgp30():',
            '    return _grove_obj("sgp30", _CapteurSGP30)',
        ]);
    }

    Blockly.Blocks['grove_sgp30'] = { init: function() {
        this.appendDummyInput().appendField("qualité de l'air SGP30 :").appendField(new Blockly.FieldDropdown([
            ["eCO₂ (ppm)", "eco2"], ["COV totaux (ppb)", "cov"]
        ]), "GRANDEUR");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Capteur de qualité de l'air Grove SGP30 (port I²C) : équivalent CO₂ en ppm ou composés organiques " +
                        "volatils en ppb. Les 15 premières secondes, il rend 400 ppm et 0 ppb (chauffe).");
    }};
    P.forBlock['grove_sgp30'] = function(block) {
        piloteSgp30();
        return ['_grove_sgp30().mesure("' + block.getFieldValue('GRANDEUR') + '")', P.ORDER_FUNCTION_CALL];
    };

    // --- Horloge temps reel (Grove RTC DS1307 ; le DS3231 a les memes registres), I2C 0x68 ---
    //
    // Registres 0 a 6 en BCD : secondes (bit 7 = horloge arretee sur le DS1307), minutes, heures (mode 24 h),
    // jour de la semaine, jour, mois, annee (00 a 99).

    function piloteRtc() {
        importerMicrobit();
        piloteRegistre();
        pilote('rtc', [
            'class _HorlogeRTC:',
            '    ADR = 0x68',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '',
            '    def regler(self, annee, mois, jour, heure, minute, seconde):',
            '        bcd = lambda v: (int(v) // 10) * 16 + int(v) % 10',
            '        i2c.write(self.ADR, bytes([0, bcd(seconde) & 0x7F, bcd(minute), bcd(heure) & 0x3F, 1,',
            '                                   bcd(jour), bcd(mois), bcd(int(annee) % 100)]))',
            '',
            '    def _lire(self):',
            '        i2c.write(self.ADR, bytes([0]))',
            '        d = i2c.read(self.ADR, 7)',
            '        dec = lambda v: (v >> 4) * 10 + (v & 0x0F)',
            '        return {"seconde": dec(d[0] & 0x7F), "minute": dec(d[1]), "heure": dec(d[2] & 0x3F),',
            '                "jour": dec(d[4]), "mois": dec(d[5] & 0x1F), "annee": 2000 + dec(d[6])}',
            '',
            '    def lire(self, champ):',
            '        return self._lire()[champ]',
            '',
            '    def texte(self):',
            '        t = self._lire()',
            '        deux = lambda v: ("0" + str(v))[-2:]',
            '        return deux(t["heure"]) + ":" + deux(t["minute"]) + ":" + deux(t["seconde"])',
            '',
            'def _grove_rtc():',
            '    return _grove_obj("rtc", _HorlogeRTC)',
        ]);
    }

    Blockly.Blocks['grove_rtc_regler'] = { init: function() {
        this.appendDummyInput().appendField("régler l'horloge au");
        this.appendValueInput("JOUR").setCheck("Number").appendField("jour");
        this.appendValueInput("MOIS").setCheck("Number").appendField("mois");
        this.appendValueInput("ANNEE").setCheck("Number").appendField("année");
        this.appendValueInput("HEURE").setCheck("Number").appendField("à");
        this.appendValueInput("MINUTE").setCheck("Number").appendField("h");
        this.appendValueInput("SECONDE").setCheck("Number").appendField("min");
        this.appendDummyInput().appendField("s");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Met l'horloge temps réel Grove (DS1307 ou DS3231) à la date et à l'heure indiquées. À faire une " +
                        "seule fois : la pile du module garde l'heure, même carte débranchée.");
    }};
    P.forBlock['grove_rtc_regler'] = function(block) {
        piloteRtc();
        const v = (nom, defaut) => P.valueToCode(block, nom, P.ORDER_NONE) || defaut;
        return '_grove_rtc().regler(' + [v('ANNEE', '2026'), v('MOIS', '1'), v('JOUR', '1'), v('HEURE', '0'),
                                        v('MINUTE', '0'), v('SECONDE', '0')].join(', ') + ')\n';
    };

    Blockly.Blocks['grove_rtc_lire'] = { init: function() {
        this.appendDummyInput().appendField("horloge :").appendField(new Blockly.FieldDropdown([
            ["heure", "heure"], ["minute", "minute"], ["seconde", "seconde"],
            ["jour", "jour"], ["mois", "mois"], ["année", "annee"]
        ]), "CHAMP");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Lit l'heure, la minute, la seconde, le jour, le mois ou l'année de l'horloge temps réel Grove.");
    }};
    P.forBlock['grove_rtc_lire'] = function(block) {
        piloteRtc();
        return ['_grove_rtc().lire("' + block.getFieldValue('CHAMP') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_rtc_texte'] = { init: function() {
        this.appendDummyInput().appendField("horloge : heure en texte (hh:mm:ss)");
        this.setOutput(true, "String");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("L'heure de l'horloge temps réel sous forme de texte, par exemple « 08:05:30 ».");
    }};
    P.forBlock['grove_rtc_texte'] = function(block) {
        piloteRtc();
        return ['_grove_rtc().texte()', P.ORDER_FUNCTION_CALL];
    };

    // --- Multiplexeur I2C Grove 8 canaux (TCA9548A, adresse 0x70 ; dec. 2026) ---
    //
    // Deux modules a la meme adresse (LCD 16x2 et LCD RGB : 0x3E) ne peuvent pas partager le bus : on les branche sur
    // deux canaux du multiplexeur. Le registre de controle du TCA9548A est un octet, un bit par canal (fiche technique
    // TI) : on n'en ouvre qu'un a la fois. Chaque canal garde ses propres modules dans _grove_objets : deux ecrans
    // identiques sur deux canaux sont deux objets, chacun initialise sur son canal.
    function piloteMultiplexeur() {
        piloteRegistre();
        pilote('multiplexeur', [
            '_MUX_CLES = ("oled", "bmp280", "sgp30", "rtc", "pca9685", "gestes", "th", "lcd", "lcdrgb", "couleur", "scd30", "scd41")',
            '_mux_etat = {"canal": None, "pile": []}',
            '_mux_tables = {}',
            '',
            'def _mux_ouvrir(canal):',
            '    if canal != _mux_etat["canal"]:',
            '        _mux_tables[_mux_etat["canal"]] = {c: _grove_objets.pop(c) for c in _MUX_CLES if c in _grove_objets}',
            '        _grove_objets.update(_mux_tables.get(canal, {}))',
            '        _mux_etat["canal"] = canal',
            '    i2c.write(0x70, bytes([0 if canal is None else 1 << canal]))',
            '',
            'def _multiplexeur(canal):',
            '    _mux_etat["pile"].append(_mux_etat["canal"])',
            '    _mux_ouvrir(canal)',
            '',
            'def _multiplexeur_fin():',
            '    _mux_ouvrir(_mux_etat["pile"].pop() if _mux_etat["pile"] else None)',
        ]);
    }

    Blockly.Blocks['grove_mux_canal'] = { init: function() {
        this.appendDummyInput()
            .appendField("sur le canal")
            .appendField(new Blockly.FieldDropdown([0, 1, 2, 3, 4, 5, 6, 7].map(n => [String(n), String(n)])), 'CANAL')
            .appendField("du multiplexeur I2C");
        this.appendStatementInput('DO');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Grove 8 Channel I2C Hub (TCA9548A, adresse 0x70) : les modules I2C utilisés ici sont branchés sur ce canal. " +
                        "Deux modules à la même adresse (deux écrans LCD) : un canal chacun.");
    }};
    P.forBlock['grove_mux_canal'] = function(block) {
        piloteMultiplexeur();
        // Les blocs contenus restent au niveau du bloc : ouvrir le canal, les executer, puis revenir au canal d'avant
        // (blocs imbriques : un canal dans un autre ; sinon multiplexeur referme).
        const dedans = P.blockToCode(block.getInputTargetBlock('DO'));
        return '_multiplexeur(' + block.getFieldValue('CANAL') + ')\n' + (typeof dedans === 'string' ? dedans : '') + '_multiplexeur_fin()\n';
    };

    // --- Pilote 16 servos (Grove 16-Channel PWM Driver, PCA9685, I2C 0x7F ; cartes Adafruit et autres : 0x40) ---
    //
    // Frequence 50 Hz : prediviseur 25 MHz / (4096 x 50) - 1 = 121. Impulsion de 500 a 2500 us comme les servos
    // sur broche ; une periode de 20 ms vaut 4096 pas.

    function pilotePca9685() {
        importerMicrobit();
        piloteRegistre();
        pilote('pca9685', [
            'class _PiloteServos:',
            '    def __init__(self, adresse=0x7F):',
            '        self.adr = adresse',
            '        i2c.init()',
            '        self._ecrire(0x00, 0x10)          # veille, pour changer la frequence',
            '        self._ecrire(0xFE, 121)           # 50 Hz',
            '        self._ecrire(0x00, 0x00)',
            '        sleep(5)',
            '        self._ecrire(0x00, 0xA0)          # redemarrage, auto-increment',
            '',
            '    def _ecrire(self, registre, valeur):',
            '        i2c.write(self.adr, bytes([registre, valeur]))',
            '',
            '    def _impulsion(self, voie, microsecondes):',
            '        pas = int(max(500, min(2500, microsecondes)) * 4096 / 20000)',
            '        i2c.write(self.adr, bytes([0x06 + 4 * voie, 0, 0, pas & 0xFF, pas >> 8]))',
            '',
            '    def angle(self, voie, angle):',
            '        voie = max(0, min(15, int(voie)))',
            '        angle = max(0, min(180, int(angle)))',
            '        self._impulsion(voie, 500 + angle * 2000 / 180)',
            '',
            '    def continu(self, voie, vitesse):',
            '        voie = max(0, min(15, int(voie)))',
            '        vitesse = max(-100, min(100, int(vitesse)))',
            '        self._impulsion(voie, 1500 + vitesse * 10)',
            '',
            'def _grove_servos():',
            '    return _grove_obj("pca9685", _PiloteServos)',
        ]);
    }

    Blockly.Blocks['grove_pca_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser le pilote 16 servos à l'adresse")
            .appendField(new Blockly.FieldDropdown([["0x7F (Grove)", "0x7F"], ["0x40 (autres cartes)", "0x40"]]), "ADRESSE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Pilote 16 servos PCA9685 (port I²C). Facultatif avec le module Grove (adresse 0x7F) ; " +
                        "indispensable avec une carte à l'adresse 0x40.");
    }};
    P.forBlock['grove_pca_init'] = function(block) {
        pilotePca9685();
        return '_grove_objets["pca9685"] = _PiloteServos(' + block.getFieldValue('ADRESSE') + ')\n';
    };

    Blockly.Blocks['grove_pca_angle'] = { init: function() {
        this.appendValueInput("VOIE").setCheck("Number").appendField("pilote 16 servos : servo n°");
        this.appendValueInput("ANGLE").setCheck("Number").appendField("à");
        this.appendDummyInput().appendField("°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Place le servomoteur branché sur la voie indiquée (0 à 15) à l'angle voulu (0 à 180°).");
    }};
    P.forBlock['grove_pca_angle'] = function(block) {
        pilotePca9685();
        return '_grove_servos().angle(' + (P.valueToCode(block, 'VOIE', P.ORDER_NONE) || '0') + ', ' +
               (P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '90') + ')\n';
    };

    Blockly.Blocks['grove_pca_continu'] = { init: function() {
        this.appendValueInput("VOIE").setCheck("Number").appendField("pilote 16 servos : servo continu n°");
        this.appendValueInput("VITESSE").setCheck("Number").appendField("à");
        this.appendDummyInput().appendField("%");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Fait tourner le servomoteur à rotation continue de la voie indiquée (0 à 15), de -100 à 100 % ; 0 = arrêt.");
    }};
    P.forBlock['grove_pca_continu'] = function(block) {
        pilotePca9685();
        return '_grove_servos().continu(' + (P.valueToCode(block, 'VOIE', P.ORDER_NONE) || '0') + ', ' +
               (P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0') + ')\n';
    };

    // --- Capteur de gestes PAJ7620 (I2C) ---
    //
    // Table d'initialisation et registres repris de la bibliotheque Seeed
    // (Gesture_PAJ7620, src/paj7620.h) : 50 registres, adresse 0x73, resultats
    // en 0x43 (8 gestes) et 0x44 (le geste « vague »).

    const GESTES_PAJ = [
        ["vers le haut", "haut"], ["vers le bas", "bas"],
        ["vers la gauche", "gauche"], ["vers la droite", "droite"],
        ["vers l'avant", "avant"], ["vers l'arrière", "arriere"],
        ["sens horaire", "horaire"], ["sens antihoraire", "antihoraire"],
        ["vague", "vague"]
    ];

    function piloteGestes() {
        importerMicrobit();
        piloteRegistre();
        pilote('paj7620', [
            '_PAJ_ADR = 0x73',
            '_PAJ_INIT = (',
            '    (0xEF, 0x00), (0x37, 0x07), (0x38, 0x17), (0x39, 0x06), (0x42, 0x01),',
            '    (0x46, 0x2D), (0x47, 0x0F), (0x48, 0x3C), (0x49, 0x00), (0x4A, 0x1E),',
            '    (0x4C, 0x20), (0x51, 0x10), (0x5E, 0x10), (0x60, 0x27), (0x80, 0x42),',
            '    (0x81, 0x44), (0x82, 0x04), (0x8B, 0x01), (0x90, 0x06), (0x95, 0x0A),',
            '    (0x96, 0x0C), (0x97, 0x05), (0x9A, 0x14), (0x9C, 0x3F), (0xA5, 0x19),',
            '    (0xCC, 0x19), (0xCD, 0x0B), (0xCE, 0x13), (0xCF, 0x64), (0xD0, 0x21),',
            '    (0xEF, 0x01), (0x02, 0x0F), (0x03, 0x10), (0x04, 0x02), (0x25, 0x01),',
            '    (0x27, 0x39), (0x28, 0x7F), (0x29, 0x08), (0x3E, 0xFF), (0x5E, 0x3D),',
            '    (0x65, 0x96), (0x67, 0x97), (0x69, 0xCD), (0x6A, 0x01), (0x6D, 0x2C),',
            '    (0x6E, 0x01), (0x72, 0x01), (0x73, 0x35), (0x77, 0x01), (0xEF, 0x00),',
            ')',
            '',
            '# bit 0 a 7 du registre 0x43, puis bit 0 du registre 0x44',
            '_PAJ_NOMS = ("haut", "bas", "gauche", "droite",',
            '             "avant", "arriere", "horaire", "antihoraire")',
            '',
            'class _CapteurGestes:',
            '    def __init__(self):',
            '        i2c.init()',
            '        # Reveil du capteur : la premiere lecture echoue souvent.',
            '        try:',
            '            i2c.write(_PAJ_ADR, bytes([0x00]))',
            '            i2c.read(_PAJ_ADR, 1)',
            '        except OSError:',
            '            pass',
            '        sleep(5)',
            '        for registre, valeur in _PAJ_INIT:',
            '            i2c.write(_PAJ_ADR, bytes([registre, valeur]))',
            '',
            '    def lire(self):',
            '        try:',
            '            i2c.write(_PAJ_ADR, bytes([0x43]))',
            '            drapeaux = i2c.read(_PAJ_ADR, 2)',
            '        except OSError:',
            '            return ""',
            '        bas = drapeaux[0]',
            '        for i in range(8):',
            '            if bas & (1 << i):',
            '                return _PAJ_NOMS[i]',
            '        if drapeaux[1] & 1:',
            '            return "vague"',
            '        return ""',
            '',
            'def _grove_gestes():',
            '    return _grove_obj("gestes", _CapteurGestes)',
        ]);
    }

    Blockly.Blocks['grove_gestes_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser le capteur de gestes");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Facultatif : le capteur s'initialise à la première lecture.");
    }};
    P.forBlock['grove_gestes_init'] = function(block) {
        piloteGestes();
        return '_grove_objets["gestes"] = _CapteurGestes()\n';
    };

    Blockly.Blocks['grove_gestes_lire'] = { init: function() {
        this.appendDummyInput().appendField("geste détecté");
        this.setOutput(true, "String");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Texte vide si aucun geste depuis la dernière lecture.");
    }};
    P.forBlock['grove_gestes_lire'] = function(block) {
        piloteGestes();
        return ['_grove_gestes().lire()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_gestes_est'] = { init: function() {
        this.appendDummyInput().appendField("le geste détecté est")
            .appendField(new Blockly.FieldDropdown(GESTES_PAJ), "GESTE");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_gestes_est'] = function(block) {
        piloteGestes();
        return ['(_grove_gestes().lire() == "' + block.getFieldValue('GESTE') + '")', P.ORDER_ATOMIC];
    };

    // ---------- Grove : modules I2C ----------
    //
    // Adresses, trames et formules reprises des bibliotheques Seeed
    // (pxt-grove : sensors/AHT20.ts, blocks/GroveLCD1602v1.ts,
    // sensors/VEML6040.ts, sensors/DRV8830.ts, sensors/SCD30.ts,
    // sensors/SCD41.ts). Meme encadrement « pilote grove » que plus haut.

    /** CRC8 Sensirion (polynome 0x31, valeur initiale 0xFF), commun à AHT20 et SCD. */
    function piloteCrc8() {
        pilote('crc8', [
            'def _grove_crc8(donnees):',
            '    crc = 0xFF',
            '    for octet in donnees:',
            '        crc ^= octet',
            '        for _ in range(8):',
            '            if crc & 0x80:',
            '                crc = ((crc << 1) ^ 0x31) & 0xFF',
            '            else:',
            '                crc = (crc << 1) & 0xFF',
            '    return crc',
        ]);
    }

    // --- Température & humidité : AHT20, et DHT20 qui embarque la même puce ---

    function piloteTempHum() {
        importerMicrobit();
        piloteRegistre();
        piloteCrc8();
        pilote('aht20', [
            'class _CapteurTH:',
            '    ADR = 0x38',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        sleep(40)',
            '        i2c.write(self.ADR, bytes([0xBE, 0x08, 0x00]))',
            '        sleep(10)',
            '',
            '    def _mesurer(self):',
            '        i2c.write(self.ADR, bytes([0xAC, 0x33, 0x00]))',
            '        sleep(80)',
            '        t = i2c.read(self.ADR, 7)',
            '        # Le 7e octet controle les 6 premiers : mesure rejetee si faux.',
            '        if _grove_crc8(t[0:6]) != t[6]:',
            '            return None',
            '        return t',
            '',
            '    def humidite(self):',
            '        t = self._mesurer()',
            '        if t is None:',
            '            return -1',
            '        brut = (t[1] << 12) + (t[2] << 4) + (t[3] >> 4)',
            '        return brut * 100 / 1048576',
            '',
            '    def temperature(self):',
            '        t = self._mesurer()',
            '        if t is None:',
            '            return -1',
            '        brut = ((t[3] & 0x0F) << 16) + (t[4] << 8) + t[5]',
            '        return brut * 200 / 1048576 - 50',
            '',
            'def _grove_th():',
            '    return _grove_obj("th", _CapteurTH)',
        ]);
    }

    Blockly.Blocks['grove_th_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser le capteur température & humidité");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("AHT20 ou DHT20 : même puce, adresse I²C 0x38. Facultatif.");
    }};
    P.forBlock['grove_th_init'] = function(block) {
        piloteTempHum();
        return '_grove_objets["th"] = _CapteurTH()\n';
    };

    Blockly.Blocks['grove_th_mesure'] = { init: function() {
        this.appendDummyInput().appendField("capteur T&H :")
            .appendField(new Blockly.FieldDropdown([
                ["température (°C)", "c"], ["température (°F)", "f"], ["humidité (%)", "h"]
            ]), "GRANDEUR");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_th_mesure'] = function(block) {
        piloteTempHum();
        const g = block.getFieldValue('GRANDEUR');
        if (g === 'h') return ['_grove_th().humidite()', P.ORDER_FUNCTION_CALL];
        if (g === 'f') return ['(_grove_th().temperature() * 9 / 5 + 32)', P.ORDER_ATOMIC];
        return ['_grove_th().temperature()', P.ORDER_FUNCTION_CALL];
    };

    // --- DHT11 et DHT22 : assembleur sur micro:bit V1, machine.time_pulse_us sur V2 (experimental) ---
    //
    // Assemblage ARM Thumb repris de rhubarbdog/microbit-dht11 (MIT), seule
    // implementation DHT11 connue pour micro:bit-MicroPython qui fonctionne
    // reellement : le protocole une-seule-broche de ces capteurs exige de
    // mesurer des impulsions de 26 a 70 microsecondes, hors de portee d'une
    // boucle Python interpretee, d'ou l'assembleur. Le DHT22 utilise le meme
    // schema de signal (mêmes durees d'impulsion), seul le decodage des 5
    // octets differe : le meme _dht_grab sert aux deux capteurs.
    //
    // Sur V2 (nRF52833 a 64 MHz contre 16 MHz pour le V1), ce meme code
    // echantillonne 4x trop vite et rate le signal. Un correctif communautaire
    // existe pour le DHT11 (multiplier le delai par 4) mais son auteur le
    // decrit lui-meme comme instable : une mesure valide toutes les ~20
    // secondes environ (issue #93, depot micropython-microbit-v2 de la
    // fondation micro:bit). Le decalage bit-a-bit ci-dessous (DHT_DECALAGE),
    // lui, n'a jamais ete revalide pour le V2 par personne.
    // Sur V2 (machine.freq() les distingue), une autre lecture prend donc le
    // relais (oct. 2026) : machine.time_pulse_us mesure la duree de chaque
    // impulsion haute (bit 0 ~27 us, bit 1 ~70 us), sans assembleur ni decalage
    // de broche ; la somme de controle ecarte une lecture fausse, jusqu'a 3
    // essais. Experimental tant qu'elle n'est pas validee sur de vraies cartes
    // et de vrais capteurs : en cas d'echec, les blocs renvoient -1, jamais une
    // valeur fausse. L'AHT20/DHT20 (I²C) reste le choix le plus sur sur V2.

    const DHT_DECALAGE = {
        pin0: 3, pin1: 2, pin2: 1, pin8: 18, pin12: 20,
        pin13: 23, pin14: 22, pin15: 21, pin16: 16
    };

    function piloteDht() {
        importerMicrobit();
        importerModule('machine');
        piloteRegistre();
        pilote('dht', [
            '@micropython.asm_thumb',
            'def _dht_birq():',
            "    cpsid('i')",
            '',
            '@micropython.asm_thumb',
            'def _dht_ubirq():',
            "    cpsie('i')",
            '',
            '# Echantillonne la broche pendant `limite` cycles et range 0/1 dans',
            '# `tampon` : c\'est la seule partie du pilote assez rapide et reguliere',
            '# pour suivre les impulsions du DHT11/DHT22. r0 = decalage bit GPIO,',
            '# r1 = tampon, r2 = limite. Ne pas modifier sans banc de mesure : un',
            '# decalage de delai casse silencieusement la lecture.',
            '@micropython.asm_thumb',
            'def _dht_grab(r0, r1, r2):',
            '    b(DEBUT)',
            '    label(DELAI)',
            '    mov(r7, 0x2d)',
            '    label(boucle_delai)',
            '    sub(r7, 1)',
            '    bne(boucle_delai)',
            '    bx(lr)',
            '    label(LIRE_BROCHE)',
            '    mov(r3, 0x50)',
            '    lsl(r3, r3, 16)',
            '    add(r3, 0x05)',
            '    lsl(r3, r3, 8)',
            '    add(r3, 0x10)',
            '    ldr(r4, [r3, 0])',
            '    mov(r3, 0x01)',
            '    lsl(r3, r0)',
            '    and_(r4, r3)',
            '    lsr(r4, r0)',
            '    bx(lr)',
            '    label(DEBUT)',
            '    mov(r5, 0x00)',
            '    label(boucle)',
            '    mov(r6, 0x00)',
            '    bl(LIRE_BROCHE)',
            '    orr(r6, r4)',
            '    bl(DELAI)',
            '    bl(LIRE_BROCHE)',
            '    lsl(r4, r4, 8)',
            '    orr(r6, r4)',
            '    bl(DELAI)',
            '    bl(LIRE_BROCHE)',
            '    lsl(r4, r4, 16)',
            '    orr(r6, r4)',
            '    bl(DELAI)',
            '    bl(LIRE_BROCHE)',
            '    lsl(r4, r4, 24)',
            '    orr(r6, r4)',
            '    bl(DELAI)',
            '    add(r1, r1, r5)',
            '    str(r6, [r1, 0])',
            '    sub(r1, r1, r5)',
            '    add(r5, r5, 4)',
            '    sub(r4, r2, r5)',
            '    bne(boucle)',
            '    mov(r0, r5)',
            '',
            '# Le tampon capture par blocs de 4 cycles compresses sur 4 octets :',
            "# on le redeplie en une liste de longueurs d'impulsions (des suites de",
            '# 1 consecutifs).',
            'def _dht_analyser(tampon):',
            '    longueurs = bytearray(50)',
            '    en_cours = 0',
            '    indice = 0',
            '    debut = True',
            '    for valeur in tampon:',
            '        if valeur == 1:',
            '            en_cours += 1',
            '        elif indice == 0 and en_cours == 0:',
            '            pass',
            '        elif debut:',
            '            en_cours = 0',
            '            debut = False',
            '        elif indice >= 50:',
            '            pass',
            '        elif en_cours > 0:',
            '            longueurs[indice] = en_cours',
            '            en_cours = 0',
            '            indice += 1',
            '    if indice == 0:',
            '        return None',
            '    resultat = bytearray(indice)',
            '    for i in range(indice):',
            '        resultat[i] = longueurs[i]',
            '    return resultat',
            '',
            "# Un bit court est un '0', un bit long est un '1' : le seuil est le",
            '# milieu entre la plus courte et la plus longue impulsion mesurees.',
            'def _dht_octets(impulsions):',
            '    plus_courte, plus_longue = 1000, 0',
            '    for l in impulsions:',
            '        if l < plus_courte: plus_courte = l',
            '        if l > plus_longue: plus_longue = l',
            '    seuil = plus_courte + (plus_longue - plus_courte) / 2',
            '    octets = bytearray(5)',
            '    indice_octet = 0',
            '    accumulateur = 0',
            '    for i, l in enumerate(impulsions):',
            '        accumulateur = (accumulateur << 1) & 0xFF',
            '        if l > seuil:',
            '            accumulateur |= 1',
            '        if (i + 1) % 8 == 0:',
            '            octets[indice_octet] = accumulateur',
            '            indice_octet += 1',
            '            accumulateur = 0',
            '    return octets',
            '',
            '# micro:bit V2 (64 MHz) : l\'assembleur ci-dessus echantillonne trop vite.',
            '# On mesure plutot la duree de chaque impulsion haute avec',
            '# machine.time_pulse_us : bit 0 = environ 27 us, bit 1 = environ 70 us.',
            '# Entre deux bits, la ligne reste basse 50 us : c\'est le temps dont la',
            '# boucle dispose pour relancer la mesure suivante (assez sur V2).',
            'def _dht_mesurer_octets_v2(broche, depart_ms):',
            '    mesure = machine.time_pulse_us',
            '    hauts = [0] * 41',
            '    import gc',
            '    gc.collect()   # pas de ramasse-miettes pendant la lecture',
            '    broche.write_digital(1)',
            '    sleep(50)',
            '    broche.write_digital(0)   # signal de depart',
            '    sleep(depart_ms)',
            '    broche.read_digital()     # la carte lache la ligne',
            '    broche.set_pull(broche.PULL_UP)',
            '    if mesure(broche, 0, 1000) < 0:   # reponse du capteur : bas ~80 us',
            '        return None',
            '    for i in range(41):   # haut ~80 us de la reponse, puis les 40 bits',
            '        hauts[i] = mesure(broche, 1, 1000)',
            '    octets = bytearray(5)',
            '    for i in range(40):',
            '        duree = hauts[i + 1]',
            '        if duree < 0:',
            '            return None   # impulsion manquee : mesure a refaire',
            '        octets[i // 8] = (octets[i // 8] << 1) | (1 if duree > 48 else 0)',
            '    if octets[4] != (octets[0] + octets[1] + octets[2] + octets[3]) & 0xFF:',
            '        return None',
            '    return octets',
            '',
            '# Commun aux deux capteurs : signal de depart, capture, verification du',
            '# nombre de bits recus. Renvoie les 5 octets bruts, ou None si la mesure',
            '# a echoue (capteur absent, bruit, ...). V2 : lecture par time_pulse_us,',
            '# jusqu\'a 3 essais (une impulsion peut etre manquee).',
            'def _dht_mesurer_octets(broche, decalage, depart_ms=20):',
            '    if machine.freq() > 20000000:',
            '        for essai in range(3):',
            '            octets = _dht_mesurer_octets_v2(broche, depart_ms)',
            '            if octets is not None:',
            '                return octets',
            '            sleep(1100)',
            '        return None',
            '    tampon = bytearray(320)',
            '    limite = (len(tampon) // 4) * 4',
            '    for i in range(limite, len(tampon)):',
            '        tampon[i] = 1',
            '    broche.write_digital(1)',
            '    sleep(50)',
            '    _dht_birq()',
            '    broche.write_digital(0)',
            '    sleep(20)',
            '    broche.set_pull(broche.PULL_UP)',
            '    capture = _dht_grab(decalage, tampon, limite)',
            '    _dht_ubirq()',
            '    if capture != limite:',
            '        return None',
            '    impulsions = _dht_analyser(tampon)',
            '    del tampon',
            '    if impulsions is None or len(impulsions) != 40:',
            '        return None',
            '    octets = _dht_octets(impulsions)',
            '    if octets[4] != (octets[0] + octets[1] + octets[2] + octets[3]) & 0xFF:',
            '        return None',
            '    return octets',
            '',
            'class _CapteurDHT11:',
            '    def __init__(self, broche, decalage):',
            '        self._p, self._d = broche, decalage',
            '        self.t, self.h = -1, -1',
            '',
            '    def _mesurer(self):',
            '        octets = _dht_mesurer_octets(self._p, self._d)',
            '        sleep(1000)   # le DHT11 refuse une nouvelle lecture avant ~1 s',
            '        if octets is None:',
            '            return False',
            '        self.t = octets[2] + octets[3] / 10',
            '        self.h = octets[0] + octets[1] / 10',
            '        return True',
            '',
            '    def temperature(self):',
            '        return self.t if self._mesurer() else -1',
            '',
            '    def humidite(self):',
            '        return self.h if self._mesurer() else -1',
            '',
            '# Meme signal que le DHT11, mais 16 bits par grandeur (dixiemes de degre',
            '# et de %) au lieu de deux octets entier+decimale : la temperature a un',
            '# bit de signe (bit de poids fort du 3e octet).',
            'class _CapteurDHT22:',
            '    def __init__(self, broche, decalage):',
            '        self._p, self._d = broche, decalage',
            '        self.t, self.h = -1, -1',
            '',
            '    def _mesurer(self):',
            '        octets = _dht_mesurer_octets(self._p, self._d, 2)   # depart : 1 a 10 ms pour le DHT22',
            '        sleep(2000)   # le DHT22 refuse une nouvelle lecture avant ~2 s',
            '        if octets is None:',
            '            return False',
            '        humidite_brute = (octets[0] << 8) | octets[1]',
            '        temperature_brute = ((octets[2] & 0x7F) << 8) | octets[3]',
            '        self.h = humidite_brute / 10',
            '        self.t = -temperature_brute / 10 if octets[2] & 0x80 else temperature_brute / 10',
            '        return True',
            '',
            '    def temperature(self):',
            '        return self.t if self._mesurer() else -1',
            '',
            '    def humidite(self):',
            '        return self.h if self._mesurer() else -1',
            '',
            'def _grove_dht11():',
            '    return _grove_obj("dht11", lambda: _CapteurDHT11(pin1, 2))',
            '',
            'def _grove_dht22():',
            '    return _grove_obj("dht22", lambda: _CapteurDHT22(pin1, 2))',
        ]);
    }

    function blocDefinirDht(type, nomCapteur, nomVariable, classe) {
        Blockly.Blocks[type] = { init: function() {
            this.appendDummyInput().appendField("définir le " + nomCapteur + " sur")
                .appendField(menuBroche(), "BROCHE");
            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(COULEUR_GROVE);
            this.setTooltip("Facultatif : sans ce bloc, le " + nomCapteur + " est pris sur P1. " +
                "Sur micro:bit V2, lecture expérimentale : -1 si la mesure échoue (voir readme.txt §7). " +
                "L'AHT20/DHT20 (I²C) reste le plus fiable.");
        }};
        P.forBlock[type] = function(block) {
            piloteDht();
            const broche = block.getFieldValue('BROCHE');
            return '_grove_objets["' + nomVariable + '"] = ' + classe + '(' + broche + ', ' + DHT_DECALAGE[broche] + ')\n';
        };
    }

    function blocMesurerDht(type, nomCapteur, accesseur) {
        Blockly.Blocks[type] = { init: function() {
            this.appendDummyInput().appendField(nomCapteur + " :")
                .appendField(new Blockly.FieldDropdown([
                    ["température (°C)", "c"], ["température (°F)", "f"], ["humidité (%)", "h"]
                ]), "GRANDEUR");
            this.setOutput(true, "Number");
            this.setColour(COULEUR_GROVE);
            this.setTooltip("Mesure du capteur (une mesure par seconde au plus pour le DHT11, toutes les 2 s pour le DHT22). " +
                "Sur micro:bit V2, lecture expérimentale : -1 si la mesure échoue, jamais une valeur fausse. " +
                "L'AHT20/DHT20 (module I²C) reste le plus fiable.");
        }};
        P.forBlock[type] = function(block) {
            piloteDht();
            const g = block.getFieldValue('GRANDEUR');
            if (g === 'h') return [accesseur + '().humidite()', P.ORDER_FUNCTION_CALL];
            if (g === 'f') return ['(' + accesseur + '().temperature() * 9 / 5 + 32)', P.ORDER_ATOMIC];
            return [accesseur + '().temperature()', P.ORDER_FUNCTION_CALL];
        };
    }

    blocDefinirDht('grove_dht11_definir', 'DHT11', 'dht11', '_CapteurDHT11');
    blocMesurerDht('grove_dht11_mesure', 'DHT11', '_grove_dht11');
    blocDefinirDht('grove_dht22_definir', 'DHT22', 'dht22', '_CapteurDHT22');
    blocMesurerDht('grove_dht22_mesure', 'DHT22', '_grove_dht22');

    // --- Écran LCD 16x2 v1 (JHD1802) ---

    function piloteLcd() {
        importerMicrobit();
        piloteRegistre();
        pilote('lcd1602', [
            'class _EcranLCD:',
            '    ADR = 0x3E',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        self.controle = 0x04',
            '        sleep(50)',
            '        self._commande(0x28)                       # 2 lignes, 5x8',
            '        self._commande(0x08 | self.controle)       # affichage allume',
            '        self._commande(0x06)                       # avance du curseur',
            '        self.effacer()',
            '',
            '    def _commande(self, valeur):',
            '        i2c.write(self.ADR, bytes([0x80, valeur]))',
            '',
            '    def _donnee(self, valeur):',
            '        i2c.write(self.ADR, bytes([0x40, valeur]))',
            '',
            '    def effacer(self):',
            '        self._commande(0x01)',
            '        sleep(2)',
            '',
            '    def allumer(self):',
            '        self.controle = self.controle | 0x04',
            '        self._commande(0x08 | self.controle)',
            '',
            '    def eteindre(self):',
            '        self.controle = self.controle & 0xFB',
            '        self._commande(0x08 | self.controle)',
            '',
            '    def texte(self, message, x, y):',
            '        x = max(0, min(15, int(x)))',
            '        y = max(0, min(1, int(y)))',
            '        self._commande((x | 0x80) if y == 0 else (x | 0xC0))',
            '        for c in str(message)[:16 - x]:',
            '            self._donnee(ord(c))',
            '',
            'def _grove_lcd():',
            '    return _grove_obj("lcd", _EcranLCD)',
        ]);
    }

    Blockly.Blocks['grove_lcd_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser l'écran LCD 16x2");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Adresse I²C 0x3E. Facultatif : l'écran s'initialise à la première utilisation.");
    }};
    P.forBlock['grove_lcd_init'] = function(block) {
        piloteLcd();
        return '_grove_objets["lcd"] = _EcranLCD()\n';
    };

    Blockly.Blocks['grove_lcd_texte'] = { init: function() {
        this.appendValueInput("TEXTE").appendField("LCD : afficher");
        this.appendValueInput("X").setCheck("Number").appendField("en x");
        this.appendValueInput("Y").setCheck("Number").appendField("y");
        this.setInputsInline(false);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("x de 0 à 15, y de 0 à 1.");
    }};
    P.forBlock['grove_lcd_texte'] = function(block) {
        piloteLcd();
        const x = P.valueToCode(block, 'X', P.ORDER_NONE) || '0';
        const y = P.valueToCode(block, 'Y', P.ORDER_NONE) || '0';
        return '_grove_lcd().texte(' + versTexte(block, 'TEXTE') + ', ' + x + ', ' + y + ')\n';
    };

    Blockly.Blocks['grove_lcd_effacer'] = { init: function() {
        this.appendDummyInput().appendField("LCD : effacer");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_lcd_effacer'] = function(block) {
        piloteLcd();
        return '_grove_lcd().effacer()\n';
    };

    Blockly.Blocks['grove_lcd_alimenter'] = { init: function() {
        this.appendDummyInput().appendField("LCD :")
            .appendField(new Blockly.FieldDropdown([
                ["allumer", "allumer"], ["éteindre", "eteindre"]
            ]), "ETAT").appendField("l'affichage");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Masque ou affiche les caractères. Le rétroéclairage de cet écran " +
                        "monochrome reste allumé en permanence : il ne se commande pas.");
    }};
    P.forBlock['grove_lcd_alimenter'] = function(block) {
        piloteLcd();
        return '_grove_lcd().' + block.getFieldValue('ETAT') + '()\n';
    };

    // --- Écran LCD 16x2 RGB Backlight V4.0 (JHD1313M3) ---
    //
    // Deux circuits I2C sur le meme module : le texte (0x3E, memes commandes
    // que le LCD v1 ci-dessus) et le retro-eclairage RGB (0x62, puce PCA9633
    // sur la V4.0 ; la V5.0 passe a 0x30 / SGM31323 et n'est PAS geree ici).
    // Sequence d'initialisation du retro-eclairage donnee par la fiche Seeed :
    // MODE1 = 0, MODE2 = 0, LEDOUT = 0xAA (PWM individuel sur les trois voies),
    // puis PWM : registre 4 = rouge, 3 = vert, 2 = bleu. Alimentation 5 V
    // (la V4.0 n'accepte pas le 3,3 V).

    function piloteLcdRgb() {
        importerMicrobit();
        piloteRegistre();
        pilote('lcdrgb', [
            'class _EcranLCDRGB:',
            '    ADR = 0x3E',
            '    RGB = 0x62',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        self.controle = 0x04',
            '        self.couleur = (255, 255, 255)',
            '        self.fond_actif = True',
            '        sleep(50)',
            '        self._commande(0x28)                       # 2 lignes, 5x8',
            '        sleep(5)',
            '        self._commande(0x28)',
            '        sleep(1)',
            '        self._commande(0x28)',
            '        self._commande(0x08 | self.controle)       # affichage allume',
            '        self.effacer()',
            '        self._commande(0x06)                       # avance du curseur',
            '        self._rgb(0x00, 0x00)                      # MODE1',
            '        self._rgb(0x01, 0x00)                      # MODE2',
            '        self._rgb(0x08, 0xAA)                      # LEDOUT : PWM sur R, V, B',
            '        self.fond(255, 255, 255)',
            '',
            '    def _commande(self, valeur):',
            '        i2c.write(self.ADR, bytes([0x80, valeur]))',
            '',
            '    def _donnee(self, valeur):',
            '        i2c.write(self.ADR, bytes([0x40, valeur]))',
            '',
            '    def _rgb(self, registre, valeur):',
            '        i2c.write(self.RGB, bytes([registre, valeur]))',
            '',
            '    def effacer(self):',
            '        self._commande(0x01)',
            '        sleep(2)',
            '',
            '    def allumer(self):',
            '        self.controle = self.controle | 0x04',
            '        self._commande(0x08 | self.controle)',
            '',
            '    def eteindre(self):',
            '        self.controle = self.controle & 0xFB',
            '        self._commande(0x08 | self.controle)',
            '',
            '    def texte(self, message, x, y):',
            '        x = max(0, min(15, int(x)))',
            '        y = max(0, min(1, int(y)))',
            '        self._commande((x | 0x80) if y == 0 else (x | 0xC0))',
            '        for c in str(message)[:16 - x]:',
            '            self._donnee(ord(c))',
            '',
            '    def _ecrire_fond(self, r, v, b):',
            '        self._rgb(0x04, r)',
            '        self._rgb(0x03, v)',
            '        self._rgb(0x02, b)',
            '',
            '    def fond(self, r, v, b):',
            '        r = max(0, min(255, int(r)))',
            '        v = max(0, min(255, int(v)))',
            '        b = max(0, min(255, int(b)))',
            '        self.couleur = (r, v, b)',
            '        if self.fond_actif:',
            '            self._ecrire_fond(r, v, b)',
            '',
            '    def retro(self, actif):',
            '        self.fond_actif = actif',
            '        if actif:',
            '            self._ecrire_fond(self.couleur[0], self.couleur[1], self.couleur[2])',
            '        else:',
            '            self._ecrire_fond(0, 0, 0)',
            '',
            'def _grove_lcdrgb():',
            '    return _grove_obj("lcdrgb", _EcranLCDRGB)',
        ]);
    }

    Blockly.Blocks['grove_lcdrgb_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser l'écran LCD RGB (V4.0)");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Grove LCD RGB Backlight V4.0 (JHD1313M3) : texte à l'adresse I²C 0x3E, " +
                        "rétroéclairage à 0x62, alimentation 5 V. Facultatif : l'écran s'initialise " +
                        "à la première utilisation (fond blanc).");
    }};
    P.forBlock['grove_lcdrgb_init'] = function(block) {
        piloteLcdRgb();
        return '_grove_objets["lcdrgb"] = _EcranLCDRGB()\n';
    };

    Blockly.Blocks['grove_lcdrgb_texte'] = { init: function() {
        this.appendValueInput("TEXTE").appendField("LCD RGB : afficher");
        this.appendValueInput("X").setCheck("Number").appendField("en x");
        this.appendValueInput("Y").setCheck("Number").appendField("y");
        this.setInputsInline(false);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("x de 0 à 15, y de 0 à 1.");
    }};
    P.forBlock['grove_lcdrgb_texte'] = function(block) {
        piloteLcdRgb();
        const x = P.valueToCode(block, 'X', P.ORDER_NONE) || '0';
        const y = P.valueToCode(block, 'Y', P.ORDER_NONE) || '0';
        return '_grove_lcdrgb().texte(' + versTexte(block, 'TEXTE') + ', ' + x + ', ' + y + ')\n';
    };

    Blockly.Blocks['grove_lcdrgb_effacer'] = { init: function() {
        this.appendDummyInput().appendField("LCD RGB : effacer");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_lcdrgb_effacer'] = function(block) {
        piloteLcdRgb();
        return '_grove_lcdrgb().effacer()\n';
    };

    Blockly.Blocks['grove_lcdrgb_alimenter'] = { init: function() {
        this.appendDummyInput().appendField("LCD RGB :")
            .appendField(new Blockly.FieldDropdown([
                ["allumer", "allumer"], ["éteindre", "eteindre"]
            ]), "ETAT").appendField("l'affichage");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Masque ou affiche les caractères (ils sont conservés). " +
                        "Le rétroéclairage se commande à part : voir « rétroéclairage ».");
    }};
    P.forBlock['grove_lcdrgb_alimenter'] = function(block) {
        piloteLcdRgb();
        return '_grove_lcdrgb().' + block.getFieldValue('ETAT') + '()\n';
    };

    Blockly.Blocks['grove_lcdrgb_fond_couleur'] = { init: function() {
        this.appendDummyInput().appendField("LCD RGB : rétroéclairage")
            .appendField(menuCouleur(), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Choisit la couleur du fond. « noir » éteint le fond (aucune lumière).");
    }};
    P.forBlock['grove_lcdrgb_fond_couleur'] = function(block) {
        piloteLcdRgb();
        const c = Number(block.getFieldValue('COULEUR'));
        return '_grove_lcdrgb().fond(' + ((c >> 16) & 255) + ', ' + ((c >> 8) & 255) + ', ' + (c & 255) + ')\n';
    };

    Blockly.Blocks['grove_lcdrgb_fond_rvb'] = { init: function() {
        this.appendValueInput("R").setCheck("Number").appendField("LCD RGB : rétroéclairage rouge");
        this.appendValueInput("V").setCheck("Number").appendField("vert");
        this.appendValueInput("B").setCheck("Number").appendField("bleu");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Chaque intensité va de 0 à 255.");
    }};
    P.forBlock['grove_lcdrgb_fond_rvb'] = function(block) {
        piloteLcdRgb();
        const r = P.valueToCode(block, 'R', P.ORDER_NONE) || '0';
        const v = P.valueToCode(block, 'V', P.ORDER_NONE) || '0';
        const b = P.valueToCode(block, 'B', P.ORDER_NONE) || '0';
        return '_grove_lcdrgb().fond(' + r + ', ' + v + ', ' + b + ')\n';
    };

    Blockly.Blocks['grove_lcdrgb_retro'] = { init: function() {
        this.appendDummyInput().appendField("LCD RGB :")
            .appendField(new Blockly.FieldDropdown([
                ["allumer", "True"], ["éteindre", "False"]
            ]), "ETAT").appendField("le rétroéclairage");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Éteindre coupe la lumière du fond ; allumer rétablit la dernière couleur choisie.");
    }};
    P.forBlock['grove_lcdrgb_retro'] = function(block) {
        piloteLcdRgb();
        return '_grove_lcdrgb().retro(' + block.getFieldValue('ETAT') + ')\n';
    };

    // --- Capteur de couleur VEML6040 ---

    function piloteCouleur() {
        importerMicrobit();
        piloteRegistre();
        pilote('veml6040', [
            'class _CapteurCouleur:',
            '    ADR = 0x10',
            '    CANAUX = {"rouge": 0x08, "vert": 0x09, "bleu": 0x0A, "blanc": 0x0B}',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        # Configuration : mesure continue, integration 40 ms.',
            '        i2c.write(self.ADR, bytes([0x00, 0x00, 0x00]))',
            '        sleep(50)',
            '',
            '    def lire(self, canal):',
            '        i2c.write(self.ADR, bytes([self.CANAUX[canal]]))',
            '        t = i2c.read(self.ADR, 2)',
            '        return t[0] + (t[1] << 8)   # 16 bits, octet de poids faible en tete',
            '',
            'def _grove_couleur():',
            '    return _grove_obj("couleur", _CapteurCouleur)',
        ]);
    }

    Blockly.Blocks['grove_couleur_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser le capteur de couleur");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("VEML6040, adresse I²C 0x10. Facultatif.");
    }};
    P.forBlock['grove_couleur_init'] = function(block) {
        piloteCouleur();
        return '_grove_objets["couleur"] = _CapteurCouleur()\n';
    };

    Blockly.Blocks['grove_couleur_lire'] = { init: function() {
        this.appendDummyInput().appendField("capteur de couleur : canal")
            .appendField(new Blockly.FieldDropdown([
                ["rouge", "rouge"], ["vert", "vert"], ["bleu", "bleu"], ["blanc", "blanc"]
            ]), "CANAL");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Valeur brute sur 16 bits.");
    }};
    P.forBlock['grove_couleur_lire'] = function(block) {
        piloteCouleur();
        return ['_grove_couleur().lire("' + block.getFieldValue('CANAL') + '")', P.ORDER_FUNCTION_CALL];
    };

    // --- Pilote moteur DRV8830 (deux canaux, deux adresses) ---

    function piloteMoteur() {
        importerMicrobit();
        pilote('drv8830', [
            '# Canal 1 : adresse 8 bits 0xCA, canal 2 : 0xC0, decalees d un bit.',
            '_DRV_ADR = {1: 0x65, 2: 0x60}',
            '',
            'def _grove_moteur_ecrire(canal, registre, valeur):',
            '    i2c.init()',
            '    i2c.write(_DRV_ADR[canal], bytes([registre, valeur]))',
            '',
            'def _grove_moteur_vitesse(canal, vitesse):',
            '    vitesse = max(-63, min(63, int(vitesse)))',
            '    _grove_moteur_ecrire(canal, 0x01, 0x80)   # effacer un defaut en attente',
            '    sens = 0x01 if vitesse < 0 else 0x02',
            '    _grove_moteur_ecrire(canal, 0x00, ((abs(vitesse) & 0x3F) << 2) | sens)',
            '',
            'def _grove_moteur_arret(canal):',
            '    _grove_moteur_ecrire(canal, 0x00, 0x00)',
            '',
            'def _grove_moteur_frein(canal):',
            '    _grove_moteur_ecrire(canal, 0x00, 0x03)',
            '',
            'def _grove_moteur_effacer_defaut(canal):',
            '    _grove_moteur_ecrire(canal, 0x01, 0x80)',
            '',
            'def _grove_moteur_defaut(canal):',
            '    i2c.init()',
            '    i2c.write(_DRV_ADR[canal], bytes([0x01]))',
            '    return i2c.read(_DRV_ADR[canal], 1)[0]',
        ]);
    }

    const menuCanalMoteur = () => new Blockly.FieldDropdown([["1", "1"], ["2", "2"]]);

    Blockly.Blocks['grove_moteur_vitesse'] = { init: function() {
        this.appendValueInput("VITESSE").setCheck("Number")
            .appendField("moteur canal").appendField(menuCanalMoteur(), "CANAL")
            .appendField("vitesse");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("De -63 à 63. Négatif pour tourner à l'envers.");
    }};
    P.forBlock['grove_moteur_vitesse'] = function(block) {
        piloteMoteur();
        const v = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        return '_grove_moteur_vitesse(' + block.getFieldValue('CANAL') + ', ' + v + ')\n';
    };

    Blockly.Blocks['grove_moteur_action'] = { init: function() {
        this.appendDummyInput()
            .appendField(new Blockly.FieldDropdown([
                ["arrêter", "arret"], ["freiner", "frein"], ["effacer le défaut sur", "effacer_defaut"]
            ]), "ACTION")
            .appendField("le moteur canal").appendField(menuCanalMoteur(), "CANAL");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_moteur_action'] = function(block) {
        piloteMoteur();
        return '_grove_moteur_' + block.getFieldValue('ACTION') +
               '(' + block.getFieldValue('CANAL') + ')\n';
    };

    Blockly.Blocks['grove_moteur_defaut'] = { init: function() {
        this.appendDummyInput().appendField("défaut du moteur canal").appendField(menuCanalMoteur(), "CANAL");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
        this.setTooltip("0 si tout va bien.");
    }};
    P.forBlock['grove_moteur_defaut'] = function(block) {
        piloteMoteur();
        return ['_grove_moteur_defaut(' + block.getFieldValue('CANAL') + ')', P.ORDER_FUNCTION_CALL];
    };

    // --- Capteurs de CO2 SCD30 et SCD41 ---

    function piloteScd30() {
        importerMicrobit();
        piloteRegistre();
        importerModule('ustruct');
        piloteCrc8();
        pilote('scd30', [
            'class _CapteurSCD30:',
            '    ADR = 0x61',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        self._commande(0x0010, 0x0000)   # mesure continue',
            '        sleep(20)',
            '',
            '    def _commande(self, commande, valeur):',
            '        trame = bytes([commande >> 8, commande & 0xFF, valeur >> 8, valeur & 0xFF])',
            '        i2c.write(self.ADR, trame + bytes([_grove_crc8(trame[2:4])]))',
            '',
            '    def _pret(self):',
            '        i2c.write(self.ADR, bytes([0x02, 0x02]))',
            '        sleep(3)',
            '        t = i2c.read(self.ADR, 3)',
            '        return ((t[0] << 8) + t[1]) != 0',
            '',
            '    def lire(self, grandeur):',
            '        if not self._pret():',
            '            return -1',
            '        i2c.write(self.ADR, bytes([0x03, 0x00]))',
            '        sleep(3)',
            '        t = i2c.read(self.ADR, 18)',
            '        # Trois flottants, chacun en deux moities suivies de leur CRC.',
            '        depart = {"co2": 0, "temperature": 6, "humidite": 12}[grandeur]',
            '        d = depart',
            '        return ustruct.unpack(">f", bytes([t[d], t[d+1], t[d+3], t[d+4]]))[0]',
            '',
            'def _grove_scd30():',
            '    return _grove_obj("scd30", _CapteurSCD30)',
        ]);
    }

    function piloteScd41() {
        importerMicrobit();
        piloteRegistre();
        pilote('scd41', [
            'class _CapteurSCD41:',
            '    ADR = 0x62',
            '',
            '    def __init__(self):',
            '        i2c.init()',
            '        self._commande(0x3F86)   # arreter une mesure periodique en cours',
            '        sleep(500)',
            '        self._commande(0x3646)   # reinitialiser',
            '        sleep(30)',
            '        self._commande(0x21B1)   # demarrer la mesure periodique',
            '        sleep(10)',
            '',
            '    def _commande(self, commande):',
            '        i2c.write(self.ADR, bytes([commande >> 8, commande & 0xFF]))',
            '',
            '    def _pret(self):',
            '        self._commande(0xE4B8)',
            '        sleep(2)',
            '        t = i2c.read(self.ADR, 3)',
            '        return (((t[0] << 8) + t[1]) & 0x07FF) != 0',
            '',
            '    def lire(self, grandeur):',
            '        if not self._pret():',
            '            return -1',
            '        self._commande(0xEC05)',
            '        sleep(2)',
            '        t = i2c.read(self.ADR, 9)',
            '        if grandeur == "co2":',
            '            return (t[0] << 8) + t[1]',
            '        if grandeur == "temperature":',
            '            return ((t[3] << 8) + t[4]) * 175.0 / 65535.0 - 45.0',
            '        return ((t[6] << 8) + t[7]) * 100.0 / 65535.0',
            '',
            'def _grove_scd41():',
            '    return _grove_obj("scd41", _CapteurSCD41)',
        ]);
    }

    const GRANDEURS_CO2 = [["CO₂ (ppm)", "co2"], ["température (°C)", "temperature"], ["humidité (%)", "humidite"]];

    Blockly.Blocks['grove_scd30_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser le capteur CO₂ SCD30");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Adresse I²C 0x61. Facultatif.");
    }};
    P.forBlock['grove_scd30_init'] = function(block) {
        piloteScd30();
        return '_grove_objets["scd30"] = _CapteurSCD30()\n';
    };

    Blockly.Blocks['grove_scd30_lire'] = { init: function() {
        this.appendDummyInput().appendField("SCD30 :")
            .appendField(new Blockly.FieldDropdown(GRANDEURS_CO2), "GRANDEUR");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_scd30_lire'] = function(block) {
        piloteScd30();
        return ['_grove_scd30().lire("' + block.getFieldValue('GRANDEUR') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['grove_scd41_init'] = { init: function() {
        this.appendDummyInput().appendField("initialiser le capteur CO₂ SCD41");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_GROVE);
        this.setTooltip("Adresse I²C 0x62. Facultatif.");
    }};
    P.forBlock['grove_scd41_init'] = function(block) {
        piloteScd41();
        return '_grove_objets["scd41"] = _CapteurSCD41()\n';
    };

    Blockly.Blocks['grove_scd41_lire'] = { init: function() {
        this.appendDummyInput().appendField("SCD41 :")
            .appendField(new Blockly.FieldDropdown(GRANDEURS_CO2), "GRANDEUR");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_GROVE);
    }};
    P.forBlock['grove_scd41_lire'] = function(block) {
        piloteScd41();
        return ['_grove_scd41().lire("' + block.getFieldValue('GRANDEUR') + '")', P.ORDER_FUNCTION_CALL];
    };

    // ---------- Maqueen Plus (châssis robot DFRobot, I²C 0x10) ----------
    //
    // Protocole et registres repris d'un pilote MicroPython verifie
    // (GBSL-Informatik/maqueen-plus-v2-mpy, base sur pxt-DFRobot-Maqueenplus) :
    // moteurs sur les registres 0x00 (gauche) / 0x02 (droit), etat des cinq
    // capteurs de ligne sur un seul octet (0x1D), leur valeur brute sur les
    // registres 0x1E a 0x26, phares sur 0x0B / 0x0C. Les LED RGB et le capteur
    // a ultrason ne passent PAS par le registre I2C : ce sont des broches
    // classiques (neopixel sur P15, trig/echo sur P13/P14), comme sur le
    // chassis reel.

    const COULEUR_MAQUEEN = 20;

    function piloteMaqueen() {
        importerMicrobit();
        importerModule('neopixel');
        importerModule('machine');
        importerModule('utime');
        pilote('maqueen', [
            '_MQ_ADR = 0x10',
            '',
            'def _mq_ecrire(registre, *octets):',
            '    i2c.write(_MQ_ADR, bytes([registre]) + bytes(octets))',
            '',
            'def _mq_lire(registre, n):',
            '    i2c.write(_MQ_ADR, bytes([registre]))',
            '    return i2c.read(_MQ_ADR, n)',
            '',
            '# vitesse : -255 (arriere) a 255 (avant). "les_deux" ecrit sur les',
            '# deux registres moteur a la suite, comme le fait le pilote DFRobot.',
            'def _mq_moteur(cote, vitesse):',
            '    vitesse = max(-255, min(255, int(vitesse)))',
            '    sens = 0 if vitesse >= 0 else 1',
            '    v = abs(vitesse)',
            '    if cote != "droit":',
            '        _mq_ecrire(0x00, sens, v)',
            '    if cote != "gauche":',
            '        _mq_ecrire(0x02, sens, v)',
            '',
            '_MQ_BIT_LIGNE = {"L2": 0x10, "L1": 0x08, "M": 0x04, "R1": 0x02, "R2": 0x01}',
            '',
            'def _mq_ligne_etat(capteur):',
            '    etat = _mq_lire(0x1D, 1)[0]',
            '    return bool(etat & _MQ_BIT_LIGNE[capteur])',
            '',
            '_MQ_REG_ADC = {"L2": 0x1E, "L1": 0x20, "M": 0x22, "R1": 0x24, "R2": 0x26}',
            '',
            'def _mq_ligne_valeur(capteur):',
            '    d = _mq_lire(_MQ_REG_ADC[capteur], 2)',
            '    return d[1] << 8 | d[0]',
            '',
            'def _mq_phare(cote, etat):',
            '    if cote != "droit":',
            '        _mq_ecrire(0x0B, 1 if etat else 0)',
            '    if cote != "gauche":',
            '        _mq_ecrire(0x0C, 1 if etat else 0)',
            '',
            '_mq_neopixel = neopixel.NeoPixel(pin15, 4)',
            '',
            'def _mq_rgb(index, couleur):',
            '    r = (couleur >> 16) & 0xFF',
            '    v = (couleur >> 8) & 0xFF',
            '    b = couleur & 0xFF',
            '    if index == 4:',
            '        _mq_neopixel.fill((r, v, b))',
            '    else:',
            '        _mq_neopixel[index] = (r, v, b)',
            '    _mq_neopixel.show()',
            '',
            '# Trig P13, echo P14 : broches dediees du chassis, pas de choix a faire.',
            'def _mq_distance():',
            '    pin13.write_digital(0)',
            '    utime.sleep_us(2)',
            '    pin13.write_digital(1)',
            '    utime.sleep_us(10)',
            '    pin13.write_digital(0)',
            '    pin14.set_pull(pin14.NO_PULL)',
            '    duree = machine.time_pulse_us(pin14, 1, 30000)',
            '    return 0 if duree < 0 else duree // 58',
            '',
            '# Extensions V3 : meme puce I2C 0x10, memes _mq_ecrire/_mq_lire — la V3',
            '# reutilise la bibliotheque V2 (source : DFRobot/pxt-DFRobot_MaqueenPlus_v20,',
            '# maqueenPlusV2.ts, blocs marques group="V3"). Suiveur de ligne et PID',
            '# supposent un chassis V3 (codeur de roue, capteurs de carrefour) absent',
            '# des chassis V1/V2 ; jamais confronte a un vrai chassis V3.',
            'def _mq_v3_vitesse_suivi(vitesse):',
            '    _mq_ecrire(63, int(vitesse))',
            '',
            'def _mq_v3_mode_carrefour(mode):',
            '    _mq_ecrire(69, mode)',
            '',
            'def _mq_v3_mode_T(mode):',
            '    _mq_ecrire(70, mode)',
            '',
            'def _mq_v3_mode_gauche(mode):',
            '    _mq_ecrire(71, mode)',
            '',
            'def _mq_v3_mode_droite(mode):',
            '    _mq_ecrire(72, mode)',
            '',
            'def _mq_v3_suiveur(actif):',
            '    _mq_ecrire(60, (0x04 | 0x01) if actif else 0x08)',
            '',
            'def _mq_v3_intersection():',
            '    return _mq_lire(61, 1)[0]',
            '',
            'def _mq_v3_luminosite(cote):',
            '    d = _mq_lire(78, 4)',
            '    return (d[0] << 8 | d[1]) if cote == "gauche" else (d[2] << 8 | d[3])',
            '',
            'def _mq_v3_vitesse_reelle(cote):',
            '    d = _mq_lire(76, 2)',
            '    return (d[0] if cote == "gauche" else d[1]) / 5',
            '',
            '# Vitesse PID interne fixee a 2 par le pilote DFRobot lui-meme (pas',
            '# reglable depuis les blocs MakeCode d\'origine non plus).',
            'def _mq_v3_pid_avancer(sens, distance_cm, attendre):',
            '    distance_cm = int(distance_cm)',
            '    if distance_cm >= 6000:',
            '        distance_cm = 60000',
            '    _mq_ecrire(64, 1 if sens == "avant" else 2)',
            '    _mq_ecrire(85, 2)',
            '    _mq_ecrire(65, (distance_cm >> 8) & 0xFF)',
            '    _mq_ecrire(66, distance_cm & 0xFF)',
            '    _mq_ecrire(60, 0x04 | 0x02)',
            '    if attendre:',
            '        while _mq_lire(87, 1)[0] == 1:',
            '            sleep(10)',
            '',
            '# Sens gauche/droite non confirme sur un vrai chassis (la source ne',
            '# distingue que le signe de l\'angle, pas une notion gauche/droite).',
            'def _mq_v3_pid_tourner(sens, angle, attendre):',
            '    angle = int(angle)',
            '    _mq_ecrire(67, 1 if sens == "gauche" else 2)',
            '    _mq_ecrire(86, 2)',
            '    _mq_ecrire(68, abs(angle))',
            '    _mq_ecrire(60, 0x04 | 0x02)',
            '    if attendre:',
            '        while _mq_lire(87, 1)[0] == 1:',
            '            sleep(10)',
            '',
            'def _mq_v3_pid_stop():',
            '    _mq_ecrire(60, 0x10)',
            '',
            '_MQ_V3_COULEUR = {"rouge": 1, "vert": 2, "jaune": 3, "bleu": 4,',
            '                  "violet": 5, "cyan": 6, "blanc": 7, "eteint": 0}',
            '',
            'def _mq_v3_del_carrosserie(cote, couleur):',
            '    valeur = _MQ_V3_COULEUR[couleur]',
            '    if cote != "droit":',
            '        _mq_ecrire(11, valeur)',
            '    if cote != "gauche":',
            '        _mq_ecrire(12, valeur)',
        ]);
    }

    // Boutons de la telecommande DFRobot ("noire") : enum RemoteButton de
    // pxt-DFRobot-Maqueenplus/enums.d.ts. L'adresse NEC de cette telecommande
    // precise n'est pas documentee (le decodeur ne verifie donc que la
    // commande, pas l'adresse) — jamais confronte a la vraie telecommande.
    const IR_CODE_NOIRE = {
        power: 0x00, vol_plus: 0x01, fonction: 0x02, precedent: 0x04, pause: 0x05, suivant: 0x06,
        bas: 0x08, vol_moins: 0x09, haut: 0x0a, touche0: 0x0c, eq: 0x0d, repeter: 0x0e,
        touche1: 0x10, touche2: 0x11, touche3: 0x12, touche4: 0x14, touche5: 0x15, touche6: 0x16,
        touche7: 0x18, touche8: 0x19, touche9: 0x1a
    };
    const MENU_TOUCHE_NOIRE = [
        ["Power", "power"], ["Vol +", "vol_plus"], ["Fonction/Stop", "fonction"],
        ["◀◀", "precedent"], ["Pause", "pause"], ["▶▶", "suivant"],
        ["Bas", "bas"], ["Vol -", "vol_moins"], ["Haut", "haut"],
        ["0", "touche0"], ["EQ", "eq"], ["Répéter", "repeter"],
        ["1", "touche1"], ["2", "touche2"], ["3", "touche3"], ["4", "touche4"], ["5", "touche5"],
        ["6", "touche6"], ["7", "touche7"], ["8", "touche8"], ["9", "touche9"]
    ];

    // Telecommande grise "Car mp3 SE-020401", tres repandue (fournie dans de
    // nombreux kits Arduino/micro:bit) : codes NEC releves sur
    // https://gist.github.com/danyboy666/f342c1cca26e88e0e637ee071698ac56
    // (adresse fixe 0x00FF, un octet de commande par touche).
    const IR_CODE_GRISE = {
        ch_moins: 0xA2, ch: 0x62, ch_plus: 0xE2, precedent: 0x22, suivant: 0x02, lecture: 0xC2,
        moins: 0xE0, plus: 0xA8, eq: 0x90, touche0: 0x68, cent_plus: 0x98, deuxcent_plus: 0xB0,
        touche1: 0x30, touche2: 0x18, touche3: 0x7A, touche4: 0x10, touche5: 0x38, touche6: 0x5A,
        touche7: 0x42, touche8: 0x4A, touche9: 0x52
    };
    const MENU_TOUCHE_GRISE = [
        ["CH-", "ch_moins"], ["CH", "ch"], ["CH+", "ch_plus"],
        ["|◀◀", "precedent"], ["▶▶|", "suivant"], ["▶ II", "lecture"],
        ["-", "moins"], ["+", "plus"], ["EQ", "eq"],
        ["0", "touche0"], ["100+", "cent_plus"], ["200+", "deuxcent_plus"],
        ["1", "touche1"], ["2", "touche2"], ["3", "touche3"], ["4", "touche4"], ["5", "touche5"],
        ["6", "touche6"], ["7", "touche7"], ["8", "touche8"], ["9", "touche9"]
    ];

    /** Dictionnaire Python {code: "slug"} à partir d'une table JS {slug: code}. */
    function dictPythonDepuisTable(table) {
        return '{' + Object.entries(table).map(([slug, code]) => code + ': "' + slug + '"').join(', ') + '}';
    }

    function piloteMaqueenIR() {
        importerMicrobit();
        importerModule('machine');
        pilote('maqueen_ir', [
            '_ir_broche = [pin0]',
            '_ir_dernier = [-1]',
            '_IR_NOIRE_NOM = ' + dictPythonDepuisTable(IR_CODE_NOIRE),
            '_IR_GRISE_NOM = ' + dictPythonDepuisTable(IR_CODE_GRISE),
            '',
            '# Decodeur NEC standard (protocole public documente, pas le pilote',
            '# DFRobot qui est du C++ natif compile dans le firmware MakeCode, non',
            '# portable en MicroPython) : recepteur actif bas, chaque impulsion',
            '# mesuree via machine.time_pulse_us, meme technique que le capteur',
            '# ultrason plus haut. Pas de gestion des trames de repetition : un',
            '# bouton maintenu ne redeclenche pas l\'evenement en boucle.',
            'def _ir_lire_trame():',
            '    broche = _ir_broche[0]',
            '    if broche.read_digital() == 1:',
            '        return None',
            '    temps = []',
            '    niveau = 0',
            '    for _ in range(68):',
            '        duree = machine.time_pulse_us(broche, niveau, 15000)',
            '        if duree < 0:',
            '            break',
            '        temps.append(duree)',
            '        niveau = 1 - niveau',
            '    if len(temps) < 68:',
            '        return None',
            '    if not (8000 <= temps[0] <= 10000):',
            '        return None',
            '    if not (4000 <= temps[1] <= 5000):',
            '        return None',
            '    valeur = 0',
            '    for i in range(2, 66, 2):',
            '        valeur >>= 1',
            '        if temps[i + 1] > 1120:',
            '            valeur |= 0x80000000',
            '    commande = (valeur >> 16) & 0xFF',
            '    commande_inv = (valeur >> 24) & 0xFF',
            '    if commande != (commande_inv ^ 0xFF):',
            '        return None',
            '    return commande',
            '',
            'def _ir_traiter():',
            '    commande = _ir_lire_trame()',
            '    if commande is None:',
            '        return',
            '    _ir_dernier[0] = commande',
            '    g = globals()',
            '    if commande in _IR_NOIRE_NOM:',
            '        nom = "on_ir_noire_" + _IR_NOIRE_NOM[commande]',
            '        if nom in g:',
            '            g[nom]()',
            '    if commande in _IR_GRISE_NOM:',
            '        nom = "on_ir_grise_" + _IR_GRISE_NOM[commande]',
            '        if nom in g:',
            '            g[nom]()',
        ]);
    }

    const MENU_COTE_MAQUEEN = [["gauche", "gauche"], ["droit", "droit"], ["les deux", "les_deux"]];
    const MENU_CAPTEUR_LIGNE = [
        ["extrême gauche (L2)", "L2"], ["gauche (L1)", "L1"], ["milieu (M)", "M"],
        ["droit (R1)", "R1"], ["extrême droit (R2)", "R2"]
    ];

    Blockly.Blocks['maqueen_moteur'] = { init: function() {
        this.appendDummyInput().appendField("moteur")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN), "COTE")
            .appendField("à");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("(-255 à 255)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Vitesse négative = marche arrière.");
    }};
    P.forBlock['maqueen_moteur'] = function(block) {
        piloteMaqueen();
        const vitesse = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        return '_mq_moteur("' + block.getFieldValue('COTE') + '", ' + vitesse + ')\n';
    };

    Blockly.Blocks['maqueen_arreter'] = { init: function() {
        this.appendDummyInput().appendField("arrêter le moteur")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN), "COTE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_arreter'] = function(block) {
        piloteMaqueen();
        return '_mq_moteur("' + block.getFieldValue('COTE') + '", 0)\n';
    };

    Blockly.Blocks['maqueen_ligne_etat'] = { init: function() {
        this.appendDummyInput().appendField("capteur de ligne")
            .appendField(new Blockly.FieldDropdown(MENU_CAPTEUR_LIGNE), "CAPTEUR")
            .appendField("sur la ligne");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Vrai si ce capteur voit la ligne blanche de la piste.");
    }};
    P.forBlock['maqueen_ligne_etat'] = function(block) {
        piloteMaqueen();
        return ['_mq_ligne_etat("' + block.getFieldValue('CAPTEUR') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueen_ligne_valeur'] = { init: function() {
        this.appendDummyInput().appendField("valeur brute du capteur de ligne")
            .appendField(new Blockly.FieldDropdown(MENU_CAPTEUR_LIGNE), "CAPTEUR");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_ligne_valeur'] = function(block) {
        piloteMaqueen();
        return ['_mq_ligne_valeur("' + block.getFieldValue('CAPTEUR') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueen_phare'] = { init: function() {
        this.appendDummyInput().appendField("phare")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN), "COTE")
            .appendField(new Blockly.FieldDropdown([["allumé", "1"], ["éteint", "0"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_phare'] = function(block) {
        piloteMaqueen();
        return '_mq_phare("' + block.getFieldValue('COTE') + '", ' + block.getFieldValue('ETAT') + ')\n';
    };

    Blockly.Blocks['maqueen_rgb_couleur'] = { init: function() {
        this.appendDummyInput().appendField("LED RGB")
            .appendField(new Blockly.FieldDropdown([
                ["toutes", "4"], ["L1", "0"], ["L2", "1"], ["R2", "2"], ["R1", "3"]
            ]), "INDEX")
            .appendField("en").appendField(menuCouleur(), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_rgb_couleur'] = function(block) {
        piloteMaqueen();
        return '_mq_rgb(' + block.getFieldValue('INDEX') + ', ' + block.getFieldValue('COULEUR') + ')\n';
    };

    Blockly.Blocks['maqueen_rgb_eteindre'] = { init: function() {
        this.appendDummyInput().appendField("éteindre les LED RGB");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_rgb_eteindre'] = function(block) {
        piloteMaqueen();
        return '_mq_rgb(4, 0)\n';
    };

    Blockly.Blocks['maqueen_distance'] = { init: function() {
        this.appendDummyInput().appendField("distance (cm) capteur ultrason Maqueen");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_distance'] = function(block) {
        piloteMaqueen();
        return ['_mq_distance()', P.ORDER_FUNCTION_CALL];
    };

    // ---------- Maqueen Plus V3 (suiveur de ligne, PID, éclairage carrosserie) ----------
    //
    // Meme puce I2C 0x10 que ci-dessus : la V3 partage sa bibliotheque avec la
    // V2 (source : DFRobot/pxt-DFRobot_MaqueenPlus_v20, maqueenPlusV2.ts,
    // fonctions marquees group="V3"). Le suiveur de ligne autopilote et le
    // controle PID supposent un codeur de roue et des capteurs de carrefour
    // que seul un chassis V3 possede physiquement — sur un V1/V2 ces blocs
    // envoient des octets valides mais sans effet observable.

    const MENU_INTERSECTION_MAQUEEN = [
        ["tout droit", "3"], ["à gauche", "1"], ["à droite", "2"], ["stop", "4"]
    ];
    const MENU_COULEUR_CARROSSERIE_MAQUEEN = [
        ["rouge", "rouge"], ["vert", "vert"], ["jaune", "jaune"], ["bleu", "bleu"],
        ["violet", "violet"], ["cyan", "cyan"], ["blanc", "blanc"], ["éteint", "eteint"]
    ];

    Blockly.Blocks['maqueen_v3_vitesse_suivi'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : vitesse du suiveur de ligne")
            .appendField(new Blockly.FieldDropdown([["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]]), "VITESSE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_vitesse_suivi'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_vitesse_suivi(' + block.getFieldValue('VITESSE') + ')\n';
    };

    Blockly.Blocks['maqueen_v3_suiveur'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 :")
            .appendField(new Blockly.FieldDropdown([["démarrer", "1"], ["arrêter", "0"]]), "ACTIF")
            .appendField("le suiveur de ligne");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Le chassis suit seul la ligne noire sous lui, sans intervention du programme.");
    }};
    P.forBlock['maqueen_v3_suiveur'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_suiveur(' + block.getFieldValue('ACTIF') + ')\n';
    };

    Blockly.Blocks['maqueen_v3_mode_carrefour'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : aux carrefours, avancer")
            .appendField(new Blockly.FieldDropdown(MENU_INTERSECTION_MAQUEEN), "MODE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_mode_carrefour'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_mode_carrefour(' + block.getFieldValue('MODE') + ')\n';
    };

    Blockly.Blocks['maqueen_v3_mode_T'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : aux intersections en T, avancer")
            .appendField(new Blockly.FieldDropdown([["à gauche", "1"], ["à droite", "2"], ["stop", "4"]]), "MODE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_mode_T'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_mode_T(' + block.getFieldValue('MODE') + ')\n';
    };

    Blockly.Blocks['maqueen_v3_mode_gauche'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : aux intersections à gauche, avancer")
            .appendField(new Blockly.FieldDropdown([["tout droit", "3"], ["à gauche", "1"], ["stop", "4"]]), "MODE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_mode_gauche'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_mode_gauche(' + block.getFieldValue('MODE') + ')\n';
    };

    Blockly.Blocks['maqueen_v3_mode_droite'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : aux intersections à droite, avancer")
            .appendField(new Blockly.FieldDropdown([["tout droit", "3"], ["à droite", "2"], ["stop", "4"]]), "MODE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_mode_droite'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_mode_droite(' + block.getFieldValue('MODE') + ')\n';
    };

    Blockly.Blocks['maqueen_v3_intersection_detectee'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : intersection détectée (code)");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_intersection_detectee'] = function(block) {
        piloteMaqueen();
        return ['_mq_v3_intersection()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueen_v3_intersection_est'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : intersection détectée est")
            .appendField(new Blockly.FieldDropdown(MENU_INTERSECTION_MAQUEEN), "TYPE").appendField("?");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_intersection_est'] = function(block) {
        piloteMaqueen();
        return ['(_mq_v3_intersection() == ' + block.getFieldValue('TYPE') + ')', P.ORDER_RELATIONAL];
    };

    Blockly.Blocks['maqueen_v3_luminosite'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : intensité lumineuse à")
            .appendField(new Blockly.FieldDropdown([["gauche", "gauche"], ["droite", "droite"]]), "COTE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_luminosite'] = function(block) {
        piloteMaqueen();
        return ['_mq_v3_luminosite("' + block.getFieldValue('COTE') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueen_v3_vitesse_reelle'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : vitesse réelle de la roue")
            .appendField(new Blockly.FieldDropdown([["gauche", "gauche"], ["droite", "droite"]]), "COTE")
            .appendField("(cm/s)");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Mesurée par le codeur de roue — nécessite un châssis V3.");
    }};
    P.forBlock['maqueen_v3_vitesse_reelle'] = function(block) {
        piloteMaqueen();
        return ['_mq_v3_vitesse_reelle("' + block.getFieldValue('COTE') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueen_v3_pid_avancer'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 :")
            .appendField(new Blockly.FieldDropdown([["avancer", "avant"], ["reculer", "arriere"]]), "SENS");
        this.appendValueInput("DISTANCE").setCheck("Number");
        this.appendDummyInput().appendField("cm")
            .appendField(new Blockly.FieldCheckbox("TRUE"), "ATTENDRE").appendField("attendre la fin");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Déplacement asservi par PID (codeur de roue) — nécessite un châssis V3.");
    }};
    P.forBlock['maqueen_v3_pid_avancer'] = function(block) {
        piloteMaqueen();
        const distance = P.valueToCode(block, 'DISTANCE', P.ORDER_NONE) || '0';
        const attendre = block.getFieldValue('ATTENDRE') === 'TRUE' ? 'True' : 'False';
        return '_mq_v3_pid_avancer("' + block.getFieldValue('SENS') + '", ' + distance + ', ' + attendre + ')\n';
    };

    Blockly.Blocks['maqueen_v3_pid_tourner'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : tourner à")
            .appendField(new Blockly.FieldDropdown([["gauche", "gauche"], ["droite", "droite"]]), "SENS");
        this.appendValueInput("ANGLE").setCheck("Number");
        this.appendDummyInput().appendField("°")
            .appendField(new Blockly.FieldCheckbox("TRUE"), "ATTENDRE").appendField("attendre la fin");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Rotation asservie par PID — nécessite un châssis V3. Sens gauche/droite non confirmé sur une vraie carte (seul le signe compte dans la source DFRobot).");
    }};
    P.forBlock['maqueen_v3_pid_tourner'] = function(block) {
        piloteMaqueen();
        const angle = P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '0';
        const attendre = block.getFieldValue('ATTENDRE') === 'TRUE' ? 'True' : 'False';
        return '_mq_v3_pid_tourner("' + block.getFieldValue('SENS') + '", ' + angle + ', ' + attendre + ')\n';
    };

    Blockly.Blocks['maqueen_v3_pid_stop'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : arrêter le contrôle PID en cours");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
    }};
    P.forBlock['maqueen_v3_pid_stop'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_pid_stop()\n';
    };

    Blockly.Blocks['maqueen_v3_del_carrosserie'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus v3 : LED de carrosserie")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN), "COTE")
            .appendField("en").appendField(new Blockly.FieldDropdown(MENU_COULEUR_CARROSSERIE_MAQUEEN), "COULEUR");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("LED simples de la coque (registres 11/12) — distinctes du ruban RGB adressable ci-dessus.");
    }};
    P.forBlock['maqueen_v3_del_carrosserie'] = function(block) {
        piloteMaqueen();
        return '_mq_v3_del_carrosserie("' + block.getFieldValue('COTE') + '", "' + block.getFieldValue('COULEUR') + '")\n';
    };

    // ---------- Maqueen Plus : télécommande infrarouge ----------

    Blockly.Blocks['maqueen_ir_init'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus : connecter le récepteur infrarouge à")
            .appendField(menuBroche(), "BROCHE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Décodage NEC standard réécrit en MicroPython (le pilote DFRobot d'origine est du C++ natif, non portable). Jamais confronté à un vrai récepteur.");
    }};
    P.forBlock['maqueen_ir_init'] = function(block) {
        piloteMaqueenIR();
        return '_ir_broche[0] = ' + block.getFieldValue('BROCHE') + '\n';
    };

    Blockly.Blocks['maqueen_ir_decoder'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus : décoder le récepteur infrarouge");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("Facultatif : les blocs « lorsque la commande... » ci-dessous vérifient déjà automatiquement à chaque tour de boucle.");
    }};
    P.forBlock['maqueen_ir_decoder'] = function(block) {
        piloteMaqueenIR();
        return '_ir_traiter()\n';
    };

    Blockly.Blocks['maqueen_ir_dernier_code'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Plus : code reçu du récepteur infrarouge");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN);
        this.setTooltip("-1 si rien n'a encore été reçu.");
    }};
    P.forBlock['maqueen_ir_dernier_code'] = function(block) {
        piloteMaqueenIR();
        return ['_ir_dernier[0]', P.ORDER_MEMBER];
    };

    Blockly.Blocks['lorsque_ir_noire'] = { init: function() {
        this.appendDummyInput().appendField("lorsque la commande")
            .appendField(new Blockly.FieldDropdown(MENU_TOUCHE_NOIRE), "TOUCHE")
            .appendField("est reçue par télécommande noire (NEC)");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_ir_noire'] = function(block) {
        piloteMaqueenIR();
        return declarerGestionnaire('on_ir_noire_' + block.getFieldValue('TOUCHE'), P.statementToCode(block, 'DO'));
    };

    Blockly.Blocks['lorsque_ir_grise'] = { init: function() {
        this.appendDummyInput().appendField("lorsque la commande")
            .appendField(new Blockly.FieldDropdown(MENU_TOUCHE_GRISE), "TOUCHE")
            .appendField("est reçue par télécommande grise Car mp3 (NEC)");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_ir_grise'] = function(block) {
        piloteMaqueenIR();
        return declarerGestionnaire('on_ir_grise_' + block.getFieldValue('TOUCHE'), P.statementToCode(block, 'DO'));
    };

    // ---------- Maqueen Lite (chassis DFRobot ROB0148, distinct du Maqueen Plus) ----------
    //
    // Protocole verifie depuis le depot officiel DFRobot/pxt-maqueen
    // (maqueen.ts, namespace "maqueen" — le socle commun a toutes les
    // versions "Lite", pas l'extension "Maqueen_V5" plus recente et moins
    // repandue du meme depot, hors perimetre ici). Meme adresse I2C 0x10 que
    // le Maqueen Plus, mais un protocole different : seulement 2 capteurs de
    // ligne (broches P13/P14 lues directement, pas de registre dedie),
    // 2 LED simples marche/arret (P8/P12, pas de RGB), ultrason a broches
    // fixes P1/P2 (pas de choix de broche). Jamais confronte a un vrai
    // chassis Maqueen Lite.

    const COULEUR_MAQUEEN_LITE = 35;
    const MENU_COTE_MAQUEEN_LITE = [["gauche", "gauche"], ["droit", "droit"], ["les deux", "les_deux"]];

    function piloteMaqueenLite() {
        importerMicrobit();
        importerModule('machine');
        pilote('maqueen_lite', [
            '_ML_ADR = 0x10',
            '',
            'def _ml_ecrire(registre, *octets):',
            '    i2c.write(_ML_ADR, bytes([registre]) + bytes(octets))',
            '',
            '# vitesse : -255 (arriere) a 255 (avant), comme le Maqueen Plus, meme si',
            '# le pilote DFRobot d\'origine prend separement un sens et une vitesse.',
            'def _ml_moteur(cote, vitesse):',
            '    vitesse = max(-255, min(255, int(vitesse)))',
            '    sens = 0 if vitesse >= 0 else 1',
            '    v = abs(vitesse)',
            '    if cote != "droit":',
            '        _ml_ecrire(0x00, sens, v)',
            '    if cote != "gauche":',
            '        _ml_ecrire(0x02, sens, v)',
            '',
            '# Sequence de declenchement fidele a la source (etat de repos de la',
            '# broche echo verifie avant de choisir le front a mesurer) : le',
            '# mecanisme de nouvelles tentatives cote MakeCode (jusqu\'a 4 lectures)',
            '# est une rustine specifique a pulseIn() la-bas, pas reprise ici — une',
            '# seule lecture, comme le reste de l\'ultrason de ce projet.',
            'def _ml_distance():',
            '    pin1.write_digital(1)',
            '    sleep(1)',
            '    pin1.write_digital(0)',
            '    if pin2.read_digital() == 0:',
            '        pin1.write_digital(1)',
            '        sleep(20)',
            '        pin1.write_digital(0)',
            '        duree = machine.time_pulse_us(pin2, 1, 29000)',
            '    else:',
            '        pin1.write_digital(0)',
            '        sleep(20)',
            '        pin1.write_digital(0)',
            '        duree = machine.time_pulse_us(pin2, 0, 29000)',
            '    return 0 if duree < 0 else round(duree / 59)',
            '',
            '# Lecture brute de P13/P14, sans inversion : la source ne dit pas si 1',
            '# signifie "sur la ligne" ou "hors de la ligne" (ca depend du cablage',
            '# reel du capteur) — a verifier au besoin sur la vraie carte.',
            'def _ml_ligne(cote):',
            '    return (pin13 if cote == "gauche" else pin14).read_digital()',
            '',
            'def _ml_del(cote, etat):',
            '    valeur = 1 if etat else 0',
            '    if cote != "droit":',
            '        pin8.write_digital(valeur)',
            '    if cote != "gauche":',
            '        pin12.write_digital(valeur)',
            '',
            'def _ml_servo(canal, angle):',
            '    _ml_ecrire(0x14 if canal == "S1" else 0x15, int(angle))',
        ]);
    }

    Blockly.Blocks['maqueenlite_moteur'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Lite : moteur")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN_LITE), "COTE")
            .appendField("à");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("(-255 à 255)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN_LITE);
        this.setTooltip("Vitesse négative = marche arrière.");
    }};
    P.forBlock['maqueenlite_moteur'] = function(block) {
        piloteMaqueenLite();
        const vitesse = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        return '_ml_moteur("' + block.getFieldValue('COTE') + '", ' + vitesse + ')\n';
    };

    Blockly.Blocks['maqueenlite_arreter'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Lite : arrêter le moteur")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN_LITE), "COTE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN_LITE);
    }};
    P.forBlock['maqueenlite_arreter'] = function(block) {
        piloteMaqueenLite();
        return '_ml_moteur("' + block.getFieldValue('COTE') + '", 0)\n';
    };

    Blockly.Blocks['maqueenlite_distance'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Lite : distance (cm) capteur ultrason");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN_LITE);
        this.setTooltip("Broches fixes (P1 = émission, P2 = écho), pas de choix possible sur ce chassis.");
    }};
    P.forBlock['maqueenlite_distance'] = function(block) {
        piloteMaqueenLite();
        return ['_ml_distance()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueenlite_ligne'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Lite : capteur de ligne")
            .appendField(new Blockly.FieldDropdown([["gauche", "gauche"], ["droit", "droit"]]), "COTE")
            .appendField("(0 ou 1)");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_MAQUEEN_LITE);
        this.setTooltip("Valeur brute de la broche, sens (0/1 = sur la ligne ou non) non vérifié sur une vraie carte.");
    }};
    P.forBlock['maqueenlite_ligne'] = function(block) {
        piloteMaqueenLite();
        return ['_ml_ligne("' + block.getFieldValue('COTE') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['maqueenlite_del'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Lite : LED")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_MAQUEEN_LITE), "COTE")
            .appendField(new Blockly.FieldDropdown([["allumée", "TRUE"], ["éteinte", "FALSE"]]), "ETAT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN_LITE);
    }};
    P.forBlock['maqueenlite_del'] = function(block) {
        piloteMaqueenLite();
        const etat = block.getFieldValue('ETAT') === 'TRUE' ? 'True' : 'False';
        return '_ml_del("' + block.getFieldValue('COTE') + '", ' + etat + ')\n';
    };

    Blockly.Blocks['maqueenlite_servo'] = { init: function() {
        this.appendDummyInput().appendField("Maqueen Lite : servo")
            .appendField(new Blockly.FieldDropdown([["S1", "S1"], ["S2", "S2"]]), "CANAL")
            .appendField("angle");
        this.appendValueInput("ANGLE").setCheck("Number");
        this.appendDummyInput().appendField("°");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_MAQUEEN_LITE);
    }};
    P.forBlock['maqueenlite_servo'] = function(block) {
        piloteMaqueenLite();
        const angle = P.valueToCode(block, 'ANGLE', P.ORDER_NONE) || '90';
        return '_ml_servo("' + block.getFieldValue('CANAL') + '", ' + angle + ')\n';
    };

    Blockly.Blocks['lorsque_maqueenlite_ligne'] = { init: function() {
        this.appendDummyInput().appendField("lorsque le capteur de ligne")
            .appendField(new Blockly.FieldDropdown([["gauche", "gauche"], ["droit", "droit"]]), "COTE")
            .appendField("passe à l'état")
            .appendField(new Blockly.FieldDropdown([["haut (1)", "haut"], ["bas (0)", "bas"]]), "ETAT");
        this.appendStatementInput("DO").setCheck(null);
        this.setColour(300);
    }};
    P.forBlock['lorsque_maqueenlite_ligne'] = function(block) {
        piloteMaqueenLite();
        const nom = 'on_ml_ligne_' + block.getFieldValue('COTE') + '_' + block.getFieldValue('ETAT');
        return declarerGestionnaire(nom, P.statementToCode(block, 'DO'));
    };

    // ---------- Kitrobot v2 (chassis Grove : servos, ultrason, ruban, buzzer, lignes) ----------
    //
    // Contrairement au Maqueen (une puce I2C dediee, protocole documente),
    // le Kitrobot v2 est une simple carcasse assemblant des modules Grove deja
    // presents dans ce projet (servos a rotation continue, ultrason, ruban
    // RGB) plus un buzzer et deux capteurs de ligne sur broche numerique. Le
    // cablage exact de ce produit precis n'a pas de documentation publique
    // verifiable (pas de depot MakeCode officiel trouve) : plutot que de
    // deviner des broches, elles sont toutes modifiables par des blocs
    // "definir" facultatifs, comme le reste des modules Grove de ce projet.
    // Les blocs de mouvement "d'une case" / "pivoter à gauche/droite" sont
    // minutes (pas d'odometrie reelle) : a ajuster selon le sol et la charge.

    const COULEUR_KITROBOT = 55;

    function piloteKitrobot() {
        importerMicrobit();
        piloteServo();
        piloteUltrason();
        piloteRuban();
        piloteRegistre();
        pilote('kitrobot', [
            '# Broches modifiables par les blocs "definir" (facultatifs) ; ces',
            '# valeurs ne sont que des defauts raisonnables, pas un cablage verifie.',
            '_KB_BROCHES = {',
            '    "servo_g": pin1, "servo_d": pin2, "ultrason": pin0, "buzzer": pin8,',
            '    "ligne_g": pin13, "ligne_d": pin14, "ruban": pin15',
            '}',
            '_KB_RUBAN_N = [8]',
            '',
            '# Servos montes en miroir de part et d\'autre du chassis (convention la',
            '# plus courante sur ce type de robot) : pour avancer, ils tournent en',
            '# sens visuellement oppose, d\'ou le signe inverse a droite. Si le robot',
            '# recule au lieu d\'avancer, inverser ce signe ou le cablage d\'un cote.',
            'def _kb_avancer(vitesse):',
            '    _servo_continu(_KB_BROCHES["servo_g"], "kb_g", vitesse)',
            '    _servo_continu(_KB_BROCHES["servo_d"], "kb_d", -vitesse)',
            '',
            'def _kb_pivoter(sens, vitesse):',
            '    v = vitesse if sens == "horaire" else -vitesse',
            '    _servo_continu(_KB_BROCHES["servo_g"], "kb_g", v)',
            '    _servo_continu(_KB_BROCHES["servo_d"], "kb_d", v)',
            '',
            'def _kb_moteur(cote, sens, vitesse):',
            '    v = vitesse if sens == "horaire" else -vitesse',
            '    nom = "servo_g" if cote == "gauche" else "servo_d"',
            '    _servo_continu(_KB_BROCHES[nom], "kb_" + cote, v)',
            '',
            'def _kb_arreter_moteur(cote):',
            '    nom = "servo_g" if cote == "gauche" else "servo_d"',
            '    _servo_arreter(_KB_BROCHES[nom], "kb_" + cote)',
            '',
            'def _kb_arreter():',
            '    _kb_arreter_moteur("gauche")',
            '    _kb_arreter_moteur("droit")',
            '',
            '# Duree approximative, sans mesure reelle (le robot n\'a pas d\'odometrie) :',
            '# a corriger au besoin selon le sol et la charge.',
            'def _kb_case(sens):',
            '    _kb_avancer(50 if sens == "avant" else -50)',
            '    sleep(600)',
            '    _kb_arreter()',
            '',
            'def _kb_virage(sens):',
            '    _kb_pivoter(sens, 50)',
            '    sleep(400)',
            '    _kb_arreter()',
            '',
            'def _kb_distance():',
            '    return _grove_distance_cm(_KB_BROCHES["ultrason"])',
            '',
            '# Sens du signal (Vrai = ligne detectee) non verifie sur la carte reelle :',
            '# certains capteurs Grove Line Finder sortent l\'inverse selon calibration.',
            'def _kb_ligne(cote):',
            '    broche = _KB_BROCHES["ligne_g" if cote == "gauche" else "ligne_d"]',
            '    return bool(broche.read_digital())',
            '',
            '# Buzzer externe sur simple broche numerique : un carre PWM a la',
            '# frequence voulue, technique standard sans puce dediee.',
            'def _kb_buzzer(frequence, duree_ms):',
            '    broche = _KB_BROCHES["buzzer"]',
            '    frequence = int(frequence)',
            '    if frequence <= 0:',
            '        sleep(int(duree_ms))',
            '        return',
            '    broche.set_analog_period_us(round(1000000 / frequence))',
            '    broche.write_analog(512)',
            '    sleep(int(duree_ms))',
            '    broche.write_analog(0)',
            '',
            'def _kb_ruban():',
            '    return _grove_obj("kb_ruban", lambda: neopixel.NeoPixel(_KB_BROCHES["ruban"], _KB_RUBAN_N[0]))',
            '',
            'def _kb_clignoter():',
            '    r = _kb_ruban()',
            '    r.fill((255, 255, 255))',
            '    r.show()',
            '    sleep(150)',
            '    r.fill((0, 0, 0))',
            '    r.show()',
            '',
            'def _kb_del_couleur(index, couleur):',
            '    r = _kb_ruban()',
            '    if 0 <= index < len(r):',
            '        r[index] = _grove_teinte(couleur)',
            '        r.show()',
            '',
            'def _kb_del_rgb(index, rr, vv, bb):',
            '    r = _kb_ruban()',
            '    f = _grove_lum[0] / 100',
            '    if 0 <= index < len(r):',
            '        r[index] = (int(rr * f), int(vv * f), int(bb * f))',
            '        r.show()',
            '',
            '# Teinte HSV -> RGB (saturation et valeur maximales), pour repartir les',
            '# couleurs de facon reguliere sur le ruban.',
            'def _kb_hsv(h):',
            '    i = int(h * 6) % 6',
            '    f = h * 6 - int(h * 6)',
            '    p, q, t = 0, int(255 * (1 - f)), int(255 * f)',
            '    if i == 0: return (255, t, p)',
            '    if i == 1: return (q, 255, p)',
            '    if i == 2: return (p, 255, t)',
            '    if i == 3: return (p, q, 255)',
            '    if i == 4: return (t, p, 255)',
            '    return (255, p, q)',
            '',
            'def _kb_arcenciel():',
            '    r = _kb_ruban()',
            '    n = len(r)',
            '    for i in range(n):',
            '        r[i] = _kb_hsv(i / n)',
            '    r.show()',
        ]);
    }

    const MENU_COTE_KITROBOT = [["gauche", "gauche"], ["droit", "droit"]];
    const MENU_SENS_AVANCER_KITROBOT = [["avancer", "avant"], ["reculer", "arriere"]];
    const MENU_DIRECTION_KITROBOT = [["↻", "horaire"], ["↺", "antihoraire"]];

    Blockly.Blocks['kitrobot_definir_servos'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : servo gauche")
            .appendField(menuBrocheServo(), "GAUCHE").appendField("servo droit")
            .appendField(menuBrocheServo(), "DROIT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Facultatif : P1 (gauche) et P2 (droit) par défaut.");
    }};
    P.forBlock['kitrobot_definir_servos'] = function(block) {
        piloteKitrobot();
        return '_KB_BROCHES["servo_g"] = ' + block.getFieldValue('GAUCHE') + '\n' +
               '_KB_BROCHES["servo_d"] = ' + block.getFieldValue('DROIT') + '\n';
    };

    Blockly.Blocks['kitrobot_definir_ultrason'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : capteur ultrason sur")
            .appendField(menuBroche(), "BROCHE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Facultatif : P0 par défaut.");
    }};
    P.forBlock['kitrobot_definir_ultrason'] = function(block) {
        piloteKitrobot();
        return '_KB_BROCHES["ultrason"] = ' + block.getFieldValue('BROCHE') + '\n';
    };

    Blockly.Blocks['kitrobot_definir_buzzer'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : buzzer sur")
            .appendField(menuBroche(), "BROCHE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Facultatif : P8 par défaut.");
    }};
    P.forBlock['kitrobot_definir_buzzer'] = function(block) {
        piloteKitrobot();
        return '_KB_BROCHES["buzzer"] = ' + block.getFieldValue('BROCHE') + '\n';
    };

    Blockly.Blocks['kitrobot_definir_lignes'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : capteur de ligne gauche")
            .appendField(menuBroche(), "GAUCHE").appendField("droit")
            .appendField(menuBroche(), "DROIT");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Facultatif : P13 (gauche) et P14 (droit) par défaut.");
    }};
    P.forBlock['kitrobot_definir_lignes'] = function(block) {
        piloteKitrobot();
        return '_KB_BROCHES["ligne_g"] = ' + block.getFieldValue('GAUCHE') + '\n' +
               '_KB_BROCHES["ligne_d"] = ' + block.getFieldValue('DROIT') + '\n';
    };

    Blockly.Blocks['kitrobot_definir_ruban'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : ruban RGB sur")
            .appendField(menuBroche(), "BROCHE").appendField("avec")
            .appendField(new Blockly.FieldNumber(8, 1, 64), "NB").appendField("LED(s)");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Facultatif : P15 avec 8 LED par défaut.");
    }};
    P.forBlock['kitrobot_definir_ruban'] = function(block) {
        piloteKitrobot();
        const broche = block.getFieldValue('BROCHE');
        const nb = block.getFieldValue('NB');
        return '_KB_BROCHES["ruban"] = ' + broche + '\n' +
               '_KB_RUBAN_N[0] = ' + nb + '\n' +
               '_grove_objets["kb_ruban"] = neopixel.NeoPixel(' + broche + ', ' + nb + ')\n';
    };

    Blockly.Blocks['kitrobot_distance'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : distance (cm)");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_distance'] = function(block) {
        piloteKitrobot();
        return ['_kb_distance()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['kitrobot_ligne'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : état du capteur de ligne")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_KITROBOT), "COTE");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Vrai si ce capteur détecte la ligne — à vérifier sur la carte, certains modules sont inversés.");
    }};
    P.forBlock['kitrobot_ligne'] = function(block) {
        piloteKitrobot();
        return ['_kb_ligne("' + block.getFieldValue('COTE') + '")', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['kitrobot_avancer'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 :")
            .appendField(new Blockly.FieldDropdown(MENU_SENS_AVANCER_KITROBOT), "SENS")
            .appendField("à la vitesse");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("%");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_avancer'] = function(block) {
        piloteKitrobot();
        const vitesse = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        const v = block.getFieldValue('SENS') === 'avant' ? vitesse : '-(' + vitesse + ')';
        return '_kb_avancer(' + v + ')\n';
    };

    Blockly.Blocks['kitrobot_pivoter'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : pivoter")
            .appendField(new Blockly.FieldDropdown(MENU_DIRECTION_KITROBOT), "SENS")
            .appendField("vitesse");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("%");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_pivoter'] = function(block) {
        piloteKitrobot();
        const vitesse = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        return '_kb_pivoter("' + block.getFieldValue('SENS') + '", ' + vitesse + ')\n';
    };

    Blockly.Blocks['kitrobot_moteur'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : contrôler le moteur")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_KITROBOT), "COTE")
            .appendField("direction").appendField(new Blockly.FieldDropdown(MENU_DIRECTION_KITROBOT), "SENS")
            .appendField("vitesse");
        this.appendValueInput("VITESSE").setCheck("Number");
        this.appendDummyInput().appendField("%");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_moteur'] = function(block) {
        piloteKitrobot();
        const vitesse = P.valueToCode(block, 'VITESSE', P.ORDER_NONE) || '0';
        return '_kb_moteur("' + block.getFieldValue('COTE') + '", "' +
               block.getFieldValue('SENS') + '", ' + vitesse + ')\n';
    };

    Blockly.Blocks['kitrobot_arreter_moteur'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : arrêter le moteur")
            .appendField(new Blockly.FieldDropdown(MENU_COTE_KITROBOT), "COTE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_arreter_moteur'] = function(block) {
        piloteKitrobot();
        return '_kb_arreter_moteur("' + block.getFieldValue('COTE') + '")\n';
    };

    Blockly.Blocks['kitrobot_case_avant'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : avancer d'une case");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Distance approximative, minutée (pas d'odométrie) : à ajuster selon le sol.");
    }};
    P.forBlock['kitrobot_case_avant'] = function(block) {
        piloteKitrobot();
        return '_kb_case("avant")\n';
    };

    Blockly.Blocks['kitrobot_case_arriere'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : reculer d'une case");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Distance approximative, minutée (pas d'odométrie) : à ajuster selon le sol.");
    }};
    P.forBlock['kitrobot_case_arriere'] = function(block) {
        piloteKitrobot();
        return '_kb_case("arriere")\n';
    };

    Blockly.Blocks['kitrobot_pivoter_gauche'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : pivoter à gauche");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Rotation approximative (~90°), minutée : à ajuster selon le sol.");
    }};
    P.forBlock['kitrobot_pivoter_gauche'] = function(block) {
        piloteKitrobot();
        return '_kb_virage("antihoraire")\n';
    };

    Blockly.Blocks['kitrobot_pivoter_droite'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : pivoter à droite");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
        this.setTooltip("Rotation approximative (~90°), minutée : à ajuster selon le sol.");
    }};
    P.forBlock['kitrobot_pivoter_droite'] = function(block) {
        piloteKitrobot();
        return '_kb_virage("horaire")\n';
    };

    Blockly.Blocks['kitrobot_arreter'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : arrêter le robot");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_arreter'] = function(block) {
        piloteKitrobot();
        return '_kb_arreter()\n';
    };

    Blockly.Blocks['kitrobot_buzzer'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : buzzer à la fréquence");
        this.appendValueInput("FREQUENCE").setCheck("Number");
        this.appendDummyInput().appendField("Hz pendant");
        this.appendValueInput("DUREE").setCheck("Number");
        this.appendDummyInput().appendField("ms");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_buzzer'] = function(block) {
        piloteKitrobot();
        const freq = P.valueToCode(block, 'FREQUENCE', P.ORDER_NONE) || '440';
        const duree = P.valueToCode(block, 'DUREE', P.ORDER_NONE) || '500';
        return '_kb_buzzer(' + freq + ', ' + duree + ')\n';
    };

    Blockly.Blocks['kitrobot_clignoter'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : clignoter le robot");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_clignoter'] = function(block) {
        piloteKitrobot();
        return '_kb_clignoter()\n';
    };

    Blockly.Blocks['kitrobot_del_couleur'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : LED RGB");
        this.appendValueInput("INDEX").setCheck("Number");
        this.appendDummyInput().appendField("à").appendField(menuCouleur(), "COULEUR");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_del_couleur'] = function(block) {
        piloteKitrobot();
        const index = P.valueToCode(block, 'INDEX', P.ORDER_NONE) || '0';
        return '_kb_del_couleur(' + index + ', ' + block.getFieldValue('COULEUR') + ')\n';
    };

    Blockly.Blocks['kitrobot_del_rgb'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : LED RGB en");
        this.appendValueInput("INDEX").setCheck("Number");
        this.appendDummyInput().appendField("à R");
        this.appendValueInput("R").setCheck("Number");
        this.appendDummyInput().appendField(VERT_RGB);
        this.appendValueInput("V").setCheck("Number");
        this.appendDummyInput().appendField("B");
        this.appendValueInput("B").setCheck("Number");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_del_rgb'] = function(block) {
        piloteKitrobot();
        const index = P.valueToCode(block, 'INDEX', P.ORDER_NONE) || '0';
        const r = P.valueToCode(block, 'R', P.ORDER_NONE) || '0';
        const v = P.valueToCode(block, 'V', P.ORDER_NONE) || '0';
        const b = P.valueToCode(block, 'B', P.ORDER_NONE) || '0';
        return '_kb_del_rgb(' + index + ', ' + r + ', ' + v + ', ' + b + ')\n';
    };

    Blockly.Blocks['kitrobot_arcenciel'] = { init: function() {
        this.appendDummyInput().appendField("Kitrobot v2 : Arc-en-ciel");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_KITROBOT);
    }};
    P.forBlock['kitrobot_arcenciel'] = function(block) {
        piloteKitrobot();
        return '_kb_arcenciel()\n';
    };

    // ---------- LiDAR matriciel DFRobot (SEN0628, I2C 0x30-0x33) ----------
    //
    // Capteur independant, pas propre a un robot particulier (compatible
    // Maqueen ou tout autre montage). Protocole verifie depuis la source
    // officielle DFRobot/pxt-DFRobot_matrixLidarDistanceSensor
    // (matrixLidarDistance.ts) : paquet [0x55, longueur_H, longueur_L,
    // commande, ...donnees], reponse lue octet par octet jusqu'a un octet de
    // statut (0x53 = succes, 0x63 = echec), jamais confronte a un vrai
    // capteur.

    const COULEUR_LIDAR = 65;
    const MENU_ADRESSE_LIDAR = [["0x30", "48"], ["0x31", "49"], ["0x32", "50"], ["0x33", "51"]];

    function piloteLidar() {
        importerMicrobit();
        pilote('lidar', [
            '_LIDAR_ADR = [0x30]',
            '_LIDAR_STATUT_OK = 0x53',
            '_LIDAR_STATUT_ECHEC = 0x63',
            '_LIDAR_DIR = [0]',
            '_LIDAR_URGENCE = [0]',
            '_LIDAR_GAUCHE = [0]',
            '_LIDAR_AVANT = [0]',
            '_LIDAR_DROITE = [0]',
            '',
            'def _lidar_paquet(adresse, commande, donnees=b""):',
            '    longueur = len(donnees) + 1',
            '    entete = bytes([0x55, (longueur >> 8) & 0xFF, longueur & 0xFF, commande])',
            '    i2c.write(adresse, entete + donnees)',
            '    sleep(10)',
            '',
            '# Lit une reponse paquet : statut, commande echo, longueur (2 octets),',
            '# puis "longueur" octets de charge utile. b\'\' si rien de valide recu.',
            'def _lidar_reponse(adresse, commande):',
            '    debut = running_time()',
            '    while running_time() - debut < 200:',
            '        statut = i2c.read(adresse, 1)[0]',
            '        if statut in (_LIDAR_STATUT_OK, _LIDAR_STATUT_ECHEC):',
            '            echo = i2c.read(adresse, 1)[0]',
            '            long_oct = i2c.read(adresse, 2)',
            '            longueur = long_oct[1] << 8 | long_oct[0]',
            '            if echo != commande or longueur == 0:',
            '                return b""',
            '            return i2c.read(adresse, longueur)',
            '    return b""',
            '',
            '# matrice=1 : mode evitement 4x4 (necessaire pour _lidar_donnees_evitement).',
            '# matrice=0 : mode matrice 8x8 complete (necessaire pour _lidar_point).',
            'def _lidar_initialiser(adresse, matrice_8x8):',
            '    _LIDAR_ADR[0] = adresse',
            '    _lidar_paquet(adresse, 1, bytes([0 if matrice_8x8 else 1, 0, 0]))',
            '    _lidar_reponse(adresse, 7)',
            '',
            'def _lidar_distance_evitement(distance_mm):',
            '    d = int(distance_mm)',
            '    _lidar_paquet(_LIDAR_ADR[0], 7, bytes([(d >> 8) & 0xFF, d & 0xFF]))',
            '    _lidar_reponse(_LIDAR_ADR[0], 7)',
            '',
            '# Rafraichit direction/urgence/distances a partir d\'une seule lecture :',
            '# les blocs de lecture ci-dessous relisent ce cache, pas le capteur a',
            '# chaque appel (comme le fait le pilote DFRobot lui-meme).',
            'def _lidar_acquerir():',
            '    _lidar_paquet(_LIDAR_ADR[0], 6)',
            '    d = _lidar_reponse(_LIDAR_ADR[0], 6)',
            '    if len(d) >= 8:',
            '        _LIDAR_DIR[0] = d[0]',
            '        _LIDAR_URGENCE[0] = d[1]',
            '        _LIDAR_GAUCHE[0] = d[2] | d[3] << 8',
            '        _LIDAR_AVANT[0] = d[4] | d[5] << 8',
            '        _LIDAR_DROITE[0] = d[6] | d[7] << 8',
            '',
            'def _lidar_direction():',
            '    return _LIDAR_DIR[0]',
            '',
            'def _lidar_urgence():',
            '    return bool(_LIDAR_URGENCE[0])',
            '',
            'def _lidar_cote(cote):',
            '    if cote == "gauche":',
            '        return _LIDAR_GAUCHE[0]',
            '    if cote == "droite":',
            '        return _LIDAR_DROITE[0]',
            '    return _LIDAR_AVANT[0]',
            '',
            '# Uniquement en mode matrice 8x8 (voir _lidar_initialiser) : x,y de 0 a 7.',
            'def _lidar_point(adresse, x, y):',
            '    _lidar_paquet(adresse, 3, bytes([int(x), int(y)]))',
            '    d = _lidar_reponse(adresse, 3)',
            '    return (d[0] | d[1] << 8) if len(d) >= 2 else 0',
        ]);
    }

    Blockly.Blocks['lidar_initialiser'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR")
            .appendField(new Blockly.FieldDropdown(MENU_ADRESSE_LIDAR), "ADRESSE")
            .appendField(": configurer la taille")
            .appendField(new Blockly.FieldDropdown([["Matrice 8x8", "TRUE"], ["Évitement 4x4", "FALSE"]]), "MODE");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_LIDAR);
        this.setTooltip("À poser une fois avant les autres blocs LiDAR. Le mode évitement 4x4 est nécessaire pour les blocs de la section « Évitement d'obstacle » ; le mode Matrice 8x8 pour « distance mesurée au point x,y ».");
    }};
    P.forBlock['lidar_initialiser'] = function(block) {
        piloteLidar();
        // Valeurs du menu « TRUE »/« FALSE » : en Python, ce sont True/False (sinon NameError a l'execution)
        const matrice = block.getFieldValue('MODE') === 'TRUE' ? 'True' : 'False';
        return '_lidar_initialiser(' + block.getFieldValue('ADRESSE') + ', ' + matrice + ')\n';
    };

    Blockly.Blocks['lidar_point'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR")
            .appendField(new Blockly.FieldDropdown(MENU_ADRESSE_LIDAR), "ADRESSE")
            .appendField(": distance mesurée au point x").appendField(new Blockly.FieldNumber(0, 0, 7, 1), "X")
            .appendField("y").appendField(new Blockly.FieldNumber(0, 0, 7, 1), "Y").appendField("(mm)");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_LIDAR);
    }};
    P.forBlock['lidar_point'] = function(block) {
        piloteLidar();
        return ['_lidar_point(' + block.getFieldValue('ADRESSE') + ', ' + block.getFieldValue('X') + ', ' + block.getFieldValue('Y') + ')', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['lidar_distance_evitement'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR : configurer la distance d'évitement à");
        this.appendValueInput("DISTANCE").setCheck("Number");
        this.appendDummyInput().appendField("(mm)");
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_LIDAR);
        this.setTooltip("Sur un Maqueen, ne pas dépasser 200 mm : au-delà, le faisceau peut toucher le sol et fausser la détection (avertissement du fabricant).");
    }};
    P.forBlock['lidar_distance_evitement'] = function(block) {
        piloteLidar();
        const distance = P.valueToCode(block, 'DISTANCE', P.ORDER_NONE) || '200';
        return '_lidar_distance_evitement(' + distance + ')\n';
    };

    Blockly.Blocks['lidar_acquerir'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR : acquérir les données d'évitement");
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour(COULEUR_LIDAR);
        this.setTooltip("À appeler avant de lire le signal d'urgence, la direction conseillée ou une distance : ces blocs relisent la dernière acquisition, pas le capteur en direct.");
    }};
    P.forBlock['lidar_acquerir'] = function(block) {
        piloteLidar();
        return '_lidar_acquerir()\n';
    };

    Blockly.Blocks['lidar_urgence'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR : signal d'urgence activé ?");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_LIDAR);
        this.setTooltip("Vrai si un obstacle est détecté à moins de 100 mm.");
    }};
    P.forBlock['lidar_urgence'] = function(block) {
        piloteLidar();
        return ['_lidar_urgence()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['lidar_direction'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR : direction à suivre pour éviter l'obstacle");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_LIDAR);
        this.setTooltip("1 = gauche, 2 = droite, 3 = tout droit (d'après la source DFRobot).");
    }};
    P.forBlock['lidar_direction'] = function(block) {
        piloteLidar();
        return ['_lidar_direction()', P.ORDER_FUNCTION_CALL];
    };

    Blockly.Blocks['lidar_direction_est'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR : direction à suivre est")
            .appendField(new Blockly.FieldDropdown([["à gauche", "1"], ["à droite", "2"], ["tout droit", "3"]]), "SENS").appendField("?");
        this.setOutput(true, "Boolean");
        this.setColour(COULEUR_LIDAR);
    }};
    P.forBlock['lidar_direction_est'] = function(block) {
        piloteLidar();
        return ['(_lidar_direction() == ' + block.getFieldValue('SENS') + ')', P.ORDER_RELATIONAL];
    };

    Blockly.Blocks['lidar_distance_cote'] = { init: function() {
        this.appendDummyInput().appendField("LiDAR : distance (en cm) de l'obstacle à")
            .appendField(new Blockly.FieldDropdown([["gauche", "gauche"], ["devant", "avant"], ["droite", "droite"]]), "COTE");
        this.setOutput(true, "Number");
        this.setColour(COULEUR_LIDAR);
    }};
    P.forBlock['lidar_distance_cote'] = function(block) {
        piloteLidar();
        return ['(_lidar_cote("' + block.getFieldValue('COTE') + '") / 10)', P.ORDER_ADDITIVE];
    };

    // ==========================================
    // 1 bis. PROFIL ADMINISTRATEUR — configuration et libellés
    // ==========================================
    // Chargee et cablee AVANT l'injection de Blockly : les deux blocs de
    // depart (au_demarrage, boucle_infinie) sont crees juste apres l'inject,
    // et doivent deja beneficier des libelles personnalises s'il y en a.

    const CLE_CONFIG_ADMIN = 'easybloc_ts_config_admin';
    // Nom Easybloc (31 oct. 2026) : reglages enregistres sous l'ancienne cle repris une fois.
    try { if (localStorage.getItem(CLE_CONFIG_ADMIN) === null && localStorage.getItem('blockly_ts_config_admin') !== null)
              localStorage.setItem(CLE_CONFIG_ADMIN, localStorage.getItem('blockly_ts_config_admin')); } catch (erreur) { /* stockage indisponible */ }

    function configAdminParDefaut() {
        return { categories: { order: [], hidden: [], labels: {}, colors: {} }, groupes: {}, sousMenus: [], libellesBlocs: {} };
    }

    function chargerConfigAdmin() {
        const defaut = configAdminParDefaut();
        try {
            const brut = localStorage.getItem(CLE_CONFIG_ADMIN);
            if (!brut) return defaut;
            const lu = JSON.parse(brut);
            const config = {
                categories: Object.assign(defaut.categories, lu.categories),
                groupes: lu.groupes || {},
                sousMenus: lu.sousMenus || [],
                libellesBlocs: lu.libellesBlocs || {}
            };
            // Config enregistree par une version anterieure aux couleurs : completer
            // les champs manquants plutot que de planter au premier acces.
            if (!config.categories.colors) config.categories.colors = {};
            // Categorie « Affichage » renommee « Matrice LED » (oct. 2026) : une config enregistree avant garde ses reglages.
            const RENOMMEES = { 'Affichage': 'Matrice LED' };
            const c = config.categories;
            for (const [ancien, nouveau] of Object.entries(RENOMMEES)) {
                c.order = (c.order || []).map(n => (n === ancien ? nouveau : n));
                c.hidden = (c.hidden || []).map(n => (n === ancien ? nouveau : n));
                for (const table of [c.labels, c.colors]) {
                    if (table && ancien in table && !(nouveau in table)) { table[nouveau] = table[ancien]; delete table[ancien]; }
                }
            }
            for (const parent in config.groupes) {
                if (!config.groupes[parent].colors) config.groupes[parent].colors = {};
            }
            return config;
        } catch (erreur) { return defaut; }
    }

    function sauvegarderConfigAdmin() {
        try { localStorage.setItem(CLE_CONFIG_ADMIN, JSON.stringify(configAdmin)); }
        catch (erreur) { /* stockage indisponible : la config vaut pour la session */ }
    }

    let configAdmin = chargerConfigAdmin();

    // Chaque appendField("texte") sans nom cree un FieldLabel anonyme. On le
    // repere par sa position parmi les seuls FieldLabel du bloc (ordre des
    // appendField dans init) : une cle stable tant que le bloc n'est pas
    // reecrit, sans avoir a nommer a la main les centaines de libelles.
    function texteChampsLibelle(bloc) {
        const textes = [];
        for (const entree of bloc.inputList) {
            for (const champ of entree.fieldRow) {
                if (champ instanceof Blockly.FieldLabel) textes.push(champ.getValue());
            }
        }
        return textes;
    }

    function appliquerLibellesBloc(bloc) {
        let index = 0;
        for (const entree of bloc.inputList) {
            for (const champ of entree.fieldRow) {
                if (champ instanceof Blockly.FieldLabel) {
                    const voulu = configAdmin.libellesBlocs[bloc.type + '#' + index];
                    if (voulu !== undefined && champ.getValue() !== voulu) champ.setValue(voulu);
                    index++;
                }
            }
        }
    }

    // Espace de travail invisible, jamais injecte dans la page : sert
    // uniquement a instancier chaque type de bloc une fois pour relever ses
    // libelles d'origine, avant que la surcouche ne les modifie.
    const LIBELLES_DEFAUT = {};
    const espaceSonde = new Blockly.Workspace();
    for (const type in Blockly.Blocks) {
        const definition = Blockly.Blocks[type];
        if (!definition || typeof definition.init !== 'function') continue;
        const initOrigine = definition.init;

        try {
            const sonde = espaceSonde.newBlock(type);
            LIBELLES_DEFAUT[type] = texteChampsLibelle(sonde);
            sonde.dispose();
        } catch (erreur) { /* bloc dynamique ou mutateur incompatible hors atelier : ignore */ }

        definition.init = function() {
            initOrigine.call(this);
            appliquerLibellesBloc(this);
        };
    }
    espaceSonde.dispose();

    // ==========================================
    // 2. CRÉATION DE L'INTERFACE (TOOLBOX)
    // ==========================================
    // ---------- Couleurs des categories ----------
    // Une couleur par categorie, UNE seule table : la puce de la colonne de categories (bandeau.js la recopie depuis la
    // couleur de la categorie) ET les blocs de la categorie. Demande de l'utilisateur : les blocs ont exactement la couleur
    // de leur puce. Couleurs de la version Arduino R4 v1.2.9 (COULEUR_CATEGORIE de r4-blocks.js, nov. 2026) : Radio prend
    // la couleur Wi-Fi, Servos celle de Grove (le modele range les servos dans Grove). Capteurs, Actionneurs, Cartes
    // d'extension et Robots, sans equivalent Arduino : couleurs foncees choisies loin des 14 du modele (texte blanc lisible,
    // contraste 5,7 a 9,2). Les sous-categories (Radio, Grove, Cartes d'extension, Robots) ont la couleur de leur parent.
    // Pour changer une couleur : modifier la ligne ci-dessous.
    const PALETTE_CATEGORIES = {
        'Boucles': '#BD4500',
        'Temps': '#2242A9',
        'Matrice LED': '#B6131D',
        'Entrées/Sorties': '#3D4B62',
        'Capteurs': '#00727A',
        'Actionneurs (Audio)': '#7B2E2E',
        'Servos': '#356D48',
        'Cartes d\'extension': '#5C5C1E',
        'DFR0548': '#5C5C1E',
        'Motor:bit': '#5C5C1E',
        'Grove Shield V2.0': '#5C5C1E',
        'BitMaker V2': '#5C5C1E',
        'Radio': '#336C93',
        'IA': '#607610',
        'Grove': '#356D48',
        'Logique': '#936D0A',
        'Variables': '#A10D6E',
        'Maths': '#6A244E',
        'Texte': '#6D4415',
        'Fonctions': '#5F2BD4',
        'Listes': '#88009B',
        'Graphique': '#9B0046',   // couleur de la R4 WiFi (harmonisation dec. 2026 ; avant : #8E1B3A)
        'Kitronik': '#6B7280',
        'Technologie Services': '#C2410C',   // kits Technologie Services (dec. 2026)
        'Pergola': '#C2410C',
        'Portail': '#C2410C',
        "Porte d'entrée": '#C2410C',
        'STOP:bit': '#6B7280',
        'LAMP:bit': '#6B7280',
        'IoT:bit': '#5C5C1E',       // tiroir de Cartes d'extension : meme olive (variante A choisie par l'utilisateur)
        'ACCESS:bit': '#6B7280',    // gris moyen (l'anthracite de la carte disparaissait en theme sombre) (extension, nov. 2026)
        'Robots': '#6E3B8E',
    };
    // Texte des blocs : blanc par defaut ; fonce sur les couleurs claires, ou le blanc contraste a moins de 3:1 (seuil
    // WCAG, luminance relative) : Boucles, Temps, Capteurs, Servos, Logique, Maths, Robots. Regle CSS par couleur : « un bloc dont le fond a cette
    // couleur » -> ses propres libelles (enfants directs : les blocs emboites gardent leur propre regle). Sans effet en
    // contraste eleve (blocs noirs ou blancs, voir index.html).
    (function texteSombreSurBlocsClairs() {
        const lum = hex => {
            const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
            return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        };
        const FONCE = '#1a1a1a', L_FONCE = lum(FONCE);
        const claires = Object.values(PALETTE_CATEGORIES).filter(h => 1.05 / (lum(h) + 0.05) < 3);   // blanc sous 3:1 (seuil WCAG)
        if (!claires.length) return;
        const style = document.createElement('style');
        style.textContent = claires.map(h => ':root:not([data-contrast="high"]) g:has(> path.blocklyPath[fill="' + h + '" i]) > g > text.blocklyText:not(.blocklyDropdownText)')
            .join(',\n') + ' { fill: ' + FONCE + '; }';
        document.head.appendChild(style);
        window.blocsTexteFonce = claires;
    })();
    // Blocs de categories dynamiques de Blockly (absents de la liste du tiroir).
    const BLOCS_PALETTE_SUPPLEMENTAIRES = {
        'Variables': ['variables_get', 'variables_set', 'math_change'],
        'Fonctions': ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_callnoreturn',
                      'procedures_callreturn', 'procedures_ifreturn'],
    };
    // ---------- Ordre des categories ----------
    // Ordre voulu par l'utilisateur (la table sert aussi d'ordre « par defaut » du panneau administrateur, qui part de
    // TOOLBOX_ORIGINAL). Les categories qui n'y figurent pas (robots, LiDAR) restent
    // a la suite, dans leur ordre d'origine. « Communication » est renommee « Radio ».
    // Graphique puis IA apres Listes ; Logique juste apres Boucles ; Radio entre Actionneurs (Audio) et
    // Servos (demandes de l'utilisateur, nov. 2026).
    // Robots reste en toute derniere position, apres IA (regroupement fait dans reordonnerToolbox).
    const ORDRE_CATEGORIES = ['Boucles', 'Logique', 'Temps', 'Matrice LED', 'Entrées/Sorties', 'Capteurs', 'Actionneurs (Audio)', 'Radio', 'Servos', 'Cartes d\'extension', 'Grove', 'Kitronik', 'Technologie Services',
                              'Variables', 'Maths', 'Texte', 'Fonctions', 'Listes', 'Graphique', 'IA'];
    const NOMS_ROBOTS = ['Maqueen Plus', 'Maqueen Lite', 'Kitrobot v2', 'LiDAR'];   // regroupes dans « Robots »
    const CATEGORIE_LISTES = {
        "kind": "category", "name": "Listes", "colour": "260",
        "contents": [
            { "kind": "block", "type": "lists_create_with", "extraState": { "itemCount": 3 } },
            { "kind": "block", "type": "lists_create_with", "extraState": { "itemCount": 0 } },
            { "kind": "block", "type": "lists_length" },
            { "kind": "block", "type": "lists_isEmpty" },
            { "kind": "block", "type": "lists_getIndex" },
            { "kind": "block", "type": "lists_setIndex" },
            { "kind": "block", "type": "lists_getSublist" },
            // Comme EasyBloc R4 WiFi (dec. 2026) : la liste arrive deja branchee, l'eleve voit ou la mettre.
            { "kind": "block", "type": "controls_forEach", "inputs": { "LIST": { "block": { "type": "variables_get", "fields": { "VAR": { "name": "liste" } } } } } }
        ]
    };
    function reordonnerToolbox(toolbox) {
        const cats = toolbox.contents;
        for (const c of cats) if (c.kind === 'category' && c.name === 'Communication') c.name = 'Radio';
        if (!cats.some(c => c.kind === 'category' && c.name === 'Listes')) cats.push(JSON.parse(JSON.stringify(CATEGORIE_LISTES)));
        const rang = c => { const i = ORDRE_CATEGORIES.indexOf(c.name); return i === -1 ? ORDRE_CATEGORIES.length : i; };
        const indexInitial = new Map(cats.map((c, i) => [c, i]));
        cats.sort((a, b) => rang(a) - rang(b) || indexInitial.get(a) - indexInitial.get(b));   // tri stable
        // Sous-categories de Grove par ordre alphabetique (accents et majuscules ignores, ordre francais).
        const grove = cats.find(c => c.kind === 'category' && c.name === 'Grove');
        if (grove && Array.isArray(grove.contents)) {
            grove.contents.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr', { sensitivity: 'base' }));
        }
        // Les quatre robots deviennent des sous-menus d'une categorie « Robots », placee en dernier.
        const robots = cats.filter(c => c.kind === 'category' && NOMS_ROBOTS.includes(c.name));
        if (robots.length) {
            robots.sort((a, b) => NOMS_ROBOTS.indexOf(a.name) - NOMS_ROBOTS.indexOf(b.name));
            for (const r of robots) cats.splice(cats.indexOf(r), 1);
            cats.push({ "kind": "category", "name": "Robots", "colour": "120", "contents": robots });
        }
        return toolbox;
    }

    function appliquerPaletteToolbox(toolbox) {
        reordonnerToolbox(toolbox);
        const parType = {};
        const parcourir = (categories, couleurParent) => {
            for (const cat of categories) {
                if (cat.kind !== 'category') continue;
                const couleur = PALETTE_CATEGORIES[cat.name] || couleurParent;
                if (!couleur) continue;
                cat.colour = couleur;
                for (const type of BLOCS_PALETTE_SUPPLEMENTAIRES[cat.name] || []) if (!parType[type]) parType[type] = couleur;
                const contenu = cat.contents || [];
                for (const e of contenu) if (e.kind === 'block' && e.type && !parType[e.type]) parType[e.type] = couleur;
                parcourir(contenu, couleur);
            }
        };
        parcourir(toolbox.contents, null);
        for (const type of Object.keys(parType)) {
            const def = Blockly.Blocks[type];
            if (!def || def.__palette || typeof def.init !== 'function') continue;
            const initOriginal = def.init;
            const couleur = parType[type];
            def.init = function () { initOriginal.apply(this, arguments); this.setColour(couleur); };
            def.__palette = true;
        }
        return toolbox;
    }

    // Tiroir de blocs (colonne des categories) : taille fixe, quel que soit le zoom de la zone de programmation
    // (demande de l'utilisateur, nov. 2026). Par defaut, Blockly lui donne l'echelle de l'espace de travail.
    Blockly.Flyout.prototype.getFlyoutScale = function () { return 1; };

    // Taille et forme des blocs, comme la version Arduino R4 v1.2.9 (patch du rendu thrasos de blockly-jeulin.html,
    // ecrit pour Blockly 13.1.1 et adapte a Blockly 10.4.3 ; nov. 2026). Renderer « thrasos » (option des deux inject) :
    // - bloc d'instruction d'UNE ligne : 40 px de haut (texte centre) ; blocs ronds, blocs a plusieurs lignes et petits
    //   blocs des fenetres d'engrenage (mutateurs) inchanges ;
    // - bloc en C : partie haute (et parties du milieu) de 40 px, partie basse de 14 px sans la languette, branches
    //   d'au moins 60 px apres le bord interieur du C ;
    // - bloc « si » : parties « si » et « sinon si » a la hauteur exacte de leur condition, « sinon » de la meme
    //   epaisseur que la derniere condition, mots centres sur leur branche ;
    // - encoche en haut de la partie basse d'un bloc en C, ou se loge la languette du dernier bloc range dedans.
    // Seul le dessin change : definition des blocs, code genere et simulation sont intacts.
    (function formeDesBlocs() {
        const HAUTEUR_INSTRUCTION = 40, BAS_C = 14, BRANCHE_MIN = 60, HAUTEUR_CONDITION = 28;
        // Fenetre d'engrenage (mutateur) ET sa petite colonne de blocs : tailles d'origine. La colonne n'est pas marquee
        // isMutator dans Blockly 10, d'ou le test sur l'espace de travail qu'elle sert (targetWorkspace).
        const dansMutateur = b => !!b.workspace && (b.workspace.isMutator
            || !!(b.workspace.isFlyout && b.workspace.targetWorkspace && b.workspace.targetWorkspace.isMutator));
        const estSi = b => !!b && (b.type === 'controls_if' || b.type === 'controls_ifelse') && !dansMutateur(b);
        const info = Blockly.thrasos.RenderInfo.prototype, finalize = info.finalize_;
        info.finalize_ = function () {
            const b = this.block_;
            if (b && !b.outputConnection && (b.previousConnection || b.nextConnection) && !dansMutateur(b)) {
                const lignes = this.rows.filter(r => r instanceof Blockly.blockRendering.InputRow);
                if (lignes.length === 1 && !this.rows.some(r => r.hasStatement)) {
                    const total = this.rows.reduce((t, r) => t + r.height, 0);
                    if (total < HAUTEUR_INSTRUCTION) lignes[0].height += HAUTEUR_INSTRUCTION - total;
                }
            }
            // Blocs en C : on agrandit la derniere ligne de texte de chaque partie (texte centre), sinon l'espace.
            if (b && !dansMutateur(b) && this.rows.some(r => r.hasStatement)) {
                const agrandir = (debut, fin, cible, versLeBas) => {
                    const rangs = this.rows.slice(debut, fin);
                    const total = rangs.reduce((t, r) => t + r.height, 0) - (versLeBas ? this.bottomRow.descenderHeight : 0);
                    if (!rangs.length) return;
                    const T = Blockly.blockRendering.Types;
                    const lignes = rangs.filter(r => r instanceof Blockly.blockRendering.InputRow);
                    const r = lignes.length ? lignes[lignes.length - 1] : rangs[versLeBas ? 0 : rangs.length - 1];
                    const k = rangs.indexOf(r), prise = r.getLastInput && r.getLastInput();
                    const conditionSi = estSi(this.block_) && k > 0 && prise && T.isExternalInput(prise);
                    const cond = conditionSi && prise.connectedBlock ? prise.connectedBlock.getHeightWidth().height : HAUTEUR_CONDITION;
                    const decalage = this.constants_.TAB_OFFSET_FROM_TOP;
                    // « si » et « sinon si » : la partie a la hauteur de sa condition, collee au bloc du dessus et au
                    // premier bloc range dessous (la condition commence TAB_OFFSET_FROM_TOP au-dessus de sa ligne ; apres
                    // un bloc range, elle remonte de la languette de celui-ci).
                    if (conditionSi) {
                        const avant = rangs.slice(0, k).reduce((t, x) => t + x.height, 0);
                        const precedent = debut > 0 && this.rows[debut - 1].getLastInput();
                        const remonte = precedent && precedent.connectedBlock ? this.constants_.NOTCH_HEIGHT : 0;
                        rangs[k - 1].height += Math.max(-rangs[k - 1].height, decalage - remonte - avant);
                        rangs.slice(k + 1).forEach(x => { x.height = 0; });
                        const texte = Math.max(0, ...r.elements.filter(e => T.isField(e)).map(e => e.height));
                        r.height = Math.max(texte, cond - decalage);
                        return;
                    }
                    // « sinon » (partie vide entre deux encoches) : aussi epaisse que la branche de la derniere condition.
                    if (estSi(this.block_) && debut > 0 && !lignes.length) {
                        const entrees = this.block_.inputList.filter(e => /^IF\d+$/.test(e.name));
                        const derniere = entrees.length && entrees[entrees.length - 1].connection.targetBlock();
                        const epaisseur = derniere ? derniere.getHeightWidth().height : HAUTEUR_CONDITION;
                        const precedent = this.rows[debut - 1].getLastInput();
                        const remonte = precedent && precedent.connectedBlock ? this.constants_.NOTCH_HEIGHT : 0;
                        rangs.forEach((x, n) => { x.height = n ? 0 : Math.max(0, epaisseur - remonte); });
                        return;
                    }
                    if (total >= cible) return;
                    r.height += cible - total;
                };
                let debut = 0;
                this.rows.forEach((r, i) => {
                    if (!r.hasStatement) return;
                    agrandir(debut, i, HAUTEUR_INSTRUCTION, false);
                    debut = i + 1;
                });
                agrandir(debut, this.rows.length, BAS_C, true);
            }
            return finalize.call(this);
        };
        // Mots du bloc « si » centres sur leur branche, sur l'encre des lettres (mesuree au canevas) et non sur la boite
        // de la police : des minuscules centrees sur la boite paraissent trop basses.
        const centre = info.getElemCenterline_;
        const encre = {};
        const decalageEncre = (texte, police) => {
            const cle = police + '|' + texte;
            if (!(cle in encre)) {
                const ctx = (decalageEncre.c = decalageEncre.c || document.createElement('canvas')).getContext('2d');
                ctx.font = police;
                const m = ctx.measureText(texte);
                encre[cle] = ((m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) - (m.fontBoundingBoxDescent - m.fontBoundingBoxAscent)) / 2;
            }
            return encre[cle];
        };
        info.getElemCenterline_ = function (row, elem) {
            const T = Blockly.blockRendering.Types;
            if (!estSi(this.block_) || !T.isField(elem) || elem.isEditable || !elem.field) return centre.call(this, row, elem);
            const rangs = this.rows, i = rangs.indexOf(row);
            const y = [];
            rangs.reduce((t, r, n) => (y[n] = t) + r.height, 0);
            const bande = n => {   // milieu de la partie qui contient la ligne n (hors encoches)
                let a = n, z = n;
                while (a > 0 && !rangs[a - 1].hasStatement) a--;
                while (z < rangs.length - 1 && !rangs[z + 1].hasStatement) z++;
                return (y[a] + y[z] + rangs[z].height) / 2;
            };
            let cible = bande(i);
            const prise = row.getLastInput && row.getLastInput();
            if (!row.hasStatement && prise && T.isExternalInput(prise)) {   // « si », « sinon si » : milieu de la condition
                const cond = prise.connectedBlock ? prise.connectedBlock.getHeightWidth().height : HAUTEUR_CONDITION;
                cible = y[i] - this.constants_.TAB_OFFSET_FROM_TOP + cond / 2;
            }
            if (row.hasStatement) {   // « faire », « sinon »
                let n = i - 1, texte = false;
                while (n >= 0 && !rangs[n].hasStatement) { if (rangs[n] instanceof Blockly.blockRendering.InputRow) texte = true; n--; }
                const remonte = n >= 0 && rangs[n].getLastInput() && rangs[n].getLastInput().connectedBlock ? this.constants_.NOTCH_HEIGHT : 0;
                cible = (!texte && n >= 0) ? bande(i - 1) - remonte / 2
                    : y[i] + Math.min(row.height, HAUTEUR_INSTRUCTION - this.constants_.NOTCH_HEIGHT) / 2;
            }
            const t = elem.field.textElement_ || (elem.field.getSvgRoot && elem.field.getSvgRoot().querySelector('text'));
            const police = t ? getComputedStyle(t).font : '';
            return cible - (police ? decalageEncre(elem.field.getText(), police) : 0);
        };
        const bornes = info.computeBounds_;
        info.computeBounds_ = function () {
            bornes.call(this);
            const b = this.block_;
            if (!b || dansMutateur(b) || !this.rows.some(r => r.hasStatement)) return;
            const manque = this.startX + this.statementEdge + BRANCHE_MIN - this.width;
            if (manque > 0) {
                this.width += manque;
                this.widthWithChildren = Math.max(this.widthWithChildren, this.width);
            }
        };
        // Encoche en haut de la partie basse d'un bloc en C, juste sous la languette du dernier bloc range dedans (copie de
        // Drawer.drawStatementInput_, encoche ajoutee apres le coin interieur du bas). Drawer de thrasos seulement.
        const dessin = (Blockly.thrasos.Drawer || Blockly.blockRendering.Drawer).prototype;
        dessin.drawStatementInput_ = function (row) {
            const input = row.getLastInput();
            if (!input) return;
            const P = Blockly.utils.svgPaths, coins = this.constants_.INSIDE_CORNERS;
            const x = input.xPos + input.notchOffset + input.shape.width;
            const coinHaut = input.shape.pathRight + P.lineOnAxis('h', -(input.notchOffset - coins.width)) + coins.pathTop;
            let dernier = input.connectedBlock;
            while (dernier && dernier.getNextBlock()) dernier = dernier.getNextBlock();
            const languette = dernier && dernier.nextConnection ? this.constants_.NOTCH_HEIGHT : 0;
            this.outlinePath_ += P.lineOnAxis('H', x) + coinHaut
                + P.lineOnAxis('v', row.height - 2 * coins.height - languette) + coins.pathBottom
                + P.lineOnAxis('H', input.xPos + input.notchOffset) + input.shape.pathLeft
                + P.lineOnAxis('H', row.xPos + row.width);
            this.positionStatementInputConnection_(row);
        };
        // Bord droit : jamais plus bas que le bas du bloc. La partie basse d'un bloc en C, agrandie a BAS_C ci-dessus,
        // pouvait depasser le bas de 4 px (la languette) : le contour descendait puis remontait (« V 80 V 76 ») et
        // ce trait d'aller-retour, dessine avec le lisere clair, faisait un petit trait vertical sous le coin bas droit
        // (signale par l'utilisateur, nov. 2026).
        dessin.drawRightSideRow_ = function (row) {
            const bas = this.info_.bottomRow;
            const y = row.yPos + row.height;
            this.outlinePath_ += Blockly.utils.svgPaths.lineOnAxis('V', bas ? Math.min(y, bas.baseline) : y);
        };
    })();

    window.workspace = Blockly.inject('blocklyDiv', {
      // Pas de « Reduire le bloc », « Reduire / Developper les blocs » (comme EasyBloc R4 WiFi, dec. 2026)
      collapse: false,
      renderer: 'thrasos',   // dessin des blocs de la version Arduino R4 (voir formeDesBlocs ci-dessus)
      // Police Inter des le depart (meme police que POLICE_BLOCS, plus bas) : chaque texte de bloc garde la mesure de
      // la police du theme en vigueur a sa creation ; sans cela, les premiers blocs restent mesures en sans-serif.
      theme: Blockly.Theme.defineTheme('demarrageMicrobitV2', {
        base: Blockly.Themes.Classic, fontStyle: { family: "Inter, 'Segoe UI', Arial, sans-serif", weight: '500' } }),
      // Images (corbeille, fleches) et sons de Blockly : dossier LOCAL. Sans
      // cette option, Blockly va les chercher sur blockly-demo.appspot.com.
      media: 'lib/blockly/media/',
      // Sans ces options, Blockly reste figé à l'échelle 1 : ni boutons de zoom,
      // ni molette, ni recentrage. Molette seule = zoom (voir move.wheel plus bas).
      zoom: {
        // Boutons ronds de Blockly (recentrer, +, -) dans la zone de blocs, en plus du
        // groupe de la barre du haut (demande de l'utilisateur, image de reference).
        // Ils sont dessines dans le canevas : voir les reglages de position / de
        // chevauchement avec la corbeille dans index.html (.blocklyZoom...).
        controls: true,
        wheel: true,
        pinch: true,
        startScale: 1.0,
        minScale: 0.3,
        maxScale: 3.0,
        scaleSpeed: 1.2
      },
      move: {
        scrollbars: { horizontal: true, vertical: true },
        drag: true,
        // Demande de l'utilisateur : la molette seule zoome / dezoome (autour du
        // curseur). Il faut zoom.wheel ACTIF et move.wheel INACTIF : avec les deux,
        // Blockly reserve le zoom a Ctrl+molette et fait defiler avec la molette.
        // On defile desormais au glisser (fond de l'espace) ou aux barres de defilement.
        wheel: false
      },
      grid: { spacing: 20, length: 3, colour: '#d9d9d9', snap: true },   // comme la version Arduino R4 (couleur par mode : --ec-grille)
      trashcan: true,
      // Un seul bloc de demarrage a la fois : deux rendraient l'ordre
      // d'execution ambigu. Le tiroir grise le bloc quand il est deja pose.
      maxInstances: { 'au_demarrage': 1 },
      toolbox: appliquerPaletteToolbox({
        "kind": "categoryToolbox",
        "contents": [
          {
            "kind": "category", "name": "Temps", "colour": "230",
            "contents": [
              // Titres de groupes comme la version Arduino R4 (GROUPES de r4-blocks.js, nov. 2026)
              { "kind": "label", "text": "Attendre", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "attendre_temps", "inputs": { "TEMPS": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } } } },
              { "kind": "label", "text": "Répéter régulièrement", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "repeter_toutes_les" },
              { "kind": "label", "text": "Chronomètre", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "reset_chrono" },
              { "kind": "block", "type": "valeur_chrono" },
              { "kind": "block", "type": "chrono_pause" },
              { "kind": "label", "text": "Mesurer le temps", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "temps_execution" }
            ]
          },
          {
            "kind": "category", "name": "Matrice LED", "colour": "160",
            "contents": [
              // Un texte ou une valeur (nombre, variable, calcul) : les deux exemplaires le montrent (dec. 2026).
              { "kind": "block", "type": "afficher_valeur", "inputs": { "VALEUR": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour !" } } } } },
              { "kind": "block", "type": "afficher_valeur", "inputs": { "VALEUR": { "shadow": { "type": "math_number", "fields": { "NUM": "25" } } } } },
              { "kind": "block", "type": "faire_defiler", "inputs": { "VALEUR": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour !" } } } } },
              { "kind": "block", "type": "faire_defiler", "inputs": { "VALEUR": { "shadow": { "type": "math_number", "fields": { "NUM": "25" } } } } },
              { "kind": "block", "type": "afficher_icone" },
              { "kind": "block", "type": "afficher_image_matrice" },
              { "kind": "block", "type": "effacer_ecran" }
            ]
          },
          {
            "kind": "category", "name": "Entrées/Sorties", "colour": "210",
            "contents": [
              { "kind": "block", "type": "si_bouton_appuye" },
              { "kind": "block", "type": "si_logo_touche" },
              { "kind": "block", "type": "si_secoue_alors" },
              { "kind": "block", "type": "bouton_est_appuye" },
              { "kind": "block", "type": "logo_est_touche" },
              { "kind": "block", "type": "nombre_clics_bouton" },
              { "kind": "block", "type": "reinitialiser_microbit" },
              // « afficher … dans la console » : dans Entrees/Sorties, comme EasyBloc R4 WiFi (dec. 2026)
              { "kind": "label", "text": "Console", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "afficher_console", "inputs": { "VALEUR": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour !" } } } } }
            ]
          },
          {
            "kind": "category", "name": "Capteurs", "colour": "300",
            "contents": [
              { "kind": "block", "type": "lorsque_bouton" },
              { "kind": "block", "type": "lorsque_geste" },
              { "kind": "block", "type": "lorsque_broche" },
              { "kind": "block", "type": "lorsque_son_detecte" },
              { "kind": "block", "type": "lorsque_logo" },
              { "kind": "block", "type": "capteur_acceleration" },
              { "kind": "block", "type": "broche_est_pressee" },
              { "kind": "block", "type": "capteur_luminosite" },
              { "kind": "block", "type": "capteur_boussole_direction" },
              { "kind": "block", "type": "capteur_temperature" },
              { "kind": "block", "type": "geste_est_actif" },
              { "kind": "block", "type": "micro_intensite_son" },
              { "kind": "block", "type": "capteur_boussole_calibrer" },
              { "kind": "block", "type": "capteur_boussole_force" },
              { "kind": "block", "type": "capteur_rotation" },
              { "kind": "block", "type": "gamme_accelerometre" },
              { "kind": "block", "type": "micro_definir_seuil", "inputs": { "SEUIL": { "shadow": { "type": "math_number", "fields": { "NUM": "128" } } } } }
            ]
          },
          {
            "kind": "category", "name": "Actionneurs (Audio)", "colour": "330",
            "contents": [
              { "kind": "block", "type": "audio_jouer" },
              { "kind": "block", "type": "audio_arreter" },
              { "kind": "block", "type": "music_jouer_melodie" },
              { "kind": "block", "type": "speech_dire", "inputs": { "TEXT": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour !" } } } } }
            ]
          },
          {
            "kind": "category", "name": "Communication", "colour": "120",
            "contents": [
            {
            "kind": "category", "name": "Groupe", "colour": "120",
            "contents": [
              { "kind": "block", "type": "radio_activer" },
              { "kind": "block", "type": "radio_groupe", "inputs": { "GROUPE": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } } } }
            ]
            },
            {
            "kind": "category", "name": "Envoi", "colour": "120",
            "contents": [
              { "kind": "block", "type": "radio_envoyer_nombre", "inputs": { "NOMBRE": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "radio_envoyer_valeur", "inputs": { "NOM": { "shadow": { "type": "text", "fields": { "TEXT": "nom" } } }, "VALEUR": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "radio_envoyer_texte", "inputs": { "MESSAGE": { "shadow": { "type": "text", "fields": { "TEXT": "salut" } } } } }
            ]
            },
            {
            "kind": "category", "name": "Réception", "colour": "120",
            "contents": [
              { "kind": "block", "type": "radio_quand_recu" },
              { "kind": "block", "type": "radio_lecture" }
            ]
            },
            {
            "kind": "category", "name": "Plus", "colour": "120",
            "contents": [
              { "kind": "block", "type": "radio_puissance", "inputs": { "NIVEAU": { "shadow": { "type": "math_number", "fields": { "NUM": "7" } } } } },
              { "kind": "block", "type": "radio_canal", "inputs": { "CANAL": { "shadow": { "type": "math_number", "fields": { "NUM": "7" } } } } }
            ]
            }
            ]
          },
          {
            // Blocs de l'editeur R4 (nov. 2026) : courbes de l'onglet Graphique de la console
            "kind": "category", "name": "Graphique", "colour": "330",
            "contents": [
              { "kind": "label", "text": "Tracer", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "graph_tracer", "inputs": { "VAL": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "graph_point", "inputs": { "X": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "Y": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "graph_axes" },
              { "kind": "label", "text": "Gérer le graphique", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "graph_effacer" },
              { "kind": "block", "type": "graph_arreter" },
              { "kind": "block", "type": "graph_reprendre" }
            ]
          },
          {
            "kind": "category", "name": "IA", "colour": "330",
            "contents": [
              // Meme bouton que dans le pied du panneau IA (ia.js) : vert plein pendant l'envoi (dec. 2026).
              { "kind": "button", "text": "Envoyer à la carte", "callbackKey": "EB_ENVOI_CARTE", "web-class": "eb-creer eb-envoi-carte" },
              { "kind": "label", "text": "Caméra et micro", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "ia_camera" },
              { "kind": "block", "type": "ia_micro" },
              { "kind": "label", "text": "Reconnaissance", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "ia_lorsque_reconnu" },
              { "kind": "block", "type": "ia_classe_est" },
              { "kind": "block", "type": "ia_derniere_classe" },
              { "kind": "block", "type": "ia_confiance" },
              { "kind": "label", "text": "QR codes et codes-barres", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "ia_qr_lorsque_lu" },
              { "kind": "block", "type": "ia_qr_visible" },
              { "kind": "block", "type": "ia_qr_texte" }
            ]
          },
          {
            "kind": "category", "name": "Servos", "colour": String(COULEUR_SERVO),
            "contents": [
              { "kind": "label", "text": "Positionnel", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "servo_angle", "inputs": { "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } },

              { "kind": "label", "text": "En continu", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "servo_continu", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "50" } } } } },
              { "kind": "block", "type": "servo_arreter" },

              { "kind": "label", "text": "Configuration", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "servo_arret_neutre" },
              { "kind": "block", "type": "servo_intervalle", "inputs": { "MINI": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "MAXI": { "shadow": { "type": "math_number", "fields": { "NUM": "180" } } } } },
              { "kind": "block", "type": "servo_impulsion", "inputs": { "MICROS": { "shadow": { "type": "math_number", "fields": { "NUM": "1500" } } } } }
            ]
          },
          {
            // Cartes d'extension reunies (choix de l'utilisateur, maquette A) : une sous-categorie par carte, comme Grove.
            "kind": "category", "name": "Cartes d'extension", "colour": "190",
            "contents": [
            {
            "kind": "category", "name": "DFR0548", "colour": "190",
            "contents": [
              { "kind": "label", "text": "Servomoteurs (S1 à S8)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "dfr_servo", "inputs": { "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } },
              { "kind": "label", "text": "Moteurs (M1 à M4)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "dfr_moteur", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "150" } } } } },
              { "kind": "block", "type": "dfr_moteur_arreter" },
              { "kind": "label", "text": "Moteurs pas à pas", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "dfr_pas_a_pas", "inputs": { "QUANTITE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } }
            ]
            },
            {
            // Cartes a prises Grove (nov. 2026) : le bloc « carte d'extension » choisit la carte du montage
            "kind": "category", "name": "Grove Shield V2.0", "colour": "190",
            "contents": [
              { "kind": "block", "type": "carte_grove_shield" }
            ]
            },
            {
            "kind": "category", "name": "BitMaker V2", "colour": "190",
            "contents": [
              { "kind": "block", "type": "carte_bitmaker" },
              { "kind": "label", "text": "LED RGB de la carte (P13)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "bitmaker_led", "fields": { "LED": "0", "COULEUR": "0xFF0000" } },
              { "kind": "block", "type": "bitmaker_leds", "fields": { "COULEUR": "0x00FF00" } },
              { "kind": "block", "type": "bitmaker_leds_eteindre" }
            ]
            },
            {
            "kind": "category", "name": "Motor:bit", "colour": "210",
            "contents": [
              { "kind": "label", "text": "Moteurs (M1 et M2)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "motorbit_moteur", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "150" } } } } },
              { "kind": "block", "type": "motorbit_moteur_arreter" }
            ]
            },
            {
            // Extension ELECFREAKS IoT:bit (nov. 2026) : masquee tant qu'on ne l'ajoute pas (Fichier > Extensions) ;
            // tiroir de « Cartes d'extension » (demande de l'utilisateur, nov. 2026)
            "kind": "category", "name": "IoT:bit", "colour": "#5C5C1E",
            "contents": [
              { "kind": "label", "text": "WiFi (module sur P8 et P12)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "iotbit_wifi", "inputs": { "SSID": { "shadow": { "type": "text", "fields": { "TEXT": "maison" } } }, "MDP": { "shadow": { "type": "text", "fields": { "TEXT": "" } } } } },
              { "kind": "block", "type": "iotbit_wifi_ok" },
              { "kind": "label", "text": "ThingSpeak", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "iotbit_thingspeak", "inputs": { "CLE": { "shadow": { "type": "text", "fields": { "TEXT": "" } } }, "V1": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "label", "text": "MQTT", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "iotbit_mqtt", "inputs": { "HOTE": { "shadow": { "type": "text", "fields": { "TEXT": "broker.hivemq.com" } } }, "PORT": { "shadow": { "type": "math_number", "fields": { "NUM": "1883" } } } } },
              { "kind": "block", "type": "iotbit_publier", "inputs": { "MSG": { "shadow": { "type": "text", "fields": { "TEXT": "bonjour" } } }, "SUJET": { "shadow": { "type": "text", "fields": { "TEXT": "classe/message" } } } } },
              { "kind": "block", "type": "iotbit_abonner", "inputs": { "SUJET": { "shadow": { "type": "text", "fields": { "TEXT": "classe/message" } } } } },
              { "kind": "block", "type": "iotbit_message" },
              { "kind": "label", "text": "Buzzer (P0) : blocs Musique ; horloge DS1307 : Grove > Horloge (RTC)", "web-class": "groupe-flyout" }
            ]
            }
            ]
          },
          {
            // Extensions Kitronik (nov. 2026, variante A choisie par l'utilisateur) : une categorie « Kitronik », un
            // tiroir par carte. Absente tant qu'aucune carte n'est ajoutee (Fichier > Extensions) ; seules les cartes
            // ajoutees y figurent (construireToolbox).
            "kind": "category", "name": "Kitronik", "colour": "#6B7280",
            "contents": [
            {
              // Extension Kitronik STOP:bit (nov. 2026) : masquee tant qu'on ne l'ajoute pas (Fichier > Extensions)
              "kind": "category", "name": "STOP:bit", "colour": "#6B7280",
              "contents": [
                { "kind": "label", "text": "Feu tricolore (rouge P0, orange P1, vert P2)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "stopbit_etat" },
                { "kind": "block", "type": "stopbit_led" },
                { "kind": "block", "type": "stopbit_eteindre" },
                { "kind": "label", "text": "Câblage par fils (avec la Motor:bit, par exemple)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "stopbit_cablage" }
              ]
            },
            {
              // Extension Kitronik LAMP:bit (nov. 2026) : masquee tant qu'on ne l'ajoute pas (Fichier > Extensions)
              "kind": "category", "name": "LAMP:bit", "colour": "#6B7280",
              "contents": [
                { "kind": "label", "text": "Lampadaire (lampe P0, capteur de lumière P1)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "lampbit_lampe" },
                { "kind": "block", "type": "lampbit_lumiere" },
                { "kind": "block", "type": "lampbit_sombre", "inputs": { "SEUIL": { "shadow": { "type": "math_number", "fields": { "NUM": "350" } } } } },
                { "kind": "label", "text": "Câblage par fils (avec la Motor:bit, par exemple)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "lampbit_cablage" }
              ]
            },
            {
              // Extension Kitronik ACCESS:bit (nov. 2026) : masquee tant qu'on ne l'ajoute pas (Fichier > Extensions)
              "kind": "category", "name": "ACCESS:bit", "colour": "#6B7280",
              "contents": [
                { "kind": "label", "text": "Barrière (servo P0) et buzzer (P1)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "accessbit_barriere" },
                { "kind": "block", "type": "accessbit_bip", "inputs": { "NOMBRE": { "shadow": { "type": "math_number", "fields": { "NUM": "2" } } } } },
                { "kind": "label", "text": "Câblage par fils (avec la Motor:bit, par exemple)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "accessbit_cablage" }
              ]
            }
            ]
          },
          {
            // Kits Technologie Services (dec. 2026) : une categorie « Technologie Services », un tiroir par kit (Pergola).
            // Absente tant qu'aucun kit n'est ajoute (Fichier > Extensions), comme « Kitronik » (construireToolbox).
            "kind": "category", "name": "Technologie Services", "colour": "#C2410C",
            "contents": [
            {
              "kind": "category", "name": "Pergola", "colour": "#C2410C",
              "contents": [
                { "kind": "label", "text": "Lames orientables (servomoteur P2)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "pergola_lames" },
                { "kind": "block", "type": "pergola_angle", "inputs": { "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "45" } } } } },
                { "kind": "label", "text": "Éclairage (ruban de 10 LED sur P1)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "pergola_eclairage" },
                { "kind": "block", "type": "pergola_led", "inputs": { "NUMERO": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } } } },
                { "kind": "block", "type": "pergola_eteindre" },
                { "kind": "label", "text": "Capteur de pluie (P0)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "pergola_pluie" },
                { "kind": "block", "type": "pergola_eau" },
                { "kind": "label", "text": "Câblage (si les fils ne suivent pas ce brochage)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "pergola_cablage" }
              ]
            },
            {
              "kind": "category", "name": "Portail", "colour": "#C2410C",
              "contents": [
                { "kind": "label", "text": "Portail à bras articulé (servomoteur P0)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "portail_mouvement" },
                { "kind": "block", "type": "portail_angle", "inputs": { "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } },
                { "kind": "block", "type": "portail_ouvert" },
                { "kind": "block", "type": "portail_angle_valeur" },
                { "kind": "label", "text": "Câblage (si le fil n'est pas sur P0)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "portail_cablage" }
              ]
            },
            {
              "kind": "category", "name": "Porte d'entrée", "colour": "#C2410C",
              "contents": [
                { "kind": "label", "text": "Porte d'entrée (aimant, détecteur de mouvement P1)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "porte_fermee" },
                { "kind": "block", "type": "porte_mouvement" },
                { "kind": "block", "type": "porte_force" },
                { "kind": "label", "text": "Câblage (si le détecteur n'est pas sur P1)", "web-class": "groupe-flyout" },
                { "kind": "block", "type": "porte_cablage" }
              ]
            }
            ]
          },
          {
            "kind": "category", "name": "Maqueen Plus", "colour": String(COULEUR_MAQUEEN),
            "contents": [
              { "kind": "label", "text": "Moteurs", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_moteur", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "150" } } } } },
              { "kind": "block", "type": "maqueen_arreter" },

              { "kind": "label", "text": "Capteurs de ligne", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_ligne_etat" },
              { "kind": "block", "type": "maqueen_ligne_valeur" },

              { "kind": "label", "text": "Phares et LED", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_phare" },
              { "kind": "block", "type": "maqueen_rgb_couleur" },
              { "kind": "block", "type": "maqueen_rgb_eteindre" },

              { "kind": "label", "text": "Ultrason", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_distance" },

              { "kind": "label", "text": "Suiveur de ligne (V3)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_v3_vitesse_suivi" },
              { "kind": "block", "type": "maqueen_v3_mode_carrefour" },
              { "kind": "block", "type": "maqueen_v3_mode_T" },
              { "kind": "block", "type": "maqueen_v3_mode_gauche" },
              { "kind": "block", "type": "maqueen_v3_mode_droite" },
              { "kind": "block", "type": "maqueen_v3_suiveur" },
              { "kind": "block", "type": "maqueen_v3_intersection_detectee" },
              { "kind": "block", "type": "maqueen_v3_intersection_est" },
              { "kind": "block", "type": "maqueen_v3_luminosite" },

              { "kind": "label", "text": "PID (V3)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_v3_pid_avancer", "inputs": { "DISTANCE": { "shadow": { "type": "math_number", "fields": { "NUM": "50" } } } } },
              { "kind": "block", "type": "maqueen_v3_pid_tourner", "inputs": { "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } },
              { "kind": "block", "type": "maqueen_v3_vitesse_reelle" },
              { "kind": "block", "type": "maqueen_v3_pid_stop" },
              { "kind": "block", "type": "maqueen_v3_del_carrosserie" },

              { "kind": "label", "text": "Télécommande infrarouge", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueen_ir_init" },
              { "kind": "block", "type": "lorsque_ir_noire" },
              { "kind": "block", "type": "lorsque_ir_grise" },
              { "kind": "block", "type": "maqueen_ir_decoder" },
              { "kind": "block", "type": "maqueen_ir_dernier_code" }
            ]
          },
          {
            "kind": "category", "name": "Maqueen Lite", "colour": String(COULEUR_MAQUEEN_LITE),
            "contents": [
              { "kind": "label", "text": "Moteurs", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueenlite_moteur", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "150" } } } } },
              { "kind": "block", "type": "maqueenlite_arreter" },

              { "kind": "label", "text": "Capteurs", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueenlite_distance" },
              { "kind": "block", "type": "maqueenlite_ligne" },
              { "kind": "block", "type": "lorsque_maqueenlite_ligne" },

              { "kind": "label", "text": "LED et servos", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "maqueenlite_del" },
              { "kind": "block", "type": "maqueenlite_servo", "inputs": { "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } }
            ]
          },
          {
            "kind": "category", "name": "Kitrobot v2", "colour": String(COULEUR_KITROBOT),
            "contents": [
              { "kind": "label", "text": "Configuration (facultatif)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "kitrobot_definir_servos" },
              { "kind": "block", "type": "kitrobot_definir_ultrason" },
              { "kind": "block", "type": "kitrobot_definir_buzzer" },
              { "kind": "block", "type": "kitrobot_definir_lignes" },
              { "kind": "block", "type": "kitrobot_definir_ruban" },

              { "kind": "label", "text": "Détection", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "kitrobot_distance" },
              { "kind": "block", "type": "kitrobot_ligne" },

              { "kind": "label", "text": "Déplacement", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "kitrobot_avancer", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "30" } } } } },
              { "kind": "block", "type": "kitrobot_pivoter", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "30" } } } } },
              { "kind": "block", "type": "kitrobot_moteur", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "30" } } } } },
              { "kind": "block", "type": "kitrobot_arreter_moteur" },
              { "kind": "block", "type": "kitrobot_case_avant" },
              { "kind": "block", "type": "kitrobot_case_arriere" },
              { "kind": "block", "type": "kitrobot_pivoter_gauche" },
              { "kind": "block", "type": "kitrobot_pivoter_droite" },
              { "kind": "block", "type": "kitrobot_arreter" },

              { "kind": "label", "text": "Contrôle", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "kitrobot_buzzer", "inputs": { "FREQUENCE": { "shadow": { "type": "math_number", "fields": { "NUM": "440" } } }, "DUREE": { "shadow": { "type": "math_number", "fields": { "NUM": "500" } } } } },

              { "kind": "label", "text": "LED RGB", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "kitrobot_clignoter" },
              { "kind": "block", "type": "kitrobot_del_couleur", "inputs": { "INDEX": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "kitrobot_del_rgb", "inputs": { "INDEX": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "R": { "shadow": { "type": "math_number", "fields": { "NUM": "255" } } }, "V": { "shadow": { "type": "math_number", "fields": { "NUM": "255" } } }, "B": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "kitrobot_arcenciel" }
            ]
          },
          {
            "kind": "category", "name": "LiDAR", "colour": String(COULEUR_LIDAR),
            "contents": [
              { "kind": "block", "type": "lidar_initialiser" },
              { "kind": "block", "type": "lidar_point" },

              { "kind": "label", "text": "Évitement d'obstacle", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "lidar_distance_evitement", "inputs": { "DISTANCE": { "shadow": { "type": "math_number", "fields": { "NUM": "200" } } } } },
              { "kind": "block", "type": "lidar_acquerir" },
              { "kind": "block", "type": "lidar_urgence" },
              { "kind": "block", "type": "lidar_direction" },
              { "kind": "block", "type": "lidar_direction_est" },
              { "kind": "block", "type": "lidar_distance_cote" }
            ]
          },
          {
            // 37 blocs dans un seul tiroir demandaient plus de deux ecrans de
            // defilement : les derniers etaient introuvables en pratique. Un
            // sous-menu par module, chacun tenant d'un coup d'oeil.
            "kind": "category", "name": "Grove", "colour": String(COULEUR_GROVE),
            "contents": [
            {
            // LED, barre de LED et ruban RGB reunis : un titre par module, un trait fin entre deux modules (comme « Affichage »).
            "kind": "category", "name": "LED", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "label", "text": "LED", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_led_etat" },
              { "kind": "block", "type": "grove_led_luminosite", "inputs": { "NIVEAU": { "shadow": { "type": "math_number", "fields": { "NUM": "1023" } } } } },
              { "kind": "label", "text": "Barre de LED", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_barre_niveau", "inputs": { "NIVEAU": { "shadow": { "type": "math_number", "fields": { "NUM": "5" } } } } },
              { "kind": "block", "type": "grove_barre_led", "inputs": { "LED": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } } } },
              { "kind": "label", "text": "Ruban RGB (WS2813)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_ruban_definir" },
              { "kind": "block", "type": "grove_ruban_couleur" },
              { "kind": "block", "type": "grove_ruban_effacer" },
              { "kind": "block", "type": "grove_ruban_couleur_index", "inputs": { "INDEX": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_ruban_effacer_index", "inputs": { "INDEX": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_ruban_perso", "inputs": { "R": { "shadow": { "type": "math_number", "fields": { "NUM": "255" } } }, "V": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "B": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_ruban_perso_index", "inputs": { "INDEX": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "R": { "shadow": { "type": "math_number", "fields": { "NUM": "255" } } }, "V": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "B": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_ruban_luminosite", "inputs": { "NIVEAU": { "shadow": { "type": "math_number", "fields": { "NUM": "100" } } } } }
            ]
            },
            {
            // Buzzer et lecteur MP3 reunis dans « Musique » (dec. 2026, demande de l'utilisateur) : un titre par module.
            // Lecteur MP3 Grove v3.0 (nov. 2026, variante « quatre blocs » choisie par l'utilisateur)
            "kind": "category", "name": "Musique", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "label", "text": "Buzzer", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_buzzer_etat" },
              { "kind": "block", "type": "grove_buzzer_bip", "inputs": { "DUREE": { "shadow": { "type": "math_number", "fields": { "NUM": "200" } } } } },
              { "kind": "label", "text": "Lecteur MP3", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_mp3_piste", "inputs": { "PISTE": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } } } },
              { "kind": "block", "type": "grove_mp3_ordre" },
              { "kind": "block", "type": "grove_mp3_volume", "inputs": { "VOLUME": { "shadow": { "type": "math_number", "fields": { "NUM": "20" } } } } },
              { "kind": "block", "type": "grove_mp3_mode" }
              ]
            },
            {
            // Relais, pilote moteur et pilote 16 servos reunis : un titre par module, un trait fin entre deux modules.
            "kind": "category", "name": "Moteurs et relais", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "label", "text": "Relais", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_relais" },
              { "kind": "label", "text": "Pilote moteur", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_moteur_vitesse", "inputs": { "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "30" } } } } },
              { "kind": "block", "type": "grove_moteur_action" },
              { "kind": "block", "type": "grove_moteur_defaut" },
              { "kind": "label", "text": "Pilote 16 servos (PCA9685)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_pca_init" },
              { "kind": "block", "type": "grove_pca_angle", "inputs": { "VOIE": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "ANGLE": { "shadow": { "type": "math_number", "fields": { "NUM": "90" } } } } },
              { "kind": "block", "type": "grove_pca_continu", "inputs": { "VOIE": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "VITESSE": { "shadow": { "type": "math_number", "fields": { "NUM": "50" } } } } }
              ]
            },
            {
            // Afficheur 4 digits, ecrans LCD (simple et RGB) et OLED reunis : un titre par module, un trait fin
            // entre deux modules (classe groupe-flyout, trait dessine par decorerGroupesFlyout plus bas).
            "kind": "category", "name": "Affichage", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "label", "text": "Afficheur 4 digits", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_4d_definir" },
              { "kind": "block", "type": "grove_4d_nombre", "inputs": { "VALEUR": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_4d_chiffre", "inputs": { "VALEUR": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "POSITION": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_4d_points" },
              { "kind": "block", "type": "grove_4d_luminosite", "inputs": { "NIVEAU": { "shadow": { "type": "math_number", "fields": { "NUM": "7" } } } } },
              { "kind": "block", "type": "grove_4d_effacer" },
              { "kind": "label", "text": "Écran LCD 16x2", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_lcd_init" },
              { "kind": "block", "type": "grove_lcd_texte", "inputs": { "TEXTE": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour" } } }, "X": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "Y": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_lcd_effacer" },
              { "kind": "block", "type": "grove_lcd_alimenter" },
              { "kind": "label", "text": "Écran LCD 16x2 RGB (rétroéclairage couleur)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_lcdrgb_init" },
              { "kind": "block", "type": "grove_lcdrgb_texte", "inputs": { "TEXTE": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour" } } }, "X": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "Y": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_lcdrgb_effacer" },
              { "kind": "block", "type": "grove_lcdrgb_alimenter" },
              { "kind": "block", "type": "grove_lcdrgb_fond_couleur" },
              { "kind": "block", "type": "grove_lcdrgb_fond_rvb", "inputs": { "R": { "shadow": { "type": "math_number", "fields": { "NUM": "255" } } }, "V": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "B": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_lcdrgb_retro" },
              { "kind": "label", "text": "Écran OLED 0,96″", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_oled_init" },
              { "kind": "block", "type": "grove_oled_texte", "inputs": { "TEXTE": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour" } } }, "X": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "Y": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_oled_effacer" }
              ]
            },
            {
            "kind": "category", "name": "Ultrason", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_ultrason_cm" },
              { "kind": "block", "type": "grove_ultrason_pouces" },

              ]
            },
            {
            "kind": "category", "name": "Joystick", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_joystick_valeur" },
              { "kind": "block", "type": "grove_joystick_direction" },
              { "kind": "block", "type": "grove_joystick_bouton" },

              ]
            },
            {
            "kind": "category", "name": "Potentiomètre", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_potentiometre" },
              { "kind": "block", "type": "grove_potentiometre", "fields": { "UNITE": "angle" } }
              ]
            },
            {
            "kind": "category", "name": "Bouton poussoir", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_bouton_lorsque" },
              { "kind": "block", "type": "grove_bouton_appuye" }
              ]
            },
            {
            "kind": "category", "name": "Capteur de lumière", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_lumiere" }
              ]
            },
            {
            "kind": "category", "name": "Détecteur de mouvement (PIR)", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_pir" }
              ]
            },
            {
            "kind": "category", "name": "Capteur de gestes", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_gestes_init" },
              { "kind": "block", "type": "grove_gestes_est" },
              { "kind": "block", "type": "grove_gestes_lire" },

              ]
            },
            {
            // Capteurs d'environnement reunis (temperature et humidite, DHT11, DHT22, CO2, pression, qualite de l'air) :
            // un titre par module, un trait fin entre deux modules (comme « Affichage »).
            "kind": "category", "name": "Environnement", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "label", "text": "Température & humidité (capteur I²C)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_th_init" },
              { "kind": "block", "type": "grove_th_mesure" },
              { "kind": "label", "text": "DHT11", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_dht11_definir" },
              { "kind": "block", "type": "grove_dht11_mesure" },
              { "kind": "label", "text": "DHT22", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_dht22_definir" },
              { "kind": "block", "type": "grove_dht22_mesure" },
              { "kind": "label", "text": "CO₂ (SCD30 / SCD41)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_scd30_init" },
              { "kind": "block", "type": "grove_scd30_lire" },
              { "kind": "block", "type": "grove_scd41_init" },
              { "kind": "block", "type": "grove_scd41_lire" },
              { "kind": "label", "text": "Pression (BMP280)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_bmp280" },
              { "kind": "label", "text": "Qualité de l'air (SGP30)", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "grove_sgp30" }
              ]
            },
            {
            "kind": "category", "name": "Capteur de couleur", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_couleur_init" },
              { "kind": "block", "type": "grove_couleur_lire" },

              ]
            },
            {
            "kind": "category", "name": "Horloge (RTC)", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_rtc_regler", "inputs": { "JOUR": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } }, "MOIS": { "shadow": { "type": "math_number", "fields": { "NUM": "9" } } }, "ANNEE": { "shadow": { "type": "math_number", "fields": { "NUM": "2026" } } }, "HEURE": { "shadow": { "type": "math_number", "fields": { "NUM": "8" } } }, "MINUTE": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "SECONDE": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "grove_rtc_lire" },
              { "kind": "block", "type": "grove_rtc_texte" }
              ]
            },
            {
            "kind": "category", "name": "Multiplexeur I2C", "colour": String(COULEUR_GROVE),
            "contents": [
              { "kind": "block", "type": "grove_mux_canal" }
              ]
            }

            ]
          },
          {
            "kind": "category", "name": "Boucles", "colour": "120",
            "contents": [
              { "kind": "label", "text": "Début du programme", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "au_demarrage" },
              { "kind": "block", "type": "boucle_infinie" },
              { "kind": "label", "text": "Répéter", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "controls_repeat_ext" },   // vide, comme la R4 WiFi (dec. 2026)
              { "kind": "block", "type": "controls_whileUntil" },
              { "kind": "block", "type": "controls_for" },   // vide, comme la R4 WiFi (dec. 2026)
              // « attendre jusqu'a » et « sortir de la boucle » dans Boucles, comme EasyBloc R4 WiFi (dec. 2026)
              { "kind": "block", "type": "attendre_jusqua" },
              { "kind": "label", "text": "Sortir de la boucle", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "controls_flow_statements" },
            ]
          },
          {
            "kind": "category", "name": "Logique", "colour": "210",
            "contents": [
              { "kind": "label", "text": "Conditions", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "controls_if" },
              { "kind": "block", "type": "logic_ternary" },
              { "kind": "label", "text": "Comparer et combiner", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "logic_compare" },
              { "kind": "block", "type": "logic_operation" },
              { "kind": "block", "type": "logic_negate" },
              { "kind": "label", "text": "Valeurs", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "logic_boolean" },
              { "kind": "block", "type": "logic_null" }
            ]
          },
          {
            "kind": "category", "name": "Variables", "custom": "VARIABLE", "colour": "330"
          },
          {
            // Categorie dynamique de Blockly : elle fournit la definition, la
            // definition avec retour, le retour conditionnel, et un bloc d'appel
            // par fonction creee. Les fonctions sont emises via definitions_,
            // donc placees avant tout code executable.
            "kind": "category", "name": "Fonctions", "custom": "PROCEDURE", "colour": "290"
          },
          {
            "kind": "category", "name": "Maths", "colour": "280",
            "contents": [
              { "kind": "label", "text": "Nombres et calculs", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "math_number", "fields": { "NUM": "0" } },
              { "kind": "block", "type": "math_constant", "fields": { "CONSTANT": "PI" } },
              // Un seul bloc de calcul : + − × ÷ et puissance se choisissent dans son menu (dec. 2026).
              { "kind": "block", "type": "math_arithmetic", "fields": { "OP": "ADD" } },
              { "kind": "block", "type": "math_modulo", "inputs": { "DIVIDEND": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "DIVISOR": { "shadow": { "type": "math_number", "fields": { "NUM": "1" } } } } },
              { "kind": "block", "type": "math_min_max", "inputs": { "A": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "B": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "math_absolue", "inputs": { "NUM": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "math_racine", "inputs": { "NUM": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "math_arrondi_custom", "inputs": { "NUM": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "math_constrain", "inputs": { "VALUE": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "LOW": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "HIGH": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "label", "text": "Hasard", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "math_random_int", "inputs": { "FROM": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "TO": { "shadow": { "type": "math_number", "fields": { "NUM": "10" } } } } },
              { "kind": "block", "type": "math_random_bool" },
              { "kind": "label", "text": "Conversions", "web-class": "groupe-flyout" },
              { "kind": "block", "type": "math_map", "inputs": { "VAL": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "FROMLOW": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "FROMHIGH": { "shadow": { "type": "math_number", "fields": { "NUM": "1023" } } }, "TOLOW": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } }, "TOHIGH": { "shadow": { "type": "math_number", "fields": { "NUM": "4" } } } } },
              { "kind": "block", "type": "math_convert", "inputs": { "NUM": { "shadow": { "type": "math_number", "fields": { "NUM": "0" } } } } },
              { "kind": "block", "type": "texte_en_nombre", "inputs": { "TEXTE": { "shadow": { "type": "text", "fields": { "TEXT": "3.14" } } } } },
              { "kind": "block", "type": "conversion_base", "fields": { "DE": "10", "VERS": "2" }, "inputs": { "VALEUR": { "shadow": { "type": "math_number", "fields": { "NUM": "255" } } } } }
            ]
          },
          {
            "kind": "category", "name": "Texte", "colour": "160",
            "contents": [
              { "kind": "block", "type": "text" },
              { "kind": "block", "type": "text_join" },
              { "kind": "block", "type": "text_isEmpty", "inputs": { "VALUE": { "shadow": { "type": "text", "fields": { "TEXT": "" } } } } },
              { "kind": "block", "type": "texte_nb_caracteres", "inputs": { "TEXTE": { "shadow": { "type": "text", "fields": { "TEXT": "Bonjour !" } } } } }
            ]
          }
        ]
      })
    });

    // Bouton « Recentrer » (cible sous les boutons de zoom), comme EasyBloc R4 WiFi (dec. 2026) : le zoom s'ajuste pour que
    // tout le programme remplisse la partie visible (30 px de marge, echelle 0,3 a 3), puis le centre. La colonne de blocs
    // ouverte RECOUVRE le programme : le centrage se fait dans la partie a sa droite (ignoree si elle depasse 60 %).
    // Le bouton de Blockly (resetZoom) passe par scrollCenter : il suffit de remplacer celle-ci.
    window.workspace.scrollCenter = function () {
        if (!this.getTopBlocks(false).length) return;
        const boite = this.getBlocksBoundingBox();
        const vue = this.getMetricsManager().getViewMetrics();
        const volet = this.getFlyout();
        let largeurVolet = (volet && volet.isVisible()) ? volet.getWidth() : 0;
        if (largeurVolet > vue.width * 0.6) largeurVolet = 0;
        const MARGE = 30;
        const largeur = Math.max(1, boite.right - boite.left), hauteur = Math.max(1, boite.bottom - boite.top);
        const z = this.options.zoomOptions || {};
        let echelle = Math.min((vue.width - largeurVolet - 2 * MARGE) / largeur, (vue.height - 2 * MARGE) / hauteur);
        echelle = Math.max(z.minScale || 0.3, Math.min(z.maxScale || 3, echelle));
        if (Math.abs(echelle - this.scale) > 0.001) this.setScale(echelle);
        const cx = (boite.left + boite.right) / 2 * this.scale;
        const cy = (boite.top + boite.bottom) / 2 * this.scale;
        this.scroll(largeurVolet + (vue.width - largeurVolet) / 2 - cx, vue.height / 2 - cy);
    };

    // Variables et Fonctions, comme EasyBloc R4 WiFi (dec. 2026) : en haut de la colonne, un bouton « ＋ Créer une
    // variable » / « ＋ Créer une fonction » (fond blanc, bord et texte de la couleur de la categorie, voir index.html)
    // et une courte phrase d'aide ; dessous, les blocs que Blockly propose (inchanges). « Créer une fonction » demande
    // un nom puis pose un bloc « pour <nom> » vide en haut a gauche de la partie visible du programme ; le bloc
    // « pour faire quelque chose » de Blockly disparait donc de la colonne (les deux autres blocs de definition restent).
    (function boutonsCreerR4() {
        const ws = window.workspace;
        const enJson = defs => { try { return Blockly.utils.toolbox.convertFlyoutDefToJsonArray(defs); } catch (e) { return []; } };
        ws.registerButtonCallback('EB_CREER_VARIABLE', () => Blockly.Variables.createVariableButtonHandler(ws));
        // « Envoyer à la carte » en haut de la categorie IA : bascule l'envoi du panneau IA (ia.js) ; la classe « actif »
        // (vert plein, index.html) suit l'etat a chaque ouverture de la colonne et a chaque changement.
        ws.registerButtonCallback('EB_ENVOI_CARTE', () => { if (window.iaEnvoiCarte) window.iaEnvoiCarte.basculer(); });
        const majBoutonsEnvoi = () => {
            const actif = !!(window.iaEnvoiCarte && window.iaEnvoiCarte.actif());
            document.querySelectorAll('.blocklyFlyoutButton.eb-envoi-carte').forEach(b => b.classList.toggle('actif', actif));
        };
        document.addEventListener('ia-envoi-carte', majBoutonsEnvoi);
        const tiroirIA = ws.getToolbox() && ws.getToolbox().getFlyout();
        if (tiroirIA) {
            const montrer = tiroirIA.show.bind(tiroirIA);
            tiroirIA.show = function (contenu) { montrer(contenu); majBoutonsEnvoi(); };
        }
        // Fonction « pour … » SANS roue dentee (dec. 2026, demande de l'utilisateur) : meme bloc procedures_defnoreturn
        // (appels, renommage et code Python inchanges), marque « sansParametres » dans son etat sauvegarde ; l'icone des
        // parametres est alors retiree. Le marqueur suit le bloc (copie, enregistrement .py/.xml, annuler).
        const defSimple = Blockly.Blocks['procedures_defnoreturn'];
        if (defSimple && !defSimple.ebSansParametres) {
            defSimple.ebSansParametres = true;
            const retirerRoue = bloc => {
                const type = Blockly.icons && Blockly.icons.MutatorIcon && Blockly.icons.MutatorIcon.TYPE;
                if (type && bloc.hasIcon && bloc.hasIcon(type)) bloc.removeIcon(type);
            };
            const sauver = defSimple.saveExtraState, charger = defSimple.loadExtraState;
            defSimple.saveExtraState = function (...a) {
                const etat = sauver.apply(this, a);
                return this.sansParametres_ ? Object.assign({}, etat || {}, { sansParametres: true }) : etat;
            };
            defSimple.loadExtraState = function (etat, ...a) {
                charger.call(this, etat, ...a);
                if (etat && etat.sansParametres) { this.sansParametres_ = true; retirerRoue(this); }
            };
            const versDom = defSimple.mutationToDom, depuisDom = defSimple.domToMutation;
            defSimple.mutationToDom = function (...a) {
                const m = versDom.apply(this, a);
                if (this.sansParametres_ && m) m.setAttribute('sansparametres', 'true');
                return m;
            };
            defSimple.domToMutation = function (m, ...a) {
                depuisDom.call(this, m, ...a);
                if (m && m.getAttribute('sansparametres') === 'true') { this.sansParametres_ = true; retirerRoue(this); }
            };
        }
        ws.registerButtonCallback('EB_CREER_FONCTION', () => {
            Blockly.dialog.prompt(window.tr('Nom de la nouvelle fonction :'), '', nom => {
                nom = String(nom || '').trim();
                if (!nom) return;
                const vue = ws.getMetricsManager().getViewMetrics(true);
                const bloc = Blockly.serialization.blocks.append({ type: 'procedures_defnoreturn', fields: { NAME: nom } }, ws);
                bloc.moveTo(new Blockly.utils.Coordinate(vue.left + 40 / ws.scale, vue.top + 40 / ws.scale));
                bloc.select();
            });
        });
        ws.registerToolboxCategoryCallback('VARIABLE', w => {
            const defs = enJson(Blockly.Variables.flyoutCategory(w)).filter(d => String(d.kind).toUpperCase() !== 'BUTTON');
            // Les blocs des variables (« gh ») passent en premier, avant « définir » et « incrémenter » (dec. 2026).
            const lire = d => d.type === 'variables_get';
            defs.splice(0, defs.length, ...defs.filter(lire), ...defs.filter(d => !lire(d)));
            return [{ kind: 'button', text: window.tr('＋ Créer une variable'), callbackKey: 'EB_CREER_VARIABLE', 'web-class': 'eb-creer eb-creer-variable' },
                    { kind: 'label', text: window.tr('Une variable garde en mémoire une valeur (un nombre, un texte…).'), 'web-class': 'eb-creer-aide' }].concat(defs);
        });
        // Colonne simplifiee (dec. 2026) : en haut, le bouton, la phrase d'aide et « Mes fonctions » (un bloc d'appel par
        // fonction du programme) ; en bas, sous « Avancé », les blocs complets de Blockly (fonction qui renvoie une
        // valeur, « si … retourner »), avec leur roue dentee pour les parametres.
        ws.registerToolboxCategoryCallback('PROCEDURE', w => {
            const defs = enJson(Blockly.Procedures.flyoutCategory(w)).filter(d => d.type !== 'procedures_defnoreturn');
            const appel = d => d.type === 'procedures_callnoreturn' || d.type === 'procedures_callreturn';
            const titre = texte => ({ kind: 'label', text: window.tr(texte), 'web-class': 'groupe-flyout' });
            const appels = defs.filter(appel);
            const simple = { kind: 'block', type: 'procedures_defnoreturn', extraState: { sansParametres: true },
                             fields: { NAME: window.tr('faire quelque chose') } };
            return [{ kind: 'button', text: window.tr('＋ Créer une fonction'), callbackKey: 'EB_CREER_FONCTION', 'web-class': 'eb-creer eb-creer-fonction' },
                    { kind: 'label', text: window.tr('Ensemble d’instructions réutilisables dans un programme.'), 'web-class': 'eb-creer-aide' },
                    simple]
                .concat(appels.length ? [titre('Mes fonctions')].concat(appels) : [])
                .concat([titre('Avancé')], defs.filter(d => !appel(d)));
        });
    })();

    // Colonne de blocs (tiroir des categories), comme EasyBloc R4 WiFi (dec. 2026) :
    // - blocs a la MEME taille que dans le programme a 100 % : echelle 1 fixe, zoomer le programme ne la change pas ;
    // - « Boucles » ouverte au demarrage : l'eleve voit tout de suite des blocs ;
    // - elle RECOUVRE le programme (fonctionnement de Blockly : le programme ne bouge pas) et se referme d'un clic hors du
    //   programme (simulation, console, barre du haut...) ; Blockly la referme deja au clic sur le fond de la zone, sur la
    //   categorie deja ouverte, et quand on fait glisser un bloc pris dedans. Une recherche en cours (bandeau.js) la garde.
    (function colonneDeBlocsR4() {
        const boite = window.workspace.getToolbox && window.workspace.getToolbox();
        const tiroir = boite && boite.getFlyout && boite.getFlyout();
        if (!boite || !tiroir) return;
        tiroir.getFlyoutScale = () => 1;
        setTimeout(() => {
            const boucles = boite.getToolboxItems().find(i => i.getName && (i.getName() === 'Boucles' || i.getName() === window.tr('Boucles')));
            if (boucles && !boite.getSelectedItem()) boite.setSelectedItem(boucles);
        }, 300);
        document.addEventListener('pointerdown', e => {
            if (!tiroir.isVisible() || !boite.getSelectedItem()) return;
            const t = e.target;
            if (t.closest && (t.closest('.blocklyToolboxDiv') || t.closest('.blocklyFlyout') || t.closest('#blocklyDiv')
                || t.closest('.blocklyWidgetDiv') || t.closest('.blocklyDropDownDiv') || t.closest('#tuto-bulle'))) return;
            boite.clearSelection();
        }, true);
    })();

    // Boutons ronds (recentrer, +, -) alignes sur la corbeille et regulierement espaces.
    // Par defaut, Blockly colle + et - (2 px au lieu de 11) et aligne les boutons (32 px de
    // large) par la droite avec la corbeille (47 px) : leurs centres etaient decales de 7,5 px.
    // Reglages lus par ZoomControls.position() a chaque redimensionnement.
    if (window.workspace.zoomControls_) {
      const zc = window.workspace.zoomControls_;
      const LARGEUR_CORBEILLE = 47;
      zc.SMALL_SPACING = zc.LARGE_SPACING;
      zc.MARGIN_HORIZONTAL += (LARGEUR_CORBEILLE - zc.WIDTH) / 2;
      Blockly.svgResize(window.workspace);
    }

    // Espace de depart : le demarrage puis la boucle, comme dans MakeCode.
    // Les blocs de premier niveau sont generes dans l'ordre de leur position,
    // le demarrage est donc pose au-dessus pour s'executer en premier.
    // Emboites d'office via "next" (le bloc "Au démarrage" a une encoche du
    // bas depuis la demande de l'utilisateur) plutot que juste juxtaposes :
    // meme rendu que MakeCode des l'ouverture, sans action de l'utilisateur.
    // Reutilisee par « Nouveau projet » (menu Fichier, plus bas), d'ou le nom
    // de fonction plutot qu'un bloc de code execute une seule fois ici.
    function chargerEspaceDeDepart() {
        Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [
            { type: 'au_demarrage', x: 40, y: 40,
              next: { block: { type: 'boucle_infinie' } } }
        ]}}, window.workspace);
    }
    // Changement de langue (langue.js) : le programme affiche avant le rechargement revient tel quel.
    const repriseLangue = typeof window.repriseLangue === 'function' ? window.repriseLangue() : null;
    if (repriseLangue) {
        try { Blockly.serialization.workspaces.load(repriseLangue.blocs, window.workspace); }
        catch (erreur) { console.error('Programme non repris apres le changement de langue :', erreur); }
    }
    if (!window.workspace.getTopBlocks(false).length) {
        chargerEspaceDeDepart();
    }

    // ------------------------------------------
    // PANNEAU ADMINISTRATEUR — categories, sous-menus, libelles
    // ------------------------------------------
    // Blockly conserve la definition de la boite a outils dans
    // options.languageTree ; on la lit une seule fois ici (TOOLBOX_ORIGINAL)
    // et on la reconstruit a chaque changement plutot que de la modifier en
    // place, pour toujours pouvoir revenir a l'etat d'origine.

    function cloneProfond(x) { return JSON.parse(JSON.stringify(x)); }

    const TOOLBOX_ORIGINAL = cloneProfond(window.workspace.options.languageTree.contents);

    // Sous-menus masques la premiere fois que l'admin les rencontre (avant
    // toute config sauvegardee pour ce parent). Rien aujourd'hui — le DHT11 et
    // le DHT22 vivent dans « Environnement » (Grove), visibles comme le
    // reste : seuls le tooltip et le refus au runtime sur V2 (voir
    // piloteDht()) les distinguent desormais. Mecanisme garde pour un usage
    // futur.
    const SOUS_MENUS_MASQUES_PAR_DEFAUT = {};

    function groupesConfDefaut(nomParent) {
        return { order: [], hidden: (SOUS_MENUS_MASQUES_PAR_DEFAUT[nomParent] || []).slice(), labels: {}, colors: {} };
    }

    function construireCategorie(catOriginale) {
        const nomOrig = catOriginale.name;
        const nomAffiche = configAdmin.categories.labels[nomOrig] || nomOrig;
        const couleurAffichee = configAdmin.categories.colors[nomOrig] || catOriginale.colour;

        if (!catOriginale.contents) {
            // Categorie dynamique (Variables, Fonctions) : Blockly la remplit
            // lui-meme, seuls le nom affiche et la couleur peuvent etre changes.
            return Object.assign({}, catOriginale, { name: nomAffiche, colour: couleurAffichee });
        }

        const sousNatives = catOriginale.contents.filter(e => e.kind === 'category');
        let contenuFinal;

        if (sousNatives.length) {
            // Deja organisee en sous-menus (Communication, Grove) : on les
            // reordonne / masque / renomme / recolore. Pas de creation ici, la
            // categorie a deja sa structure.
            const groupesConf = configAdmin.groupes[nomOrig] || groupesConfDefaut(nomOrig);
            const dispo = new Map(sousNatives.map(s => [s.name, s]));
            const ordre = groupesConf.order.length ? groupesConf.order : [...dispo.keys()];
            const resultat = [];
            for (const nom of ordre) {
                if (!dispo.has(nom) || groupesConf.hidden.includes(nom)) { dispo.delete(nom); continue; }
                const s = dispo.get(nom);
                dispo.delete(nom);
                const label = groupesConf.labels[nom];
                const couleur = groupesConf.colors[nom];
                resultat.push((label || couleur)
                    ? Object.assign({}, s, label ? { name: label } : {}, couleur ? { colour: couleur } : {})
                    : s);
            }
            for (const [nom, s] of dispo) {
                if (groupesConf.hidden.includes(nom)) continue;
                const couleur = groupesConf.colors[nom];
                resultat.push(couleur ? Object.assign({}, s, { colour: couleur }) : s);
            }
            contenuFinal = resultat;
        } else {
            // Categorie a plat : les blocs repris dans un sous-menu
            // personnalise en sortent, le reste garde sa place d'origine. La
            // couleur d'un sous-menu personnalise vit directement dans son
            // entree (s.couleur), pas dans une table a part : rien a lire ici.
            const sousMenusIci = configAdmin.sousMenus.filter(s => s.parent === nomOrig);
            const typesExtraits = new Set(sousMenusIci.flatMap(s => s.blocs));
            const restants = catOriginale.contents.filter(e =>
                e.kind === 'label' || !typesExtraits.has(e.type));
            const sousPersonnalises = sousMenusIci.map(s => ({
                kind: 'category', name: s.nom, colour: s.couleur,
                contents: s.blocs
                    .map(type => catOriginale.contents.find(e => e.kind === 'block' && e.type === type))
                    .filter(Boolean)
            }));
            contenuFinal = [...restants, ...sousPersonnalises];
        }

        return { kind: 'category', name: nomAffiche, colour: couleurAffichee, contents: contenuFinal };
    }

    // ------------------------------------------
    // EXTENSIONS — categories facultatives (menu Fichier > Extensions…, variante B choisie par l'utilisateur, nov. 2026)
    // ------------------------------------------
    // Comme les extensions de MakeCode : l'utilisateur affiche ou masque Radio, Servos, Cartes d'extension, Grove,
    // Graphique et IA pour alleger la colonne des categories. Tout est affiche au depart. Le choix est retenu sur ce PC
    // (localStorage), a part des reglages du panneau administrateur (une categorie masquee par l'administrateur reste
    // masquee). Retirer une extension n'efface pas ses blocs deja poses ; un programme qui en utilise une (fichier ouvert,
    // exemple, exercice, Annuler) la reactive tout seul.
    // Vide pour l'instant (demande de l'utilisateur, nov. 2026) : la fenetre servira a proposer des fonctionnalites
    // futures. Pour en ajouter une : { nom: '<nom de la categorie>', desc: '<une phrase>' }. Liste testee avec Radio,
    // Servos, Cartes d'extension, Grove, Graphique et IA :
    // { nom: 'Radio', desc: 'Envoyer et recevoir des messages entre cartes micro:bit.' },
    // { nom: 'Servos', desc: 'Piloter des servomoteurs 180° et 360°.' },
    // { nom: 'Cartes d\'extension', desc: 'Cartes DFR0548, Grove Shield, BitMaker et Motor:bit : moteurs et prises.' },
    // { nom: 'Grove', desc: 'Modules Grove : LED, écran, capteurs, moteurs et relais…' },
    // { nom: 'Graphique', desc: 'Tracer des mesures en courbes dans la console.' },
    // { nom: 'IA', desc: 'Reconnaître des images, des sons, des gestes ou des positions.' },
    // « parDefaut: false » : extension de materiel, absente de la colonne tant que l'utilisateur ne l'a pas ajoutee
    // (comme dans MakeCode). Son ajout est retenu sous une seconde cle (CLE_EXTENSIONS_AJOUTEES).
    const EXTENSIONS = [
        // adminSeulement (dec. 2026) : carte proposee seulement en mode administrateur (Ctrl+Alt+Maj+A).
        { nom: 'STOP:bit', desc: 'Feu tricolore Kitronik STOP:bit : rouge (P0), orange (P1) et vert (P2).', parDefaut: false, adminSeulement: true },
        { nom: 'LAMP:bit', desc: 'Lampadaire Kitronik LAMP:bit : lampe (P0) et capteur de lumière (P1).', parDefaut: false, adminSeulement: true },
        { nom: 'ACCESS:bit', desc: 'Barrière Kitronik ACCESS:bit : servomoteur (P0) et buzzer (P1).', parDefaut: false, adminSeulement: true },
        { nom: 'Pergola', desc: 'Kit pergola micro:bit Technologie Services : lames orientables (servomoteur P2), éclairage à 10 LED (P1) et capteur de pluie (P0).', parDefaut: false, adminSeulement: true },
        { nom: 'Portail', desc: 'Kit portail à bras articulé Technologie Services : un servomoteur (P0) ouvre et ferme le vantail par un pignon, un secteur denté et une biellette.', parDefaut: false, adminSeulement: true },
        { nom: "Porte d'entrée", desc: "Kit système domotique porte d'entrée Technologie Services : la boussole de la micro:bit sent l'aimant de la porte, un détecteur de mouvement (P1) voit les passages.", parDefaut: false, adminSeulement: true },
        { nom: 'IoT:bit', desc: 'Carte ELECFREAKS IoT:bit : WiFi, ThingSpeak et MQTT, buzzer (P0) et horloge.', parDefaut: false },
    ];
    const CLE_EXTENSIONS = 'easybloc_ts_extensions_retirees';
    const CLE_EXTENSIONS_AJOUTEES = 'easybloc_ts_extensions_ajoutees';
    const extensionsRetirees = new Set();
    const parDefaut = nom => { const e = EXTENSIONS.find(x => x.nom === nom); return !e || e.parDefaut !== false; };
    EXTENSIONS.forEach(e => { if (e.parDefaut === false) extensionsRetirees.add(e.nom); });
    try {
        const lu = JSON.parse(localStorage.getItem(CLE_EXTENSIONS) || '[]');
        if (Array.isArray(lu)) lu.forEach(n => { if (EXTENSIONS.some(e => e.nom === n)) extensionsRetirees.add(n); });
        const ajoutees = JSON.parse(localStorage.getItem(CLE_EXTENSIONS_AJOUTEES) || '[]');
        if (Array.isArray(ajoutees)) ajoutees.forEach(n => { if (!parDefaut(n)) extensionsRetirees.delete(n); });
    } catch (erreur) { /* stockage indisponible ou illisible : reglage d'origine */ }
    function memoriserExtensions() {
        try {
            localStorage.setItem(CLE_EXTENSIONS, JSON.stringify([...extensionsRetirees].filter(parDefaut)));
            localStorage.setItem(CLE_EXTENSIONS_AJOUTEES, JSON.stringify(
                EXTENSIONS.filter(e => e.parDefaut === false && !extensionsRetirees.has(e.nom)).map(e => e.nom)));
        }
        catch (erreur) { /* stockage indisponible : le choix vaut pour la session */ }
    }
    // Type de bloc -> extension qui le propose (parcours de la boite a outils d'origine, sous-categories comprises).
    const EXTENSION_DU_BLOC = new Map();
    (function indexerBlocs() {
        const parcourir = (contenu, nom) => (contenu || []).forEach(el => {
            if (el.kind === 'block' && el.type && !EXTENSION_DU_BLOC.has(el.type)) EXTENSION_DU_BLOC.set(el.type, nom);
            // Tiroir qui est lui-meme une extension (IoT:bit dans « Cartes d'extension ») : ses blocs sont a lui.
            if (el.contents) parcourir(el.contents, el.kind === 'category' && EXTENSIONS.some(e => e.nom === el.name) ? el.name : nom);
        });
        // Les extensions peuvent etre rangees dans une categorie parente (« Kitronik ») : on les cherche partout.
        const visiter = cats => (cats || []).forEach(c => {
            if (c.kind !== 'category') return;
            if (EXTENSIONS.some(e => e.nom === c.name)) parcourir(c.contents, c.name); else visiter(c.contents);
        });
        visiter(TOOLBOX_ORIGINAL);
    })();
    // Programme qui utilise une extension retiree : on la remet (apres le chargement, en une seule mise a jour).
    let reactivationPrevue = false;
    function reactiverExtensionsUtilisees() {
        reactivationPrevue = false;
        if (!extensionsRetirees.size) return;
        let change = false;
        window.workspace.getAllBlocks(false).forEach(b => {
            const nom = EXTENSION_DU_BLOC.get(b.type);
            if (nom && extensionsRetirees.delete(nom)) change = true;
        });
        if (change) { memoriserExtensions(); appliquerToolbox(); majFenetreExtensions(); }
    }
    // Pour exercices.js : un niveau d'exercices lie a une extension n'est propose que si elle est ajoutee.
    window.extensionActive = nom => !extensionsRetirees.has(nom);
    window.workspace.addChangeListener(e => {
        if (e.type !== Blockly.Events.BLOCK_CREATE || !extensionsRetirees.size || reactivationPrevue) return;
        reactivationPrevue = true;
        setTimeout(reactiverExtensionsUtilisees, 0);
    });

    let voileExtensions = null;
    function majFenetreExtensions() {
        if (!voileExtensions) return;
        voileExtensions.querySelectorAll('.ext-carte').forEach(carte => {
            const active = !extensionsRetirees.has(carte.dataset.nom);
            carte.setAttribute('aria-pressed', String(active));
            carte.querySelector('.ext-etat').textContent = active ? window.tr('✓ Activée') : window.tr('+ Ajouter');
            carte.title = active ? window.tr('Cliquez pour retirer cette catégorie de la colonne')
                                 : window.tr('Cliquez pour ajouter cette catégorie à la colonne');
        });
    }
    function fermerFenetreExtensions() {
        if (!voileExtensions) return;
        voileExtensions.remove();
        voileExtensions = null;
        document.removeEventListener('keydown', clavierExtensions, true);
        const b = document.getElementById('menu-fichier-btn');
        if (b) b.focus();
    }
    function clavierExtensions(e) { if (e.key === 'Escape') { e.stopPropagation(); fermerFenetreExtensions(); } }
    function ouvrirFenetreExtensions() {
        if (voileExtensions) return;
        voileExtensions = document.createElement('div');
        voileExtensions.className = 'fen-voile';
        voileExtensions.id = 'extensions-voile';
        const boite = document.createElement('div');
        boite.className = 'fen-boite ext-boite';
        boite.setAttribute('role', 'dialog'); boite.setAttribute('aria-modal', 'true'); boite.setAttribute('aria-labelledby', 'extensions-titre');
        boite.innerHTML = '<h3 class="fen-titre" id="extensions-titre"></h3><div class="fen-corps"><p></p><div class="ext-grille"></div>' +
            '<p class="ext-note"></p></div><div class="fen-pied"><button type="button" class="fen-btn principal"></button></div>';
        boite.querySelector('h3').textContent = window.tr('Extensions');
        const admin = !!(window.modeAdminActif && window.modeAdminActif());
        const proposees = EXTENSIONS.filter(ext => admin || !ext.adminSeulement);
        boite.querySelector('.fen-corps > p').textContent = proposees.length
            ? window.tr('Choisissez les catégories de blocs à afficher dans la colonne de gauche. Cliquez sur une carte pour l\'ajouter ou la retirer.')
            : window.tr('Aucune extension pour l\'instant. De nouvelles fonctionnalités seront proposées ici.');
        boite.querySelector('.ext-note').textContent = proposees.length
            ? window.tr('Retirer une catégorie n\'efface pas les blocs déjà posés. Un programme qui l\'utilise la remet toute seule.') : '';
        if (!proposees.length) {   // aucune extension : message seul, fenetre de largeur ordinaire
            boite.querySelector('.ext-grille').remove(); boite.querySelector('.ext-note').remove(); boite.classList.remove('ext-boite');
        }
        const grille = boite.querySelector('.ext-grille') || document.createElement('div');
        proposees.forEach(ext => {
            const carte = document.createElement('button');
            carte.type = 'button';
            carte.className = 'ext-carte';
            carte.dataset.nom = ext.nom;
            const nomAffiche = (configAdmin.categories.labels && configAdmin.categories.labels[ext.nom]) || window.tr(ext.nom);
            carte.innerHTML = '<span class="ext-nom"><span class="ext-puce" aria-hidden="true"></span><span></span></span>' +
                '<span class="ext-desc"></span><span class="ext-etat"></span>';
            carte.querySelector('.ext-puce').style.background = PALETTE_CATEGORIES[ext.nom] || '#888';
            carte.querySelector('.ext-nom > span:last-child').textContent = nomAffiche;
            carte.querySelector('.ext-desc').textContent = window.tr(ext.desc);
            carte.addEventListener('click', () => {
                if (extensionsRetirees.has(ext.nom)) extensionsRetirees.delete(ext.nom); else extensionsRetirees.add(ext.nom);
                memoriserExtensions();
                appliquerToolbox();
                majFenetreExtensions();
            });
            grille.appendChild(carte);
        });
        const fermer = boite.querySelector('.principal');
        fermer.textContent = window.tr('Fermer');
        fermer.addEventListener('click', fermerFenetreExtensions);
        voileExtensions.addEventListener('click', e => { if (e.target === voileExtensions) fermerFenetreExtensions(); });
        voileExtensions.appendChild(boite);
        document.body.appendChild(voileExtensions);
        document.addEventListener('keydown', clavierExtensions, true);
        majFenetreExtensions();
        setTimeout(() => { (grille.querySelector('.ext-carte') || fermer).focus(); }, 30);
    }
    const btnExtensions = document.getElementById('extensions-btn');
    if (btnExtensions) btnExtensions.addEventListener('click', ouvrirFenetreExtensions);
    window.extensionsTest = { EXTENSIONS, extensionsRetirees, EXTENSION_DU_BLOC, ouvrirFenetreExtensions, reactiverExtensionsUtilisees };

    function construireToolbox() {
        const dispo = new Map(TOOLBOX_ORIGINAL.map(c => [c.name, c]));
        const ordre = configAdmin.categories.order.length
            ? configAdmin.categories.order : [...dispo.keys()];
        const resultat = [];
        // Categorie absente : masquee par l'administrateur, ou extension retiree par l'utilisateur (fenetre « Extensions »).
        // Categorie parente d'extensions (« Kitronik ») : seuls les tiroirs des extensions ajoutees ; aucune => absente.
        const sansRetirees = cat => {
            if (!(cat.contents || []).some(s => s.kind === 'category' && EXTENSIONS.some(e => e.nom === s.name))) return cat;
            const contents = cat.contents.filter(s => !(s.kind === 'category' && extensionsRetirees.has(s.name)));
            return contents.some(s => s.kind === 'category') ? Object.assign({}, cat, { contents }) : null;
        };
        // Categorie retiree par l'utilisateur, mais qui range une extension ajoutee (« Cartes d'extension » retiree,
        // IoT:bit ajoutee) : seuls les tiroirs de ces extensions restent.
        const seulementAjoutees = cat => {
            const contents = (cat.contents || []).filter(s => s.kind === 'category' && EXTENSIONS.some(e => e.nom === s.name && !e.parDefaut) &&
                                                             !extensionsRetirees.has(s.name));
            return contents.length ? Object.assign({}, cat, { contents }) : null;
        };
        const ajouter = (nom, cat) => {
            const c = configAdmin.categories.hidden.includes(nom) ? null
                : extensionsRetirees.has(nom) ? seulementAjoutees(cat) : sansRetirees(cat);
            if (c) resultat.push(construireCategorie(c));
        };
        for (const nom of ordre) {
            if (!dispo.has(nom)) continue;
            const cat = dispo.get(nom);
            dispo.delete(nom);
            ajouter(nom, cat);
        }
        for (const [nom, cat] of dispo) ajouter(nom, cat);
        return resultat;
    }

    function appliquerToolbox() {
        window.workspace.updateToolbox({ kind: 'categoryToolbox', contents: construireToolbox() });
        Blockly.svgResize(window.workspace);
    }

    // Toujours reconstruite au demarrage, meme sans config sauvegardee : des
    // sous-menus comme DHT11 sont masques par defaut (groupesConfDefaut) sans
    // que ca passe par configAdmin, l'injection Blockly seule ne le sait pas.
    appliquerToolbox();
    reactiverExtensionsUtilisees();

    // --- Le panneau : construction commune (onglets) ---

    let voileOptions = null;
    let panneauOptions = null;
    let listeCategories = null;
    let selecteurParent = null;
    let zoneSousMenus = null;
    let champRecherche = null;
    let zoneLibelles = null;
    let zoneAide = null;
    let elementAttrape = null;
    let readmeCharge = false;

    /**
     * Convertit une teinte Blockly (0-360, comme "230") en hexadecimal, avec
     * la meme saturation/valeur (0.45 / 0.65) que la palette par defaut de
     * Blockly — sinon la pastille pre-remplie ne correspondrait pas a la
     * couleur reellement affichee dans la boite a outils.
     */
    function teinteVersHex(teinte) {
        const h = (((Number(teinte) || 0) % 360) + 360) % 360 / 360;
        const s = 0.45, v = 0.65;
        const i = Math.floor(h * 6);
        const f = h * 6 - i;
        const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
        let r, g, b;
        switch (i % 6) {
            case 0: r = v; g = t; b = p; break;
            case 1: r = q; g = v; b = p; break;
            case 2: r = p; g = v; b = t; break;
            case 3: r = p; g = q; b = v; break;
            case 4: r = t; g = p; b = v; break;
            default: r = v; g = p; b = q;
        }
        const versHex = x => Math.round(x * 255).toString(16).padStart(2, '0');
        return '#' + versHex(r) + versHex(g) + versHex(b);
    }

    /** La couleur d'origine est une teinte numerique ; une surcharge est deja en hex. */
    function couleurEnHex(valeur) {
        return (typeof valeur === 'string' && valeur.startsWith('#')) ? valeur : teinteVersHex(valeur);
    }

    function construireLigneReordonnable(cle, texteAffiche, estMasque, couleur, onRenommer, onBasculerMasque, onChangerCouleur) {
        const ligne = document.createElement('li');
        ligne.draggable = true;
        ligne.dataset.cle = cle;
        ligne.classList.toggle('masquee', estMasque);

        const pastille = document.createElement('input');
        pastille.type = 'color';
        pastille.className = 'pastille-couleur';
        pastille.value = couleurEnHex(couleur);
        pastille.title = 'Changer la couleur';
        pastille.addEventListener('click', e => e.stopPropagation());
        pastille.addEventListener('mousedown', e => e.stopPropagation());
        pastille.addEventListener('input', () => onChangerCouleur(pastille.value));
        ligne.appendChild(pastille);

        const nomSpan = document.createElement('span');
        nomSpan.className = 'nom-ligne';
        nomSpan.textContent = texteAffiche;
        ligne.appendChild(nomSpan);

        const btnMasquer = document.createElement('button');
        btnMasquer.className = 'icone-admin';
        btnMasquer.title = estMasque ? 'Afficher aux élèves' : 'Masquer aux élèves';
        btnMasquer.innerHTML = window.icone(estMasque ? 'oeilBarre' : 'oeil');
        btnMasquer.setAttribute('aria-label', btnMasquer.title);
        btnMasquer.addEventListener('click', e => { e.stopPropagation(); onBasculerMasque(); });
        ligne.appendChild(btnMasquer);

        const btnRenommer = document.createElement('button');
        btnRenommer.className = 'icone-admin';
        btnRenommer.title = 'Renommer';
        btnRenommer.textContent = '✎';
        btnRenommer.addEventListener('click', e => {
            e.stopPropagation();
            const input = document.createElement('input');
            input.type = 'text';
            input.value = texteAffiche;
            nomSpan.replaceWith(input);
            input.focus();
            input.select();
            input.addEventListener('blur', () => onRenommer(input.value.trim() || null));
            input.addEventListener('keydown', e2 => {
                if (e2.key === 'Enter') input.blur();
                if (e2.key === 'Escape') { input.value = texteAffiche; input.blur(); }
            });
        });
        ligne.appendChild(btnRenommer);

        ligne.addEventListener('dragstart', () => { elementAttrape = ligne; ligne.classList.add('attrape'); });
        ligne.addEventListener('dragend', () => {
            ligne.classList.remove('attrape');
            elementAttrape = null;
            if (ligne.parentElement) [...ligne.parentElement.children].forEach(l => l.classList.remove('survol'));
        });
        ligne.addEventListener('dragover', e => {
            e.preventDefault();
            if (!elementAttrape || elementAttrape === ligne) return;
            ligne.classList.add('survol');
            const boite = ligne.getBoundingClientRect();
            const apres = e.clientY > boite.top + boite.height / 2;
            ligne.parentElement.insertBefore(elementAttrape, apres ? ligne.nextSibling : ligne);
        });
        ligne.addEventListener('dragleave', () => ligne.classList.remove('survol'));
        ligne.addEventListener('drop', e => e.preventDefault());

        return ligne;
    }

    function construireOptions() {
        if (voileOptions) return;
        voileOptions = document.createElement('div');
        voileOptions.id = 'voile-options';
        panneauOptions = document.createElement('div');
        panneauOptions.id = 'panneau-options';
        panneauOptions.innerHTML =
            '<h3>Panneau administrateur</h3>' +
            '<div class="onglets-admin">' +
            '<button class="onglet-admin" data-onglet="categories">Catégories</button>' +
            '<button class="onglet-admin" data-onglet="sousmenus">Sous-menus</button>' +
            '<button class="onglet-admin" data-onglet="libelles">Libellés</button>' +
            '<button class="onglet-admin" data-onglet="aide">Aide</button>' +
            '</div>' +
            '<div class="vue-admin" data-vue="categories">' +
            '<p>Glissez pour réordonner. L’œil masque une catégorie aux élèves, le crayon renomme ' +
            'son intitulé. Conservé d’une session à l’autre.</p>' +
            '<ul id="liste-categories" class="panneau-admin-liste"></ul>' +
            '<div class="actions">' +
            '<button id="btn-ordre-fermer">Fermer</button>' +
            '<button id="btn-ordre-defaut">Tout réinitialiser</button></div>' +
            '</div>' +
            '<div class="vue-admin" data-vue="sousmenus">' +
            '<p>Choisissez une catégorie : ses sous-menus existants se réorganisent, ou de nouveaux ' +
            'se créent en regroupant des blocs.</p>' +
            '<select id="selecteur-parent-sousmenu"></select>' +
            '<div id="zone-sousmenus"></div>' +
            '</div>' +
            '<div class="vue-admin" data-vue="libelles">' +
            '<p>Change le texte affiché sur un bloc, sans toucher au code généré.</p>' +
            '<input id="recherche-libelles" type="text" placeholder="Filtrer (ex: attendre, afficher)">' +
            '<div id="zone-libelles"></div>' +
            '</div>' +
            '<div class="vue-admin" data-vue="aide">' +
            '<p>Contenu de <code>readme.txt</code>, le mode d’emploi complet du projet.</p>' +
            '<a id="lien-readme" href="readme.txt" target="_blank" rel="noopener">Ouvrir dans un nouvel onglet ↗</a>' +
            '<pre id="zone-aide">Chargement…</pre>' +
            '</div>';
        voileOptions.appendChild(panneauOptions);
        document.body.appendChild(voileOptions);

        listeCategories = panneauOptions.querySelector('#liste-categories');
        selecteurParent = panneauOptions.querySelector('#selecteur-parent-sousmenu');
        zoneSousMenus = panneauOptions.querySelector('#zone-sousmenus');
        champRecherche = panneauOptions.querySelector('#recherche-libelles');
        zoneLibelles = panneauOptions.querySelector('#zone-libelles');
        zoneAide = panneauOptions.querySelector('#zone-aide');

        // Fermer en cliquant a cote, jamais en cliquant dans le panneau.
        voileOptions.addEventListener('click', e => {
            if (e.target === voileOptions) fermerOptions();
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && voileOptions.classList.contains('ouvert')) fermerOptions();
        });

        panneauOptions.querySelector('#btn-ordre-fermer').addEventListener('click', fermerOptions);
        panneauOptions.querySelector('#btn-ordre-defaut').addEventListener('click', () => {
            configAdmin = configAdminParDefaut();
            sauvegarderConfigAdmin();
            appliquerToolbox();
            remplirOngletCategories();
            remplirSelecteurParent();
        });

        panneauOptions.querySelectorAll('.onglet-admin').forEach(bouton => {
            bouton.addEventListener('click', () => {
                activerOnglet(bouton.dataset.onglet);
                if (bouton.dataset.onglet === 'aide') chargerAide();
            });
        });

        listeCategories.addEventListener('dragend', () => {
            configAdmin.categories.order = [...listeCategories.children].map(li => li.dataset.cle);
            sauvegarderConfigAdmin();
            appliquerToolbox();
        });
        selecteurParent.addEventListener('change', () => remplirZoneSousMenus(selecteurParent.value));
        champRecherche.addEventListener('input', () => remplirOngletLibelles(champRecherche.value));

        activerOnglet('categories');
    }

    function activerOnglet(nom) {
        panneauOptions.querySelectorAll('.onglet-admin').forEach(b => b.classList.toggle('actif', b.dataset.onglet === nom));
        panneauOptions.querySelectorAll('.vue-admin').forEach(v => v.classList.toggle('active', v.dataset.vue === nom));
    }

    // --- Onglet Aide ---
    // readme.txt est servi comme fichier statique par app.py, a cote
    // d'index.html : un simple fetch suffit, pas besoin de l'embarquer.

    function chargerAide() {
        if (readmeCharge) return;
        readmeCharge = true;
        zoneAide.textContent = 'Chargement…';
        fetch('readme.txt', { cache: 'no-store' })
            .then(reponse => {
                if (!reponse.ok) throw new Error('HTTP ' + reponse.status);
                return reponse.text();
            })
            .then(texte => { zoneAide.textContent = texte; })
            .catch(erreur => {
                readmeCharge = false; // permet de reessayer au prochain clic sur l'onglet
                zoneAide.textContent = 'Impossible de charger readme.txt (' + erreur.message + ').\n' +
                    "Verifier qu'il est bien a cote d'index.html, ou l'ouvrir directement : " +
                    new URL('readme.txt', location.href).href;
            });
    }

    // --- Onglet Catégories ---

    function remplirOngletCategories() {
        listeCategories.textContent = '';
        const noms = TOOLBOX_ORIGINAL.map(c => c.name);
        const ordre = configAdmin.categories.order.length
            ? configAdmin.categories.order.filter(n => noms.includes(n))
            : noms;
        for (const nomOrig of ordre) {
            const masque = configAdmin.categories.hidden.includes(nomOrig);
            const texte = configAdmin.categories.labels[nomOrig] || nomOrig;
            const couleur = configAdmin.categories.colors[nomOrig] ||
                TOOLBOX_ORIGINAL.find(c => c.name === nomOrig).colour;
            listeCategories.appendChild(construireLigneReordonnable(nomOrig, texte, masque, couleur,
                nouveauTexte => {
                    if (nouveauTexte && nouveauTexte !== nomOrig) configAdmin.categories.labels[nomOrig] = nouveauTexte;
                    else delete configAdmin.categories.labels[nomOrig];
                    sauvegarderConfigAdmin(); appliquerToolbox(); remplirOngletCategories(); remplirSelecteurParent();
                },
                () => {
                    const i = configAdmin.categories.hidden.indexOf(nomOrig);
                    if (i === -1) configAdmin.categories.hidden.push(nomOrig); else configAdmin.categories.hidden.splice(i, 1);
                    sauvegarderConfigAdmin(); appliquerToolbox(); remplirOngletCategories();
                },
                nouvelleCouleur => {
                    configAdmin.categories.colors[nomOrig] = nouvelleCouleur;
                    sauvegarderConfigAdmin(); appliquerToolbox();
                }));
        }
    }

    // --- Onglet Sous-menus ---

    function remplirSelecteurParent() {
        const valeurCourante = selecteurParent.value;
        selecteurParent.innerHTML = '';
        for (const c of TOOLBOX_ORIGINAL.filter(c => c.contents)) {
            const option = document.createElement('option');
            option.value = c.name;
            option.textContent = configAdmin.categories.labels[c.name] || c.name;
            selecteurParent.appendChild(option);
        }
        selecteurParent.value = [...selecteurParent.options].some(o => o.value === valeurCourante)
            ? valeurCourante : (selecteurParent.options[0] ? selecteurParent.options[0].value : '');
        remplirZoneSousMenus(selecteurParent.value);
    }

    function remplirZoneSousMenus(nomParent) {
        zoneSousMenus.textContent = '';
        const original = TOOLBOX_ORIGINAL.find(c => c.name === nomParent);
        if (!original) return;
        const sousNatives = original.contents.filter(e => e.kind === 'category');

        if (sousNatives.length) {
            const ul = document.createElement('ul');
            ul.className = 'panneau-admin-liste';
            const groupesConf = configAdmin.groupes[nomParent] || (configAdmin.groupes[nomParent] = groupesConfDefaut(nomParent));
            const nomsNatifs = sousNatives.map(s => s.name);
            const ordre = groupesConf.order.length ? groupesConf.order.filter(n => nomsNatifs.includes(n)) : nomsNatifs;
            for (const nom of ordre) {
                const masque = groupesConf.hidden.includes(nom);
                const texte = groupesConf.labels[nom] || nom;
                const couleur = groupesConf.colors[nom] || sousNatives.find(s => s.name === nom).colour;
                ul.appendChild(construireLigneReordonnable(nom, texte, masque, couleur,
                    nv => {
                        if (nv && nv !== nom) groupesConf.labels[nom] = nv; else delete groupesConf.labels[nom];
                        sauvegarderConfigAdmin(); appliquerToolbox(); remplirZoneSousMenus(nomParent);
                    },
                    () => {
                        const i = groupesConf.hidden.indexOf(nom);
                        if (i === -1) groupesConf.hidden.push(nom); else groupesConf.hidden.splice(i, 1);
                        sauvegarderConfigAdmin(); appliquerToolbox(); remplirZoneSousMenus(nomParent);
                    },
                    nouvelleCouleur => {
                        groupesConf.colors[nom] = nouvelleCouleur;
                        sauvegarderConfigAdmin(); appliquerToolbox();
                    }));
            }
            ul.addEventListener('dragend', () => {
                groupesConf.order = [...ul.children].map(li => li.dataset.cle);
                sauvegarderConfigAdmin(); appliquerToolbox();
            });
            zoneSousMenus.appendChild(ul);
            return;
        }

        // Categorie a plat : sous-menus personnalises existants, puis le
        // formulaire de creation avec les blocs restants.
        const existants = configAdmin.sousMenus.filter(s => s.parent === nomParent);
        if (existants.length) {
            const ul = document.createElement('ul');
            ul.className = 'panneau-admin-liste';
            for (const sm of existants) {
                const ligne = document.createElement('li');
                ligne.classList.add('sans-poignee');

                const pastille = document.createElement('input');
                pastille.type = 'color';
                pastille.className = 'pastille-couleur';
                pastille.value = couleurEnHex(sm.couleur);
                pastille.title = 'Changer la couleur';
                pastille.addEventListener('input', () => {
                    sm.couleur = pastille.value;
                    sauvegarderConfigAdmin(); appliquerToolbox();
                });
                ligne.appendChild(pastille);

                const nomSpan = document.createElement('span');
                nomSpan.className = 'nom-ligne';
                nomSpan.textContent = sm.nom + ' (' + sm.blocs.length + ' bloc' + (sm.blocs.length > 1 ? 's' : '') + ')';
                ligne.appendChild(nomSpan);
                const btnSuppr = document.createElement('button');
                btnSuppr.className = 'icone-admin';
                btnSuppr.title = 'Supprimer ce sous-menu (les blocs reviennent au niveau supérieur)';
                btnSuppr.innerHTML = window.icone('corbeille');
                btnSuppr.setAttribute('aria-label', btnSuppr.title);
                btnSuppr.addEventListener('click', () => {
                    configAdmin.sousMenus = configAdmin.sousMenus.filter(s => s !== sm);
                    sauvegarderConfigAdmin(); appliquerToolbox(); remplirZoneSousMenus(nomParent);
                });
                ligne.appendChild(btnSuppr);
                ul.appendChild(ligne);
            }
            zoneSousMenus.appendChild(ul);
        }

        const blocsRestants = original.contents.filter(e => e.kind === 'block' &&
            !configAdmin.sousMenus.some(s => s.parent === nomParent && s.blocs.includes(e.type)));
        if (!blocsRestants.length) return;

        const indication = document.createElement('p');
        indication.style.cssText = 'margin:10px 0 6px;font-size:12px;color:#b8b8b8;';
        indication.textContent = 'Regrouper des blocs dans un nouveau sous-menu :';
        zoneSousMenus.appendChild(indication);

        const champNom = document.createElement('input');
        champNom.type = 'text';
        champNom.id = 'champ-nom-sousmenu';
        champNom.placeholder = 'Nom du sous-menu';
        zoneSousMenus.appendChild(champNom);

        const listeCases = document.createElement('div');
        listeCases.style.cssText = 'max-height:160px;overflow-y:auto;margin:8px 0;';
        for (const bloc of blocsRestants) {
            const label = document.createElement('label');
            label.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12px;padding:3px 0;font-family:monospace;';
            const case_ = document.createElement('input');
            case_.type = 'checkbox';
            case_.value = bloc.type;
            label.appendChild(case_);
            label.appendChild(document.createTextNode(bloc.type));
            listeCases.appendChild(label);
        }
        zoneSousMenus.appendChild(listeCases);

        const btnCreer = document.createElement('button');
        btnCreer.textContent = 'Créer le sous-menu';
        btnCreer.style.cssText = 'font-size:13px;padding:7px 12px;margin:0;';
        btnCreer.addEventListener('click', () => {
            const nom = champNom.value.trim();
            const coches = [...listeCases.querySelectorAll('input:checked')].map(c => c.value);
            if (!nom || !coches.length) return;
            configAdmin.sousMenus.push({
                id: 'sm_' + Date.now().toString(36), parent: nomParent, nom,
                couleur: original.colour, blocs: coches
            });
            sauvegarderConfigAdmin(); appliquerToolbox(); remplirZoneSousMenus(nomParent);
        });
        zoneSousMenus.appendChild(btnCreer);
    }

    // --- Onglet Libellés ---

    function texteEffectifChamp(type, index, defaut) {
        const cle = type + '#' + index;
        return configAdmin.libellesBlocs[cle] !== undefined ? configAdmin.libellesBlocs[cle] : defaut;
    }

    function appliquerLibellesSurCanevas(type) {
        for (const bloc of window.workspace.getAllBlocks(false)) {
            if (bloc.type === type) appliquerLibellesBloc(bloc);
        }
    }

    function remplirOngletLibelles(filtre) {
        zoneLibelles.textContent = '';
        const f = (filtre || '').toLowerCase().trim();
        if (!f) {
            const indication = document.createElement('p');
            indication.style.cssText = 'font-size:12px;color:#b8b8b8;';
            indication.textContent = 'Tapez un mot pour retrouver un bloc (ex: "attendre", "afficher").';
            zoneLibelles.appendChild(indication);
            return;
        }
        const types = Object.keys(LIBELLES_DEFAUT).filter(type => LIBELLES_DEFAUT[type].length && (
            type.toLowerCase().includes(f) || LIBELLES_DEFAUT[type].some(t => t.toLowerCase().includes(f))
        )).sort();

        for (const type of types) {
            const carte = document.createElement('div');
            carte.className = 'bloc-libelle';
            const titre = document.createElement('div');
            titre.className = 'type-bloc';
            titre.textContent = type;
            carte.appendChild(titre);

            LIBELLES_DEFAUT[type].forEach((defaut, index) => {
                const ligne = document.createElement('div');
                ligne.className = 'champ-libelle';
                const input = document.createElement('input');
                input.type = 'text';
                input.value = texteEffectifChamp(type, index, defaut);
                input.addEventListener('change', () => {
                    const cle = type + '#' + index;
                    if (input.value === defaut) delete configAdmin.libellesBlocs[cle];
                    else configAdmin.libellesBlocs[cle] = input.value;
                    sauvegarderConfigAdmin();
                    appliquerLibellesSurCanevas(type);
                });
                ligne.appendChild(input);

                const btnReset = document.createElement('button');
                btnReset.className = 'icone-admin';
                btnReset.title = 'Revenir au texte par défaut';
                btnReset.textContent = '↺';
                btnReset.addEventListener('click', () => {
                    input.value = defaut;
                    delete configAdmin.libellesBlocs[type + '#' + index];
                    sauvegarderConfigAdmin();
                    appliquerLibellesSurCanevas(type);
                });
                ligne.appendChild(btnReset);
                carte.appendChild(ligne);
            });
            zoneLibelles.appendChild(carte);
        }

        if (!types.length) {
            const vide = document.createElement('p');
            vide.style.cssText = 'font-size:12px;color:#b8b8b8;';
            vide.textContent = 'Aucun bloc ne correspond.';
            zoneLibelles.appendChild(vide);
        }
    }

    function ouvrirOptions() {
        construireOptions();
        remplirOngletCategories();
        remplirSelecteurParent();
        remplirOngletLibelles('');
        if (champRecherche) champRecherche.value = '';
        voileOptions.classList.add('ouvert');
    }

    function fermerOptions() {
        if (voileOptions) voileOptions.classList.remove('ouvert');
    }

    // --- Activation du mode administrateur ---
    // L'application est 100% cliente, sans serveur ni compte : il n'existe
    // aucune authentification reelle possible. Ce raccourci ne sert qu'a
    // eviter qu'un eleve tombe sur ces reglages par hasard, pas a proteger
    // quoi que ce soit serieusement.

    let adminActif = false;
    const btnOptions = document.getElementById('btn-options');

    function afficherToastAdmin(texte) {
        const toast = document.getElementById('toast-admin');
        if (!toast) return;
        toast.textContent = texte;
        toast.classList.add('visible');
        clearTimeout(afficherToastAdmin._t);
        afficherToastAdmin._t = setTimeout(() => toast.classList.remove('visible'), 2200);
    }

    window.modeAdminActif = () => adminActif;
    function activerAdmin(actif) {
        adminActif = actif;
        // Acces reserves a l'administrateur dans d'autres fichiers (ia.js : modeles Teachable Machine).
        document.dispatchEvent(new CustomEvent('easybloc-admin', { detail: actif }));
        if (btnOptions) btnOptions.style.display = actif ? 'inline-block' : 'none';
        if (!actif) fermerOptions();
        afficherToastAdmin(actif ? 'Mode administrateur activé' : 'Mode administrateur désactivé');
    }

    document.addEventListener('keydown', e => {
        if (e.ctrlKey && e.altKey && e.shiftKey && e.key.toLowerCase() === 'a') {
            e.preventDefault();
            activerAdmin(!adminActif);
        }
    });

    if (btnOptions) btnOptions.addEventListener('click', ouvrirOptions);

    // Expose pour les verifications : le glisser-deposer et les raccourcis
    // clavier ne se simulent pas depuis la console.
    window.adminTest = {
        activer: () => activerAdmin(true),
        desactiver: () => activerAdmin(false),
        estActif: () => adminActif,
        etat: () => cloneProfond(configAdmin),
        ouvrirPanneau: ouvrirOptions,
        fermerPanneau: fermerOptions,
        ouvrirAide: () => { ouvrirOptions(); activerOnglet('aide'); chargerAide(); },
        reordonnerCategories: noms => {
            configAdmin.categories.order = noms.slice();
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        masquerCategorie: (nom, masquer) => {
            const i = configAdmin.categories.hidden.indexOf(nom);
            if (masquer && i === -1) configAdmin.categories.hidden.push(nom);
            if (!masquer && i !== -1) configAdmin.categories.hidden.splice(i, 1);
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        renommerCategorie: (nom, texte) => {
            if (texte) configAdmin.categories.labels[nom] = texte; else delete configAdmin.categories.labels[nom];
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        changerCouleurCategorie: (nom, hex) => {
            if (hex) configAdmin.categories.colors[nom] = hex; else delete configAdmin.categories.colors[nom];
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        changerCouleurSousMenu: (parent, nom, hex) => {
            const groupesConf = configAdmin.groupes[parent] || (configAdmin.groupes[parent] = groupesConfDefaut(parent));
            if (hex) groupesConf.colors[nom] = hex; else delete groupesConf.colors[nom];
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        creerSousMenu: (parent, nom, blocs) => {
            const original = TOOLBOX_ORIGINAL.find(c => c.name === parent);
            configAdmin.sousMenus.push({
                id: 'sm_' + Date.now().toString(36), parent, nom,
                couleur: original ? original.colour : '160', blocs: blocs.slice()
            });
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        supprimerSousMenu: id => {
            configAdmin.sousMenus = configAdmin.sousMenus.filter(s => s.id !== id);
            sauvegarderConfigAdmin(); appliquerToolbox();
        },
        changerCouleurSousMenuPersonnalise: (id, hex) => {
            const sm = configAdmin.sousMenus.find(s => s.id === id);
            if (sm && hex) { sm.couleur = hex; sauvegarderConfigAdmin(); appliquerToolbox(); }
        },
        renommerLibelleBloc: (type, index, texte) => {
            const cle = type + '#' + index;
            if (texte !== null) configAdmin.libellesBlocs[cle] = texte; else delete configAdmin.libellesBlocs[cle];
            sauvegarderConfigAdmin();
            appliquerLibellesSurCanevas(type);
        },
        libellesDefaut: type => (LIBELLES_DEFAUT[type] || []).slice(),
        reinitialiser: () => {
            configAdmin = configAdminParDefaut();
            sauvegarderConfigAdmin(); appliquerToolbox();
        }
    };

    // ------------------------------------------
    // REPLI DES PANNEAUX
    // ------------------------------------------
    // La boîte à outils ouvre un tiroir aussi large que son bloc le plus long ;
    // sur la catégorie Grove il ne restait presque plus rien pour travailler.
    // Replier la transcription ou le simulateur rend cette largeur au canevas.

    const resizerSimulateur = document.getElementById('simulateur-redimensionneur');
    const conteneurCode = document.getElementById('code-container');
    const conteneurSimulateur = document.getElementById('simulator-container');

    /**
     * Poignee de redimensionnement du simulateur, sur son bord gauche. Depuis que le code s'ouvre tout a droite (nov. 2026,
     * voir l'ordre des panneaux dans index.html), ce bord touche toujours la zone de blocs : la poignee est la des que la
     * simulation est affichee, code ouvert ou non.
     */
    function synchroniserResizerSimulateur() {
        if (!resizerSimulateur) return;
        resizerSimulateur.classList.toggle('visible', !conteneurSimulateur.classList.contains('replie'));
    }

    function basculerPanneau(bouton, panneau) {
        const replie = panneau.classList.toggle('replie');
        bouton.classList.toggle('inactif', replie);
        // Blockly ne s'apercoit pas tout seul qu'on lui a rendu de la place.
        Blockly.svgResize(window.workspace);
        adapterEchelleSimulateur();
        synchroniserResizerSimulateur();
    }

    const btnVueCode = document.getElementById('btn-vue-code');
    const btnVueSimu = document.getElementById('btn-vue-simu');
    if (btnVueCode) {
        btnVueCode.addEventListener('click', () =>
            basculerPanneau(btnVueCode, conteneurCode));
    }
    if (btnVueSimu) {
        btnVueSimu.addEventListener('click', () =>
            basculerPanneau(btnVueSimu, conteneurSimulateur));
    }
    window.addEventListener('resize', () => Blockly.svgResize(window.workspace));
    // Le code est masque des le lancement (index.html) : la poignee du simulateur doit deja etre active.
    synchroniserResizerSimulateur();

    // ------------------------------------------
    // GLISSER UN BLOC PRIS DANS LA COLONNE DE BLOCS (dec. 2026)
    // ------------------------------------------
    // Demande de l'utilisateur : pendant le glisser, la colonne des categories (Boucles, Logique...) RESTE affichee
    // (elle etait masquee jusqu'ici) ; la colonne de blocs, que Blockly referme au debut du glisser (autoClose), se
    // ROUVRE une fois le bloc depose, sur la meme categorie et au meme endroit de defilement. Un bloc deja pose
    // dans le programme et deplace ne rouvre rien.
    const boiteAOutils = window.workspace.getToolbox();

    // Trait au-dessus de chaque titre de groupe de la colonne de blocs (titres « web-class »: groupe-flyout), sauf le
    // premier en haut de la colonne, sur toute sa largeur a 8 px des bords, comme la version Arduino R4 (nov. 2026) :
    // Blockly ne sait faire que des espaces, le trait est ajoute a chaque ouverture.
    const tiroir = boiteAOutils && boiteAOutils.getFlyout && boiteAOutils.getFlyout();
    if (tiroir && typeof tiroir.show === 'function') {
        const afficherTiroir = tiroir.show.bind(tiroir);
        tiroir.show = function (contenu) {
            tiroir.dernierContenu = contenu;
            afficherTiroir(contenu);
            const largeur = tiroir.getWidth ? tiroir.getWidth() : 0;
            // Haut du premier bloc : un titre place plus haut est le premier de la colonne (l'ordre des elements SVG
            // n'est pas l'ordre d'affichage, Blockly pose les blocs avant les titres).
            const hautBlocs = Math.min(Infinity, ...tiroir.getWorkspace().getTopBlocks(false).map(b => b.getRelativeToSurfaceXY().y));
            tiroir.getWorkspace().getCanvas().querySelectorAll('.groupe-flyout').forEach(titre => {
                if (titre.querySelector('.trait-groupe-flyout')) return;
                const m = titre.transform.baseVal.consolidate();
                if (m && m.matrix.f < hautBlocs) return;   // premier titre en haut de la colonne : pas de trait
                const x = m ? m.matrix.e : 0;
                const trait = Blockly.utils.dom.createSvgElement('line', {
                    class: 'trait-groupe-flyout', x1: -x + 8, y1: -12, x2: Math.max(40, largeur - x - 8), y2: -12,
                }, null);
                titre.insertBefore(trait, titre.firstChild);
            });
        };
    }

    // Dans la colonne de blocs, un clic sur un menu (« P0 »...) ou sur une case (nombre, texte) l'ouvre pour la
    // modifier, au lieu de poser le bloc dans le programme (dec. 2026) : Blockly ne le permet par defaut que dans
    // une colonne qui ne se referme pas toute seule. Le bloc garde ensuite ce reglage quand on le fait glisser.
    if (Blockly.Field && Blockly.Field.prototype.isClickableInFlyout) {
        Blockly.Field.prototype.isClickableInFlyout = function () { return true; };
    }

    if (boiteAOutils && tiroir && typeof tiroir.createBlock === 'function') {
        // Au moment ou un bloc sort de la colonne : categorie ouverte (ou contenu affiche, pour une recherche) et
        // defilement, pour tout remettre en place au lacher.
        let aRouvrir = null;
        const creerBloc = tiroir.createBlock.bind(tiroir);
        tiroir.createBlock = function (original) {
            const ws = tiroir.getWorkspace();
            aRouvrir = {
                categorie: boiteAOutils.getSelectedItem(),
                contenu: tiroir.dernierContenu,
                haut: ws.getMetricsManager().getViewMetrics().top * ws.scale,
            };
            return creerBloc(original);
        };
        window.workspace.addChangeListener((evenement) => {
            if (evenement.type !== Blockly.Events.BLOCK_DRAG || evenement.isStart || !aRouvrir) return;
            const { categorie, contenu, haut } = aRouvrir;
            aRouvrir = null;
            if (tiroir.isVisible()) return;   // deja ouverte (recherche en cours)
            if (categorie && boiteAOutils.getToolboxItems().includes(categorie)) boiteAOutils.setSelectedItem(categorie);
            else if (contenu) tiroir.show(contenu);
            else return;
            const ws = tiroir.getWorkspace();
            if (haut > 0 && ws.scrollbar) ws.scrollbar.set(0, haut);
        });
    }

    // ------------------------------------------
    // REDIMENSIONNEMENT DU SIMULATEUR PAR GLISSER (transcription masquee)
    // ------------------------------------------
    // Demande de l'utilisateur : agrandir/reduire le panneau simulateur en
    // glissant sa bordure gauche, uniquement quand "Code" est masque (seul
    // cas ou cette poignee separe directement le simulateur de la zone de
    // blocs — voir synchroniserResizerSimulateur ci-dessus). La largeur du
    // conteneur passe d'un pourcentage (`flex: 0 0 24%`) a une valeur fixe
    // en pixels pendant le glisser. La carte micro:bit, elle, garde une
    // taille fixe (voir adapterEchelleSimulateur, plus bas) : elle se
    // recentre toute seule dans l'espace disponible via `align-items:
    // center`, sans rien a recalculer ici. Blockly, lui, ne s'apercoit
    // jamais tout seul qu'on lui a change sa place.
    if (resizerSimulateur && conteneurSimulateur) {
        let xDepart = 0;
        let largeurDepart = 0;

        function deplacerResizerSimulateur(evenement) {
            // La poignee est a gauche du panneau : glisser vers la gauche
            // (delta negatif) l'agrandit, glisser vers la droite le reduit.
            const largeurBrute = largeurDepart - (evenement.clientX - xDepart);
            // Plafond calcule a la volee (pas un pourcentage fixe) pour que
            // la zone de blocs garde toujours au moins son min-width CSS
            // (260px) : #blockly-wrapper a flex-shrink actif mais pas
            // #simulator-container une fois sa largeur fixee en pixels, donc
            // rien d'autre ne l'empecherait de deborder.
            // Code ouvert (tout a droite depuis nov. 2026) : sa largeur est aussi retiree.
            const largeurCode = conteneurCode.classList.contains('replie') ? 0 : conteneurCode.getBoundingClientRect().width;
            const largeurMax = document.getElementById('main-container').clientWidth - 260 - 6 - largeurCode;
            const nouvelleLargeur = Math.max(250, Math.min(largeurMax, largeurBrute));
            conteneurSimulateur.style.flex = `0 0 ${nouvelleLargeur}px`;
            Blockly.svgResize(window.workspace);
        }

        function relacherResizerSimulateur() {
            document.removeEventListener('mousemove', deplacerResizerSimulateur);
            document.removeEventListener('mouseup', relacherResizerSimulateur);
            resizerSimulateur.classList.remove('actif');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        }

        resizerSimulateur.addEventListener('mousedown', (evenement) => {
            xDepart = evenement.clientX;
            largeurDepart = conteneurSimulateur.getBoundingClientRect().width;
            resizerSimulateur.classList.add('actif');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
            document.addEventListener('mousemove', deplacerResizerSimulateur);
            document.addEventListener('mouseup', relacherResizerSimulateur);
            evenement.preventDefault();
        });
    }

    // ------------------------------------------
    // THÈME CLAIR / SOMBRE, ET CONTRASTE NORMAL / ÉLEVÉ
    // ------------------------------------------
    // Les grandes surfaces (barre d'outils, panneaux, code) passent par des
    // variables CSS (voir index.html) ; Blockly n'a pas de thème sombre livré
    // (seuls "Classic" et "Zelos" existent) — quatre thèmes personnalisés
    // couvrent l'espace de travail, la boîte à outils et le tiroir (un par
    // combinaison clair/sombre × normal/élevé ; "clair normal" seul reste le
    // "Classic" fourni par Blockly, inchangé). Les couleurs "d'appareil"
    // (sprites, carte micro:bit, LED...) ne suivent ni l'un ni l'autre :
    // elles représentent quelque chose de réel, comme les couleurs des
    // boutons d'action — un robot ne devient pas "plus accessible" en
    // changeant de couleur, ce n'est pas du texte à lire.
    // Police du texte des blocs : Inter (lib/polices), comme la version Arduino R4 v1.2.9 (reglee dans le theme, pas en CSS :
    // Blockly mesure le texte avec cette police pour dimensionner les blocs). Taille : celle par defaut de Blockly, comme le modele.
    const POLICE_BLOCS = { family: "Inter, 'Segoe UI', Arial, sans-serif", weight: '500' };
    const THEME_SOMBRE_NORMAL = Blockly.Theme.defineTheme('sombreMicrobitV2', {
        base: Blockly.Themes.Classic,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#2a2c30',   // fonds de la version Arduino R4 v1.2.9 (nov. 2026)
            toolboxBackgroundColour: '#1a1b1c',
            toolboxForegroundColour: '#dddddd',
            flyoutBackgroundColour: '#35373c',
            flyoutForegroundColour: '#b5b8bf',
            flyoutOpacity: 1,
            scrollbarColour: '#5a5e66',
            insertionMarkerColour: '#ffffff',
            insertionMarkerOpacity: 0.3,
            cursorColour: '#ffffff'
        }
    });
    const THEME_SOMBRE_ELEVE = Blockly.Theme.defineTheme('sombreEleveMicrobitV2', {
        base: Blockly.Themes.Classic,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#000000',
            toolboxBackgroundColour: '#000000',
            toolboxForegroundColour: '#ffffff',
            flyoutBackgroundColour: '#000000',
            flyoutForegroundColour: '#ffffff',
            flyoutOpacity: 1,
            scrollbarColour: '#ffffff',
            insertionMarkerColour: '#ffffff',
            insertionMarkerOpacity: 0.5,
            cursorColour: '#ffffff'
        }
    });
    const THEME_CLAIR_ELEVE = Blockly.Theme.defineTheme('clairEleveMicrobitV2', {
        base: Blockly.Themes.Classic,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#ffffff',
            toolboxBackgroundColour: '#ffffff',
            toolboxForegroundColour: '#000000',
            flyoutBackgroundColour: '#ffffff',
            flyoutForegroundColour: '#000000',
            flyoutOpacity: 1,
            scrollbarColour: '#000000',
            insertionMarkerColour: '#000000',
            insertionMarkerOpacity: 0.3,
            cursorColour: '#000000'
        }
    });

    // « Clair normal » etait le theme Classic fourni par Blockly : un theme derive permet d'y fixer la police.
    const THEME_CLAIR_NORMAL = Blockly.Theme.defineTheme('clairMicrobitV2', {
        base: Blockly.Themes.Classic,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#f9f9f9',   // fonds de la version Arduino R4 v1.2.9 (nov. 2026)
            toolboxBackgroundColour: '#1a1b1c',     // colonne de categories sombre meme en clair (version Arduino R4)
            toolboxForegroundColour: '#dddddd',
            flyoutBackgroundColour: '#d9d9d9',
            flyoutForegroundColour: '#555555',
            flyoutOpacity: 1
        }
    });

    // Themes de saison (menu Affichage > Saison, bandeau.js) : variantes du sombre en contraste normal.
    const THEME_PRINTEMPS = Blockly.Theme.defineTheme('printempsMicrobitV2', {
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#0f1d15',
            toolboxBackgroundColour: '#0b1610',
            flyoutBackgroundColour: '#14261b',
            scrollbarColour: '#3d7a52'
        }
    });
    const THEME_ETE = Blockly.Theme.defineTheme('eteMicrobitV2', {
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#0a1d2b',
            toolboxBackgroundColour: '#071824',
            flyoutBackgroundColour: '#0d2738',
            scrollbarColour: '#2f7fae'
        }
    });
    const THEME_AUTOMNE = Blockly.Theme.defineTheme('automneMicrobitV2', {
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#1a1009',
            toolboxBackgroundColour: '#140c06',
            flyoutBackgroundColour: '#24160c',
            scrollbarColour: '#9a5a2a'
        }
    });
    const THEME_MICROBIT = Blockly.Theme.defineTheme('microbitMicrobitV2', {
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#0c141c',
            toolboxBackgroundColour: '#0a1118',
            flyoutBackgroundColour: '#111c27',
            scrollbarColour: '#3a6b8a'
        }
    });
    const THEME_METEO = Blockly.Theme.defineTheme('meteoMicrobitV2', {
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#0e151d',
            toolboxBackgroundColour: '#0a1017',
            flyoutBackgroundColour: '#142130',
            scrollbarColour: '#4a6a8a'
        }
    });
    const THEME_NOEL = Blockly.Theme.defineTheme('noelMicrobitV2', {
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#0d1b2a',
            toolboxBackgroundColour: '#08131f',
            flyoutBackgroundColour: '#13263a',
            scrollbarColour: '#4a6a8a'
        }
    });

    const THEME_SALON = Blockly.Theme.defineTheme('salonMicrobitV2', {   // salon Educatech Expo 2026 (bandeau.js)
        base: THEME_SOMBRE_NORMAL,
        fontStyle: POLICE_BLOCS,
        componentStyles: {
            workspaceBackgroundColour: '#12163a',
            toolboxBackgroundColour: '#0c1030',
            flyoutBackgroundColour: '#171c47',
            scrollbarColour: '#4b5bb0'
        }
    });

    function themeClairActif() {
        return document.documentElement.dataset.theme === 'light';
    }
    function contrasteEleveActif() {
        return document.documentElement.dataset.contrast === 'high';
    }
    function appliquerThemeBlockly() {
        const clair = themeClairActif(), eleve = contrasteEleveActif();
        const saison = { printemps: THEME_PRINTEMPS, ete: THEME_ETE, automne: THEME_AUTOMNE, noel: THEME_NOEL, microbit: THEME_MICROBIT,
                         meteo: THEME_METEO, salon: THEME_SALON }[document.documentElement.dataset.saison];
        const theme = clair
            ? (eleve ? THEME_CLAIR_ELEVE : THEME_CLAIR_NORMAL)
            // Sombre sans theme de saison : fonds de la version Arduino R4 (nov. 2026) ; la charte Educatech reste le theme « Salon ».
            : (eleve ? THEME_SOMBRE_ELEVE : (saison || THEME_SOMBRE_NORMAL));
        if (window.workspace.getTheme() !== theme) window.workspace.setTheme(theme);
    }
    new MutationObserver(appliquerThemeBlockly).observe(document.documentElement, { attributes: true, attributeFilter: ['data-saison'] });
    // Police Inter (lib/polices) : les blocs poses avant son chargement ont ete mesures avec la police de secours, plus
    // etroite (texte qui deborde du bloc). Une fois Inter chargee, chaque texte est remesure (Blockly garde sinon l'ancienne
    // largeur, et dans constants_ la police du theme de sa creation) et les blocs sont redessines.
    // Deux passages : au chargement de la police, puis 1,5 s apres (les blocs du programme restaure peuvent etre poses
    // entre-temps avec l'ancienne mesure).
    function remesurerTextesBlocs() {
        const ws = window.workspace;
        if (!ws) return;
        ws.getAllBlocks(false).forEach(b => b.inputList.forEach(i => i.fieldRow.forEach(f => {
            f.constants_ = null;
            if (f.forceRerender) f.forceRerender();
        })));
        ws.refreshTheme();
    }
    if (document.fonts && document.fonts.load) {
        document.fonts.load("500 12px Inter").then(() => {
            remesurerTextesBlocs();
            setTimeout(remesurerTextesBlocs, 1500);
        }).catch(() => {});
    }

    const btnTheme = document.getElementById('btn-theme');
    function appliquerTheme(clair) {
        document.documentElement.dataset.theme = clair ? 'light' : '';
        appliquerThemeBlockly();
        if (btnTheme) {
            // `.textContent` sur le bouton lui-même effacerait le <span
            // class="icone-bouton"> (taille réduite) posé autour de l'icône :
            // on cible ce span, avec repli sur le bouton si jamais absent.
            const icone = btnTheme.querySelector('.icone-bouton') || btnTheme;
            icone.textContent = 'Thème : ' + (clair ? 'clair' : 'sombre');   // theme actuel ; le titre dit l'action
            btnTheme.title = clair ? 'Passer au thème sombre' : 'Passer au thème clair';
        }
        try { localStorage.setItem('themeApp', clair ? 'light' : 'dark'); }
        catch (erreur) { /* navigation privee : le choix ne survivra pas au rechargement, tant pis */ }
    }

    const btnContraste = document.getElementById('btn-contraste');
    function appliquerContraste(eleve) {
        document.documentElement.dataset.contrast = eleve ? 'high' : '';
        appliquerThemeBlockly();
        if (btnContraste) {
            btnContraste.classList.toggle('actif', eleve);
            btnContraste.title = eleve ? 'Revenir au contraste normal' : 'Passer en contraste élevé';
        }
        try { localStorage.setItem('contrasteApp', eleve ? 'high' : 'normal'); }
        catch (erreur) { /* navigation privee : le choix ne survivra pas au rechargement, tant pis */ }
    }

    // Les attributs peuvent déjà être posés par le petit script en tête de
    // index.html (qui évite un flash) : on part de leur état plutôt que de
    // relire localStorage une deuxième fois, les deux doivent de toute façon
    // rester d'accord.
    appliquerTheme(themeClairActif());
    appliquerContraste(contrasteEleveActif());
    if (btnTheme) {
        btnTheme.addEventListener('click', () => appliquerTheme(!themeClairActif()));
    }
    if (btnContraste) {
        btnContraste.addEventListener('click', () => appliquerContraste(!contrasteEleveActif()));
    }

    // Filet principal : on surveille la taille du canevas lui-meme. Blockly garde
    // en cache les dimensions de son conteneur et place corbeille et barres de
    // defilement d'apres ce cache ; des qu'il est perime, ils partent hors de
    // l'ecran. Un observateur couvre toutes les causes — fenetre redimensionnee,
    // panneau replie, sections Grove affichees ou masquees, zoom du navigateur —
    // et se declenche apres le recalcul de la mise en page, donc au bon moment.
    if (window.ResizeObserver) {
        new ResizeObserver(() => Blockly.svgResize(window.workspace))
            .observe(document.getElementById('blocklyDiv'));
    }

    // ------------------------------------------
    // ZOOM DEPUIS LA BARRE
    // ------------------------------------------
    // Au chargement, Blockly place la corbeille d'apres des metriques pas encore
    // a jour : elle se retrouvait 329 px sous le bas du canevas, donc invisible.
    Blockly.svgResize(window.workspace);

    const zoomValeur = document.getElementById('zoom-valeur');

    function afficherZoom() {
        if (zoomValeur) zoomValeur.textContent = Math.round(window.workspace.getScale() * 100) + ' %';
    }

    // L'indicateur est accroche a setScale plutot qu'aux evenements : toutes les
    // facons de zoomer (boutons, molette, pincement, ajustement) y passent, alors
    // que l'evenement viewport_change ne se declenche pas de facon fiable.
    const reglerEchelleOrigine = window.workspace.setScale.bind(window.workspace);
    window.workspace.setScale = function(echelle) {
        const resultat = reglerEchelleOrigine(echelle);
        afficherZoom();
        return resultat;
    };

    function reglerZoom(sens) {
        window.workspace.zoomCenter(sens);
        afficherZoom();
    }

    /** Ajuste l'échelle aux blocs présents, ou revient à 100 % si l'espace est vide. */
    function ajusterZoom() {
        const ws = window.workspace;
        if (ws.getTopBlocks(false).length === 0) {
            ws.setScale(1);
        } else {
            ws.zoomToFit();
        }
        ws.scrollCenter();
        afficherZoom();
    }

    const btnZoomMoins = document.getElementById('btn-zoom-moins');
    const btnZoomPlus = document.getElementById('btn-zoom-plus');
    const btnZoomAjuster = document.getElementById('btn-zoom-ajuster');
    if (btnZoomMoins) btnZoomMoins.addEventListener('click', () => reglerZoom(-1));
    if (btnZoomPlus) btnZoomPlus.addEventListener('click', () => reglerZoom(1));
    if (btnZoomAjuster) btnZoomAjuster.addEventListener('click', ajusterZoom);

    afficherZoom();

    // ==========================================
    // 3. GESTION DES TÉLÉCHARGEMENTS (.HEX et .PY)
    // ==========================================
    window.currentPythonCode = "";

    const zoneEtat = document.getElementById('etat');
    const boutonHex = document.getElementById('download-btn');

    function afficherEtat(message, enErreur) {
        if (!zoneEtat) return;
        zoneEtat.textContent = message;
        zoneEtat.title = message || '';   // message complet au survol (le texte est tronque s'il est trop long)
        zoneEtat.classList.toggle('erreur', !!enErreur);
    }
    // Utilisé aussi par le simulateur Brython, qui n'a pas d'autre moyen de
    // remonter une erreur à l'utilisateur.
    window.simu_erreur = function(message) { afficherEtat('Simulateur : ' + message, true); };
    window.simu_ok = function() { afficherEtat('', false); };

    boutonHex.addEventListener('click', async () => {
        const codePython = window.currentPythonCode;
        if (!codePython || codePython.trim() === "") {
            afficherEtat("Ajoutez d'abord des blocs sur l'espace de travail.", true);
            return;
        }

        boutonHex.disabled = true;
        afficherEtat('Génération…', false);

        try {
            // La signature n'est ajoutee qu'au fichier ECRIT, jamais a
            // window.currentPythonCode (transcription affichee, simulateur) :
            // voir la section "RECONSTRUCTION DE BLOCS..." plus bas.
            const finalHex = await genererFichierHexFinal(SIGNATURE_EXPORT + commentaireMontage() + codePython);
            const blob = new Blob([finalHex], { type: 'application/octet-stream' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = nomFichierPour('programme-microbit.hex');
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            afficherEtat('Fichier téléchargé.', false);
        } catch (error) {
            // On affiche la cause réelle : un message passe-partout masquerait le
            // vrai problème (firmware incomplet, CDN injoignable, image invalide…).
            console.error("Erreur lors de la génération du .hex :", error);
            afficherEtat(error.message, true);
        } finally {
            boutonHex.disabled = false;
        }
    });

    // ------------------------------------------
    // ENVOI DIRECT SUR LE LECTEUR MICROBIT
    // ------------------------------------------
    // Le lecteur n'accepte que des .hex : y deposer un .py ne ferait rien. On y
    // ecrit donc le meme fichier que celui du bouton de telechargement, ce qui
    // revient exactement a un glisser-deposer.
    //
    // L'API d'acces aux fichiers n'existe que sur Chrome et Edge ; ailleurs le
    // bouton est desactive plutot que trompeur.

    const boutonEnvoyer = document.getElementById('btn-envoyer');
    let dossierCarte = null;

    /** Un lecteur micro:bit porte toujours l'un de ces deux fichiers. */
    async function estLecteurMicrobit(dossier) {
        for (const nom of ['DETAILS.TXT', 'MICROBIT.HTM']) {
            try {
                await dossier.getFileHandle(nom);
                return true;
            } catch (erreur) { /* fichier absent, on essaie le suivant */ }
        }
        return false;
    }

    /** Redemande l'autorisation d'ecriture sur un dossier deja choisi. */
    async function autorisationEcriture(dossier) {
        const options = { mode: 'readwrite' };
        if (await dossier.queryPermission(options) === 'granted') return true;
        return await dossier.requestPermission(options) === 'granted';
    }

    // Fenetre modale de progression (markup : #voile-envoi, index.html). Au
    // premier plan et bloquante : rien d'autre ne doit etre clique pendant
    // que le lecteur de la carte est en cours d'ecriture.
    // Comme la version Arduino R4 (nov. 2026) : etapes Generation / Lecteur MICROBIT / Ecriture (faite en vert, en cours
    // en gras), bouton « Annuler le televersement » pendant l'envoi, puis disparition seule (3 s si tout va bien, 6 s en
    // cas d'erreur) ; une fois fini, un clic sur le fond la ferme tout de suite.
    const fenetreEnvoi = {
        voile: document.getElementById('voile-envoi'),
        boite: document.getElementById('fenetre-envoi'),
        phase: document.getElementById('envoi-phase'),
        barre: document.getElementById('envoi-barre'),
        remplissage: document.getElementById('envoi-remplissage'),
        pourcent: document.getElementById('envoi-pourcent'),
        boutonAnnuler: document.getElementById('envoi-annuler'),
        annulationDemandee: false,
        surAnnulation: null,     // fonction posee par l'envoi en cours (interrompt l'ecriture)
        minuterie: null,
        ouvrir(texte) {
            clearTimeout(this.minuterie);
            this.annulationDemandee = false;
            if (this.boite) this.boite.classList.remove('ok', 'erreur', 'annule');
            if (this.voile) this.voile.classList.remove('fini', 'disparait');
            if (this.boutonAnnuler) this.boutonAnnuler.disabled = false;
            this.progression(0);
            this.etapeActive(null);
            this.etape(texte);
            if (this.voile) this.voile.classList.add('ouvert');
        },
        etape(texte) { if (this.phase) this.phase.textContent = texte; },
        // nom : 'generation', 'lecteur' ou 'ecriture' ; les etapes d'avant sont marquees faites
        etapeActive(nom) {
            if (!this.boite) return;
            let avant = true;
            this.boite.querySelectorAll('.etapes span').forEach(s => {
                const ici = s.dataset.etape === nom;
                if (ici) avant = false;
                s.classList.toggle('active', ici);
                s.classList.toggle('faite', !!nom && avant && !ici);
            });
        },
        progression(pct) {
            const p = Math.max(0, Math.min(100, Math.round(pct)));
            if (this.remplissage) this.remplissage.style.width = p + '%';
            if (this.pourcent) this.pourcent.textContent = p + ' %';
            if (this.barre) this.barre.setAttribute('aria-valuenow', String(p));
        },
        // Fin de l'envoi : ok (vert), erreur (rouge, message dans la fenetre) ou annule (gris)
        finir(issue, texte) {
            if (this.boite) this.boite.classList.add(issue);
            if (issue === 'ok') { this.etapeActive('fin'); this.progression(100); }
            this.etape(texte);
            if (this.voile) this.voile.classList.add('fini');
            clearTimeout(this.minuterie);
            this.minuterie = setTimeout(() => this.fermer(), issue === 'erreur' ? 6000 : 3000);
        },
        fermer() {
            clearTimeout(this.minuterie);
            if (!this.voile || !this.voile.classList.contains('ouvert')) return;
            this.voile.classList.add('disparait');
            setTimeout(() => { this.voile.classList.remove('ouvert', 'disparait', 'fini'); }, 400);
        }
    };
    if (fenetreEnvoi.voile) {
        fenetreEnvoi.voile.addEventListener('click', e => {
            if (e.target === fenetreEnvoi.voile && fenetreEnvoi.voile.classList.contains('fini')) fenetreEnvoi.fermer();
        });
    }
    if (fenetreEnvoi.boutonAnnuler) {
        fenetreEnvoi.boutonAnnuler.addEventListener('click', () => {
            fenetreEnvoi.annulationDemandee = true;
            fenetreEnvoi.boutonAnnuler.disabled = true;
            fenetreEnvoi.etape('Annulation…');
            if (fenetreEnvoi.surAnnulation) fenetreEnvoi.surAnnulation();
        });
    }
    window.fenetreEnvoiTest = fenetreEnvoi;

    // ------------------------------------------
    // CONSOLE (barre du bas, masquable)
    // ------------------------------------------
    // Une seule zone, deux sources : les print() du SIMULATEUR (file d'actions
    // du simulateur, voir print_console dans index.html) et la sortie serie de
    // la VRAIE CARTE (Web Serial, Chrome/Edge). Chaque ligne porte sa source
    // (data-src : sim / carte / info) pour la colorer et pour n'effacer que ce
    // qu'il faut.
    const consoleSortie = document.getElementById('console-sortie');
    const consoleEtat = document.getElementById('console-etat');
    const btnConsoleCarte = document.getElementById('btn-console-carte');
    const btnConsoleEffacer = document.getElementById('btn-console-effacer');
    const formConsole = document.getElementById('console-saisie');
    const champConsole = document.getElementById('console-entree');
    const btnConsoleEnvoyer = document.getElementById('console-envoyer');
    const MAX_LIGNES_CONSOLE = 1000;
    // Ligne en cours par source : un morceau recu sans saut de ligne final
    // (frequent en serie) doit se coller au suivant, pas faire une nouvelle ligne.
    const ligneConsoleCourante = { sim: null, carte: null, info: null };

    function nouvelleLigneConsole(source) {
        const ligne = document.createElement('span');
        ligne.className = 'console-ligne';
        ligne.dataset.src = source;
        ligne.dataset.t = String(Date.now());   // heure de reception, pour l'export Excel
        consoleSortie.appendChild(ligne);
        // Une boucle sans pause inonderait la page : on garde les dernieres lignes.
        while (consoleSortie.childElementCount > MAX_LIGNES_CONSOLE) {
            const premiere = consoleSortie.firstElementChild;
            for (const k of Object.keys(ligneConsoleCourante)) {
                if (ligneConsoleCourante[k] === premiere) ligneConsoleCourante[k] = null;
            }
            premiere.remove();
        }
        return ligne;
    }

    window.consoleAjouterLigne = (texte, source) => ecrireConsole(String(texte) + '\n', source || 'info');   // radio entre simulateurs
    function ecrireConsole(texte, source) {
        if (!consoleSortie) return;
        if (source !== 'info') ouvrirConsoleAuto();
        const enBas = consoleSortie.scrollTop + consoleSortie.clientHeight >= consoleSortie.scrollHeight - 8;
        const morceaux = String(texte).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
        morceaux.forEach((morceau, i) => {
            if (i > 0) {                                               // saut de ligne : on ferme la ligne en cours
                commandeIA(ligneConsoleCourante[source]);
                ligneConsoleCourante[source] = null;
            }
            if (morceau === '' && i === morceaux.length - 1) return;   // rien apres le dernier saut de ligne
            if (!ligneConsoleCourante[source]) ligneConsoleCourante[source] = nouvelleLigneConsole(source);
            const ligne = ligneConsoleCourante[source];
            ligne.textContent += morceau;
            // Commandes des blocs Graphique (#G|...) : lues par le graphique, masquees dans la console (CSS).
            ligne.classList.toggle('console-commande', ligne.textContent.startsWith('#G|'));
            // Commandes des blocs « allumer la caméra / le micro » (#IA|...) : masquees aussi, mais hors du graphique.
            ligne.classList.toggle('console-masquee', ligne.textContent.startsWith('#IA|'));
        });
        // On ne force le defilement que si l'utilisateur etait deja en bas.
        if (enBas) consoleSortie.scrollTop = consoleSortie.scrollHeight;
        planifierGraphique();
    }

    // Ligne « #IA|camera|1 » (ou micro, 0 pour eteindre) terminee : le panneau IA lance ou arrete la reconnaissance
    // (ia-immediat.js) et renvoie un message si c'est impossible (pas assez d'exemples, mauvais type...).
    function commandeIA(ligne) {
        if (!ligne || !ligne.textContent.startsWith('#IA|') || typeof window.iaCommandeProgramme !== 'function') return;
        const [, capteur, etat] = ligne.textContent.trim().split('|');
        Promise.resolve(window.iaCommandeProgramme(capteur, etat === '1'))
            .then(message => { if (message) ecrireConsole('— IA : ' + window.tr(message) + ' —\n', 'info'); })
            .catch(() => {});
    }

    function effacerConsole(source) {
        if (!consoleSortie) return;
        if (!source) {
            consoleSortie.textContent = '';
            for (const k of Object.keys(ligneConsoleCourante)) ligneConsoleCourante[k] = null;
            planifierGraphique();
            return;
        }
        consoleSortie.querySelectorAll('.console-ligne[data-src="' + source + '"]').forEach(l => l.remove());
        ligneConsoleCourante[source] = null;
        planifierGraphique();
    }

    window.simu_console = function(texte) { window.simuQueue.push({ type: 'console', texte: String(texte) }); };
    window.simu_effacerConsole = effacerConsole;

    // Faux uart du simulateur (voir _UartMock, index.html) : file de texte envoyee
    // par le panneau IA. N'accepte rien tant que la simulation ne tourne pas, pour
    // qu'un vieux resultat ne soit pas livre au prochain "Lancer".
    window.simu_uartFile = [];
    window.simu_uartPousser = function(texte) {
        if (window.simuEnCours) window.simu_uartFile.push(String(texte));
    };
    window.simu_uartDisponible = function() { return window.simu_uartFile.length > 0; };
    window.simu_uartLire = function() { const t = window.simu_uartFile.join(''); window.simu_uartFile = []; return t; };
    window.simu_uartLireLigne = function() {
        const tout = window.simu_uartFile.join('');
        const i = tout.indexOf('\n');
        if (i < 0) { window.simu_uartFile = []; return tout; }
        window.simu_uartFile = tout.length > i + 1 ? [tout.slice(i + 1)] : [];
        return tout.slice(0, i + 1);
    };

    if (btnConsoleEffacer) btnConsoleEffacer.addEventListener('click', () => effacerConsole());

    // ---- Export Excel (.xlsx) ----
    // Fichier ecrit a la main, sans bibliotheque : un .xlsx est une archive ZIP
    // de quelques fichiers XML. Les entrees sont simplement STOCKEES (pas de
    // compression), ce qui suffit pour quelques milliers de lignes et evite
    // d'embarquer un compresseur. Marche hors ligne, exe compris.
    const TABLE_CRC32 = (() => {
        const table = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            table[n] = c >>> 0;
        }
        return table;
    })();
    function crc32(octets) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < octets.length; i++) c = TABLE_CRC32[(c ^ octets[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    /** Archive ZIP (sans compression) : fichiers = [{ nom, contenu: texte UTF-8 }]. */
    function creerZip(fichiers) {
        const encodeur = new TextEncoder();
        const maintenant = new Date();
        const heureDos = (maintenant.getHours() << 11) | (maintenant.getMinutes() << 5) | (maintenant.getSeconds() >> 1);
        const dateDos = ((maintenant.getFullYear() - 1980) << 9) | ((maintenant.getMonth() + 1) << 5) | maintenant.getDate();
        const locaux = [], centraux = [];
        let decalage = 0;
        const u16 = v => [v & 0xFF, (v >>> 8) & 0xFF];
        const u32 = v => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
        fichiers.forEach(f => {
            const nom = encodeur.encode(f.nom), donnees = encodeur.encode(f.contenu), crc = crc32(donnees);
            // 0x0800 : noms en UTF-8 ; methode 0 : stocke.
            const commun = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(heureDos), ...u16(dateDos),
                            ...u32(crc), ...u32(donnees.length), ...u32(donnees.length), ...u16(nom.length), ...u16(0)];
            locaux.push(Uint8Array.from([...u32(0x04034b50), ...commun]), nom, donnees);
            centraux.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...commun,
                                           ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(decalage)]), nom);
            decalage += 30 + nom.length + donnees.length;
        });
        const tailleCentral = centraux.reduce((t, p) => t + p.length, 0);
        const fin = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(fichiers.length),
                                     ...u16(fichiers.length), ...u32(tailleCentral), ...u32(decalage), ...u16(0)]);
        return new Blob([...locaux, ...centraux, fin], { type: 'application/zip' });
    }

    const echapperXml = t => String(t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const heureLisible = ms => {
        const d = new Date(ms), p = (n, l = 2) => String(n).padStart(l, '0');
        return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + '.' + p(d.getMilliseconds(), 3);
    };
    const NOMS_SOURCES = { sim: window.tr('Simulateur'), carte: window.tr('Carte'), info: window.tr('Information') };

    /** Lignes actuellement affichees dans la console, avec heure, source et valeur numerique eventuelle. */
    function lignesPourExport() {
        if (!consoleSortie) return [];
        // Commandes des blocs Graphique : seuls les points sont exportes, en clair (« Courbe 1 : X = 2 ; Y = 21 »).
        // Points envoyes entre « arreter la mesure » et « reprendre la mesure » : ignores, comme dans le graphique.
        const arrete = {};
        const lignes = Array.from(consoleSortie.querySelectorAll('.console-ligne')).filter(l => {
            if (!l.classList.contains('console-commande')) return true;
            const code = l.textContent.split('|')[1];
            if (code === 'S') arrete[l.dataset.src] = true;
            if (code === 'R') arrete[l.dataset.src] = false;
            return code === 'P' && !arrete[l.dataset.src];
        });
        return lignes.map((l, i) => {
            let texte = l.textContent, nombre = null;
            if (l.classList.contains('console-commande')) {
                const [, , courbe, x, y] = texte.split('|');
                texte = courbe + ' : X = ' + x + ' ; Y = ' + y;
                nombre = Number.isFinite(Number(y)) ? Number(y) : null;
            } else if (texte.trim() !== '' && Number.isFinite(Number(texte.trim().replace(',', '.')))) {
                nombre = Number(texte.trim().replace(',', '.'));
            }
            return { n: i + 1, heure: heureLisible(Number(l.dataset.t) || Date.now()),
                     source: NOMS_SOURCES[l.dataset.src] || l.dataset.src, texte, nombre };
        });
    }

    /** Classeur Excel d'une feuille : titres en premiere ligne, puis les lignes (nombres ou textes). */
    function creerXlsxTableau(nomFeuille, titres, lignes, largeurs) {
        const texteCell = t => '<c t="inlineStr"><is><t xml:space="preserve">' + echapperXml(t) + '</t></is></c>';
        const cellule = v => v === null || v === undefined || v === '' ? '<c/>' :
            (typeof v === 'number' && Number.isFinite(v) ? '<c><v>' + v + '</v></c>' : texteCell(String(v)));
        const xml = ['<row r="1">' + titres.map(texteCell).join('') + '</row>'].concat(
            lignes.map((l, i) => '<row r="' + (i + 2) + '">' + l.map(cellule).join('') + '</row>'));
        const enTete = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
        const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
        const cols = (largeurs || []).map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('');
        return creerZip([
            { nom: '[Content_Types].xml', contenu: enTete +
              '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
              '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
              '<Default Extension="xml" ContentType="application/xml"/>' +
              '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
              '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
              '</Types>' },
            { nom: '_rels/.rels', contenu: enTete +
              '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
              '</Relationships>' },
            { nom: 'xl/workbook.xml', contenu: enTete + '<workbook ' + ns +
              ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
              '<sheets><sheet name="' + echapperXml(nomFeuille) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
            { nom: 'xl/_rels/workbook.xml.rels', contenu: enTete +
              '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
              '</Relationships>' },
            { nom: 'xl/worksheets/sheet1.xml', contenu: enTete + '<worksheet ' + ns + '>' + (cols ? '<cols>' + cols + '</cols>' : '') +
              '<sheetData>' + xml.join('') + '</sheetData></worksheet>' },
        ]);
    }

    function creerXlsxConsole(lignes) {
        const texteCell = t => '<c t="inlineStr"><is><t xml:space="preserve">' + echapperXml(t) + '</t></is></c>';
        const lignesXml = ['<row r="1">' + ['N°', 'Heure', 'Source', 'Texte', 'Valeur numérique'].map(e => texteCell(window.tr(e))).join('') + '</row>'];
        lignes.forEach((l, i) => {
            lignesXml.push('<row r="' + (i + 2) + '"><c><v>' + l.n + '</v></c>' + texteCell(l.heure) + texteCell(l.source) +
                           texteCell(l.texte) + (l.nombre === null ? '' : '<c><v>' + l.nombre + '</v></c>') + '</row>');
        });
        const enTete = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
        const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
        return creerZip([
            { nom: '[Content_Types].xml', contenu: enTete +
              '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
              '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
              '<Default Extension="xml" ContentType="application/xml"/>' +
              '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
              '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
              '</Types>' },
            { nom: '_rels/.rels', contenu: enTete +
              '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
              '</Relationships>' },
            { nom: 'xl/workbook.xml', contenu: enTete + '<workbook ' + ns +
              ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
              '<sheets><sheet name="Console" sheetId="1" r:id="rId1"/></sheets></workbook>' },
            { nom: 'xl/_rels/workbook.xml.rels', contenu: enTete +
              '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
              '</Relationships>' },
            { nom: 'xl/worksheets/sheet1.xml', contenu: enTete + '<worksheet ' + ns + '>' +
              '<cols><col min="1" max="1" width="7" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/>' +
              '<col min="3" max="3" width="13" customWidth="1"/><col min="4" max="4" width="50" customWidth="1"/>' +
              '<col min="5" max="5" width="18" customWidth="1"/></cols>' +
              '<sheetData>' + lignesXml.join('') + '</sheetData></worksheet>' },
        ]);
    }

    const btnConsoleExporter = document.getElementById('btn-console-exporter');
    if (btnConsoleExporter) {
        btnConsoleExporter.addEventListener('click', () => {
            const lignes = lignesPourExport();
            if (!lignes.length) { etatConsole('Rien à exporter : la console est vide.'); return; }
            const p = n => String(n).padStart(2, '0'), d = new Date();
            const nom = 'console-microbit-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
                        p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.xlsx';
            const blob = creerXlsxConsole(lignes);
            const url = URL.createObjectURL(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
            const a = document.createElement('a');
            a.href = url; a.download = nom;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            URL.revokeObjectURL(url);
            etatConsole(lignes.length + ' ligne(s) exportée(s) dans ' + nom + '.');
        });
    }
    window.exportConsoleTest = { lignesPourExport, creerXlsxConsole };

    // ---- Graphique : courbes des valeurs numeriques de la console ----
    // Dessine sur un canevas, sans bibliotheque (marche hors ligne). Il lit les
    // lignes DEJA presentes dans la console (comme l'export Excel), donc
    // simulateur et vraie carte sont traites pareil. Formats reconnus, un par ligne :
    //   21.5            un nombre            -> serie "Valeur"
    //   (12, 40, 7)     n-uplet (aussi 12,40,7 ou 12 40 7, comme le traceur de Mu)
    //                                        -> series "Serie 1", "Serie 2"...
    //   temp:21 lum:40  paires nom:valeur    -> une serie par nom (aussi nom=valeur)
    // Une virgule collee entre deux chiffres est decimale (« 21,5 ») tant qu'il n'y
    // a qu'un nombre ; un n-uplet separe ses valeurs par virgule, point-virgule ou espace.
    const CHIFFRES = '[-+]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
    const RE_UN_NOMBRE = new RegExp('^[-+]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)(?:[eE][-+]?\\d+)?$');
    const RE_VALEUR = new RegExp('^' + CHIFFRES + '$');
    const RE_PAIRE = new RegExp('([\\p{L}_][\\p{L}\\p{N}_ -]*?)\\s*[:=]\\s*(' + CHIFFRES + ')', 'gu');
    const COULEURS_COURBES = ['#4fc3f7', '#ff8a65', '#81c784', '#ffd54f', '#ba68c8', '#4db6ac', '#f06292', '#a1887f'];
    const MAX_POINTS_COURBE = 600;

    function extraireMesures(texte) {
        const t = texte.trim();
        if (!t) return [];
        if (RE_UN_NOMBRE.test(t)) return [[window.tr('Valeur'), Number(t.replace(',', '.'))]];
        const entre = /^\(.*\)$/.test(t) ? t.slice(1, -1).trim() : t;
        const morceaux = entre.split(/\s*[;,]\s*|\s+/).filter(m => m !== '');
        if (morceaux.length > 1 && morceaux.every(m => RE_VALEUR.test(m))) {
            return morceaux.map((m, i) => [window.tr('Série {n}', { n: i + 1 }), Number(m)]);
        }
        const paires = [];
        let trouve;
        RE_PAIRE.lastIndex = 0;
        while ((trouve = RE_PAIRE.exec(t)) !== null) paires.push([trouve[1].trim(), Number(trouve[2])]);
        return paires;
    }

    /** Blocs Graphique : series tirees des commandes #G| (voir graph_tracer), ou null s'il n'y en a aucune. Les
        points gardent leur X (pas de remise a zero) ; « effacer » oublie tout ce qui precede ; entre « arreter » et
        « reprendre », les points sont ignores, et le premier point apres la reprise n'est pas relie au precedent. */
    // « Effacer » de l'onglet Graphique : les lignes recues avant cet instant ne sont plus tracees (la console les garde).
    let debutGraphique = 0;
    const avantEffacement = l => (Number(l.dataset.t) || 0) < debutGraphique;
    function collecterCommandesGraphique() {
        const commandes = Array.from(consoleSortie.querySelectorAll('.console-ligne.console-commande'));
        if (!commandes.length) return null;
        const sources = new Set(commandes.map(l => l.dataset.src));
        const parCle = new Map(), arrete = {}, saut = {};
        let axes = null;
        commandes.forEach(l => {
            const champs = l.textContent.split('|'), src = l.dataset.src;
            if (avantEffacement(l) && champs[1] !== 'A') return;
            switch (champs[1]) {
                case 'E': parCle.clear(); break;   // les noms des axes restent
                case 'A': axes = { x: champs[2] || '', y: champs[3] || '' }; break;
                case 'S': arrete[src] = true; break;
                case 'R': if (arrete[src]) { arrete[src] = false; saut[src] = true; } break;
                case 'P': {
                    const x = Number(champs[3]), y = Number(champs[4]);
                    if (arrete[src] || !Number.isFinite(x) || !Number.isFinite(y)) break;
                    const nom = champs[2] || 'Courbe 1';
                    const cle = sources.size > 1 ? (NOMS_SOURCES[src] || src) + ' · ' + nom : nom;
                    if (!parCle.has(cle)) parCle.set(cle, { nom: cle, points: [] });
                    parCle.get(cle).points.push({ t: x, v: y, saut: !!saut[src] });
                    break;
                }
            }
            if (champs[1] === 'P' && !arrete[src]) saut[src] = false;
        });
        const series = Array.from(parCle.values()).map(s => {
            if (s.points.length > MAX_POINTS_COURBE) s.points = s.points.slice(-MAX_POINTS_COURBE);
            return s;
        });
        return { series, axes };
    }

    /** Series { nom, points: [{t, v}] } tirees des lignes de la console, t en secondes depuis la premiere mesure. */
    function collecterSeries() {
        if (!consoleSortie) return [];
        const mesures = [];
        consoleSortie.querySelectorAll('.console-ligne').forEach(l => {
            if (l.dataset.src === 'info' || l.classList.contains('console-commande') || avantEffacement(l)) return;
            const t = Number(l.dataset.t) || 0;
            extraireMesures(l.textContent).forEach(([nom, v]) => {
                if (Number.isFinite(v)) mesures.push({ t, v, nom, source: l.dataset.src });
            });
        });
        if (!mesures.length) return [];
        // Simulateur ET carte presents : on prefixe le nom pour ne pas melanger leurs courbes.
        const sources = new Set(mesures.map(m => m.source));
        const t0 = Math.min(...mesures.map(m => m.t));
        const parCle = new Map();
        mesures.forEach(m => {
            const cle = sources.size > 1 ? (NOMS_SOURCES[m.source] || m.source) + ' · ' + m.nom : m.nom;
            if (!parCle.has(cle)) parCle.set(cle, { nom: cle, points: [] });
            parCle.get(cle).points.push({ t: (m.t - t0) / 1000, v: m.v });
        });
        return Array.from(parCle.values()).map(s => {
            if (s.points.length > MAX_POINTS_COURBE) s.points = s.points.slice(-MAX_POINTS_COURBE);
            return s;
        });
    }

    /** Graduations « rondes » : pas de 1, 2 ou 5 x 10^n couvrant [min, max] en ~n intervalles. */
    function graduations(min, max, n) {
        const brut = (max - min) / n;
        const puissance = Math.pow(10, Math.floor(Math.log10(brut)));
        const reste = brut / puissance;
        const pas = (reste < 1.5 ? 1 : reste < 3 ? 2 : reste < 7 ? 5 : 10) * puissance;
        const valeurs = [];
        for (let v = Math.ceil(min / pas) * pas; v <= max + pas * 1e-9; v += pas) valeurs.push(Math.abs(v) < pas * 1e-9 ? 0 : v);
        return { valeurs, pas };
    }
    const formaterGraduation = (v, pas) => {
        const decimales = Math.max(0, Math.min(6, -Math.floor(Math.log10(pas))));
        return v.toFixed(decimales);
    };

    const zoneGraphique = document.getElementById('console-graphique');
    const canevasConsole = document.getElementById('console-canevas');
    let minuterieGraphique = null;
    const graphiqueVisible = () => !!zoneGraphique && !zoneGraphique.classList.contains('replie');

    function planifierGraphique() {
        if (!graphiqueVisible() || minuterieGraphique) return;
        // Regroupe les rafales de lignes : un seul dessin toutes les ~100 ms.
        minuterieGraphique = setTimeout(() => { minuterieGraphique = null; dessinerGraphique(); }, 100);
    }

    const choixFenetre = document.getElementById('graph-fenetre');
    const graphVide = document.getElementById('graph-vide');
    const graphEtat = document.getElementById('graph-etat');
    const boutonsExportGraphique = ['btn-graph-image', 'btn-graph-csv', 'btn-graph-excel'].map(id => document.getElementById(id));
    /** Ce que montre le graphique : series des blocs Graphique (sinon nombres de la console), limitees a la fenetre choisie
        dans « Afficher » (les N dernieres secondes de la mesure). Sert au dessin et aux exports. */
    function donneesGraphique() {
        const commandes = collecterCommandesGraphique();
        let series = commandes ? commandes.series : collecterSeries();
        const fenetre = Number(choixFenetre ? choixFenetre.value : 0) || 0;
        if (fenetre > 0 && series.length) {
            const fin = Math.max(...series.map(s => s.points[s.points.length - 1].t));
            series = series.map(s => ({ nom: s.nom, points: s.points.filter(p => p.t >= fin - fenetre) })).filter(s => s.points.length);
        }
        return { commandes: !!commandes, series, axes: commandes && commandes.axes };
    }
    function etatGraphique(texte) { if (graphEtat) graphEtat.textContent = texte || ''; }
    if (choixFenetre) choixFenetre.addEventListener('change', () => dessinerGraphique());

    function dessinerGraphique() {
        if (!graphiqueVisible() || !canevasConsole) return;
        const largeur = zoneGraphique.clientWidth, hauteur = zoneGraphique.clientHeight;
        if (largeur < 20 || hauteur < 20) return;
        const ratio = window.devicePixelRatio || 1;
        if (canevasConsole.width !== Math.round(largeur * ratio) || canevasConsole.height !== Math.round(hauteur * ratio)) {
            canevasConsole.width = Math.round(largeur * ratio);
            canevasConsole.height = Math.round(hauteur * ratio);
        }
        const ctx = canevasConsole.getContext('2d');
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, largeur, hauteur);
        // Couleurs du theme en cours (sombre, clair, contraste eleve).
        const css = getComputedStyle(document.documentElement);
        const texte = css.getPropertyValue('--texte-saisie').trim() || '#d6e0ea';
        const trame = css.getPropertyValue('--bordure-chrome').trim() || '#555555';
        ctx.font = '11px sans-serif';
        ctx.textBaseline = 'middle';

        // Blocs Graphique presents : leurs courbes seules (X choisi par le programme, noms des axes) ; sinon les
        // nombres ecrits avec « afficher … dans la console », en fonction du temps.
        const donnees = donneesGraphique();
        const commandes = donnees.commandes, series = donnees.series, axes = donnees.axes;
        // Aucune mesure : encadre d'aide (HTML, comme l'editeur Arduino R4) et exports grises.
        if (graphVide) graphVide.classList.toggle('replie', series.length > 0);
        boutonsExportGraphique.forEach(b => { if (b) b.disabled = !series.length; });
        if (series.length) {
            const n = series.reduce((total, s) => total + s.points.length, 0);
            etatGraphique(window.tr(n > 1 ? '{n} points' : '{n} point', { n }));
        } else etatGraphique('');
        if (!series.length) return;

        const haut = 22, bas = axes && axes.x ? 36 : 20, gauche = axes && axes.y ? 62 : 46, droite = 12;
        const suffixeX = commandes ? '' : ' s';
        const zw = largeur - gauche - droite, zh = hauteur - haut - bas;
        if (zw < 30 || zh < 20) return;
        let tmax = Math.max(...series.map(s => s.points[s.points.length - 1].t));
        let tmin = Math.min(...series.map(s => s.points[0].t));
        let vmin = Math.min(...series.map(s => Math.min(...s.points.map(p => p.v))));
        let vmax = Math.max(...series.map(s => Math.max(...s.points.map(p => p.v))));
        if (tmax - tmin < 1e-9) { tmin -= 1; tmax += 1; }
        if (vmax - vmin < 1e-9) { vmin -= 1; vmax += 1; }
        const marge = (vmax - vmin) * 0.06; vmin -= marge; vmax += marge;
        const X = t => gauche + (t - tmin) / (tmax - tmin) * zw;
        const Y = v => haut + (1 - (v - vmin) / (vmax - vmin)) * zh;

        // Grille et graduations
        ctx.lineWidth = 1; ctx.strokeStyle = trame; ctx.fillStyle = texte; ctx.textAlign = 'right';
        const gy = graduations(vmin, vmax, Math.max(2, Math.floor(zh / 28)));
        gy.valeurs.forEach(v => {
            const y = Math.round(Y(v)) + 0.5;
            ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(gauche, y); ctx.lineTo(gauche + zw, y); ctx.stroke();
            ctx.globalAlpha = 1; ctx.fillText(formaterGraduation(v, gy.pas), gauche - 5, y);
        });
        ctx.textAlign = 'center';
        const gx = graduations(tmin, tmax, Math.max(2, Math.floor(zw / 70)));
        gx.valeurs.forEach(t => {
            const x = Math.round(X(t)) + 0.5;
            ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.moveTo(x, haut); ctx.lineTo(x, haut + zh); ctx.stroke();
            ctx.globalAlpha = 1; ctx.fillText(formaterGraduation(t, gx.pas) + suffixeX, x, haut + zh + 10);
        });
        ctx.globalAlpha = 1; ctx.strokeStyle = texte;
        ctx.strokeRect(gauche + 0.5, haut + 0.5, zw, zh);
        // Noms des axes (bloc « nommer les axes ») : X sous les graduations, Y le long du bord gauche
        if (axes && axes.x) { ctx.textAlign = 'center'; ctx.fillText(axes.x, gauche + zw / 2, hauteur - 8); }
        if (axes && axes.y) {
            ctx.save(); ctx.translate(10, haut + zh / 2); ctx.rotate(-Math.PI / 2);
            ctx.textAlign = 'center'; ctx.fillText(axes.y, 0, 0); ctx.restore();
        }

        // Courbes
        ctx.save();
        ctx.beginPath(); ctx.rect(gauche, haut, zw, zh); ctx.clip();
        series.forEach((s, i) => {
            ctx.strokeStyle = ctx.fillStyle = COULEURS_COURBES[i % COULEURS_COURBES.length];
            ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
            ctx.beginPath();
            // saut : premier point apres « reprendre la mesure », non relie au precedent
            s.points.forEach((p, k) => { if (k === 0 || p.saut) ctx.moveTo(X(p.t), Y(p.v)); else ctx.lineTo(X(p.t), Y(p.v)); });
            ctx.stroke();
            if (s.points.length <= 80) s.points.forEach(p => { ctx.beginPath(); ctx.arc(X(p.t), Y(p.v), 2.4, 0, Math.PI * 2); ctx.fill(); });
        });
        ctx.restore();

        // Legende : couleur, nom et derniere valeur
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        let x = gauche;
        series.forEach((s, i) => {
            const derniere = s.points[s.points.length - 1].v;
            const etiquette = s.nom + ' = ' + (Number.isInteger(derniere) ? derniere : derniere.toFixed(2));
            ctx.fillStyle = COULEURS_COURBES[i % COULEURS_COURBES.length];
            ctx.fillRect(x, haut / 2 - 4, 10, 8);
            ctx.fillStyle = texte;
            ctx.fillText(etiquette, x + 14, haut / 2);
            x += 14 + ctx.measureText(etiquette).width + 16;
        });
    }

    function afficherVueConsole(vue) {
        const graphique = vue === 'graphique';
        // La poignee de redimensionnement de la vue masquee est recopiee : on garde la meme hauteur.
        if (consoleSortie && zoneGraphique) {
            const h = (graphique ? consoleSortie : zoneGraphique).offsetHeight;
            if (h > 0) (graphique ? zoneGraphique : consoleSortie).style.height = h + 'px';
            consoleSortie.classList.toggle('replie', graphique);
            zoneGraphique.classList.toggle('replie', !graphique);
        }
        const barreTexte = document.getElementById('console-barre-texte');
        const barreGraphique = document.getElementById('console-barre-graphique');
        if (barreTexte) barreTexte.classList.toggle('replie', graphique);
        if (barreGraphique) barreGraphique.classList.toggle('replie', !graphique);
        const saisie = document.getElementById('console-saisie');
        if (saisie) saisie.classList.toggle('replie', graphique);
        const ongletTexte = document.getElementById('onglet-console-texte');
        const ongletGraphique = document.getElementById('onglet-console-graphique');
        [[ongletTexte, !graphique], [ongletGraphique, graphique]].forEach(([b, actif]) => {
            if (!b) return;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-selected', String(actif));
        });
        if (graphique) dessinerGraphique();
    }
    const ongletTexteConsole = document.getElementById('onglet-console-texte');
    const ongletGraphiqueConsole = document.getElementById('onglet-console-graphique');
    if (ongletTexteConsole) ongletTexteConsole.addEventListener('click', () => afficherVueConsole('texte'));
    if (ongletGraphiqueConsole) ongletGraphiqueConsole.addEventListener('click', () => afficherVueConsole('graphique'));
    if (zoneGraphique && 'ResizeObserver' in window) new ResizeObserver(() => planifierGraphique()).observe(zoneGraphique);

    const btnGraphEffacer = document.getElementById('btn-graph-effacer');
    if (btnGraphEffacer) btnGraphEffacer.addEventListener('click', () => { debutGraphique = Date.now(); dessinerGraphique(); });

    const horodatage = () => {
        const p = n => String(n).padStart(2, '0'), d = new Date();
        return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    };
    function telecharger(blob, nom) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nom;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    /** Mesures affichees en lignes [courbe, X, Y], avec les titres des colonnes. */
    function tableauGraphique() {
        const d = donneesGraphique();
        const titreX = (d.axes && d.axes.x) || (d.commandes ? 'X' : window.tr('Temps (s)'));
        const titreY = (d.axes && d.axes.y) || window.tr('Valeur');
        const lignes = [];
        d.series.forEach(s => s.points.forEach(p => lignes.push([s.nom, Math.round(p.t * 1000) / 1000, p.v])));
        return { titres: [window.tr('Courbe'), titreX, titreY], lignes };
    }
    const btnGraphImage = document.getElementById('btn-graph-image');
    if (btnGraphImage) btnGraphImage.addEventListener('click', () => {
        if (!canevasConsole || !canevasConsole.width) return;
        // Fond du graphique peint sous les courbes : le PNG garde les couleurs du theme en cours.
        const image = document.createElement('canvas');
        image.width = canevasConsole.width; image.height = canevasConsole.height;
        const ctx = image.getContext('2d');
        ctx.fillStyle = getComputedStyle(zoneGraphique).backgroundColor || '#ffffff';
        ctx.fillRect(0, 0, image.width, image.height);
        ctx.drawImage(canevasConsole, 0, 0);
        image.toBlob(blob => { if (blob) { telecharger(blob, 'graphique-microbit-' + horodatage() + '.png'); etatGraphique(window.tr('Image du graphique enregistrée.')); } }, 'image/png');
    });
    const btnGraphCsv = document.getElementById('btn-graph-csv');
    if (btnGraphCsv) btnGraphCsv.addEventListener('click', () => {
        const t = tableauGraphique();
        if (!t.lignes.length) return;
        // Point-virgule et virgule decimale : le CSV s'ouvre directement dans Excel ou LibreOffice en francais.
        const cellule = v => typeof v === 'number' ? String(v).replace('.', ',') : '"' + String(v).replace(/"/g, '""') + '"';
        const csv = [t.titres, ...t.lignes].map(l => l.map(cellule).join(';')).join('\r\n');
        telecharger(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), 'graphique-microbit-' + horodatage() + '.csv');
        etatGraphique(window.tr('{n} mesure(s) exportée(s) en tableau CSV.', { n: t.lignes.length }));
    });
    const btnGraphExcel = document.getElementById('btn-graph-excel');
    if (btnGraphExcel) btnGraphExcel.addEventListener('click', () => {
        const t = tableauGraphique();
        if (!t.lignes.length) return;
        const blob = creerXlsxTableau(window.tr('Mesures'), t.titres, t.lignes, [22, 14, 16]);
        telecharger(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
                    'graphique-microbit-' + horodatage() + '.xlsx');
        etatGraphique(window.tr('{n} mesure(s) exportée(s) dans Excel.', { n: t.lignes.length }));
    });
    window.graphiqueConsoleTest = { extraireMesures, collecterSeries, collecterCommandesGraphique, dessinerGraphique, afficherVueConsole,
                                    donneesGraphique, tableauGraphique };

    // ---- Afficher / masquer la barre (bouton >_ de la barre d'outils) ----
    // Masquee au depart. Elle s'ouvre toute seule a la premiere sortie (print
    // du simulateur ou de la carte) tant que l'utilisateur ne l'a pas fermee
    // lui-meme : apres une fermeture volontaire, plus d'ouverture surprise.
    const consolePanneau = document.getElementById('console-panneau');
    const btnVueConsole = document.getElementById('btn-vue-console');
    const btnConsoleFermer = document.getElementById('btn-console-fermer');
    let consoleFermeeParUtilisateur = false;
    const consoleOuverte = () => !!consolePanneau && !consolePanneau.classList.contains('replie');
    function ouvrirConsoleAuto() {
        if (consolePanneau && !consoleOuverte() && !consoleFermeeParUtilisateur) {
            basculerPanneau(btnVueConsole, consolePanneau);
        }
    }
    if (btnVueConsole && consolePanneau) {
        btnVueConsole.addEventListener('click', () => {
            const etaitOuverte = consoleOuverte();
            basculerPanneau(btnVueConsole, consolePanneau);
            consoleFermeeParUtilisateur = etaitOuverte;
        });
    }
    if (btnConsoleFermer && consolePanneau) {
        btnConsoleFermer.addEventListener('click', () => {
            if (consoleOuverte()) basculerPanneau(btnVueConsole, consolePanneau);
            consoleFermeeParUtilisateur = true;
        });
    }
    // Agrandir la zone de sortie (poignee de la zone) rogne l'espace de blocs :
    // Blockly doit etre prevenu, sinon il garde une hauteur perimee.
    if (consolePanneau && 'ResizeObserver' in window) {
        new ResizeObserver(() => {
            try { Blockly.svgResize(window.workspace); } catch (erreur) { /* page en cours de chargement */ }
        }).observe(consolePanneau);
    }

    // ---- Redimensionnement de la console par glisser (bord haut) ----
    // Demande de l'utilisateur : regler la hauteur de la console en glissant son bord haut, comme le simulateur se regle
    // par son bord gauche. Monter agrandit. La hauteur s'applique aux DEUX vues (texte et graphique, box-sizing:
    // border-box) ; l'espace de blocs garde toujours au moins 150 px. Retenue dans ce navigateur pour la fois suivante ;
    // double-clic : hauteur de depart (148 px). Pointer events : souris, stylet et doigt.
    const redimConsole = document.getElementById('console-redimensionneur');
    const CLE_HAUTEUR_CONSOLE = 'console_hauteur_v1', HAUTEUR_CONSOLE_DEPART = 148, MIN_CONSOLE = 50, MIN_BLOCS = 150;
    function poserHauteurConsole(h) {
        for (const zone of [consoleSortie, zoneGraphique]) {
            if (!zone) continue;
            zone.style.height = h + 'px';
            zone.style.maxHeight = 'none';
        }
        planifierGraphique();
    }
    try {
        const memo = Number(localStorage.getItem(CLE_HAUTEUR_CONSOLE));
        if (memo >= MIN_CONSOLE) poserHauteurConsole(Math.min(memo, Math.round(window.innerHeight * 0.75)));
    } catch (erreur) { /* stockage indisponible : hauteur de depart */ }
    if (redimConsole && consoleSortie) {
        let yDepart = 0, hDepart = 0, hMax = 0;
        const vueVisible = () => (zoneGraphique && !zoneGraphique.classList.contains('replie')) ? zoneGraphique : consoleSortie;
        redimConsole.addEventListener('pointerdown', ev => {
            if (ev.button !== 0) return;
            yDepart = ev.clientY;
            hDepart = vueVisible().offsetHeight;
            const blocs = document.getElementById('main-container');
            hMax = hDepart + Math.max(0, (blocs ? blocs.getBoundingClientRect().height : 0) - MIN_BLOCS);
            try { redimConsole.setPointerCapture(ev.pointerId); } catch (erreur) { /* tant pis */ }
            redimConsole.classList.add('actif');
            document.body.style.cursor = 'row-resize';
            document.body.style.userSelect = 'none';
            ev.preventDefault();
        });
        redimConsole.addEventListener('pointermove', ev => {
            if (!redimConsole.classList.contains('actif')) return;
            poserHauteurConsole(Math.round(Math.max(MIN_CONSOLE, Math.min(hMax, hDepart - (ev.clientY - yDepart)))));
        });
        const relacher = () => {
            if (!redimConsole.classList.contains('actif')) return;
            redimConsole.classList.remove('actif');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            try { localStorage.setItem(CLE_HAUTEUR_CONSOLE, String(vueVisible().offsetHeight)); } catch (erreur) { /* rien */ }
        };
        redimConsole.addEventListener('pointerup', relacher);
        redimConsole.addEventListener('pointercancel', relacher);
        redimConsole.addEventListener('dblclick', () => {
            poserHauteurConsole(HAUTEUR_CONSOLE_DEPART);
            try { localStorage.removeItem(CLE_HAUTEUR_CONSOLE); } catch (erreur) { /* rien */ }
        });
    }

    // ---- Vraie carte : port serie USB (DAPLink, 115200 bauds) ----
    let portSerie = null;
    let lecteurSerie = null;
    // Vrai tant que l'utilisateur veut etre connecte : apres l'envoi d'un
    // programme la carte redemarre, son port disparait puis revient, et on
    // le rouvre alors tout seul pour ne pas rater les premiers print().
    let connexionVoulue = false;
    const pause = ms => new Promise(r => setTimeout(r, ms));

    // ---- Vraie carte par WebUSB (nov. 2026, demande de l'utilisateur : « Connecter » puis « Televerser », sans
    // fenetre de choix de dossier) ----
    // Une seule autorisation du navigateur (appareil USB « BBC micro:bit CMSIS-DAP ») sert a tout : televerser le
    // programme (envoi partiel : seules les parties changees) ET lire / ecrire la console. Bibliotheque
    // lib/microbit/microbit-connection.js (Fondation micro:bit, MIT, celle de python.microbit.org), globale
    // window.MicrobitConnexion. Sans WebUSB (ou sans la bibliotheque), l'ancienne voie reste : Web Serial pour la
    // console, lecteur MICROBIT (choix de dossier) pour televerser.
    const MC = window.MicrobitConnexion;
    const USB_DISPO = !!MC && 'usb' in navigator;
    let carteUSB = null;         // connexion microbit-connection, creee au premier besoin
    let usbConnecte = false;
    const MESSAGES_USB = {
        'no-device-selected': 'Aucune carte choisie.',
        'device-in-use': 'La carte est déjà utilisée par un autre onglet ou un autre logiciel : fermez-le puis réessayez.',
        'firmware-update-required': 'Le logiciel USB de cette carte est trop ancien : mettez-le à jour (microbit.org, ' +
            '« Mettre à jour le firmware »).',
        'timeout': 'La carte ne répond pas : débranchez-la puis rebranchez-la, et réessayez.',
        'connection-error': 'Connexion impossible : débranchez la carte puis rebranchez-la, et réessayez.',
        'device-disconnected': 'La carte a été débranchée.',
        'unsupported': 'Ce navigateur ne permet pas la connexion USB : utilisez Chrome ou Edge.',
    };
    const messageUSB = erreur => window.tr(MESSAGES_USB[erreur && erreur.code] ||
        ('Connexion impossible : ' + ((erreur && erreur.message) || erreur)));
    async function connexionUSB() {
        if (carteUSB) return carteUSB;
        const c = MC.createUSBConnection({ deviceSelectionMode: MC.DeviceSelectionMode.UseAnyAllowed, pauseOnHidden: false });
        c.addEventListener('status', e => {
            const connecte = e.status === MC.ConnectionStatus.Connected;
            if (connecte === usbConnecte) return;
            usbConnecte = connecte;
            majBoutonsConsole();
            if (connecte) {
                etatConsole(window.tr('Carte connectée par USB. Sa sortie s\'affiche en vert.'));
                ecrireConsole('— ' + window.tr('carte connectée') + ' —\n', 'info');
            } else {
                etatConsole(window.tr('Carte déconnectée.'));
                ecrireConsole('— ' + window.tr('carte déconnectée') + ' —\n', 'info');
            }
            window.dispatchEvent(new CustomEvent('easybloc-carte', { detail: { connecte } }));
        });
        c.addEventListener('serialdata', d => ecrireConsole(d.data, 'carte'));
        // Nouveau programme sur la carte (apres un televersement) : la ligne en cours ne continue pas.
        c.addEventListener('serialreset', () => { ligneConsoleCourante.carte = null; });
        await c.initialize();
        carteUSB = c;
        return c;
    }
    async function connecterUSB() {
        const c = await connexionUSB();
        if (!usbConnecte) await c.connect();
        return c;
    }
    window.carteUSB = { dispo: USB_DISPO, connecte: () => usbConnecte, connecter: connecterUSB,
                        deconnecter: async () => { if (carteUSB) await carteUSB.disconnect(); } };

    function etatConsole(texte) { if (consoleEtat) consoleEtat.textContent = texte; }

    function majBoutonsConsole() {
        const connecte = !!portSerie || usbConnecte;
        if (btnConsoleCarte) {
            btnConsoleCarte.innerHTML = window.icone('prise') + (connecte ? 'Déconnecter' : 'Connecter');
            btnConsoleCarte.classList.toggle('connecte', connecte);
        }
        if (champConsole) champConsole.disabled = !connecte;
        if (btnConsoleEnvoyer) btnConsoleEnvoyer.disabled = !connecte;
    }

    async function lireSortieCarte(port) {
        const decodeur = new TextDecoder();
        try {
            while (port.readable && portSerie === port) {
                lecteurSerie = port.readable.getReader();
                try {
                    for (;;) {
                        const { value, done } = await lecteurSerie.read();
                        if (done) break;
                        if (value) ecrireConsole(decodeur.decode(value, { stream: true }), 'carte');
                    }
                } finally {
                    lecteurSerie.releaseLock();
                    lecteurSerie = null;
                }
            }
        } catch (erreur) {
            // Port arrache ou erreur de lecture : traite juste apres.
        }
        if (portSerie === port) await fermerPortSerie(false, 'Liaison avec la carte interrompue.');
    }

    async function ouvrirPortSerie(port) {
        await port.open({ baudRate: 115200 });
        portSerie = port;
        majBoutonsConsole();
        etatConsole('Carte connectée (115200 bauds). Sa sortie s\'affiche en vert.');
        ecrireConsole('— carte connectée —\n', 'info');
        lireSortieCarte(port);
    }

    async function fermerPortSerie(parUtilisateur, message) {
        const port = portSerie;
        portSerie = null;
        if (parUtilisateur) connexionVoulue = false;
        majBoutonsConsole();
        try { if (lecteurSerie) await lecteurSerie.cancel(); } catch (erreur) { /* deja ferme */ }
        // close() echoue tant que le lecteur n'a pas rendu son verrou.
        for (let i = 0; i < 20 && lecteurSerie; i++) await pause(50);
        try { if (port) await port.close(); } catch (erreur) { /* deja ferme */ }
        if (message) {
            etatConsole(message);
            ecrireConsole('— ' + message + ' —\n', 'info');
        }
    }

    if (btnConsoleCarte) {
        btnConsoleCarte.addEventListener('click', async () => {
            if (USB_DISPO) {
                try {
                    if (usbConnecte) { await carteUSB.disconnect(); return; }
                    etatConsole(window.tr('Connexion à la carte…'));
                    await connecterUSB();
                } catch (erreur) {
                    etatConsole(messageUSB(erreur));
                }
                return;
            }
            if (portSerie) { await fermerPortSerie(true, 'Carte déconnectée.'); return; }
            if (!('serial' in navigator)) {
                etatConsole('La console de la carte demande Chrome ou Edge (Web Serial).');
                return;
            }
            try {
                // 0x0D28 : constructeur de l'interface USB des micro:bit (DAPLink).
                const port = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x0D28 }] });
                connexionVoulue = true;
                await ouvrirPortSerie(port);
            } catch (erreur) {
                connexionVoulue = false;
                etatConsole(erreur.name === 'NotFoundError'
                    ? 'Aucune carte choisie.'
                    : 'Connexion impossible : ' + erreur.message +
                      ' (un autre onglet ou programme utilise peut-être déjà la carte).');
            }
        });
    }

    if ('serial' in navigator) {
        navigator.serial.addEventListener('disconnect', evenement => {
            if (evenement.target === portSerie) fermerPortSerie(false, 'Carte débranchée ou redémarrée.');
        });
        navigator.serial.addEventListener('connect', async evenement => {
            if (!connexionVoulue || portSerie) return;
            for (let essai = 0; essai < 6 && !portSerie; essai++) {
                try { await ouvrirPortSerie(evenement.target); return; }
                catch (erreur) { await pause(400); }
            }
        });
    }

    if (formConsole) {
        formConsole.addEventListener('submit', async evenement => {
            evenement.preventDefault();
            if (usbConnecte) {
                const texte = champConsole.value;
                champConsole.value = '';
                try {
                    await carteUSB.serialWrite(texte + '\r\n');
                    ecrireConsole('> ' + texte + '\n', 'info');
                } catch (erreur) { etatConsole('Envoi impossible : ' + (erreur.message || erreur)); }
                return;
            }
            if (!portSerie || !portSerie.writable) return;
            const texte = champConsole.value;
            champConsole.value = '';
            const ecrivain = portSerie.writable.getWriter();
            try {
                await ecrivain.write(new TextEncoder().encode(texte + '\r\n'));
                ecrireConsole('> ' + texte + '\n', 'info');
            } catch (erreur) {
                etatConsole('Envoi impossible : ' + erreur.message);
            } finally {
                ecrivain.releaseLock();
            }
        });
    }

    // Envoi de texte a la vraie carte pour le panneau IA (ia.js). Les envois sont
    // mis en file : un seul getWriter() a la fois, sinon le second echoue.
    // Renvoie false si aucune carte n'est connectee.
    let fileEcritureSerie = Promise.resolve();
    window.ecrireSerie = function (texte) {
        if (usbConnecte) {
            fileEcritureSerie = fileEcritureSerie.then(() => carteUSB.serialWrite(texte).then(() => true, () => false));
            return fileEcritureSerie;
        }
        if (!portSerie || !portSerie.writable) return Promise.resolve(false);
        const port = portSerie;
        fileEcritureSerie = fileEcritureSerie.then(async () => {
            if (portSerie !== port || !port.writable) return false;
            const ecrivain = port.writable.getWriter();
            try {
                await ecrivain.write(new TextEncoder().encode(texte));
                return true;
            } catch (erreur) {
                return false;
            } finally {
                ecrivain.releaseLock();
            }
        });
        return fileEcritureSerie;
    };
    window.carteConnectee = () => !!portSerie || usbConnecte;

    // ---- Panneau IA (bouton 🧠) : le moteur est dans ia.js ----
    const iaPanneau = document.getElementById('ia-panneau');
    const btnVueIA = document.getElementById('btn-vue-ia');
    const btnIAFermer = document.getElementById('btn-ia-fermer');
    if (btnVueIA && iaPanneau) {
        btnVueIA.addEventListener('click', () => basculerPanneau(btnVueIA, iaPanneau));
    }
    if (btnIAFermer && iaPanneau) {
        btnIAFermer.addEventListener('click', () => {
            if (!iaPanneau.classList.contains('replie')) basculerPanneau(btnVueIA, iaPanneau);
        });
    }
    if (iaPanneau && 'ResizeObserver' in window) {
        new ResizeObserver(() => {
            try { Blockly.svgResize(window.workspace); } catch (erreur) { /* page en cours de chargement */ }
        }).observe(iaPanneau);
    }
    window.ouvrirPanneauIA = function () {
        if (iaPanneau && btnVueIA && iaPanneau.classList.contains('replie')) basculerPanneau(btnVueIA, iaPanneau);
    };
    window.fermerPanneauIA = function () {
        if (iaPanneau && btnVueIA && !iaPanneau.classList.contains('replie')) basculerPanneau(btnVueIA, iaPanneau);
    };

    // ------------------------------------------
    // AIDE SUR UN BLOC (clic droit)
    // ------------------------------------------
    // Entree "Aide sur ce bloc" dans le menu contextuel de chaque bloc posé
    // dans l'espace de travail : ouvre une fenetre (#voile-aide, index.html)
    // avec le texte d'aide du bloc et le code MicroPython qu'il genere.
    //
    // Le texte vient, par ordre de priorite : de AIDE_BLOCS (explication
    // redigee, plus longue qu'une infobulle), puis de l'infobulle du bloc
    // (setTooltip, y compris celles des blocs natifs de Blockly), sinon d'un
    // message disant qu'aucune aide n'est redigee. Pour ajouter une aide :
    // une ligne dans AIDE_BLOCS, avec l'identifiant technique du bloc.
    const AIDE_BLOCS = {
        reset_chrono: "Mémorise l'instant présent comme point de départ du chronomètre. " +
            "Il n'existe qu'un seul chronomètre dans le programme : un nouveau « remettre le chronomètre à zéro » " +
            "remplace le précédent.",
        chrono_pause: "« mettre en pause » fige le chronomètre : il ne compte plus. « relancer » le fait repartir de là " +
            "où il s'était arrêté, sans revenir à 0 (pour revenir à 0, utilisez « remettre le chronomètre à zéro »).",
        valeur_chrono: "Temps écoulé depuis le dernier « remettre le chronomètre à zéro », en secondes ou en " +
            "millisecondes. Si ce bloc n'a jamais été posé, le temps est compté depuis le démarrage de la carte.",
        attendre_jusqua: "Bloque le programme tant que la condition n'est pas vraie. Dans « au démarrage », le " +
            "programme attend vraiment, simulateur compris. Dans « répéter indéfiniment », le simulateur laisse " +
            "passer le tour tant que la condition est fausse et réessaie au tour suivant.",
        nombre_clics_bouton: "Nombre total de clics sur le bouton depuis le démarrage. Le compteur est cumulatif : " +
            "il ne se remet jamais à 0 tout seul, ce qui permet de tester « = 10 » même si les clics sont espacés.",
        lorsque_broche: "Exécute les blocs quand la broche P0, P1 ou P2 est touchée (ou relâchée). Un seul doigt " +
            "suffit : le mode tactile capacitif de la carte V2 est activé automatiquement.",
        broche_est_pressee: "Vrai tant que la broche P0, P1 ou P2 est touchée. Un seul doigt suffit : le mode " +
            "tactile capacitif de la carte V2 est activé automatiquement.",
        grove_lcd_alimenter: "Masque ou affiche les caractères de l'écran LCD. Le rétroéclairage de cet écran " +
            "monochrome est allumé en permanence et ne se commande pas.",

        // ---- Temps ----
        attendre_temps: "Met le programme en pause pendant la durée choisie, en secondes ou en millisecondes. " +
            "Rien d'autre ne s'exécute pendant ce temps.",
        repeter_toutes_les: "Répète sans fin les blocs placés à l'intérieur, en faisant une pause de la durée " +
            "indiquée (heures, minutes, secondes, millisecondes) après chaque passage.",

        // ---- Affichage ----
        afficher_valeur: "Affiche une valeur (texte ou nombre) sur la matrice de LED 5×5. Un texte de plusieurs " +
            "caractères est montré caractère par caractère ; pour le faire défiler, utiliser « matrice LED : faire défiler ».",
        ia_lorsque_reconnu: "Exécute les blocs quand l'IA (caméra ou micro, panneau IA) passe à la classe indiquée. " +
            "« vision » : objets, gestes, positions ; « son » : sons et mots. " +
            "Choisissez la classe dans la liste (classes du panneau IA : modèle chargé ou apprentissage immédiat), ou " +
            "« ✎ autre nom… » pour un modèle pas encore chargé ; accents et majuscules sont sans importance. " +
            "Le bloc ne se redéclenche pas tant que la classe reste la même ; il repart quand l'IA a reconnu autre chose " +
            "(ou plus rien, confiance sous le seuil) entre-temps. Marche dans le simulateur et sur la vraie carte.",
        ia_classe_est: "Vrai tant que la classe reconnue par l'IA est celle indiquée. À poser dans un « si » " +
            "d'une boucle. Se remet à faux quand la confiance passe sous le seuil du panneau IA.",
        ia_derniere_classe: "Nom de la dernière classe reconnue, sans accents ni majuscules (« Chat noir » devient " +
            "« chat_noir »), ou un texte vide si rien n'est reconnu.",
        ia_confiance: "Certitude de l'IA pour la dernière classe reconnue, de 0 à 100 (en %). Elle est mise à jour " +
            "quand elle varie nettement, pas à chaque image.",
        ia_camera: "« allumer » : allume la caméra de l'ordinateur et lance la reconnaissance du panneau IA (objets, " +
            "signes de la main ou positions des bras), comme le bouton « Démarrer la comparaison ». « éteindre » l'arrête. " +
            "Le panneau doit avoir au moins 2 classes avec des exemples. Avec la vraie carte, la console doit être connectée.",
        ia_micro: "« allumer » : allume le micro de l'ordinateur et lance la reconnaissance des sons du panneau IA. " +
            "« éteindre » l'arrête. Le panneau doit être réglé sur « Des sons ou des mots », avec au moins 2 classes " +
            "qui ont des exemples. Avec la vraie carte, la console doit être connectée.",
        ia_qr_lorsque_lu: "Exécute les blocs à chaque nouveau QR code ou code-barres lu par la caméra du PC (panneau IA, " +
            "colonne « QR codes », bouton « Lire les codes »). Le texte lu est donné par « texte du code lu ». " +
            "Le même code montré en continu ne redéclenche pas le bloc ; il repart quand le code a disparu puis réapparu.",
        ia_qr_visible: "Vrai tant que la caméra voit un QR code ou un code-barres (il redevient faux moins d'une seconde " +
            "après que le code a disparu).",
        ia_qr_texte: "Texte du dernier QR code ou code-barres lu, sans accents (« Élève » devient « Eleve »), " +
            "60 caractères au plus. Il reste disponible après la disparition du code. Texte vide si aucun code n'a été lu.",
        afficher_console: "Écrit une valeur (texte ou nombre) dans la console, une ligne à chaque fois. Dans le " +
            "simulateur, elle apparaît dans la console (barre du bas, bouton « Console ») ; sur la vraie carte, elle part par le " +
            "câble USB et s'affiche après « Connecter » dans la console (Chrome ou Edge).",
        faire_defiler: "Fait défiler un texte ou un nombre de droite à gauche sur la matrice de LED 5×5.",
        afficher_icone: "Affiche une icône prédéfinie (cœur, visage heureux, triste, fantôme) sur la matrice de LED.",
        afficher_image_matrice: "Dessine une image : cochez les cases de la grille 5×5 pour choisir les LED à allumer.",
        effacer_ecran: "Éteint toutes les LED de la matrice 5×5.",

        // ---- Entrées / événements ----
        lorsque_bouton: "Exécute les blocs à l'intérieur quand le bouton A, B ou A+B est pressé. Le bouton est " +
            "surveillé à chaque tour de la boucle principale du programme (ajoutée automatiquement s'il n'y en a pas).",
        lorsque_geste: "Exécute les blocs à l'intérieur quand la carte est secouée, ou quand son logo est tourné " +
            "vers le haut ou vers le bas. Le geste n'est pris en compte qu'une fois par mouvement.",
        lorsque_son_detecte: "Exécute les blocs à l'intérieur quand le micro détecte un son bruyant ou faible " +
            "(le seuil se règle avec « définit le seuil du son »). Carte V2 uniquement.",
        lorsque_logo: "Exécute les blocs à l'intérieur quand le logo tactile de la carte est touché ou relâché " +
            "(carte V2 uniquement).",
        si_bouton_appuye: "Exécute les blocs à l'intérieur si le bouton choisi est enfoncé au moment où le " +
            "programme passe ici. À placer dans une boucle pour surveiller le bouton en continu.",
        si_logo_touche: "Exécute les blocs à l'intérieur si le logo tactile est touché au moment où le programme " +
            "passe ici (carte V2 uniquement).",
        si_secoue_alors: "Exécute les blocs à l'intérieur si la carte vient d'être secouée. La secousse n'est " +
            "comptée qu'une seule fois.",
        bouton_est_appuye: "Vrai tant que le bouton choisi (A, B ou A+B) est enfoncé, faux sinon. À utiliser dans " +
            "un bloc « si » ou « attendre jusqu'à ».",
        geste_est_actif: "Vrai tant que le geste choisi (secouer, logo vers le haut, logo vers le bas) est en cours, " +
            "faux sinon. Contrairement à « si secoué », il reste vrai pendant toute la durée du geste.",
        logo_est_touche: "Vrai tant que le logo tactile est touché, faux sinon (carte V2 uniquement).",
        reinitialiser_microbit: "Redémarre la carte : le programme recommence depuis le début, comme après un " +
            "appui sur le bouton reset.",

        // ---- Capteurs ----
        capteur_acceleration: "Accélération mesurée selon l'axe x, y ou z, en milli-g (mg), ou force totale. " +
            "Au repos, la pesanteur donne environ 1000 mg sur l'axe vertical.",
        capteur_luminosite: "Niveau de lumière ambiante, de 0 (obscurité) à 255 (très lumineux). La mesure est " +
            "faite par la matrice de LED.",
        capteur_boussole_direction: "Direction de la boussole en degrés (0 = nord). La boussole doit avoir été " +
            "calibrée : voir « calibrer la boussole ».",
        capteur_boussole_force: "Champ magnétique mesuré selon l'axe x, y ou z, ou force totale.",
        capteur_boussole_calibrer: "Lance la calibration de la boussole : la carte demande d'incliner dans tous " +
            "les sens pour remplir un cercle de LED. À faire avant de lire la direction.",
        capteur_temperature: "Température mesurée par la carte, en °C. C'est la température de la puce, un peu " +
            "plus élevée que celle de l'air ambiant.",
        capteur_rotation: "Inclinaison de la carte en degrés : « pitch » vers l'avant ou l'arrière, « roll » vers " +
            "la gauche ou la droite.",
        temps_execution: "Temps écoulé depuis le démarrage de la carte, en millisecondes ou en microsecondes.",
        gamme_accelerometre: "Règle l'étendue de mesure de l'accéléromètre (1g, 2g, 4g ou 8g). Une gamme plus " +
            "large mesure des chocs plus forts, mais avec moins de précision.",
        micro_intensite_son: "Niveau sonore capté par le micro de la carte, de 0 (silence) à 255 (très fort). " +
            "Carte V2 uniquement.",
        micro_definir_seuil: "Règle le niveau à partir duquel un son est considéré comme « bruyant » ou « faible » " +
            "pour le bloc « lorsque le son est détecté ». Carte V2 uniquement.",

        // ---- Audio et radio ----
        audio_jouer: "Joue un son intégré (rire, joyeux, bonjour, triste, scintillement) sur le haut-parleur " +
            "de la carte V2.",
        audio_arreter: "Arrête le son en cours de lecture.",
        music_jouer_melodie: "Joue une mélodie prédéfinie sur le haut-parleur de la carte.",
        speech_dire: "Prononce un texte avec la synthèse vocale de la carte, en anglais. La vitesse et la hauteur " +
            "de la voix se règlent de 0 à 255.",
        radio_activer: "Allume la radio de la carte, nécessaire avant d'envoyer ou de recevoir un message.",
        radio_envoyer_texte: "Envoie un texte par radio. Seules les cartes réglées sur le même groupe radio le " +
            "reçoivent.",
        radio_envoyer_nombre: "Envoie un nombre par radio. Seules les cartes réglées sur le même groupe radio " +
            "le reçoivent.",

        // ---- Boucles et maths ----
        boucle_infinie: "Répète sans fin les blocs placés à l'intérieur. C'est la boucle principale du programme : " +
            "la carte ne s'arrête jamais de l'exécuter. Ajoutez un bloc « attendre » pour la ralentir.",
        math_min_max: "Renvoie la plus petite ou la plus grande de deux valeurs.",
        math_absolue: "Renvoie la valeur absolue d'un nombre, c'est-à-dire sans son signe (−5 devient 5).",
        math_racine: "Renvoie la racine carrée, le logarithme népérien (ln), le logarithme décimal (log10), " +
            "l'exponentielle (e^) ou la puissance de 10 (10^) d'un nombre, au choix dans le menu.",
        math_arrondi_custom: "Arrondit un nombre à l'entier le plus proche, au-dessus (supérieur) ou en dessous " +
            "(inférieur).",
        math_convert: "Convertit un angle de degrés en radians, ou de radians en degrés.",
        text_isEmpty: "Vrai si le texte ne contient aucun caractère (texte vide « »), faux sinon.",
        texte_nb_caracteres: "Compte le nombre de caractères d'un texte, espaces et ponctuation compris. Par exemple, « Bonjour ! » en compte 9.",
        texte_en_nombre: "Convertit un texte (par exemple « 3.14 » ou un message reçu) en nombre décimal, pour pouvoir le comparer ou faire des calculs avec.",
        conversion_base: "Écrit un nombre dans une autre base. Exemple : 255 en base 10 s'écrit « FF » en base 16 et « 11111111 » en base 2. Le nombre de départ peut être un texte (« FF », « 1010 ») ; un nombre (bloc de Maths, variable) est toujours lu en base 10.",
        math_map: "Projette une valeur d'une plage vers une autre. Exemple : une valeur de 0 à 1023 devient une " +
            "valeur de 0 à 4. Utile pour adapter la mesure d'un capteur.",

        // ---- Grove : ruban, afficheur, capteurs ----
        grove_ruban_couleur: "Allume tout le ruban de LED RGB avec la couleur choisie.",
        grove_ruban_effacer: "Éteint toutes les LED du ruban.",
        grove_ruban_couleur_index: "Allume une seule LED du ruban avec la couleur choisie. Le numéro des LED " +
            "commence à 0.",
        grove_ruban_effacer_index: "Éteint une seule LED du ruban. Le numéro des LED commence à 0.",
        grove_ruban_perso: "Allume tout le ruban avec une couleur composée de rouge, vert et bleu, chacun de 0 à 255.",
        grove_ruban_perso_index: "Allume une seule LED du ruban avec une couleur composée de rouge, vert et bleu, " +
            "chacun de 0 à 255. Le numéro des LED commence à 0.",
        grove_4d_nombre: "Affiche un nombre sur l'afficheur à 4 chiffres.",
        grove_4d_chiffre: "Affiche un seul chiffre à la position choisie de l'afficheur à 4 chiffres " +
            "(positions de 0 à 3, de gauche à droite).",
        grove_4d_points: "Allume ou éteint les deux points au milieu de l'afficheur à 4 chiffres (séparateur " +
            "d'une heure, par exemple).",
        grove_4d_effacer: "Éteint tous les chiffres de l'afficheur à 4 chiffres.",
        grove_ultrason_cm: "Distance mesurée par le capteur à ultrasons branché sur la broche choisie, en centimètres.",
        grove_ultrason_pouces: "Distance mesurée par le capteur à ultrasons branché sur la broche choisie, en pouces.",
        grove_joystick_direction: "Vrai si le joystick est poussé dans la direction choisie (ou au centre). " +
            "Choisir les broches sur lesquelles sont branchés ses axes X et Y.",
        grove_barre_niveau: "Allume les LED de la barre Grove (10 LED : 1 rouge, 1 orange, 8 vertes) de la première jusqu'au " +
            "niveau indiqué, de 0 (toutes éteintes) à 10 (toutes allumées). Pratique pour montrer une mesure, par exemple la " +
            "lumière divisée par 100. Choisir le port Grove où la barre est branchée (deux broches).",
        grove_barre_led: "Allume ou éteint une seule LED de la barre Grove, numérotée de 1 à 10, sans toucher aux autres.",
        grove_bmp280: "Mesure du capteur Grove BMP280 (port I²C) : pression de l'air en hectopascals (environ 1013 hPa au " +
            "niveau de la mer), température en °C, ou altitude estimée en mètres d'après la pression. Dans le simulateur : " +
            "curseurs « Pression » et « Température » du panneau Grove.",
        grove_sgp30: "Mesure du capteur de qualité de l'air Grove SGP30 (port I²C) : eCO₂ en ppm (équivalent dioxyde de carbone) " +
            "ou COV totaux en ppb (composés organiques volatils : solvants, parfums…). Les 15 premières secondes, il rend 400 ppm " +
            "et 0 ppb pendant qu'il chauffe. Dans le simulateur : curseurs « CO₂ » et « COV totaux ».",
        grove_rtc_regler: "Met l'horloge temps réel Grove (DS1307 ou DS3231, port I²C) à la date et à l'heure indiquées. À faire " +
            "une seule fois, puis retirer le bloc : la pile du module garde l'heure, même carte débranchée. Dans le simulateur, " +
            "l'horloge suit l'heure de l'ordinateur, décalée de ce que le programme a réglé.",
        grove_rtc_lire: "Lit l'heure (0 à 23), la minute, la seconde, le jour, le mois ou l'année de l'horloge temps réel Grove.",
        grove_rtc_texte: "L'heure de l'horloge temps réel sous forme de texte « hh:mm:ss », prête à afficher (écran LCD, OLED…).",
        grove_mux_canal: "Ouvre un canal (0 à 7) du multiplexeur I2C Grove 8 canaux (TCA9548A), exécute les blocs qu'il contient, puis referme le multiplexeur. Branchez chaque module I2C sur la prise du canal choisi : deux écrans identiques peuvent ainsi fonctionner ensemble, un par canal.",
        grove_pca_init: "Prépare le pilote 16 servos PCA9685 (port I²C). Facultatif avec le module Grove (adresse 0x7F) ; " +
            "indispensable, avec l'adresse 0x40, pour la plupart des autres cartes PCA9685.",
        grove_pca_angle: "Place le servomoteur branché sur la voie indiquée du pilote 16 servos (0 à 15) à l'angle voulu (0 à 180°). " +
            "Dans le simulateur, il apparaît dans la zone « Servomoteurs » sous le nom S0 à S15.",
        grove_pca_continu: "Fait tourner le servomoteur à rotation continue branché sur la voie indiquée (0 à 15), de -100 à 100 % ; " +
            "0 l'arrête (au réglage près du servo).",
        dfr_servo: "Place le servomoteur branché sur l'une des 8 sorties servo (S1 à S8) de la carte moteurs DFRobot DFR0548 " +
            "à l'angle voulu, de 0 à 180°.",
        dfr_moteur: "Fait tourner le moteur à courant continu branché sur l'une des 4 sorties moteur (M1 à M4) de la carte " +
            "DFR0548, dans le sens horaire ou antihoraire, à une vitesse de 0 à 255. Il tourne jusqu'à un autre ordre.",
        dfr_moteur_arreter: "Arrête un moteur à courant continu de la carte DFR0548, ou les quatre à la fois.",
        motorbit_moteur: "Fait tourner le moteur à courant continu branché sur M1 ou M2 de la carte ELECFREAKS Motor:bit, dans le " +
            "sens horaire ou antihoraire, à une vitesse de 0 à 255. Il tourne jusqu'à un autre ordre. Les broches P1, P2, P8 et P12 " +
            "pilotent les moteurs : n'y branche pas d'autre module.",
        motorbit_moteur_arreter: "Arrête un moteur de la carte Motor:bit (M1 ou M2), ou les deux à la fois.",
        dfr_pas_a_pas: "Fait tourner un moteur pas à pas (28BYJ-48 ou 42BYGH) branché sur deux sorties moteur de la carte DFR0548 " +
            "(M1-M2 ou M3-M4), d'un nombre de degrés ou de tours, puis l'arrête. Le programme attend la fin du mouvement.",
        grove_bouton_appuye: "Vrai tant que le bouton poussoir Grove branché sur la broche choisie est enfoncé. À poser " +
            "dans un « si » d'une boucle. Dans le simulateur : bouton rouge « Appuyer » du panneau Grove (maintenir) ou case " +
            "« maintenu enfoncé ».",
        grove_bouton_lorsque: "Exécute les blocs une fois à chaque appui sur le bouton poussoir Grove (pas en continu " +
            "tant qu'il reste enfoncé). Marche dans le simulateur et sur la vraie carte.",
        grove_lumiere: "Lumière reçue par le capteur de lumière Grove, branché sur une entrée analogique (P0, P1 ou P2) : " +
            "valeur de 0 à 1023 ou pourcentage. Plus il y a de lumière, plus la valeur est grande. Dans le simulateur, " +
            "curseur « Lumière » du panneau Grove.",
        grove_pir: "Vrai quand le détecteur de mouvement PIR Grove voit bouger une personne ou un animal (il reste vrai " +
            "quelques secondes après le mouvement). Dans le simulateur, case « mouvement détecté » du panneau Grove.",
        grove_buzzer_etat: "Fait sonner le buzzer Grove (marche) ou le fait taire (arrêt). Il sonne tant qu'on ne l'arrête " +
            "pas. Dans le simulateur, une pastille orange vibre et un bip retentit.",
        grove_buzzer_bip: "Fait sonner le buzzer Grove pendant la durée indiquée en millisecondes (1000 ms = 1 s), puis " +
            "l'arrête. Le programme attend la fin du bip avant de continuer.",
        stopbit_etat: "Met le feu tricolore Kitronik STOP:bit dans l'un des quatre états d'un feu de circulation : " +
            "Stop (rouge), Prêt à démarrer (rouge et orange), Passez (vert), Prêt à s'arrêter (orange). Les feux qui ne " +
            "font pas partie de l'état sont éteints. Rouge = P0, orange = P1, vert = P2.",
        stopbit_led: "Allume ou éteint un seul feu de la STOP:bit (rouge sur P0, orange sur P1, vert sur P2) sans toucher aux " +
            "deux autres. Équivaut à écrire 1 ou 0 sur la broche du feu.",
        stopbit_eteindre: "Éteint les trois feux de la STOP:bit.",
        stopbit_cablage: "Quand la STOP:bit est reliée par des fils (pinces crocodile ou cavaliers) au lieu d'être vissée sur la " +
            "carte, choisit la broche de chaque feu. Indispensable pour l'utiliser avec la Motor:bit ou avec le LAMP:bit et " +
            "l'ACCESS:bit, qui prennent aussi P0 à P2. Une broche de la matrice de LED (P3, P4, P6, P7, P9, P10) l'éteint. " +
            "Plusieurs feux (trois au plus) : posez un bloc « câbler » par feu ; chacun prend un numéro, et chaque bloc " +
            "STOP:bit affiche alors le numéro du feu qu'il commande. Il en va de même pour le LAMP:bit, l'ACCESS:bit et les kits.",
        lampbit_cablage: "Quand le LAMP:bit est relié par des fils, choisit la broche de la lampe et celle du capteur de lumière " +
            "(entrée analogique : P0, P1, P2, P3, P4 ou P10). Une broche de la matrice de LED l'éteint.",
        iotbit_wifi: "Met en route le module WiFi de la carte ELECFREAKS IoT:bit (relié par P8 et P12) et le connecte au " +
            "réseau indiqué. La connexion peut prendre jusqu'à 8 secondes. Dans le simulateur, elle réussit dès que le nom " +
            "n'est pas vide, sans vraie connexion Internet.",
        iotbit_wifi_ok: "Vrai si la dernière connexion au WiFi a réussi.",
        iotbit_thingspeak: "Envoie jusqu'à 3 valeurs (champs 1 à 3) au canal ThingSpeak dont on donne la clé d'écriture " +
            "(« Write API key »). ThingSpeak accepte un envoi toutes les 15 secondes avec un compte gratuit. Un champ vide " +
            "n'est pas envoyé. Dans le simulateur, l'envoi s'affiche dans « Périphériques ».",
        iotbit_mqtt: "Se connecte à un serveur MQTT (« broker »), par exemple broker.hivemq.com sur le port 1883, après la " +
            "connexion au WiFi.",
        iotbit_publier: "Publie un message sur un sujet MQTT (« topic »). Les autres appareils abonnés à ce sujet le reçoivent.",
        iotbit_abonner: "Abonne la carte à un sujet MQTT : les messages publiés dessus lui seront envoyés.",
        iotbit_message: "Dernier message reçu sur un sujet auquel la carte est abonnée. Sur la carte, un message n'est lu " +
            "que pendant ce bloc ou un autre bloc IoT:bit : à utiliser dans une boucle. Dans le simulateur, le champ « message à " +
            "recevoir » de « Périphériques » simule son arrivée.",
        accessbit_cablage: "Quand l'ACCESS:bit est reliée par des fils, choisit la broche du servomoteur de la barrière et celle " +
            "du buzzer. Le servomoteur préfère une broche G-VCC-S de la Motor:bit (P13 à P16, sélecteur VCC sur 5 V).",
        lampbit_lampe: "Allume ou éteint la lampe du lampadaire Kitronik LAMP:bit (LED sur P0).",
        lampbit_lumiere: "Lumière mesurée par le capteur du LAMP:bit (P1), de 0 (noir) à 1023 (très éclairé). Dans le " +
            "simulateur, le curseur « Lumière ambiante » de la section LAMP:bit règle cette valeur.",
        lampbit_sombre: "Vrai quand la lumière mesurée par le LAMP:bit est inférieure au seuil (Kitronik propose 350). " +
            "Pratique pour allumer la lampe à la tombée de la nuit.",
        accessbit_barriere: "Lève (0°) ou baisse (90°) la barrière de l'ACCESS:bit, actionnée par un servomoteur sur P0. " +
            "Le bloc attend 1 seconde, le temps du mouvement, puis cesse de tenir le servo.",
        accessbit_bip: "Fait sonner le buzzer de l'ACCESS:bit (P1, 1025 Hz) de 1 à 10 fois : bip court (0,2 s) ou long (0,8 s), " +
            "avec un silence de même durée après chaque bip.",
        pergola_lames: "Ouvre (85°) ou ferme (0°) les 4 lames de la pergola, entraînées par le servomoteur (P2). " +
            "Ce sont les angles du programme fourni avec le kit.",
        pergola_angle: "Incline les lames à l'angle voulu : 0° les ferme, 85° les ouvre, entre les deux elles laissent passer " +
            "une partie du soleil. Le servomoteur accepte 0 à 180°.",
        pergola_eclairage: "Allume les 10 LED du ruban fixé sur le mur de la maison (P1), toutes dans la même couleur.",
        pergola_led: "Allume une seule LED du ruban, numérotée de 1 (première) à 10 ; les autres gardent leur couleur.",
        pergola_eteindre: "Éteint les 10 LED du ruban de la pergola.",
        pergola_pluie: "Vrai quand le capteur de pluie (P0) est mouillé (niveau d'eau au-dessus de 300). Dans le simulateur, " +
            "le curseur « Pluie » de la section Pergola règle le niveau d'eau.",
        pergola_eau: "Niveau d'eau mesuré par le capteur de pluie (P0), de 0 (sec) à 1023 (très mouillé).",
        pergola_cablage: "Change les broches du kit pergola quand les fils ne suivent pas le brochage par défaut (servomoteur " +
            "P2, LED P1, capteur de pluie P0). La notice du kit branche par exemple le servomoteur sur P0.",
        portail_mouvement: "Ouvre ou ferme le portail à bras articulé : le servomoteur (P0) va à 175° pour ouvrir, à 0° pour " +
            "fermer, comme dans le programme du kit. Le pignon du servomoteur fait tourner le secteur denté, dont le bras " +
            "pousse le vantail par la biellette.",
        portail_angle: "Tourne le servomoteur du portail à un angle précis, de 0° (portail fermé) à 175° (ouvert). En " +
            "changeant l'angle petit à petit dans une boucle, le portail s'ouvre lentement.",
        portail_ouvert: "Vrai quand le portail est ouvert à moitié ou plus : dernier angle demandé au servomoteur d'au " +
            "moins 90°. Le servomoteur ne renvoie pas sa position : c'est l'angle demandé par le programme qui compte.",
        portail_angle_valeur: "Dernier angle demandé au servomoteur du portail, de 0 à 180°.",
        portail_cablage: "Change la broche du servomoteur du portail quand le fil n'est pas sur P0 (brochage de la notice).",
        porte_fermee: "Vrai quand la porte d'entrée est fermée. Un aimant est collé dans le coin de la porte : fermée, il est " +
            "tout près de la micro:bit, dont la boussole mesure alors plus de 100 µT sur l'axe x. Le kit n'a pas d'autre capteur.",
        porte_force: "Champ magnétique mesuré par la boussole de la micro:bit sur l'axe x, en microteslas (µT). Porte fermée, " +
            "l'aimant donne plus de 100 µT ; porte ouverte, il ne reste que le champ de la Terre (quelques dizaines de µT).",
        porte_mouvement: "Vrai quand le détecteur de mouvement PIR (P1) voit passer une personne devant la porte. Il reste " +
            "actif quelques secondes après le passage.",
        porte_cablage: "Change la broche du détecteur de mouvement quand le fil n'est pas sur P1 (prise P1/P15 de la notice). " +
            "Le programme fourni avec le kit lit P0 : choisir P0 pour l'utiliser tel quel.",
        grove_relais: "Commande le relais Grove : fermé, l'appareil branché sur le relais (lampe, moteur, pompe…) fonctionne ; " +
            "ouvert, il s'arrête. Le relais permet de commander un circuit séparé de la carte. Dans le simulateur, le " +
            "contact dessiné se ferme ou s'ouvre.",
        grove_oled_init: "Prépare l'écran OLED 0,96\" (Grove, branché sur un port I²C). Facultatif : l'écran s'initialise " +
            "à la première utilisation.",
        grove_oled_texte: "Écrit un texte (ou un nombre) sur l'écran OLED, à partir de la colonne (0 à 20) et de la ligne " +
            "(0 à 7) indiquées : 21 caractères sur 8 lignes. Les accents sont remplacés par la lettre simple (é devient e).",
        grove_oled_effacer: "Efface tout l'écran OLED.",
        grove_potentiometre: "Position du bouton du potentiomètre Grove (Rotary Angle Sensor), branché sur une entrée " +
            "analogique (P0, P1 ou P2). Au choix : valeur brute de 0 à 1023, angle de 0 à 300° (la course du bouton) ou " +
            "pourcentage de 0 à 100 %. Dans le simulateur, tournez le bouton avec le curseur « Potentiomètre » du panneau Grove.",
        grove_gestes_est: "Vrai si le capteur de gestes vient de détecter le geste choisi (haut, bas, gauche, " +
            "droite, avant, arrière, rotation ou vague).",
        grove_th_mesure: "Mesure du capteur de température et d'humidité : température en °C ou °F, ou humidité en %.",
        grove_lcd_effacer: "Efface tout le texte de l'écran LCD 16x2.",
        grove_lcdrgb_effacer: "Efface tout le texte de l'écran LCD RGB. Le rétroéclairage ne change pas.",
        grove_moteur_action: "Commande le pilote de moteurs : arrêter le moteur du canal choisi, le freiner, ou " +
            "effacer son défaut après une surcharge.",
        grove_scd30_lire: "Mesure du capteur SCD30 : CO₂ en ppm, température en °C ou humidité en %.",
        grove_scd41_lire: "Mesure du capteur SCD41 : CO₂ en ppm, température en °C ou humidité en %.",

        // ---- Maqueen Plus ----
        maqueen_arreter: "Arrête le moteur choisi (gauche, droit ou les deux).",
        maqueen_ligne_valeur: "Valeur brute (analogique) lue par l'un des cinq capteurs de ligne du robot. Elle " +
            "varie avec la couleur de la surface : pour un simple noir ou blanc, utiliser l'état du capteur.",
        maqueen_phare: "Allume ou éteint le phare gauche, droit ou les deux.",
        maqueen_rgb_couleur: "Allume une LED RGB du dessous du robot (ou toutes) avec la couleur choisie.",
        maqueen_rgb_eteindre: "Éteint les LED RGB du robot.",
        maqueen_distance: "Distance mesurée par le capteur à ultrasons du robot, en centimètres.",
        maqueen_v3_vitesse_suivi: "Règle la vitesse du suiveur de ligne de la version v3, sur une échelle de 1 à 5.",
        maqueen_v3_mode_carrefour: "Choisit ce que fait le robot v3 en suivi de ligne quand il rencontre un " +
            "carrefour : aller tout droit, tourner à gauche, tourner à droite ou s'arrêter.",
        maqueen_v3_mode_T: "Choisit ce que fait le robot v3 en suivi de ligne quand il rencontre une intersection " +
            "en T : tourner à gauche, à droite ou s'arrêter.",
        maqueen_v3_mode_gauche: "Choisit ce que fait le robot v3 en suivi de ligne quand la ligne bifurque vers la " +
            "gauche : aller tout droit, tourner à gauche ou s'arrêter.",
        maqueen_v3_mode_droite: "Choisit ce que fait le robot v3 en suivi de ligne quand la ligne bifurque vers la " +
            "droite : aller tout droit, tourner à droite ou s'arrêter.",
        maqueen_v3_intersection_detectee: "Code de la dernière intersection détectée par le robot v3 : 1 gauche, " +
            "2 droite, 3 tout droit, 4 stop.",
        maqueen_v3_intersection_est: "Vrai si l'intersection détectée par le robot v3 est du type choisi " +
            "(tout droit, à gauche, à droite, stop).",
        maqueen_v3_luminosite: "Intensité lumineuse mesurée par le capteur de lumière gauche ou droit du robot v3.",
        maqueen_v3_pid_stop: "Interrompt le mouvement asservi (PID) en cours sur le robot v3, par exemple un " +
            "déplacement ou un virage commandé.",
        lorsque_ir_noire: "Exécute les blocs à l'intérieur quand la touche choisie de la télécommande infrarouge " +
            "noire est pressée.",
        lorsque_ir_grise: "Exécute les blocs à l'intérieur quand la touche choisie de la télécommande infrarouge " +
            "grise est pressée.",

        // ---- Maqueen Lite ----
        maqueenlite_arreter: "Arrête le moteur choisi (gauche, droit ou les deux).",
        maqueenlite_del: "Allume ou éteint la LED gauche, droite ou les deux du robot.",
        maqueenlite_servo: "Place le servomoteur branché sur S1 ou S2 à l'angle choisi, en degrés.",
        lorsque_maqueenlite_ligne: "Exécute les blocs à l'intérieur quand le capteur de ligne gauche ou droit passe " +
            "à l'état haut (1) ou bas (0). L'état est vérifié à chaque tour de la boucle principale.",

        // ---- Kitrobot v2 ----
        kitrobot_distance: "Distance mesurée par le capteur à ultrasons du robot, en centimètres.",
        kitrobot_avancer: "Fait avancer ou reculer le robot (sens au choix) à la vitesse choisie, en pourcentage.",
        kitrobot_pivoter: "Fait pivoter le robot sur place, dans le sens horaire ou antihoraire, à la vitesse " +
            "choisie en pourcentage.",
        kitrobot_moteur: "Commande un seul moteur (gauche ou droit) : sens de rotation et vitesse en pourcentage.",
        kitrobot_arreter_moteur: "Arrête le moteur choisi (gauche ou droit).",
        kitrobot_arreter: "Arrête les deux moteurs du robot.",
        kitrobot_buzzer: "Fait sonner le buzzer du robot à la fréquence choisie (en hertz) pendant la durée choisie " +
            "(en millisecondes).",
        kitrobot_clignoter: "Fait clignoter les lumières du robot.",
        kitrobot_del_couleur: "Allume une LED RGB du robot avec la couleur choisie.",
        kitrobot_del_rgb: "Allume une LED RGB du robot avec une couleur composée de rouge, vert et bleu, chacun " +
            "de 0 à 255.",
        kitrobot_arcenciel: "Fait défiler les couleurs de l'arc-en-ciel sur les LED RGB du robot.",

        // ---- LiDAR matriciel ----
        lidar_point: "Distance mesurée, en millimètres, au point (x, y) de la grille 8×8 du LiDAR. L'adresse " +
            "I²C choisit le capteur si plusieurs sont branchés.",
        lidar_direction_est: "Vrai si la direction à suivre déterminée par le LiDAR est celle choisie (à gauche, " +
            "à droite, tout droit).",
        lidar_distance_cote: "Distance, en centimètres, de l'obstacle à gauche, devant ou à droite du LiDAR.",
    };

    // ------------------------------------------
    // PROGRAMMES D'EXEMPLE
    // ------------------------------------------
    // Un petit programme par bloc (ou par famille de blocs), montre dans la
    // fenetre d'aide avec son code MicroPython, et inserable d'un clic dans
    // l'espace de travail. Chaque exemple est decrit en JSON de serialisation
    // Blockly, via les petites fonctions ex* ci-dessous. Pour en ajouter un :
    //   exemple(['id_du_bloc'], 'Titre', 'Explication.', [ ...blocs racines... ]);
    // (une racine = exStart / exLoop / exWhen, jamais un bloc isole : un bloc
    // pose seul est grise et n'est pas execute).
    const EXEMPLES_BLOCS = {};
    function exemple(ids, titre, texte, blocs) {
        const ex = { titre, texte, blocs };
        ids.forEach(id => { EXEMPLES_BLOCS[id] = ex; });
    }
    const exB = (type, champs, entrees) => {
        const b = { type };
        if (champs) b.fields = champs;
        if (entrees) b.inputs = entrees;
        return b;
    };
    const exSuite = (...bs) => {
        for (let i = bs.length - 2; i >= 0; i--) bs[i].next = { block: bs[i + 1] };
        return bs[0];
    };
    const exDans = (...bs) => ({ block: exSuite(...bs) });
    const exN = n => ({ block: exB('math_number', { NUM: n }) });
    const exT = s => ({ block: exB('text', { TEXT: s }) });
    const exV = b => ({ block: b });
    const exStart = (...bs) => exB('au_demarrage', null, { DO: exDans(...bs) });
    const exLoop = (...bs) => exB('boucle_infinie', null, { DO: exDans(...bs) });
    const exWhen = (type, champs, ...bs) => exB(type, champs, { DO: exDans(...bs) });
    const exWait = n => exB('attendre_temps', { UNITE: 's' }, { TEMPS: exN(n) });
    const exIcone = i => exB('afficher_icone', { ICONE: i });
    const exClear = () => exB('effacer_ecran');
    const exAff = b => exB('afficher_valeur', null, { VALEUR: exV(b) });
    const exSi = (cond, ...bs) => exB('controls_if', null, { IF0: exV(cond), DO0: exDans(...bs) });
    const exComp = (op, a, b) => exB('logic_compare', { OP: op }, { A: exV(a), B: exV(b) });
    const exMesure = bloc => [exLoop(exAff(bloc), exWait(1))];
    const exTexteMesure = "Affiche la valeur mesurée toutes les secondes sur la matrice de LED.";

    // ---- Temps, affichage ----
    exemple(['attendre_temps', 'afficher_icone', 'effacer_ecran', 'boucle_infinie'], 'Cœur qui clignote',
        "Le cœur reste affiché une seconde, puis s'efface une seconde, sans fin.",
        [exLoop(exIcone('HEART'), exWait(1), exClear(), exWait(1))]);
    exemple(['repeter_toutes_les'], 'Température toutes les 5 secondes',
        "Affiche la température de la carte, puis recommence 5 secondes plus tard.",
        [exStart(exB('repeter_toutes_les', { H: 0, M: 0, S: 5, MS: 0 },
            { DO: exDans(exAff(exB('capteur_temperature'))) }))]);
    exemple(['afficher_valeur'], 'Dé électronique',
        "Affiche un nombre au hasard entre 1 et 6, puis un autre 2 secondes plus tard.",
        [exLoop(exAff(exB('math_random_int', null, { FROM: exN(1), TO: exN(6) })), exWait(2))]);
    exemple(['afficher_console'], 'Suivre la température dans la console',
        "Écrit « Démarrage » une fois, puis la température de la carte chaque seconde dans la console.",
        [exStart(exB('afficher_console', null, { VALEUR: exT('Démarrage') })),
         exLoop(exB('afficher_console', null, { VALEUR: exV(exB('capteur_temperature')) }), exWait(1))]);
    exemple(['faire_defiler'], 'Message défilant', "Fait défiler « Bonjour ! » une fois au démarrage.",
        [exStart(exB('faire_defiler', null, { VALEUR: exT('Bonjour !') }))]);
    const LED_SOURIRE = ['1_1', '3_1', '0_3', '1_4', '2_4', '3_4', '4_3'];
    const champsImage = {};
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        champsImage['LED_' + x + '_' + y] = LED_SOURIRE.includes(x + '_' + y) ? 'TRUE' : 'FALSE';
    }
    exemple(['afficher_image_matrice'], 'Un sourire dessiné',
        "Affiche une image dessinée case par case : ici, un sourire.",
        [exStart(exB('afficher_image_matrice', champsImage))]);

    // ---- Boutons, gestes, logo, broches, son ----
    exemple(['lorsque_bouton'], 'Bouton A : sourire, bouton B : effacer',
        "Chaque bouton a son propre bloc « lorsque » : A affiche un visage heureux, B efface l'écran.",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exIcone('HAPPY')),
         exWhen('lorsque_bouton', { BOUTON: 'b' }, exClear())]);
    exemple(['si_bouton_appuye'], 'Surveiller deux boutons',
        "À chaque tour de boucle, le programme regarde si A ou B est enfoncé.",
        [exLoop(exB('si_bouton_appuye', { BOUTON: 'a' }, { DO: exDans(exIcone('HAPPY')) }),
                exB('si_bouton_appuye', { BOUTON: 'b' }, { DO: exDans(exClear()) }))]);
    exemple(['bouton_est_appuye'], 'Condition sur un bouton',
        "Dans un bloc « si », le bouton A affiche un cœur et le bouton B efface l'écran.",
        [exLoop(exSi(exB('bouton_est_appuye', { BOUTON: 'a' }), exIcone('HEART')),
                exSi(exB('bouton_est_appuye', { BOUTON: 'b' }), exClear()))]);
    exemple(['lorsque_geste'], 'Secouer la carte',
        "Quand on secoue la carte, un fantôme apparaît une seconde.",
        [exWhen('lorsque_geste', { GESTE: 'shake' }, exIcone('GHOST'), exWait(1), exClear())]);
    exemple(['si_secoue_alors'], 'Secousse dans une boucle',
        "À chaque secousse, un fantôme apparaît une seconde.",
        [exLoop(exB('si_secoue_alors', null, { DO: exDans(exIcone('GHOST'), exWait(1), exClear()) }))]);
    exemple(['geste_est_actif'], 'Triste pendant la secousse',
        "Un visage triste s'affiche tant que la carte est secouée.",
        [exLoop(exSi(exB('geste_est_actif', { GESTE: 'shake' }), exIcone('SAD')))]);
    exemple(['lorsque_logo'], 'Toucher le logo', "Touchez le logo : un cœur s'affiche.",
        [exWhen('lorsque_logo', { ACTION: 'touched' }, exIcone('HEART'))]);
    exemple(['si_logo_touche'], 'Logo dans une boucle', "Un cœur s'affiche quand le logo est touché.",
        [exLoop(exB('si_logo_touche', null, { DO: exDans(exIcone('HEART')) }))]);
    exemple(['logo_est_touche'], 'Condition sur le logo', "Un cœur s'affiche tant que le logo est touché.",
        [exLoop(exSi(exB('logo_est_touche'), exIcone('HEART')))]);
    exemple(['lorsque_broche'], 'Toucher la broche P0',
        "Un seul doigt sur P0 suffit : un visage heureux s'affiche une seconde.",
        [exWhen('lorsque_broche', { BROCHE: 'pin0', ETAT: 'touched' }, exIcone('HAPPY'), exWait(1), exClear())]);
    exemple(['broche_est_pressee'], 'Condition sur une broche',
        "Un visage heureux s'affiche tant que P0 est touchée.",
        [exLoop(exSi(exB('broche_est_pressee', { BROCHE: 'pin0' }), exIcone('HAPPY')))]);
    exemple(['lorsque_son_detecte'], 'Réagir à un bruit',
        "Un bruit fort fait apparaître un visage triste une seconde.",
        [exWhen('lorsque_son_detecte', { SON: 'LOUD' }, exIcone('SAD'), exWait(1), exClear())]);
    exemple(['micro_definir_seuil'], 'Régler le seuil du bruit',
        "Seuil à 200 : seuls les bruits assez forts déclenchent le visage triste.",
        [exStart(exB('micro_definir_seuil', { SON: 'LOUD' }, { SEUIL: exN(200) })),
         exWhen('lorsque_son_detecte', { SON: 'LOUD' }, exIcone('SAD'), exWait(1), exClear())]);
    // ---- IA (modèle Teachable Machine chargé dans le panneau 🧠) ----
    exemple(['ia_camera'], 'Allumer la caméra avec les boutons',
        "Le bouton A allume la caméra et lance la reconnaissance ; le bouton B l'arrête. Quand la caméra reconnaît « Chat », un cœur s'affiche.",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('ia_camera', { ETAT: '1' })),
         exWhen('lorsque_bouton', { BOUTON: 'b' }, exB('ia_camera', { ETAT: '0' }), exClear()),
         exWhen('ia_lorsque_reconnu', { TYPE: 'vision', CLASSE: 'Chat' }, exIcone('HEART'))]);
    exemple(['ia_micro'], 'Écouter dès le démarrage',
        "Le micro s'allume au démarrage de la carte et la reconnaissance des sons commence. Quand le micro reconnaît « Clap », un fantôme s'affiche.",
        [exStart(exB('ia_micro', { ETAT: '1' })),
         exWhen('ia_lorsque_reconnu', { TYPE: 'son', CLASSE: 'Clap' }, exIcone('GHOST'))]);
    exemple(['ia_lorsque_reconnu'], 'Reconnaître un chat',
        "Quand la caméra reconnaît la classe « Chat », un cœur s'affiche ; quand le micro reconnaît « Clap », un fantôme.",
        [exWhen('ia_lorsque_reconnu', { TYPE: 'vision', CLASSE: 'Chat' }, exIcone('HEART')),
         exWhen('ia_lorsque_reconnu', { TYPE: 'son', CLASSE: 'Clap' }, exIcone('GHOST'))]);
    exemple(['ia_classe_est'], 'Condition sur la classe reconnue',
        "Tant que la caméra reconnaît « Chat », un cœur est affiché ; sinon l'écran est vide.",
        [exLoop(exSi(exB('ia_classe_est', { TYPE: 'vision', CLASSE: 'Chat' }), exIcone('HEART')),
                exSi(exB('logic_negate', null, { BOOL: exV(exB('ia_classe_est', { TYPE: 'vision', CLASSE: 'Chat' })) }), exClear()))]);
    exemple(['ia_derniere_classe'], 'Afficher la classe reconnue dans la console',
        "Écrit dans la console le nom de la dernière classe reconnue par la caméra, chaque seconde.",
        [exLoop(exB('afficher_console', null, { VALEUR: exV(exB('ia_derniere_classe', { TYPE: 'vision' })) }), exWait(1))]);
    exemple(['ia_confiance'], 'Afficher la confiance',
        "Écrit dans la console la certitude de l'IA (0 à 100) pour le son reconnu, chaque seconde.",
        [exLoop(exB('afficher_console', null, { VALEUR: exV(exB('ia_confiance', { TYPE: 'son' })) }), exWait(1))]);
    exemple(['reinitialiser_microbit'], 'Redémarrer avec le bouton A',
        "Un cœur s'affiche à chaque démarrage ; le bouton A redémarre la carte.",
        [exStart(exIcone('HEART')), exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('reinitialiser_microbit'))]);

    // ---- Capteurs ----
    [['capteur_acceleration', exB('capteur_acceleration', { AXIS: 'x' }), "Accélération sur l'axe x"],
     ['capteur_luminosite', exB('capteur_luminosite'), 'Niveau de lumière'],
     ['capteur_boussole_direction', exB('capteur_boussole_direction'), 'Direction de la boussole'],
     ['capteur_boussole_force', exB('capteur_boussole_force', { AXIS: 'x' }), 'Champ magnétique sur x'],
     ['capteur_temperature', exB('capteur_temperature'), 'Température'],
     ['capteur_rotation', exB('capteur_rotation', { AXIS: 'pitch' }), 'Inclinaison avant/arrière'],
     ['temps_execution', exB('temps_execution', { UNITE: 'ms' }), "Temps depuis le démarrage"],
     ['micro_intensite_son', exB('micro_intensite_son'), 'Niveau sonore'],
    ].forEach(([id, bloc, titre]) => exemple([id], titre, exTexteMesure, exMesure(bloc)));
    exemple(['capteur_boussole_calibrer'], 'Calibrer puis lire la boussole',
        "La calibration se fait une fois au démarrage, puis la direction est affichée chaque seconde.",
        [exStart(exB('capteur_boussole_calibrer')),
         exLoop(exAff(exB('capteur_boussole_direction')), exWait(1))]);
    exemple(['gamme_accelerometre'], 'Gamme 8g pour des chocs forts',
        "Règle l'accéléromètre sur 8g, puis affiche la force mesurée chaque seconde.",
        [exStart(exB('gamme_accelerometre', { GAMME: '8' })),
         exLoop(exAff(exB('capteur_acceleration', { AXIS: 'strength' })), exWait(1))]);
    exemple(['reset_chrono', 'valeur_chrono'], 'Chronomètre',
        "Le chronomètre démarre à 0 au lancement, puis le temps écoulé (en secondes) est affiché chaque seconde.",
        [exStart(exB('reset_chrono')), exLoop(exAff(exB('valeur_chrono', { UNITE: 's' })), exWait(1))]);
    exemple(['chrono_pause'], 'Chronomètre avec pause',
        "Le temps écoulé s'affiche chaque seconde ; le bouton A met le chronomètre en pause, le bouton B le relance.",
        [exStart(exB('reset_chrono')), exLoop(exAff(exB('valeur_chrono', { UNITE: 's' })), exWait(1)),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('chrono_pause', { ACTION: 'PAUSE' })),
         exWhen('lorsque_bouton', { BOUTON: 'b' }, exB('chrono_pause', { ACTION: 'RELANCER' }))]);
    exemple(['attendre_jusqua'], 'Attendre le bouton A pour démarrer',
        "Un visage triste reste affiché tant qu'on n'appuie pas sur A ; ensuite un cœur apparaît.",
        [exStart(exIcone('SAD'), exB('attendre_jusqua', null, { CONDITION: exV(exB('bouton_est_appuye', { BOUTON: 'a' })) }),
                 exIcone('HEART'))]);
    exemple(['nombre_clics_bouton'], 'Au 10e clic sur B',
        "Un cœur s'affiche quand le bouton B a été pressé 10 fois en tout.",
        [exLoop(exSi(exComp('EQ', exB('nombre_clics_bouton', { BOUTON: 'b' }), exB('math_number', { NUM: 10 })),
                     exIcone('HEART')))]);

    // ---- Audio, radio ----
    exemple(['audio_jouer', 'audio_arreter'], 'Son avec les boutons',
        "A joue un rire ; B arrête le son.",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('audio_jouer', { SON: 'GIGGLE' })),
         exWhen('lorsque_bouton', { BOUTON: 'b' }, exB('audio_arreter'))]);
    exemple(['music_jouer_melodie'], 'Mélodie sur le bouton A', "Le bouton A joue une mélodie.",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('music_jouer_melodie', { MELODY: 'ENTERTAINER' }))]);
    exemple(['speech_dire'], 'La carte parle', "La carte dit « Hello » au démarrage (en anglais).",
        [exStart(exB('speech_dire', { SPEED: 100, PITCH: 100 }, { TEXT: exT('Hello') }))]);
    exemple(['radio_activer', 'radio_envoyer_texte'], 'Envoyer un message radio',
        "La radio est allumée au démarrage ; le bouton A envoie « Salut » aux autres cartes du même groupe.",
        [exStart(exB('radio_activer')),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('radio_envoyer_texte', null, { MESSAGE: exT('Salut') }))]);
    exemple(['radio_envoyer_nombre'], 'Envoyer un nombre par radio',
        "Le bouton A envoie le nombre 5 aux autres cartes du même groupe.",
        [exStart(exB('radio_activer')),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('radio_envoyer_nombre', null, { NOMBRE: exN(5) }))]);

    // ---- Maths ----
    const exCalcul = (id, bloc, titre) => exemple([id], titre, "Affiche le résultat du calcul au démarrage.", [exStart(exAff(bloc))]);
    exCalcul('math_min_max', exB('math_min_max', { OP: 'max' }, { A: exN(3), B: exN(7) }), 'Le plus grand de 3 et 7');
    exCalcul('math_absolue', exB('math_absolue', null, { NUM: exN(-5) }), 'Valeur absolue de −5');
    exCalcul('math_racine', exB('math_racine', { OP: 'sqrt' }, { NUM: exN(16) }), 'Racine carrée de 16');
    exCalcul('math_arrondi_custom', exB('math_arrondi_custom', { OP: 'round' }, { NUM: exN(3.7) }), 'Arrondir 3,7');
    exCalcul('math_convert', exB('math_convert', { OP: 'radians' }, { NUM: exN(180) }), '180 degrés en radians');
    exCalcul('text_isEmpty', exB('text_isEmpty', null, { VALUE: exT('') }), 'Un texte vide est-il vide ?');
    exCalcul('texte_nb_caracteres', exB('texte_nb_caracteres', null, { TEXTE: exT('Bonjour !') }), 'Nombre de caractères de « Bonjour ! »');
    exCalcul('texte_en_nombre', exB('math_arithmetic', { OP: 'ADD' }, { A: { block: exB('texte_en_nombre', null, { TEXTE: exT('3.14') }) }, B: exN(1) }), 'Le texte « 3.14 » plus 1');
    exCalcul('conversion_base', exB('conversion_base', { DE: '10', VERS: '2' }, { VALEUR: exN(10) }), '10 écrit en binaire');
    exemple(['math_map'], 'Lumière de 0-255 vers 0-4',
        "Convertit le niveau de lumière (0 à 255) en une valeur de 0 à 4.",
        [exLoop(exAff(exB('math_map', null, { VAL: exV(exB('capteur_luminosite')), FROMLOW: exN(0),
            FROMHIGH: exN(255), TOLOW: exN(0), TOHIGH: exN(4) })), exWait(1))]);

    // ---- Grove ----
    exemple(['grove_ruban_couleur', 'grove_ruban_effacer'], 'Ruban rouge puis éteint',
        "Tout le ruban s'allume en rouge deux secondes, puis s'éteint.",
        [exStart(exB('grove_ruban_couleur', { COULEUR: '0xFF0000' }), exWait(2), exB('grove_ruban_effacer'))]);
    exemple(['grove_ruban_couleur_index'], 'Deux LED de couleurs différentes',
        "La LED n° 0 s'allume en vert et la LED n° 1 en bleu.",
        [exStart(exB('grove_ruban_couleur_index', { COULEUR: '0x00FF00' }, { INDEX: exN(0) }),
                 exB('grove_ruban_couleur_index', { COULEUR: '0x0000FF' }, { INDEX: exN(1) }))]);
    exemple(['grove_ruban_effacer_index'], 'Éteindre une seule LED',
        "Tout le ruban s'allume en rouge, puis la LED n° 0 s'éteint deux secondes plus tard.",
        [exStart(exB('grove_ruban_couleur', { COULEUR: '0xFF0000' }), exWait(2),
                 exB('grove_ruban_effacer_index', null, { INDEX: exN(0) }))]);
    exemple(['grove_ruban_perso'], 'Une couleur orange', "Rouge 255, vert 128, bleu 0 : un orange.",
        [exStart(exB('grove_ruban_perso', null, { R: exN(255), V: exN(128), B: exN(0) }))]);
    exemple(['grove_ruban_perso_index'], 'Une LED en violet', "La LED n° 0 prend une couleur violette.",
        [exStart(exB('grove_ruban_perso_index', null, { INDEX: exN(0), R: exN(255), V: exN(0), B: exN(128) }))]);
    exemple(['grove_4d_nombre'], 'Afficher 1234', "Le nombre 1234 s'affiche sur l'afficheur à 4 chiffres.",
        [exStart(exB('grove_4d_nombre', null, { VALEUR: exN(1234) }))]);
    exemple(['grove_4d_chiffre'], 'Un chiffre à une position',
        "Le chiffre 7 s'affiche à la position 2 (les positions vont de 0 à 3).",
        [exStart(exB('grove_4d_chiffre', null, { VALEUR: exN(7), POSITION: exN(2) }))]);
    exemple(['grove_4d_points'], 'Heure avec deux points', "Affiche 1234 avec les deux points allumés (12:34).",
        [exStart(exB('grove_4d_nombre', null, { VALEUR: exN(1234) }), exB('grove_4d_points', { ETAT: 'True' }))]);
    exemple(['grove_4d_effacer'], 'Afficher puis effacer', "Le nombre reste affiché deux secondes, puis disparaît.",
        [exStart(exB('grove_4d_nombre', null, { VALEUR: exN(1234) }), exWait(2), exB('grove_4d_effacer'))]);
    exemple(['grove_ultrason_cm'], 'Distance en centimètres',
        "Affiche chaque seconde la distance mesurée par le capteur branché sur P0.",
        exMesure(exB('grove_ultrason_cm', { BROCHE: 'pin0' })));
    exemple(['grove_ultrason_pouces'], 'Distance en pouces',
        "Affiche chaque seconde la distance mesurée par le capteur branché sur P0.",
        exMesure(exB('grove_ultrason_pouces', { BROCHE: 'pin0' })));
    exemple(['grove_joystick_direction'], 'Joystick vers le haut',
        "Un visage heureux s'affiche quand le joystick (axes sur P0 et P1) est poussé vers le haut.",
        [exLoop(exSi(exB('grove_joystick_direction', { X: 'pin0', Y: 'pin1', DIRECTION: 'haut' }), exIcone('HAPPY')))]);
    exemple(['grove_gestes_est'], 'Geste vers le haut',
        "Un visage heureux s'affiche quand le capteur détecte un geste vers le haut.",
        [exLoop(exSi(exB('grove_gestes_est', { GESTE: 'haut' }), exIcone('HAPPY')))]);
    exemple(['grove_th_mesure'], 'Température du capteur', exTexteMesure,
        exMesure(exB('grove_th_mesure', { GRANDEUR: 'c' })));
    exemple(['grove_scd30_lire'], 'CO₂ du SCD30', exTexteMesure, exMesure(exB('grove_scd30_lire', { GRANDEUR: 'co2' })));
    exemple(['grove_scd41_lire'], 'CO₂ du SCD41', exTexteMesure, exMesure(exB('grove_scd41_lire', { GRANDEUR: 'co2' })));
    exemple(['grove_lcd_init', 'grove_lcd_texte', 'grove_lcd_effacer', 'grove_lcd_alimenter'], 'Bonjour sur l\'écran LCD',
        "Affiche « Bonjour » en haut à gauche pendant deux secondes, puis efface l'écran.",
        [exStart(exB('grove_lcd_texte', null, { TEXTE: exT('Bonjour'), X: exN(0), Y: exN(0) }), exWait(2),
                 exB('grove_lcd_effacer'))]);
    exemple(['grove_lcdrgb_init', 'grove_lcdrgb_texte', 'grove_lcdrgb_effacer', 'grove_lcdrgb_alimenter',
             'grove_lcdrgb_fond_couleur', 'grove_lcdrgb_fond_rvb', 'grove_lcdrgb_retro'], 'Fond bleu puis éteint',
        "Le fond passe au bleu, « Bonjour » s'affiche, puis le rétroéclairage s'éteint deux secondes plus tard.",
        [exStart(exB('grove_lcdrgb_fond_couleur', { COULEUR: '0x0000FF' }),
                 exB('grove_lcdrgb_texte', null, { TEXTE: exT('Bonjour'), X: exN(0), Y: exN(0) }), exWait(2),
                 exB('grove_lcdrgb_retro', { ETAT: 'False' }))]);
    exemple(['grove_moteur_vitesse', 'grove_moteur_action'], 'Moteur 2 secondes',
        "Le moteur du canal 1 tourne à la vitesse 50 pendant deux secondes, puis s'arrête.",
        [exStart(exB('grove_moteur_vitesse', { CANAL: '1' }, { VITESSE: exN(50) }), exWait(2),
                 exB('grove_moteur_action', { ACTION: 'arret', CANAL: '1' }))]);

    // ---- Maqueen Plus, Maqueen Lite ----
    exemple(['maqueen_moteur', 'maqueen_arreter'], 'Avancer 2 secondes',
        "Les deux moteurs tournent à la vitesse 50 pendant deux secondes, puis s'arrêtent.",
        [exStart(exB('maqueen_moteur', { COTE: 'les_deux' }, { VITESSE: exN(50) }), exWait(2),
                 exB('maqueen_arreter', { COTE: 'les_deux' }))]);
    exemple(['maqueen_phare'], 'Phares clignotants', "Les deux phares s'allument une seconde, puis s'éteignent une seconde.",
        [exLoop(exB('maqueen_phare', { COTE: 'les_deux', ETAT: '1' }), exWait(1),
                exB('maqueen_phare', { COTE: 'les_deux', ETAT: '0' }), exWait(1))]);
    exemple(['maqueen_rgb_couleur', 'maqueen_rgb_eteindre'], 'LED RGB rouges',
        "Toutes les LED RGB s'allument en rouge deux secondes, puis s'éteignent.",
        [exStart(exB('maqueen_rgb_couleur', { INDEX: '4', COULEUR: '0xFF0000' }), exWait(2),
                 exB('maqueen_rgb_eteindre'))]);
    exemple(['maqueen_distance'], 'Distance devant le robot', exTexteMesure, exMesure(exB('maqueen_distance')));
    exemple(['maqueen_ligne_valeur'], 'Valeur du capteur central', exTexteMesure,
        exMesure(exB('maqueen_ligne_valeur', { CAPTEUR: 'M' })));
    exemple(['maqueen_v3_vitesse_suivi', 'maqueen_v3_mode_carrefour', 'maqueen_v3_mode_T', 'maqueen_v3_mode_gauche',
             'maqueen_v3_mode_droite'], 'Suivi de ligne (v3)',
        "Règle la vitesse du suiveur de ligne, choisit « tout droit » aux carrefours, puis active le suivi.",
        [exStart(exB('maqueen_v3_vitesse_suivi', { VITESSE: '3' }), exB('maqueen_v3_mode_carrefour', { MODE: '3' }),
                 exB('maqueen_v3_suiveur', { ACTIF: '1' }))]);
    exemple(['maqueen_v3_intersection_detectee'], 'Code de l\'intersection', exTexteMesure,
        exMesure(exB('maqueen_v3_intersection_detectee')));
    exemple(['maqueen_v3_intersection_est'], 'Intersection à gauche',
        "Un visage heureux s'affiche quand l'intersection détectée est « à gauche ».",
        [exLoop(exSi(exB('maqueen_v3_intersection_est', { TYPE: '1' }), exIcone('HAPPY')))]);
    exemple(['maqueen_v3_luminosite'], 'Lumière à gauche', exTexteMesure,
        exMesure(exB('maqueen_v3_luminosite', { COTE: 'gauche' })));
    exemple(['lorsque_ir_noire'], 'Touche Power de la télécommande noire',
        "Un cœur s'affiche quand la touche Power est pressée.",
        [exWhen('lorsque_ir_noire', { TOUCHE: 'power' }, exIcone('HEART'))]);
    exemple(['lorsque_ir_grise'], 'Touche CH de la télécommande grise',
        "Un cœur s'affiche quand la touche CH est pressée.",
        [exWhen('lorsque_ir_grise', { TOUCHE: 'ch' }, exIcone('HEART'))]);
    exemple(['maqueenlite_moteur', 'maqueenlite_arreter'], 'Avancer 2 secondes (Lite)',
        "Les deux moteurs tournent à la vitesse 50 pendant deux secondes, puis s'arrêtent.",
        [exStart(exB('maqueenlite_moteur', { COTE: 'les_deux' }, { VITESSE: exN(50) }), exWait(2),
                 exB('maqueenlite_arreter', { COTE: 'les_deux' }))]);
    exemple(['maqueenlite_del'], 'LED clignotantes (Lite)', "Les deux LED s'allument une seconde, puis s'éteignent une seconde.",
        [exLoop(exB('maqueenlite_del', { COTE: 'les_deux', ETAT: 'TRUE' }), exWait(1),
                exB('maqueenlite_del', { COTE: 'les_deux', ETAT: 'FALSE' }), exWait(1))]);
    exemple(['maqueenlite_servo'], 'Servo de 90° à 0°', "Le servo S1 se place à 90°, puis à 0° une seconde plus tard.",
        [exStart(exB('maqueenlite_servo', { CANAL: 'S1' }, { ANGLE: exN(90) }), exWait(1),
                 exB('maqueenlite_servo', { CANAL: 'S1' }, { ANGLE: exN(0) }))]);
    exemple(['lorsque_maqueenlite_ligne'], 'Réagir au capteur de ligne gauche',
        "Un cœur s'affiche quand le capteur de ligne gauche passe à l'état haut (1).",
        [exWhen('lorsque_maqueenlite_ligne', { COTE: 'gauche', ETAT: 'haut' }, exIcone('HEART'))]);

    // ---- Kitrobot v2 ----
    exemple(['kitrobot_avancer', 'kitrobot_arreter'], 'Avancer 2 secondes',
        "Le robot avance à 50 % pendant deux secondes, puis s'arrête.",
        [exStart(exB('kitrobot_avancer', { SENS: 'avant' }, { VITESSE: exN(50) }), exWait(2), exB('kitrobot_arreter'))]);
    exemple(['kitrobot_pivoter'], 'Pivoter 1 seconde', "Le robot pivote sur place à 50 % pendant une seconde, puis s'arrête.",
        [exStart(exB('kitrobot_pivoter', { SENS: 'horaire' }, { VITESSE: exN(50) }), exWait(1), exB('kitrobot_arreter'))]);
    exemple(['kitrobot_moteur', 'kitrobot_arreter_moteur'], 'Un seul moteur',
        "Le moteur gauche tourne à 50 % pendant deux secondes, puis s'arrête.",
        [exStart(exB('kitrobot_moteur', { COTE: 'gauche', SENS: 'horaire' }, { VITESSE: exN(50) }), exWait(2),
                 exB('kitrobot_arreter_moteur', { COTE: 'gauche' }))]);
    exemple(['kitrobot_buzzer'], 'Un bip', "Le buzzer sonne à 440 Hz pendant 500 ms au démarrage.",
        [exStart(exB('kitrobot_buzzer', null, { FREQUENCE: exN(440), DUREE: exN(500) }))]);
    exemple(['kitrobot_clignoter'], 'Clignotement du robot', "Fait clignoter le robot au démarrage.",
        [exStart(exB('kitrobot_clignoter'))]);
    exemple(['kitrobot_del_couleur'], 'LED en rouge', "La LED RGB n° 0 s'allume en rouge.",
        [exStart(exB('kitrobot_del_couleur', { COULEUR: '0xFF0000' }, { INDEX: exN(0) }))]);
    exemple(['kitrobot_del_rgb'], 'LED en vert', "La LED RGB n° 0 s'allume en vert (rouge 0, vert 255, bleu 0).",
        [exStart(exB('kitrobot_del_rgb', null, { INDEX: exN(0), R: exN(0), V: exN(255), B: exN(0) }))]);
    exemple(['kitrobot_arcenciel'], 'Arc-en-ciel', "Lance l'animation arc-en-ciel au démarrage.",
        [exStart(exB('kitrobot_arcenciel'))]);
    exemple(['kitrobot_distance'], 'Distance devant le robot', exTexteMesure, exMesure(exB('kitrobot_distance')));

    // ---- LiDAR ----
    // Les lectures (distance, direction, urgence) relisent la DERNIERE acquisition,
    // pas le capteur en direct : « acquérir » doit donc les preceder dans la boucle.
    exemple(['lidar_point'], 'Distance au centre de la grille',
        "Acquiert les données, puis affiche la distance (mm) mesurée au point (3, 3).",
        [exLoop(exB('lidar_acquerir'), exAff(exB('lidar_point', { ADRESSE: '48', X: 3, Y: 3 })), exWait(1))]);
    exemple(['lidar_direction_est'], 'Direction « à gauche »',
        "Après chaque acquisition, un visage heureux s'affiche si la direction à suivre est « à gauche ».",
        [exLoop(exB('lidar_acquerir'), exSi(exB('lidar_direction_est', { SENS: '1' }), exIcone('HAPPY')))]);
    exemple(['lidar_distance_cote'], 'Distance devant',
        "Acquiert les données, puis affiche la distance devant le LiDAR, en centimètres.",
        [exLoop(exB('lidar_acquerir'), exAff(exB('lidar_distance_cote', { COTE: 'avant' })), exWait(1))]);
    exemple(['lidar_distance_evitement', 'lidar_acquerir', 'lidar_direction'], 'Éviter un obstacle',
        "Règle la distance d'évitement à 200 mm, puis acquiert les données à chaque tour et affiche la " +
        "direction conseillée (1 gauche, 2 droite, 3 tout droit).",
        [exStart(exB('lidar_distance_evitement', null, { DISTANCE: exN(200) })),
         exLoop(exB('lidar_acquerir'), exAff(exB('lidar_direction')), exWait(1))]);
    exemple(['lidar_urgence'], 'Signal d\'urgence',
        "Après chaque acquisition, un visage triste s'affiche si un obstacle est à moins de 100 mm.",
        [exLoop(exB('lidar_acquerir'), exSi(exB('lidar_urgence'), exIcone('SAD')))]);

    // ---- Complements : blocs deja decrits par une infobulle (servos, radio avancee,
    // modules Grove secondaires, Maqueen, Kitrobot) ----
    exemple(['au_demarrage'], 'Une fois au démarrage, puis en boucle',
        "« au démarrage » s'exécute une seule fois ; ensuite la boucle tourne sans fin.",
        [exStart(exB('faire_defiler', null, { VALEUR: exT('Prêt') })), exLoop(exIcone('HAPPY'))]);

    exemple(['radio_groupe'], 'Choisir un groupe radio',
        "La carte rejoint le groupe 5 : seules les cartes du même groupe reçoivent ses messages.",
        [exStart(exB('radio_activer'), exB('radio_groupe', null, { GROUPE: exN(5) })),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('radio_envoyer_texte', null, { MESSAGE: exT('Salut') }))]);
    exemple(['radio_envoyer_valeur'], 'Envoyer une mesure nommée',
        "Le bouton A envoie la température sous le nom « temp ».",
        [exStart(exB('radio_activer')),
         exWhen('lorsque_bouton', { BOUTON: 'a' },
                exB('radio_envoyer_valeur', null, { NOM: exT('temp'), VALEUR: exV(exB('capteur_temperature')) }))]);
    exemple(['radio_quand_recu', 'radio_lecture'], 'Afficher le nombre reçu',
        "Quand un nombre arrive par radio, il s'affiche sur la matrice de LED.",
        [exStart(exB('radio_activer')),
         exWhen('radio_quand_recu', { TYPE: 'nombre' }, exAff(exB('radio_lecture', { QUOI: 'nombre' })))]);
    exemple(['radio_puissance'], 'Régler la puissance', "Puissance maximale (7) : la portée est la plus grande.",
        [exStart(exB('radio_activer'), exB('radio_puissance', null, { NIVEAU: exN(7) }))]);
    exemple(['radio_canal'], 'Choisir la bande de fréquence',
        "Bande 7 : deux cartes doivent utiliser la même bande pour s'entendre.",
        [exStart(exB('radio_activer'), exB('radio_canal', null, { CANAL: exN(7) }))]);

    exemple(['servo_angle'], 'Servo de 90° à 0°', "Le servo sur P0 se place à 90°, puis à 0° une seconde plus tard.",
        [exStart(exB('servo_angle', { BROCHE: 'pin0' }, { ANGLE: exN(90) }), exWait(1),
                 exB('servo_angle', { BROCHE: 'pin0' }, { ANGLE: exN(0) }))]);
    exemple(['servo_continu', 'servo_arreter'], 'Servo à rotation continue',
        "Le servo tourne à 50 % pendant deux secondes, puis s'arrête.",
        [exStart(exB('servo_continu', { BROCHE: 'pin0' }, { VITESSE: exN(50) }), exWait(2),
                 exB('servo_arreter', { BROCHE: 'pin0' }))]);
    exemple(['servo_arret_neutre'], 'Arrêt au neutre',
        "Avec l'arrêt au neutre actif, une vitesse nulle arrête le servo au lieu de le maintenir.",
        [exStart(exB('servo_arret_neutre', { BROCHE: 'pin0', ETAT: 'True' }),
                 exB('servo_continu', { BROCHE: 'pin0' }, { VITESSE: exN(0) }))]);
    exemple(['servo_intervalle'], 'Limiter la course du servo',
        "Limite le servo à l'intervalle 30° à 150°, puis le place à 90°.",
        [exStart(exB('servo_intervalle', { BROCHE: 'pin0' }, { MINI: exN(30), MAXI: exN(150) }),
                 exB('servo_angle', { BROCHE: 'pin0' }, { ANGLE: exN(90) }))]);
    exemple(['servo_impulsion'], 'Position centrale',
        "Une impulsion de 1500 µs place le servo en position centrale.",
        [exStart(exB('servo_impulsion', { BROCHE: 'pin0' }, { MICROS: exN(1500) }))]);

    exemple(['grove_led_etat'], 'LED clignotante', "La LED branchée sur P0 s'allume une seconde, puis s'éteint une seconde.",
        [exLoop(exB('grove_led_etat', { ETAT: '1', BROCHE: 'pin0' }), exWait(1),
                exB('grove_led_etat', { ETAT: '0', BROCHE: 'pin0' }), exWait(1))]);
    exemple(['grove_led_luminosite'], 'LED à mi-luminosité', "La LED sur P0 est réglée à la moitié de sa luminosité (512 sur 1023).",
        [exStart(exB('grove_led_luminosite', { BROCHE: 'pin0' }, { NIVEAU: exN(512) }))]);
    exemple(['grove_ruban_definir', 'grove_ruban_luminosite'], 'Ruban à demi-luminosité',
        "Définit un ruban de 16 LED sur P0, règle sa luminosité à 50 %, puis l'allume en rouge.",
        [exStart(exB('grove_ruban_definir', { BROCHE: 'pin0', NB: 16 }),
                 exB('grove_ruban_luminosite', null, { NIVEAU: exN(50) }),
                 exB('grove_ruban_couleur', { COULEUR: '0xFF0000' }))]);
    exemple(['grove_4d_definir', 'grove_4d_luminosite'], 'Afficheur 4 chiffres tamisé',
        "Branche l'afficheur (CLK sur P0, DIO sur P1), règle sa luminosité à 3, puis affiche 1234.",
        [exStart(exB('grove_4d_definir', { CLK: 'pin0', DIO: 'pin1' }),
                 exB('grove_4d_luminosite', null, { NIVEAU: exN(3) }),
                 exB('grove_4d_nombre', null, { VALEUR: exN(1234) }))]);
    exemple(['grove_joystick_valeur'], 'Valeur de l\'axe X', exTexteMesure,
        exMesure(exB('grove_joystick_valeur', { BROCHE: 'pin0' })));
    exemple(['grove_barre_niveau'], 'Barre de lumière', "La barre de LED (port P0 / P14) montre la lumière mesurée sur P1 : " +
        "plus il y a de lumière, plus il y a de LED allumées.",
        [exLoop(exB('grove_barre_niveau', { PORT: 'pin0, pin14' }, { NIVEAU: exV(exB('math_arithmetic', { OP: 'DIVIDE' },
            { A: exV(exB('grove_lumiere', { BROCHE: 'pin1', UNITE: 'brut' })), B: exN(100) })) }), exWait(0.2))]);
    exemple(['grove_barre_led'], 'Chenillard', "Les LED de la barre s'allument l'une après l'autre.",
        [exLoop(exB('controls_for', { VAR: { name: 'i' } }, { FROM: exN(1), TO: exN(10), BY: exN(1),
            DO: exDans(exB('grove_barre_led', { PORT: 'pin0, pin14', ETAT: '1' }, { LED: exV(exB('variables_get', { VAR: { name: 'i' } })) }),
                       exB('attendre_temps', { UNITE: 'ms' }, { TEMPS: exN(100) }),
                       exB('grove_barre_led', { PORT: 'pin0, pin14', ETAT: '0' }, { LED: exV(exB('variables_get', { VAR: { name: 'i' } })) })) }))]);
    exemple(['grove_bmp280'], 'Pression atmosphérique', exTexteMesure,
        exMesure(exB('grove_bmp280', { GRANDEUR: 'pression' })));
    exemple(['grove_sgp30'], 'Qualité de l\'air', "Un visage triste s'affiche quand les COV dépassent 500 ppb, un visage content sinon.",
        [exLoop(exB('controls_if', { }, { IF0: exV(exComp('GT', exB('grove_sgp30', { GRANDEUR: 'cov' }), exB('math_number', { NUM: 500 }))),
            DO0: exDans(exIcone('SAD')) }), exB('controls_if', null, { IF0: exV(exComp('LTE', exB('grove_sgp30', { GRANDEUR: 'cov' }),
            exB('math_number', { NUM: 500 }))), DO0: exDans(exIcone('HAPPY')) }), exWait(1))]);
    exemple(['grove_rtc_regler', 'grove_rtc_texte'], 'Afficher l\'heure', "Règle l'horloge une fois, puis fait défiler l'heure " +
        "toutes les 5 secondes.",
        [exStart(exB('grove_rtc_regler', null, { JOUR: exN(1), MOIS: exN(9), ANNEE: exN(2026), HEURE: exN(8), MINUTE: exN(0), SECONDE: exN(0) })),
         exLoop(exB('faire_defiler', null, { VALEUR: exV(exB('grove_rtc_texte')) }), exWait(5))]);
    exemple(['grove_mux_canal'], 'Deux écrans LCD identiques', "Deux écrans LCD 16x2 branchés sur les canaux 0 et 1 du " +
        "multiplexeur affichent chacun leur texte.",
        [exStart(exB('grove_mux_canal', { CANAL: '0' }, { DO: exDans(exB('grove_lcd_texte', null, { TEXTE: exT('Écran 1'), X: exN(0), Y: exN(0) })) }),
                 exB('grove_mux_canal', { CANAL: '1' }, { DO: exDans(exB('grove_lcd_texte', null, { TEXTE: exT('Écran 2'), X: exN(0), Y: exN(0) })) }))]);
    exemple(['grove_rtc_lire'], 'Réveil', "Le buzzer (P0) sonne à 7 h 30.",
        [exLoop(exSi(exB('logic_operation', { OP: 'AND' }, {
            A: exV(exComp('EQ', exB('grove_rtc_lire', { CHAMP: 'heure' }), exB('math_number', { NUM: 7 }))),
            B: exV(exComp('EQ', exB('grove_rtc_lire', { CHAMP: 'minute' }), exB('math_number', { NUM: 30 }))) }),
            exB('grove_buzzer_bip', { BROCHE: 'pin0' }, { DUREE: exN(500) })), exWait(1))]);
    exemple(['grove_pca_init', 'grove_pca_angle'], 'Balayage d\'un servo', "Le servo branché sur la voie 0 du pilote 16 servos " +
        "va de 0 à 180° puis revient.",
        [exStart(exB('grove_pca_init', { ADRESSE: '0x7F' })),
         exLoop(exB('grove_pca_angle', null, { VOIE: exN(0), ANGLE: exN(0) }), exWait(1),
                exB('grove_pca_angle', null, { VOIE: exN(0), ANGLE: exN(180) }), exWait(1))]);
    exemple(['grove_pca_continu'], 'Servo continu', "Le servo continu de la voie 1 tourne 2 secondes dans un sens, puis dans l'autre.",
        [exLoop(exB('grove_pca_continu', null, { VOIE: exN(1), VITESSE: exN(60) }), exWait(2),
                exB('grove_pca_continu', null, { VOIE: exN(1), VITESSE: exN(-60) }), exWait(2))]);
    exemple(['dfr_servo'], 'Balayage d\'un servo (DFR0548)', "Le servo branché sur S1 de la carte DFR0548 passe de 0° à 180° " +
        "chaque seconde.",
        [exLoop(exB('dfr_servo', { SERVO: '1' }, { ANGLE: exN(0) }), exWait(1),
                exB('dfr_servo', { SERVO: '1' }, { ANGLE: exN(180) }), exWait(1))]);
    exemple(['dfr_moteur', 'dfr_moteur_arreter'], 'Moteur 2 secondes (DFR0548)', "Le moteur M1 tourne deux secondes dans le " +
        "sens horaire à la vitesse 150, puis s'arrête.",
        [exStart(exB('dfr_moteur', { MOTEUR: '1', SENS: '1' }, { VITESSE: exN(150) }), exWait(2),
                 exB('dfr_moteur_arreter', { MOTEUR: '1' }))]);
    exemple(['motorbit_moteur', 'motorbit_moteur_arreter'], 'Deux moteurs à tour de rôle (Motor:bit)', "Les moteurs M1 et M2 " +
        "de la carte Motor:bit tournent chacun deux secondes à la vitesse 150, l'un après l'autre.",
        [exLoop(exB('motorbit_moteur', { MOTEUR: '1', SENS: '1' }, { VITESSE: exN(150) }), exWait(2),
                exB('motorbit_moteur_arreter', { MOTEUR: '1' }),
                exB('motorbit_moteur', { MOTEUR: '2', SENS: '1' }, { VITESSE: exN(150) }), exWait(2),
                exB('motorbit_moteur_arreter', { MOTEUR: '2' }))]);
    exemple(['dfr_pas_a_pas'], 'Un tour de pas à pas (DFR0548)', "Le moteur pas à pas 28BYJ-48 branché sur M1-M2 fait un " +
        "tour dans le sens horaire, puis un demi-tour dans l'autre sens.",
        [exStart(exB('dfr_pas_a_pas', { MODELE: '28', PAIRE: '1', SENS: '1', UNITE: 'tours' }, { QUANTITE: exN(1) }),
                 exB('dfr_pas_a_pas', { MODELE: '28', PAIRE: '1', SENS: '-1', UNITE: 'degres' }, { QUANTITE: exN(180) }))]);
    exemple(['grove_bouton_lorsque'], 'Compter les appuis', "Chaque appui sur le bouton poussoir (P0) ajoute 1 au compteur affiché.",
        [exStart(exB('variables_set', { VAR: { name: 'compteur' } }, { VALUE: exN(0) })),
         exWhen('grove_bouton_lorsque', { BROCHE: 'pin0' },
             exB('math_change', { VAR: { name: 'compteur' } }, { DELTA: exN(1) }),
             exB('afficher_valeur', null, { VALEUR: { block: exB('variables_get', { VAR: { name: 'compteur' } }) } }))]);
    exemple(['grove_bouton_appuye'], 'Bouton appuyé', "Un cœur s'affiche tant que le bouton poussoir (P0) est enfoncé.",
        [exLoop(exSi(exB('grove_bouton_appuye', { BROCHE: 'pin0' }), exIcone('HEART')))]);
    exemple(['grove_lumiere'], 'Mesurer la lumière', exTexteMesure,
        exMesure(exB('grove_lumiere', { BROCHE: 'pin1', UNITE: 'pourcent' })));
    exemple(['grove_pir', 'grove_buzzer_bip'], 'Alarme', "Le buzzer (P1) bipe quand le détecteur de mouvement (P0) voit bouger.",
        [exLoop(exSi(exB('grove_pir', { BROCHE: 'pin0' }), exB('grove_buzzer_bip', { BROCHE: 'pin1' }, { DUREE: exN(300) })))]);
    exemple(['grove_buzzer_etat'], 'Bip toutes les secondes', "Le buzzer (P0) sonne une seconde, se tait une seconde, et ainsi de suite.",
        [exLoop(exB('grove_buzzer_etat', { BROCHE: 'pin0', ETAT: '1' }), exWait(1),
                exB('grove_buzzer_etat', { BROCHE: 'pin0', ETAT: '0' }), exWait(1))]);
    exemple(['stopbit_etat', 'stopbit_eteindre'], 'Feu de circulation',
        "Le feu passe au rouge 3 secondes, rouge et orange 1 seconde, vert 3 secondes, puis orange 1 seconde, et recommence.",
        [exLoop(exB('stopbit_etat', { ETAT: '1, 0, 0' }), exWait(3), exB('stopbit_etat', { ETAT: '1, 1, 0' }), exWait(1),
                exB('stopbit_etat', { ETAT: '0, 0, 1' }), exWait(3), exB('stopbit_etat', { ETAT: '0, 1, 0' }), exWait(1))]);
    exemple(['lampbit_lampe', 'lampbit_sombre', 'lampbit_lumiere'], 'Lampadaire automatique',
        "La lampe s'allume quand il fait sombre (lumière sous 350) et s'éteint quand il fait jour.",
        [exLoop(Object.assign(exB('controls_if', null, { IF0: exV(exB('lampbit_sombre', null, { SEUIL: exN(350) })),
                DO0: exDans(exB('lampbit_lampe', { ETAT: '1' })), ELSE: exDans(exB('lampbit_lampe', { ETAT: '0' })) }),
                { extraState: { hasElse: true } }))]);
    exemple(['accessbit_barriere', 'accessbit_bip'], 'Barrière de parking',
        "Appuyer sur A : deux bips courts, la barrière se lève, reste levée 3 secondes, puis un bip long et elle se baisse.",
        [exStart(exB('accessbit_barriere', { POSITION: '90' })),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('accessbit_bip', { DUREE: '200' }, { NOMBRE: exN(2) }), exB('accessbit_barriere', { POSITION: '0' }), exWait(3),
                   exB('accessbit_bip', { DUREE: '800' }, { NOMBRE: exN(1) }), exB('accessbit_barriere', { POSITION: '90' }))]);
    exemple(['pergola_lames', 'pergola_eclairage'], 'Le programme du kit pergola',
        "Bouton A : les lames s'ouvrent et l'éclairage passe au rouge. Bouton B : les lames se ferment et l'éclairage passe au vert.",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('pergola_lames', { POSITION: '85' }), exB('pergola_eclairage', { COULEUR: '0xFF0000' })),
         exWhen('lorsque_bouton', { BOUTON: 'b' }, exB('pergola_lames', { POSITION: '0' }), exB('pergola_eclairage', { COULEUR: '0x00FF00' }))]);
    exemple(['pergola_pluie', 'pergola_eau', 'pergola_angle'], 'Pergola automatique',
        "Les lames se ferment quand il pleut et s'ouvrent quand il fait sec.",
        [exLoop(Object.assign(exB('controls_if', null, { IF0: exV(exB('pergola_pluie')),
                DO0: exDans(exB('pergola_lames', { POSITION: '0' })), ELSE: exDans(exB('pergola_lames', { POSITION: '85' })) }),
                { extraState: { hasElse: true } }))]);
    exemple(['portail_mouvement', 'portail_cablage'], 'Le programme du kit portail',
        "Bouton A : le portail s'ouvre (servomoteur à 175°). Bouton B : il se ferme (0°).",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('portail_mouvement', { POSITION: '175' })),
         exWhen('lorsque_bouton', { BOUTON: 'b' }, exB('portail_mouvement', { POSITION: '0' }))]);
    exemple(['portail_ouvert', 'portail_angle', 'portail_angle_valeur'], 'Portail à fermeture automatique',
        "Bouton A : le portail s'ouvre, reste ouvert 5 secondes puis se referme. La matrice montre s'il est ouvert.",
        [exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('portail_mouvement', { POSITION: '175' }), exWait(5), exB('portail_mouvement', { POSITION: '0' })),
         exLoop(Object.assign(exB('controls_if', null, { IF0: exV(exB('portail_ouvert')),
                DO0: exDans(exB('afficher_icone', { ICONE: 'HAPPY' })), ELSE: exDans(exB('afficher_icone', { ICONE: 'SAD' })) }),
                { extraState: { hasElse: true } }))]);
    exemple(['porte_fermee', 'porte_mouvement', 'porte_force', 'porte_cablage'], "Le programme du kit porte d'entrée",
        "Sans fin : visage heureux quand la porte est fermée, triste quand elle est ouverte, fantôme quand quelqu'un passe.",
        [exLoop(Object.assign(exB('controls_if', null, { IF0: exV(exB('porte_fermee')),
                DO0: exDans(exB('afficher_icone', { ICONE: 'HAPPY' })), ELSE: exDans(exB('afficher_icone', { ICONE: 'SAD' })) }),
                { extraState: { hasElse: true } }),
                exB('controls_if', null, { IF0: exV(exB('porte_mouvement')), DO0: exDans(exB('afficher_icone', { ICONE: 'GHOST' })) }))]);
    exemple(['stopbit_cablage', 'lampbit_cablage', 'accessbit_cablage'], 'Trois cartes Kitronik sur la Motor:bit',
        "Câblage par fils sur la Motor:bit, moteurs libres : barrière P13, buzzer P14, lampe P15, capteur de lumière P3, " +
        "feu sur P4, P6, P7 (la matrice de LED s'éteint). Bouton A : le feu passe au vert, la barrière se lève 3 secondes, " +
        "puis feu rouge et barrière baissée. La lampe s'allume quand il fait sombre.",
        [exStart(exB('accessbit_cablage', { SERVO: 'pin13', BUZZER: 'pin14' }), exB('lampbit_cablage', { LAMPE: 'pin15', CAPTEUR: 'pin3' }),
                 exB('stopbit_cablage', { ROUGE: 'pin4', ORANGE: 'pin6', VERT: 'pin7' }),
                 exB('stopbit_etat', { ETAT: '1, 0, 0' }), exB('accessbit_barriere', { POSITION: '90' })),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('stopbit_etat', { ETAT: '0, 0, 1' }), exB('accessbit_bip', { DUREE: '200' }, { NOMBRE: exN(2) }),
                exB('accessbit_barriere', { POSITION: '0' }), exWait(3), exB('stopbit_etat', { ETAT: '0, 1, 0' }), exWait(1),
                exB('stopbit_etat', { ETAT: '1, 0, 0' }), exB('accessbit_barriere', { POSITION: '90' })),
         exLoop(Object.assign(exB('controls_if', null, { IF0: exV(exB('lampbit_sombre', null, { SEUIL: exN(350) })),
                DO0: exDans(exB('lampbit_lampe', { ETAT: '1' })), ELSE: exDans(exB('lampbit_lampe', { ETAT: '0' })) }),
                { extraState: { hasElse: true } }))]);
    exemple(['iotbit_wifi', 'iotbit_wifi_ok', 'iotbit_thingspeak'], 'Température sur ThingSpeak',
        "Se connecte au WiFi, puis envoie la température de la carte à ThingSpeak toutes les 20 secondes (visage heureux si la connexion a réussi).",
        [exStart(exB('iotbit_wifi', null, { SSID: exT('maison'), MDP: exT('motdepasse') }),
                 exSi(exB('iotbit_wifi_ok'), exIcone('HAPPY'))),
         exLoop(exB('iotbit_thingspeak', null, { CLE: exT('CLE_ECRITURE'), V1: exV(exB('capteur_temperature')) }), exWait(20))]);
    exemple(['iotbit_mqtt', 'iotbit_publier', 'iotbit_abonner', 'iotbit_message'], 'Messages MQTT',
        "Se connecte au WiFi et au serveur MQTT, s'abonne à classe/message, affiche chaque message reçu et publie « bonjour » quand on appuie sur A.",
        [exStart(exB('iotbit_wifi', null, { SSID: exT('maison'), MDP: exT('motdepasse') }),
                 exB('iotbit_mqtt', null, { HOTE: exT('broker.hivemq.com'), PORT: exN(1883) }),
                 exB('iotbit_abonner', null, { SUJET: exT('classe/message') })),
         exWhen('lorsque_bouton', { BOUTON: 'a' }, exB('iotbit_publier', null, { MSG: exT('bonjour'), SUJET: exT('classe/message') })),
         exLoop(exAff(exB('iotbit_message')), exWait(1))]);
    exemple(['stopbit_led'], 'Orange clignotant', "Le feu orange clignote toutes les demi-secondes, comme un feu en panne.",
        [exLoop(exB('stopbit_led', { COULEUR: 'pin1', ETAT: '1' }), exWait(0.5),
                exB('stopbit_led', { COULEUR: 'pin1', ETAT: '0' }), exWait(0.5))]);
    exemple(['grove_relais'], 'Lampe commandée', "Le relais (P0) allume la lampe 2 secondes, puis l'éteint 2 secondes.",
        [exLoop(exB('grove_relais', { BROCHE: 'pin0', ETAT: '1' }), exWait(2),
                exB('grove_relais', { BROCHE: 'pin0', ETAT: '0' }), exWait(2))]);
    exemple(['grove_oled_init', 'grove_oled_texte', 'grove_oled_effacer'], 'Bonjour sur l\'écran OLED',
        "Écrit deux lignes sur l'écran OLED, attend 2 secondes, puis l'efface.",
        [exStart(exB('grove_oled_init'),
                 exB('grove_oled_texte', null, { TEXTE: exT('Bonjour'), X: exN(0), Y: exN(0) }),
                 exB('grove_oled_texte', null, { TEXTE: exT('micro:bit'), X: exN(0), Y: exN(2) }),
                 exWait(2), exB('grove_oled_effacer'))]);
    exemple(['grove_potentiometre'], 'Angle du potentiomètre', exTexteMesure,
        exMesure(exB('grove_potentiometre', { BROCHE: 'pin0', UNITE: 'angle' })));
    exemple(['grove_joystick_bouton'], 'Appui sur le joystick', "Un cœur s'affiche quand on appuie sur le manche du joystick.",
        [exLoop(exSi(exB('grove_joystick_bouton', { BROCHE: 'pin0' }), exIcone('HEART')))]);
    exemple(['grove_gestes_init', 'grove_gestes_lire'], 'Lire le geste détecté',
        "Initialise le capteur de gestes, puis affiche chaque seconde le dernier geste détecté.",
        [exStart(exB('grove_gestes_init')), exLoop(exAff(exB('grove_gestes_lire')), exWait(1))]);
    exemple(['grove_th_init'], 'Humidité du capteur', "Initialise le capteur, puis affiche l'humidité (en %) chaque seconde.",
        [exStart(exB('grove_th_init')), exLoop(exAff(exB('grove_th_mesure', { GRANDEUR: 'h' })), exWait(1))]);
    exemple(['grove_dht11_definir', 'grove_dht11_mesure'], 'Température du DHT11',
        "Branche le DHT11 sur P1 et affiche la température chaque seconde. Sur micro:bit V2, lecture expérimentale (-1 si la mesure échoue).",
        [exStart(exB('grove_dht11_definir', { BROCHE: 'pin1' })),
         exLoop(exAff(exB('grove_dht11_mesure', { GRANDEUR: 'c' })), exWait(1))]);
    exemple(['grove_dht22_definir', 'grove_dht22_mesure'], 'Température du DHT22',
        "Branche le DHT22 sur P1 et affiche la température chaque seconde. Sur micro:bit V2, lecture expérimentale (-1 si la mesure échoue).",
        [exStart(exB('grove_dht22_definir', { BROCHE: 'pin1' })),
         exLoop(exAff(exB('grove_dht22_mesure', { GRANDEUR: 'c' })), exWait(1))]);
    exemple(['grove_couleur_init', 'grove_couleur_lire'], 'Lire le rouge détecté',
        "Initialise le capteur de couleur, puis affiche chaque seconde l'intensité de rouge mesurée.",
        [exStart(exB('grove_couleur_init')), exLoop(exAff(exB('grove_couleur_lire', { CANAL: 'rouge' })), exWait(1))]);
    exemple(['grove_moteur_defaut'], 'Surveiller le défaut du moteur', exTexteMesure,
        exMesure(exB('grove_moteur_defaut', { CANAL: '1' })));
    exemple(['grove_scd30_init'], 'Mesurer le CO₂ (SCD30)', "Initialise le capteur, puis affiche le CO₂ (ppm) chaque seconde.",
        [exStart(exB('grove_scd30_init')), exLoop(exAff(exB('grove_scd30_lire', { GRANDEUR: 'co2' })), exWait(1))]);
    exemple(['grove_scd41_init'], 'Mesurer le CO₂ (SCD41)', "Initialise le capteur, puis affiche le CO₂ (ppm) chaque seconde.",
        [exStart(exB('grove_scd41_init')), exLoop(exAff(exB('grove_scd41_lire', { GRANDEUR: 'co2' })), exWait(1))]);

    exemple(['maqueen_ligne_etat'], 'Capteur de ligne central', "Un visage heureux s'affiche quand le capteur central voit la ligne.",
        [exLoop(exSi(exB('maqueen_ligne_etat', { CAPTEUR: 'M' }), exIcone('HAPPY')))]);
    exemple(['maqueen_v3_suiveur'], 'Suivre une ligne 10 secondes',
        "Le robot v3 suit la ligne pendant dix secondes, puis arrête le suiveur.",
        [exStart(exB('maqueen_v3_suiveur', { ACTIF: '1' }), exWait(10), exB('maqueen_v3_suiveur', { ACTIF: '0' }))]);
    exemple(['maqueen_v3_vitesse_reelle'], 'Vitesse de la roue gauche', exTexteMesure,
        exMesure(exB('maqueen_v3_vitesse_reelle', { COTE: 'gauche' })));
    exemple(['maqueen_v3_pid_avancer', 'maqueen_v3_pid_stop'], 'Avancer de 50 cm puis arrêter',
        "Le robot v3 avance de 50 cm sans attendre la fin ; une seconde plus tard, le mouvement est interrompu.",
        [exStart(exB('maqueen_v3_pid_avancer', { SENS: 'avant', ATTENDRE: 'FALSE' }, { DISTANCE: exN(50) }), exWait(1),
                 exB('maqueen_v3_pid_stop'))]);
    exemple(['maqueen_v3_pid_tourner'], 'Tourner de 90°', "Le robot v3 tourne de 90° vers la gauche et attend la fin du virage.",
        [exStart(exB('maqueen_v3_pid_tourner', { SENS: 'gauche', ATTENDRE: 'TRUE' }, { ANGLE: exN(90) }))]);
    exemple(['maqueen_v3_del_carrosserie'], 'LED de carrosserie rouges', "Les deux LED de la coque s'allument en rouge.",
        [exStart(exB('maqueen_v3_del_carrosserie', { COTE: 'les_deux', COULEUR: 'rouge' }))]);
    exemple(['maqueen_ir_init', 'maqueen_ir_decoder', 'maqueen_ir_dernier_code'], 'Afficher le dernier code infrarouge',
        "Connecte le récepteur infrarouge sur P8, puis affiche chaque seconde le dernier code reçu (−1 si rien).",
        [exStart(exB('maqueen_ir_init', { BROCHE: 'pin8' })),
         exLoop(exB('maqueen_ir_decoder'), exAff(exB('maqueen_ir_dernier_code')), exWait(1))]);
    exemple(['maqueenlite_distance'], 'Distance devant le robot (Lite)', exTexteMesure, exMesure(exB('maqueenlite_distance')));
    exemple(['maqueenlite_ligne'], 'Capteur de ligne gauche (Lite)', "Un visage heureux s'affiche quand le capteur gauche est à 1.",
        [exLoop(exSi(exComp('EQ', exB('maqueenlite_ligne', { COTE: 'gauche' }), exB('math_number', { NUM: 1 })), exIcone('HAPPY')))]);

    exemple(['kitrobot_definir_servos'], 'Choisir les broches des servos',
        "Servo gauche sur P1 et droit sur P2 (les valeurs par défaut), puis avance deux secondes.",
        [exStart(exB('kitrobot_definir_servos', { GAUCHE: 'pin1', DROIT: 'pin2' }),
                 exB('kitrobot_avancer', { SENS: 'avant' }, { VITESSE: exN(50) }), exWait(2), exB('kitrobot_arreter'))]);
    exemple(['kitrobot_definir_ultrason'], 'Brancher l\'ultrason', "Le capteur est sur P8 ; la distance est affichée chaque seconde.",
        [exStart(exB('kitrobot_definir_ultrason', { BROCHE: 'pin8' })),
         exLoop(exAff(exB('kitrobot_distance')), exWait(1))]);
    exemple(['kitrobot_definir_buzzer'], 'Brancher le buzzer', "Le buzzer est sur P0 ; il sonne à 440 Hz pendant 500 ms.",
        [exStart(exB('kitrobot_definir_buzzer', { BROCHE: 'pin0' }),
                 exB('kitrobot_buzzer', null, { FREQUENCE: exN(440), DUREE: exN(500) }))]);
    exemple(['kitrobot_definir_lignes', 'kitrobot_ligne'], 'Capteurs de ligne',
        "Capteurs de ligne sur P1 (gauche) et P2 (droit) : un visage heureux s'affiche quand le capteur gauche voit la ligne.",
        [exStart(exB('kitrobot_definir_lignes', { GAUCHE: 'pin1', DROIT: 'pin2' })),
         exLoop(exSi(exB('kitrobot_ligne', { COTE: 'gauche' }), exIcone('HAPPY')))]);
    exemple(['kitrobot_definir_ruban'], 'Ruban du robot', "Le ruban de 8 LED est sur P0 ; l'animation arc-en-ciel démarre.",
        [exStart(exB('kitrobot_definir_ruban', { BROCHE: 'pin0', NB: 8 }), exB('kitrobot_arcenciel'))]);
    exemple(['kitrobot_case_avant', 'kitrobot_case_arriere', 'kitrobot_pivoter_gauche', 'kitrobot_pivoter_droite'],
        'Parcours en cases',
        "Avance d'une case, pivote à droite, avance encore d'une case, puis recule d'une case.",
        [exStart(exB('kitrobot_case_avant'), exB('kitrobot_pivoter_droite'), exB('kitrobot_case_avant'),
                 exB('kitrobot_case_arriere'))]);

    const voileAide = document.getElementById('voile-aide');

    function texteAideBloc(bloc) {
        if (AIDE_BLOCS[bloc.type]) return AIDE_BLOCS[bloc.type];
        try {
            let infobulle = bloc.tooltip;
            while (typeof infobulle === 'function') infobulle = infobulle();
            if (typeof infobulle === 'string' && infobulle.trim()) return infobulle.trim();
        } catch (erreur) { /* infobulle dynamique en echec : on passe au message par defaut */ }
        return "Aucune aide détaillée n'a encore été rédigée pour ce bloc.";
    }

    /** Code MicroPython de CE bloc seul (ses blocs-valeurs imbriques compris, pas les suivants). */
    function codeDuBloc(bloc) {
        try {
            let code = Blockly.Python.blockToCode(bloc, true);
            if (Array.isArray(code)) code = code[0];
            return (code || '').replace(/\s+$/, '');
        } catch (erreur) {
            return '';
        }
    }

    function ouvrirAideBloc(bloc) {
        if (!voileAide) return;
        let nom = '';
        try { nom = bloc.toString(80); } catch (erreur) { nom = bloc.type; }
        document.getElementById('aide-titre').textContent = 'Aide sur ce bloc';
        document.getElementById('aide-bloc-nom').textContent = nom || bloc.type;
        document.getElementById('aide-bloc-texte').textContent = texteAideBloc(bloc);
        const code = codeDuBloc(bloc);
        document.getElementById('aide-bloc-code-titre').style.display = code ? '' : 'none';
        const zoneCode = document.getElementById('aide-bloc-code');
        zoneCode.style.display = code ? '' : 'none';
        zoneCode.textContent = code;

        const ex = EXEMPLES_BLOCS[bloc.type];
        const zoneExemple = document.getElementById('aide-exemple');
        exempleAffiche = ex || null;
        zoneExemple.style.display = ex ? '' : 'none';
        if (ex) {
            document.getElementById('aide-exemple-titre').textContent = 'Exemple : ' + ex.titre;
            document.getElementById('aide-exemple-desc').textContent = ex.texte;
            document.getElementById('aide-exemple-code').textContent = codeExemple(ex);
            // Comme mBot1 : programme deja en place -> « Remplacer mon programme » et « Ajouter a mon programme » ;
            // espace de depart (« au demarrage » et « repeter indefiniment » vides, ou rien) -> le seul bouton d'insertion.
            const tous = window.workspace.getAllBlocks(false);
            const depart = tous.length <= 2 && tous.every(b => b.type === 'au_demarrage' || b.type === 'boucle_infinie');
            const tr = t => (window.tr ? window.tr(t) : t);
            document.getElementById('aide-remplacer').hidden = depart;
            document.getElementById('aide-inserer').textContent = depart ? tr('Insérer cet exemple dans mon espace de travail') : tr('Ajouter à mon programme');
            document.getElementById('aide-inserer').title = depart ? '' : tr('Ajouter ce programme d\'exemple à votre programme');
        }

        document.getElementById('aide-exemple-details').open = false;
        voileAide.classList.add('ouvert');
        // Apres l'ouverture : Blockly mesure son conteneur, qui doit etre visible.
        if (ex) afficherExempleEnBlocs(ex);
        document.getElementById('aide-fermer').focus();
    }
    function fermerAideBloc() { if (voileAide) voileAide.classList.remove('ouvert'); }

    let exempleAffiche = null;

    // Petit espace Blockly en lecture seule, cree une fois puis reutilise.
    let espaceExemple = null;
    function afficherExempleEnBlocs(ex) {
        const conteneur = document.getElementById('aide-exemple-blocs');
        try {
            if (!espaceExemple) {
                espaceExemple = Blockly.inject(conteneur, {
                    renderer: 'thrasos',   // meme dessin que la zone de programmation (formeDesBlocs)
                    media: 'lib/blockly/media/',
                    readOnly: true, sounds: false, trashcan: false,
                    zoom: { controls: false, wheel: false, pinch: false, startScale: 1 },
                    move: { scrollbars: true, drag: true, wheel: false },
                });
                // inject() fait de ce petit espace l'espace "principal" de Blockly
                // (copier/coller, annulation...) : on rend ce role au vrai programme.
                Blockly.common.setMainWorkspace(window.workspace);
            }
            espaceExemple.clear();
            espaceExemple.setScale(1);
            Blockly.svgResize(espaceExemple);
            Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0,
                blocks: JSON.parse(JSON.stringify(ex.blocs)).map((b, i) => Object.assign(b, { x: 0, y: i * 1000 })) } },
                espaceExemple);
            // Les blocs racines sont empiles les uns sous les autres.
            let y = 0;
            espaceExemple.getTopBlocks(true).forEach(b => {
                const pos = b.getRelativeToSurfaceXY();
                b.moveBy(-pos.x, y - pos.y);
                y += b.getHeightWidth().height + 24;
            });
            // Echelle reduite si le programme depasse la zone, pour le voir en entier.
            const zone = espaceExemple.getBlocksBoundingBox();
            const largeur = zone.right - zone.left, hauteur = zone.bottom - zone.top;
            const echelle = Math.max(0.4, Math.min(1, (conteneur.clientWidth - 24) / largeur,
                                                      (conteneur.clientHeight - 24) / hauteur));
            espaceExemple.setScale(echelle);
            espaceExemple.scroll(12 - zone.left * echelle, 12 - zone.top * echelle);
        } catch (erreur) {
            console.error('Exemple en blocs :', erreur);
        }
    }

    /** Code MicroPython d'un exemple, calcule dans un espace de travail temporaire (le programme en cours n'est pas touche). */
    function codeExemple(ex) {
        const espace = new Blockly.Workspace();
        try {
            Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0,
                blocks: JSON.parse(JSON.stringify(ex.blocs)).map((b, i) => Object.assign(b, { x: 0, y: i * 100 })) } }, espace);
            let code = genererCodeDepuisBlocs(espace);
            // Les pilotes de modules (dizaines de lignes) noieraient l'exemple :
            // ils sont ajoutes tout seuls au programme reel.
            const avecPilote = /# >>> pilote /.test(code);
            code = code.replace(/# >>> pilote (\S+)\r?\n[\s\S]*?\r?\n# <<< pilote \S+\r?\n?/g, '')
                       .replace(/\n{3,}/g, '\n\n').trim();
            return code + (avecPilote ? '\n\n# (le pilote du module est ajouté automatiquement)' : '');
        } catch (erreur) {
            console.error('Exemple d\'aide :', erreur);
            return '';
        } finally {
            espace.dispose();
        }
    }

    // « au démarrage » (unique : maxInstances) et « répéter indéfiniment » : si l'espace de travail en a déjà un, le
    // contenu de celui de l'exemple s'ajoute à la fin du sien au lieu de créer un doublon.
    const BLOCS_A_FUSIONNER = ['au_demarrage', 'boucle_infinie'];
    /** Bloc de ce type déjà présent : celui de la pile « au démarrage » d'abord, sinon le premier posé seul en haut. */
    function blocAFusionner(espace, type) {
        const candidats = espace.getBlocksByType(type, true).filter(b => !b.isInsertionMarker() && !b.isShadow());
        if (type !== 'boucle_infinie') return candidats[0] || null;
        // Une boucle rangée dans une autre (« si », fonction...) n'est pas « la » boucle du programme.
        const principales = candidats.filter(b => !b.getSurroundParent());
        return principales.find(b => b.getRootBlock().type === 'au_demarrage') || principales[0] || null;
    }
    /** Ajoute la pile `def` (blocs d'instruction) à la fin de l'entrée DO de `cible`. Renvoie le premier bloc ajouté. */
    function ajouterDansDO(espace, cible, def) {
        const b = Blockly.serialization.blocks.append(def, espace, { recordUndo: true });
        let dernier = cible.getInputTargetBlock('DO');
        while (dernier && dernier.getNextBlock()) dernier = dernier.getNextBlock();
        const prise = dernier ? dernier.nextConnection : cible.getInput('DO').connection;
        if (prise && b.previousConnection) prise.connect(b.previousConnection);
        return b;
    }

    /** Ajoute l'exemple sous les blocs existants, en un seul pas d'annulation (Ctrl+Z). remplacer : efface d'abord le
        programme (« Remplacer mon programme », comme mBot1), dans le meme pas d'annulation. */
    function insererExemple(ex, remplacer) {
        const espace = window.workspace;
        let premier = null;
        Blockly.Events.setGroup(true);
        try {
            if (remplacer) espace.clear();
            let x = 40, y = 40;
            const existants = espace.getTopBlocks(false);
            if (existants.length) {
                const zones = existants.map(b => b.getBoundingRectangle());
                x = Math.min(...zones.map(r => r.left));
                y = Math.max(...zones.map(r => r.bottom)) + 60;
            }
            const aPoser = JSON.parse(JSON.stringify(ex.blocs));
            while (aPoser.length) {
                const def = aPoser.shift();
                const cible = BLOCS_A_FUSIONNER.includes(def.type) ? blocAFusionner(espace, def.type) : null;
                if (cible) {
                    // Ce qui suivait le bloc dans l'exemple (une boucle accrochée sous « au démarrage ») est traité ensuite.
                    if (def.next && def.next.block) aPoser.unshift(def.next.block);
                    const contenu = def.inputs && def.inputs.DO && def.inputs.DO.block;
                    if (contenu) {
                        const b = ajouterDansDO(espace, cible, contenu);
                        if (!premier) premier = b;
                    }
                    continue;
                }
                const b = Blockly.serialization.blocks.append(def, espace, { recordUndo: true });
                const pos = b.getRelativeToSurfaceXY();
                b.moveBy(x - pos.x, y - pos.y);
                y = b.getBoundingRectangle().bottom + 40;
                if (!premier) premier = b;
            }
        } finally {
            Blockly.Events.setGroup(false);
        }
        if (premier) {
            try { espace.centerOnBlock(premier.id); } catch (erreur) { /* le centrage n'est qu'un confort */ }
            premier.select();
        }
    }

    if (voileAide) {
        document.getElementById('aide-fermer').addEventListener('click', fermerAideBloc);
        document.getElementById('aide-inserer').addEventListener('click', () => {
            if (!exempleAffiche) return;
            insererExemple(exempleAffiche);
            fermerAideBloc();
        });
        // « Remplacer mon programme » (comme mBot1) : apres confirmation ; Ctrl+Z rend le programme d'avant.
        document.getElementById('aide-remplacer').addEventListener('click', () => {
            if (!exempleAffiche) return;
            const question = window.tr ? window.tr('Effacer votre programme et le remplacer par l\'exemple ? (Ctrl+Z le rétablit.)')
                                       : 'Effacer votre programme et le remplacer par l\'exemple ? (Ctrl+Z le rétablit.)';
            if (!confirm(question)) return;
            if (editionManuelleActive) sortirEditionManuelle();
            insererExemple(exempleAffiche, true);
            fermerAideBloc();
        });
        // Clic sur le voile (hors de la fenetre) ou Echap : on referme.
        voileAide.addEventListener('mousedown', e => { if (e.target === voileAide) fermerAideBloc(); });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && voileAide.classList.contains('ouvert')) fermerAideBloc();
        });
    }

    // ---- Aide sur la console (bouton « ? » de la barre du bas) ----
    // Meme fenetre que l'aide d'un bloc, sans code ni exemple.
    const TEXTE_AIDE_CONSOLE =
        "La console affiche les messages écrits par le programme avec le bloc « afficher … dans la console » " +
        "(catégorie Matrice LED). Elle se trouve en bas de l'application.\n\n" +
        "AFFICHER OU MASQUER\n" +
        "• Bouton « Console » de la barre d'outils, ou bouton « Réduire » de la console.\n" +
        "• Elle s'ouvre toute seule à la première ligne reçue, sauf si vous l'avez fermée vous-même.\n" +
        "• Changez sa hauteur en glissant son bord haut (le trait orange qui apparaît au survol) : vers le haut " +
        "pour l'agrandir, vers le bas pour la réduire. La hauteur est retenue pour la fois suivante ; un double-clic " +
        "sur ce bord rend la hauteur de départ.\n\n" +
        "AVEC LE SIMULATEUR\n" +
        "• Cliquez « Lancer la simulation » : les lignes apparaissent dans l'ordre où le programme les écrit.\n" +
        "• « Lancer la simulation » et « Réinitialiser la simulation » effacent ces lignes. " +
        "Seules les 1000 dernières lignes sont conservées.\n\n" +
        "AVEC LA VRAIE CARTE (Chrome ou Edge uniquement)\n" +
        "1. Branchez la carte micro:bit en USB.\n" +
        "2. Cliquez « Connecter » : la première fois, le navigateur demande d'autoriser « BBC micro:bit CMSIS-DAP » ; " +
        "choisissez-la, puis « Connexion ». L'autorisation est retenue.\n" +
        "3. Envoyez le programme avec « Téléverser » : il part directement par le câble, la carte redémarre et la " +
        "console continue d'afficher ses lignes, en vert.\n" +
        "4. « Déconnecter » coupe la liaison.\n" +
        "• Si la connexion échoue, un autre onglet ou logiciel utilise déjà la carte : fermez-le puis réessayez.\n\n" +
        "ENVOYER DU TEXTE À LA CARTE\n" +
        "• Écrivez dans le champ du bas puis appuyez sur Entrée (ou « Envoyer »). Le texte envoyé s'affiche en gris, " +
        "précédé de « > ».\n" +
        "• La carte ne le lit que si le programme attend une saisie avec input(), ou si la carte est en mode REPL " +
        "(programme arrêté).\n\n" +
        "GRAPHIQUE\n" +
        "• L'onglet « Graphique » trace en courbes les valeurs numériques de la console, au fil du temps " +
        "(axe horizontal en secondes depuis la première mesure). La vue se met à jour toute seule.\n" +
        "• Une ligne = un ou plusieurs points. Formats reconnus :\n" +
        "   21.5  : un nombre (une courbe « Valeur »)\n" +
        "   (12, 40, 7)  ou  12 40 7  : plusieurs courbes (« Série 1 », « Série 2 »…)\n" +
        "   temp:21 lum:40  : une courbe par nom (aussi nom=valeur)\n" +
        "• Les autres lignes (texte, informations) sont ignorées. Une virgule entre deux chiffres est une " +
        "virgule décimale quand la ligne ne contient qu'un nombre (« 21,5 »).\n" +
        "• La légende donne la dernière valeur de chaque courbe. Si le simulateur et la carte envoient " +
        "des valeurs, leurs courbes sont séparées. Les 600 derniers points de chaque courbe sont tracés.\n" +
        "• La barre du graphique : « Afficher » montre toute la mesure ou seulement la fin (10 s, 30 s, 1 min) ; « Effacer » vide le graphique sans toucher aux lignes de la console ; « Exporter » enregistre l'image (PNG), un tableau CSV ou un fichier Excel des mesures affichées.\n• Pour tracer une mesure, écrivez-la avec « afficher … dans la console » dans une boucle avec une pause.\n\n" +
        "EXPORTER VERS EXCEL\n" +
        "• Dans l'onglet Console, « Exporter : Excel » enregistre toutes les lignes affichées dans un fichier Excel (.xlsx).\n" +
        "• Colonnes : numéro, heure, source (Simulateur, Carte ou Information), texte, et une colonne « Valeur " +
        "numérique » remplie quand la ligne est un nombre : pratique pour tracer une courbe de mesures.\n\n" +
        "AUTRES BOUTONS\n" +
        "• « Effacer » (onglet Console) efface toute la console, y compris les lignes de la carte.";

    function ouvrirAideConsole() {
        if (!voileAide) return;
        document.getElementById('aide-titre').textContent = 'Aide sur la console';
        document.getElementById('aide-bloc-nom').textContent = 'Utiliser la console';
        document.getElementById('aide-bloc-texte').textContent = window.tr(TEXTE_AIDE_CONSOLE);
        document.getElementById('aide-bloc-code-titre').style.display = 'none';
        document.getElementById('aide-bloc-code').style.display = 'none';
        document.getElementById('aide-exemple').style.display = 'none';
        exempleAffiche = null;
        voileAide.classList.add('ouvert');
        document.getElementById('aide-fermer').focus();
    }
    const btnConsoleAide = document.getElementById('btn-console-aide');
    if (btnConsoleAide) btnConsoleAide.addEventListener('click', ouvrirAideConsole);

    // ---- Aide sur l'IA (bouton « ? » du panneau IA) ----
    const TEXTE_AIDE_IA =
        "La fenêtre IA (bouton « IA » de la barre d'outils) reconnaît des images (caméra), des gestes, des positions, des " +
        "sons (micro) et des QR codes. « Terminé » la ferme : une reconnaissance en cours continue (bouton IA souligné en vert). " +
        "Le résultat pilote le programme par les blocs de la catégorie « IA », au choix dans le simulateur ou sur la " +
        "vraie carte. L'image et le son restent dans le navigateur : seul le nom de la classe est transmis.\n\n" +
        "1. APPRENDRE SES CLASSES : onglet « IA » (sans entraînement, sans Internet)\n" +
        "• Choisissez ce que l'IA doit reconnaître : des objets ou des images, des signes de la main, des positions des bras " +
        "(caméra), ou des sons ou des mots (micro).\n" +
        "• La caméra ne s'allume que si vous cliquez « Allumer la caméra ». Sur la carte d'une classe : « Une photo » ajoute un exemple à " +
        "chaque clic, « Plusieurs photos » en ajoute en rafale jusqu'à « Arrêter », « Ajouter des images » prend des " +
        "fichiers .png ou .jpg. Pour les sons : « Enregistrer », faites le son (ou dites le mot) plusieurs fois avec un court " +
        "silence entre deux, puis « Arrêter » : chaque son détecté devient un exemple.\n" +
        "• Chaque exemple a sa vignette sur la carte de sa classe (photo pour les objets, squelette pour les gestes et positions, " +
        "dessin du timbre pour les sons). Cliquer sur une vignette supprime cet exemple seulement ; le balai efface tous les " +
        "exemples de la classe ; ✕ supprime la classe ; « Tout effacer » (en bas) repart de deux classes vides.\n" +
        "• Chaque exemple compte aussitôt : « ▶ Démarrer » dès que 2 classes ont des exemples. Renommer une classe met à " +
        "jour les blocs qui l'utilisent.\n" +
        "• Images, gestes et positions pilotent les blocs « vision » ; les sons pilotent les blocs « son ». Un son reconnu " +
        "le reste 1 seconde.\n" +
        "• L'apprentissage (des nombres, jamais d'images ni de sons) est rangé dans le .py téléchargé et relu à son " +
        "ouverture ; il n'est pas dans le .hex. Les photos n'y sont pas (▣ après réouverture) ; squelettes et timbres " +
        "se redessinent.\n" +
        "• « Exporter le modèle » : un fichier .ebia (EasyBloc IA), avec les photos pour les objets ou images. « Importer " +
        "un modèle » relit le .ebia (photos comprises), les anciens .zip et .json, et un .zip de dossiers d'images : un " +
        "dossier par classe.\n\n" +
        "2. OU CHARGER UN MODÈLE TEACHABLE MACHINE (onglets « Modèle Teachable Machine », caméra et micro)\n" +
        "• Sur teachablemachine.withgoogle.com : « Exporter le modèle », onglet Tensorflow.js. Collez l'adresse puis " +
        "« Charger » (nécessite Internet), ou « Fichiers… » et sélectionnez les 3 fichiers à la fois (model.json, " +
        "metadata.json, weights.bin : fonctionne sans Internet).\n" +
        "• « Démarrer » : le navigateur demande l'autorisation d'utiliser la caméra ou le micro. Démarrer un modèle " +
        "arrête l'apprentissage immédiat du même genre, et inversement.\n\n" +
        "3. PROGRAMMER\n" +
        "• « lorsque l'IA reconnaît <classe> » : exécute les blocs quand cette classe est reconnue. Choisissez la classe dans " +
        "la liste, ou « ✎ autre nom… » (majuscules et accents sont ignorés).\n" +
        "• « l'IA reconnaît … », « classe reconnue par l'IA », « confiance de l'IA » : à utiliser dans des conditions.\n" +
        "• Seuil de confiance : en dessous, aucune classe n'est retenue.\n\n" +
        "4. SIMULATEUR OU VRAIE CARTE\n" +
        "• Simulateur : lancez la simulation, puis démarrez la reconnaissance. Les classes reconnues déclenchent les blocs.\n" +
        "• Vraie carte : connectez-la avec le bouton « Connecter » de la console, envoyez le programme, " +
        "cliquez sur « Envoyer à la carte » puis démarrez la reconnaissance. Le navigateur doit rester ouvert : " +
        "c'est lui qui reconnaît, la carte reçoit seulement le résultat par le câble USB.\n" +
        "• Le programme doit contenir au moins un bloc IA, sinon la carte n'écoute pas le port USB.\n" +
        "• Le résultat est renvoyé deux fois par seconde ; la carte oublie un résultat de plus de 1,5 s " +
        "(navigateur fermé, câble débranché).\n\n" +
        "5. QR CODES ET CODES-BARRES\n" +
        "• Onglet « QR code » : « ▶ Lire les codes », puis les blocs « lorsqu'un QR code est lu », " +
        "« un QR code ou code-barres est lu », « texte du code lu ». « Créer un QR code » en fabrique un à imprimer.\n\n" +
        "LIMITES\n" +
        "• Chrome ou Edge conseillé. La caméra et le micro demandent une page en localhost ou en HTTPS.\n" +
        "• Sons : la pièce doit être assez calme ; un bruit continu de plus de 1,5 s est ignoré.\n" +
        "• « Charger » une adresse Teachable Machine télécharge le modèle depuis les serveurs de Google (aucune image " +
        "ni aucun son n'y est envoyé). Sans Internet, utilisez « Fichiers… ».";

    function ouvrirAideIA() {
        if (!voileAide) return;
        document.getElementById('aide-titre').textContent = 'Aide sur l\'IA';
        document.getElementById('aide-bloc-nom').textContent = 'Reconnaissance d\'images et de sons';
        document.getElementById('aide-bloc-texte').textContent = window.tr(TEXTE_AIDE_IA);
        document.getElementById('aide-bloc-code-titre').style.display = 'none';
        document.getElementById('aide-bloc-code').style.display = 'none';
        document.getElementById('aide-exemple').style.display = 'none';
        exempleAffiche = null;
        voileAide.classList.add('ouvert');
        document.getElementById('aide-fermer').focus();
    }
    const btnIAAide = document.getElementById('btn-ia-aide');
    if (btnIAAide) btnIAAide.addEventListener('click', ouvrirAideIA);

    // ---------- Fiches d'aide (etape 10, comme le modele R4) ----------
    // Clic droit > « Expliquer ce bloc » : la fiche aide/<type>.html (aide/en/ en anglais) s'affiche DANS EasyBloc, dans
    // une fenetre integree (jamais une page web, RGPD). Tant qu'un bloc n'a pas encore sa fiche, l'aide d'avant s'ouvre.
    const voileFiche = document.getElementById('voile-fiche');
    function fermerFiche() {
        if (!voileFiche) return;
        voileFiche.classList.remove('ouvert');
        document.getElementById('fiche-corps').textContent = '';
    }
    /**
     * Boutons de l'exemple d'une fiche (nov. 2026, comme mBot1 et l'aide simple) : programme deja en place ->
     * « Remplacer mon programme » (le bouton de la fiche, qui demande confirmation) et « Ajouter a mon programme » ;
     * espace de depart -> le bouton de la fiche inchange. Les fiches HTML ne changent pas : EasyBloc adapte leurs
     * boutons a l'ouverture (ouvertes seules, hors d'EasyBloc, elles gardent leur unique bouton).
     */
    function adapterBoutonsFiche(doc) {
        const tous = window.workspace.getAllBlocks(false);
        const depart = tous.length <= 2 && tous.every(b => b.type === 'au_demarrage' || b.type === 'boucle_infinie');
        if (depart || !doc) return;
        const tr = t => (window.tr ? window.tr(t) : t);
        const style = doc.createElement('style');
        style.textContent = '.aide-essayer.aide-remplacer { background: #fff; color: #222; border: 1px solid #bbb; }' +
            '.aide-essayer.aide-remplacer:hover { background: #ececec; }' +
            '.aide-essayer.aide-ajouter { margin-left: 8px; }' +
            '.aide-essayer:focus-visible { outline: 3px solid #4caa3c; outline-offset: 2px; }';
        doc.head.appendChild(style);
        doc.querySelectorAll('.aide-essayer').forEach(bouton => {
            if (bouton.dataset.adapte) return;
            bouton.dataset.adapte = '1';
            const m = /essayerExemple\('([^']*)'\)/.exec(bouton.getAttribute('onclick') || '');
            const id = m ? m[1] : 'programme-exemple';
            bouton.textContent = tr('Remplacer mon programme');
            bouton.title = tr('Effacer votre programme et mettre l\'exemple à la place (Ctrl+Z pour annuler)');
            bouton.classList.add('aide-remplacer');
            const ajout = doc.createElement('button');
            ajout.type = 'button';
            ajout.className = 'aide-essayer aide-ajouter';
            ajout.textContent = tr('Ajouter à mon programme');
            ajout.title = tr('Ajouter ce programme d\'exemple à votre programme');
            ajout.addEventListener('click', () => {
                const source = doc.getElementById(id);
                if (source) window.ajouterExempleFiche(JSON.parse(source.textContent));
            });
            bouton.after(ajout);
        });
    }
    /**
     * Fiche sans ascenseur (nov. 2026, demande de l'utilisateur) : a l'ouverture, rubriques repliees, le dessin de
     * l'exemple est reduit juste assez pour que toute la fiche (legende, boutons, pied) tienne dans la fenetre. Jamais
     * agrandi, jamais sous 60 % de sa taille : au-dela, l'ascenseur reste (petit ecran). Une rubrique depliee par
     * l'eleve peut aussi faire revenir l'ascenseur (choix de l'utilisateur) : on ne reduit plus alors.
     */
    const REDUCTION_MIN_FICHE = 0.6;
    function ajusterFiche(cadre) {
        const doc = cadre.contentDocument;
        if (!doc || !doc.body) return;
        const dessins = Array.from(doc.querySelectorAll('svg.aide-blocs'));
        if (!dessins.length || doc.querySelector('details[open]')) return;
        dessins.forEach(svg => { svg.style.width = ''; });   // taille d'origine (limitee a la largeur de la fiche)
        const depasse = doc.documentElement.scrollHeight - cadre.clientHeight;
        if (depasse <= 0) return;
        const hauteur = dessins.reduce((t, svg) => t + svg.getBoundingClientRect().height, 0);
        if (!hauteur) return;
        const naturelle = dessins.reduce((t, svg) => t + (Number(svg.getAttribute('height')) || svg.getBoundingClientRect().height), 0);
        const cible = Math.max(naturelle * REDUCTION_MIN_FICHE, hauteur - depasse - 2);
        const rapport = Math.min(1, cible / hauteur);
        dessins.forEach(svg => { svg.style.width = (svg.getBoundingClientRect().width * rapport) + 'px'; });
    }
    /** « Ajouter a mon programme » d'une fiche : l'exemple s'ajoute sous les blocs existants (un seul Ctrl+Z). */
    window.ajouterExempleFiche = function (blocs) {
        fermerFiche();
        if (editionManuelleActive) sortirEditionManuelle();
        insererExemple({ blocs });
        afficherEtat(window.tr ? window.tr('Exemple ajouté à votre programme.') : 'Exemple ajouté à votre programme.', false);
    };
    async function ouvrirFicheBloc(bloc) {
        const chemin = 'aide/' + (window.LANGUE === 'en' ? 'en/' : '') + encodeURIComponent(bloc.type) + '.html';
        let existe = false;
        try {
            const r = await fetch(chemin, { cache: 'no-store' });
            existe = r.ok && (r.headers.get('content-type') || '').includes('html');
        } catch (erreur) { existe = false; }
        if (!existe || !voileFiche) { ouvrirAideBloc(bloc); return; }
        // Titre « Aide : » + nom complet du bloc pose, comme EasyBloc R4 WiFi (dec. 2026) ; coupe par « … » (CSS), nom entier
        // dans l'infobulle. Un bloc a cases a cocher (« matrice LED : afficher l'image false false… ») prend le titre de sa fiche.
        let nom = '';
        try { nom = bloc.toString(Infinity, '…'); } catch (erreur) { nom = bloc.type; }
        const prefixe = (window.tr ? window.tr('Aide') : 'Aide') + (window.LANGUE === 'en' ? ': ' : ' : ');
        const poserTitre = texte => { const t = document.getElementById('fiche-titre'); t.textContent = prefixe + texte; t.title = prefixe + texte; };
        poserTitre(nom);
        const cadre = document.createElement('iframe');
        cadre.addEventListener('load', () => {
            try {
                const h1 = cadre.contentDocument && cadre.contentDocument.querySelector('h1');
                if (/(true|false)/.test(nom) && h1 && h1.textContent.trim()) poserTitre(h1.textContent.trim());
            } catch (erreur) { /* fiche illisible : on garde le texte du bloc */ }
            try { adapterBoutonsFiche(cadre.contentDocument); } catch (erreur) { /* boutons de la fiche laisses tels quels */ }
            try {
                ajusterFiche(cadre);
                // La police Inter peut arriver apres le chargement : on reajuste une fois prete, et si la fenetre change.
                const polices = cadre.contentDocument.fonts;
                if (polices && polices.ready) polices.ready.then(() => ajusterFiche(cadre));
                if ('ResizeObserver' in window) new ResizeObserver(() => ajusterFiche(cadre)).observe(cadre);
            } catch (erreur) { /* fiche laissee telle quelle */ }
        });
        cadre.src = chemin;
        cadre.title = window.tr ? window.tr('Fiche d\'aide du bloc') : 'Fiche d\'aide du bloc';
        const corps = document.getElementById('fiche-corps');
        corps.textContent = '';
        corps.appendChild(cadre);
        voileFiche.classList.add('ouvert');
        document.getElementById('fiche-fermer').focus();
    }
    // Page d'aide entiere (vue Reseau, nov. 2026) dans la meme fenetre integree que les fiches.
    window.ouvrirPageAide = function (chemin, titre) {
        if (!voileFiche) { window.open(chemin, '_blank'); return; }
        document.getElementById('fiche-titre').textContent = titre;
        const cadre = document.createElement('iframe');
        cadre.src = chemin;
        cadre.title = titre;
        const corps = document.getElementById('fiche-corps');
        corps.textContent = '';
        corps.appendChild(cadre);
        voileFiche.classList.add('ouvert');
        document.getElementById('fiche-fermer').focus();
    };
    if (voileFiche) {
        document.getElementById('fiche-fermer').addEventListener('click', fermerFiche);
        voileFiche.addEventListener('click', e => { if (e.target === voileFiche) fermerFiche(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && voileFiche.classList.contains('ouvert')) fermerFiche(); });
    }
    // Bouton « Essayer ce programme » d'une fiche : remplace le programme par l'exemple de la fiche (apres accord si
    // l'espace de travail contient deja autre chose que le programme de depart).
    window.essayerExemple = function (blocs) {
        const espace = window.workspace;
        const depart = espace.getAllBlocks(false).every(b => b.type === 'au_demarrage' || b.type === 'boucle_infinie')
                       && espace.getAllBlocks(false).length <= 2;
        const question = window.tr ? window.tr('Remplacer votre programme par le programme d\'exemple ?') : 'Remplacer votre programme par le programme d\'exemple ?';
        if (!depart && !confirm(question)) return false;
        fermerFiche();
        if (editionManuelleActive) sortirEditionManuelle();
        Blockly.Events.setGroup(true);
        try {
            espace.clear();
            JSON.parse(JSON.stringify(blocs)).forEach(def => Blockly.serialization.blocks.append(def, espace, { recordUndo: true }));
            espace.cleanUp();
        } finally { Blockly.Events.setGroup(false); }
        afficherEtat(window.tr ? window.tr('Programme d\'exemple chargé.') : 'Programme d\'exemple chargé.', false);
        return true;
    };

    Blockly.ContextMenuRegistry.registry.register({
        id: 'aide_sur_ce_bloc',
        scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
        // Comme le modele : « Expliquer ce bloc » (fiche d'aide ; sinon l'aide d'avant)
        displayText: () => (window.tr ? window.tr('Expliquer ce bloc') : 'Expliquer ce bloc'),
        preconditionFn: () => 'enabled',
        callback: scope => ouvrirFicheBloc(scope.block),
        weight: -100,   // en tete, comme EasyBloc R4 WiFi (dec. 2026)
    });

    // ---- Clic droit sur un bloc, comme EasyBloc R4 WiFi (harmonisation, dec. 2026) ----
    // Ordre : Expliquer ce bloc (-100) · commentaire (-99, -98) · Dupliquer ce bloc (seul) (1) · Dupliquer ce bloc et
    // celui / les N en dessous (1.5) · [Cabler automatiquement, micro:bit (2)] · Entrees en ligne (3) · Desactiver ce bloc
    // (5) · Supprimer (6). « Reduire le bloc » est retire par l'option collapse: false de Blockly.inject ; « Aide » de
    // Blockly (page en anglais sur Internet, blocs natifs seulement) est retiree. Grisage automatique des blocs detaches
    // inchange (mettreAJourBlocsOrphelins).
    (function menuClicDroitR4() {
        const registre = Blockly.ContextMenuRegistry.registry, BLOC = Blockly.ContextMenuRegistry.ScopeType.BLOCK;
        const tr = t => (window.tr ? window.tr(t) : t);
        ['blockDuplicate', 'blockComment', 'blockHelp'].forEach(id => { try { registre.unregister(id); } catch (e) { /* deja absent */ } });
        // Bloc « sortir de la boucle / passer a l'iteration suivante » (Boucles) : textes de la R4, en francais seulement.
        if (window.LANGUE !== 'en') {
            Blockly.Msg.CONTROLS_FLOW_STATEMENTS_OPERATOR_BREAK = 'sortir de la boucle';
            Blockly.Msg.CONTROLS_FLOW_STATEMENTS_OPERATOR_CONTINUE = "passer à l'itération suivante";
        }
        Blockly.Msg.DISABLE_BLOCK = tr('Désactiver ce bloc');
        Blockly.Msg.ENABLE_BLOCK = tr('Activer ce bloc');
        function dupliquer(bloc, avecLaSuite) {
            const etat = Blockly.serialization.blocks.save(bloc, { addCoordinates: false, addNextBlocks: avecLaSuite, saveIds: false });
            const pos = bloc.getRelativeToSurfaceXY();
            etat.x = pos.x + 40; etat.y = pos.y + 40;
            Blockly.Events.setGroup(true);
            let copie = null;
            try { copie = Blockly.serialization.blocks.append(etat, bloc.workspace); } finally { Blockly.Events.setGroup(false); }
            if (copie && copie.select) copie.select();
            // Montage (montage.js) : les blocs de module copies sont cables comme un bloc tire de la colonne.
            if (copie && window.cablageAuDepot) window.cablageAuDepot(copie.getDescendants(false));
        }
        const blocsDessous = bloc => { let n = 0; for (let b = bloc.getNextBlock(); b; b = b.getNextBlock()) n++; return n; };
        registre.register({
            id: 'dupliquerSeul', scopeType: BLOC, weight: 1,
            displayText: s => (s.block && s.block.getNextBlock() ? tr('Dupliquer ce bloc seul') : tr('Dupliquer ce bloc')),
            preconditionFn: s => (s.block.isDuplicatable() ? 'enabled' : 'hidden'),
            callback: s => dupliquer(s.block, false),
        });
        registre.register({
            id: 'dupliquerSuite', scopeType: BLOC, weight: 1.5,
            displayText: s => { const n = blocsDessous(s.block);
                return n > 1 ? tr('Dupliquer ce bloc et les {n} blocs en dessous').replace('{n}', n) : tr('Dupliquer ce bloc et celui en dessous'); },
            preconditionFn: s => (s.block.isDuplicatable() && s.block.getNextBlock() ? 'enabled' : 'hidden'),
            callback: s => dupliquer(s.block, true),
        });
        const commentable = b => b.isEditable() && !b.isInFlyout && !!(b.workspace.options && b.workspace.options.comments);
        const aUnCommentaire = b => b.getCommentText() !== null && b.getCommentText() !== undefined;
        registre.register({
            id: 'commentaireAjouterModifier', scopeType: BLOC, weight: -99,
            displayText: s => (aUnCommentaire(s.block) ? tr('Modifier le commentaire') : tr('Ajouter un commentaire')),
            preconditionFn: s => (commentable(s.block) ? 'enabled' : 'hidden'),
            callback: s => {
                const b = s.block;
                if (!aUnCommentaire(b)) b.setCommentText('');
                const icone = b.getIcon && b.getIcon(Blockly.icons.IconType.COMMENT);
                if (icone && icone.setBubbleVisible) icone.setBubbleVisible(true);
            },
        });
        registre.register({
            id: 'commentaireRetirer', scopeType: BLOC, weight: -98,
            displayText: () => tr('Retirer le commentaire'),
            preconditionFn: s => (commentable(s.block) && aUnCommentaire(s.block) ? 'enabled' : 'hidden'),
            callback: s => s.block.setCommentText(null),
        });
    })();
    window.aideBlocTest = { ouvrir: ouvrirAideBloc, fermer: fermerAideBloc, AIDE_BLOCS,
                            espaceExemple: () => espaceExemple,
                            EXEMPLES_BLOCS, codeExemple, insererExemple };

    async function envoyerSurLaCarte() {
        const codePython = window.currentPythonCode;
        if (!codePython || !codePython.trim()) {
            afficherEtat("Ajoutez d'abord des blocs sur l'espace de travail.", true);
            return;
        }

        boutonEnvoyer.disabled = true;
        fenetreEnvoi.ouvrir('Génération du programme…');
        // Annulation (bouton de la fenetre) : verifiee entre deux etapes, et l'ecriture en cours est interrompue
        // (flux.abort) ; le fichier partiel n'est pas valide sur le lecteur.
        const ANNULE = { name: 'AbortError', message: 'Envoi annulé.' };
        const verifierAnnulation = () => { if (fenetreEnvoi.annulationDemandee) throw ANNULE; };
        let flux = null;
        fenetreEnvoi.surAnnulation = () => { if (flux) flux.abort().catch(() => {}); };
        // On distingue les deux moitiés de l'opération : un firmware invalide
        // n'a rien à voir avec le lecteur, et proposer d'en redésigner un
        // envoyait sur une fausse piste.
        let etape = 'generation';
        try {
            // Générer d'abord : inutile de faire choisir un lecteur si le
            // programme ne peut de toute façon pas être produit.
            afficherEtat('Génération du programme…', false);
            fenetreEnvoi.etapeActive('generation');
            fenetreEnvoi.progression(5);
            const contenuHex = await genererFichierHexFinal(SIGNATURE_EXPORT + commentaireMontage() + codePython);
            verifierAnnulation();

            etape = 'lecteur';
            fenetreEnvoi.etapeActive('lecteur');
            fenetreEnvoi.progression(15);
            if (USB_DISPO) {
                // Par USB : connexion (la fenetre d'autorisation du navigateur ne s'ouvre que la premiere fois), puis
                // envoi direct. L'envoi ne peut pas etre interrompu : « Annuler » est grise pendant l'ecriture.
                afficherEtat(window.tr('Connexion à la carte…'), false);
                fenetreEnvoi.etape(window.tr('Connexion à la carte…'));
                let c;
                try { c = await connecterUSB(); } catch (erreur) {
                    if (erreur && erreur.code === 'no-device-selected') throw ANNULE;
                    throw new Error(messageUSB(erreur));
                }
                verifierAnnulation();
                etape = 'ecriture';
                afficherEtat(window.tr('Envoi du programme à la carte…'), false);
                fenetreEnvoi.etapeActive('ecriture');
                fenetreEnvoi.etape(window.tr('Envoi du programme à la carte…'));
                if (fenetreEnvoi.boutonAnnuler) fenetreEnvoi.boutonAnnuler.disabled = true;
                fenetreEnvoi.progression(25);
                try {
                    await c.flash(MC.createUniversalHexFlashDataSource(contenuHex), {
                        partial: true,
                        progress: (stade, avancement) => {
                            if (typeof avancement === 'number') fenetreEnvoi.progression(25 + avancement * 74);
                        },
                    });
                } catch (erreur) { throw new Error(messageUSB(erreur)); }
                fenetreEnvoi.finir('ok', window.tr('Programme envoyé. La carte redémarre.'));
                afficherEtat(window.tr('Programme envoyé. La carte redémarre.'), false);
                return;
            }
            if (!dossierCarte) {
                afficherEtat('Choisissez le lecteur MICROBIT…', false);
                fenetreEnvoi.etape('Choisissez le lecteur MICROBIT…');
                const choisi = await window.showDirectoryPicker({ mode: 'readwrite', id: 'microbit' });
                if (!await estLecteurMicrobit(choisi)) {
                    throw new Error("Ce dossier ne ressemble pas au lecteur MICROBIT : ni DETAILS.TXT " +
                                    'ni MICROBIT.HTM ne s\'y trouvent. Choisir le lecteur de la carte.');
                }
                dossierCarte = choisi;
            }

            if (!await autorisationEcriture(dossierCarte)) {
                throw new Error("Autorisation d'écriture refusée sur le lecteur.");
            }
            verifierAnnulation();

            afficherEtat('Écriture sur la carte…', false);
            fenetreEnvoi.etapeActive('ecriture');
            fenetreEnvoi.etape('Écriture sur la carte…');
            fenetreEnvoi.progression(25);
            const fichier = await dossierCarte.getFileHandle('programme-microbit.hex', { create: true });
            flux = await fichier.createWritable();
            // Par morceaux : le pourcentage affiche compte de vrais octets
            // ecrits (de 25 a 99 %). Plafonne a 99 % tant que close() n'est pas revenu — c'est
            // lui qui valide reellement l'ecriture sur le lecteur.
            const blob = new Blob([contenuHex], { type: 'application/octet-stream' });
            const TAILLE_MORCEAU = 32 * 1024;
            for (let debut = 0; debut < blob.size; debut += TAILLE_MORCEAU) {
                verifierAnnulation();
                await flux.write(blob.slice(debut, debut + TAILLE_MORCEAU));
                fenetreEnvoi.progression(Math.min(99, 25 + (Math.min(debut + TAILLE_MORCEAU, blob.size) / blob.size) * 74));
            }
            verifierAnnulation();
            fenetreEnvoi.etape('Finalisation…');
            if (fenetreEnvoi.boutonAnnuler) fenetreEnvoi.boutonAnnuler.disabled = true;   // close() valide l'ecriture : trop tard pour annuler
            await flux.close();
            fenetreEnvoi.finir('ok', 'Programme envoyé. La carte clignote puis redémarre.');
            afficherEtat('Programme envoyé. La carte clignote puis redémarre.', false);
        } catch (erreur) {
            console.error('Envoi sur la carte :', erreur);
            if (erreur && erreur.name === 'AbortError') {
                // Bouton « Annuler le televersement », ou fenetre de choix du lecteur fermee
                if (flux) flux.abort().catch(() => {});
                fenetreEnvoi.finir('annule', 'Envoi annulé.');
                afficherEtat('Envoi annulé.', false);
            } else if (etape === 'generation') {
                fenetreEnvoi.finir('erreur', erreur.message);
                afficherEtat(erreur.message, true);
            } else {
                if (USB_DISPO) {
                    fenetreEnvoi.finir('erreur', erreur.message);
                    afficherEtat(erreur.message, true);
                } else {
                    // Apres un transfert, le lecteur se demonte et se remonte : la
                    // reference gardee ne vaut plus rien, il faut le redesigner.
                    dossierCarte = null;
                    fenetreEnvoi.finir('erreur', erreur.message + ' — recliquez pour redésigner le lecteur.');
                    afficherEtat(erreur.message + ' — recliquez pour redésigner le lecteur.', true);
                }
            }
        } finally {
            fenetreEnvoi.surAnnulation = null;
            boutonEnvoyer.disabled = false;
        }
    }

    // Par USB : l'etape du milieu de la fenetre d'envoi devient « Connexion » (au lieu de « Lecteur MICROBIT »).
    if (USB_DISPO) {
        const etapeLecteur = document.querySelector('#fenetre-envoi .etapes span[data-etape="lecteur"]');
        if (etapeLecteur) etapeLecteur.textContent = window.tr('Connexion');
        if (boutonEnvoyer) boutonEnvoyer.title = window.tr('Téléverser : envoyer le programme sur la carte micro:bit branchée en USB (Chrome ou Edge)');
        if (btnConsoleCarte) btnConsoleCarte.title = window.tr('Connecter la carte micro:bit branchée en USB : lire sa console et lui envoyer les programmes (Chrome ou Edge)');
    }
    if (boutonEnvoyer) {
        if (USB_DISPO) {
            boutonEnvoyer.addEventListener('click', envoyerSurLaCarte);
        } else if (typeof window.showDirectoryPicker !== 'function') {
            boutonEnvoyer.disabled = true;
            boutonEnvoyer.title = "Cette fonction demande Chrome ou Edge : Firefox et Safari " +
                                  "n'ont pas l'API d'accès aux fichiers. Utilisez le bouton .hex.";
        } else {
            boutonEnvoyer.addEventListener('click', envoyerSurLaCarte);
        }
    }

    document.getElementById('download-py-btn').addEventListener('click', () => {
        let codePython = window.currentPythonCode;
        if (!codePython || codePython.trim() === "") {
            codePython = "# Aucun bloc n'a été ajouté.\nfrom microbit import *\n";
        } else {
            codePython = SIGNATURE_EXPORT + commentaireMontage() + codePython;
        }
        // Apprentissage immediat du panneau IA (ia-immediat.js) : commentaires a la fin, ignores par la carte.
        if (window.iaImmediat) codePython += window.iaImmediat.annexePy();
        const blob = new Blob([codePython], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nomFichierPour('script_microbit.py');
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        afficherEtat('Script .py téléchargé.', false);
    });

    // Menu "Fichier" : regroupe les deux telechargements (demande de
    // l'utilisateur, avec une image de reference). Les boutons #download-btn
    // et #download-py-btn gardent leurs ecouteurs ci-dessus inchanges — seul
    // le balisage autour a bouge, pas leur id.
    document.querySelectorAll('.menu-deroulant').forEach(menu => {
        const bouton = menu.querySelector('.menu-btn');
        const panneau = menu.querySelector('.menu-panneau');
        if (!bouton || !panneau) return;
        bouton.addEventListener('click', e => {
            e.stopPropagation();
            const ouvrir = !panneau.classList.contains('visible');
            document.querySelectorAll('.menu-panneau.visible').forEach(p => p.classList.remove('visible'));
            if (ouvrir) panneau.classList.add('visible');
        });
        // Un clic dans le menu sur une entree le referme (les entrees gardent leurs propres ecouteurs).
        panneau.querySelectorAll('button').forEach(b => b.addEventListener('click', () => panneau.classList.remove('visible')));
    });
    // Un clic n'importe ou ailleurs referme les menus, comme un menu deroulant classique.
    document.addEventListener('click', e => {
        document.querySelectorAll('.menu-panneau.visible').forEach(p => {
            const menu = p.closest('.menu-deroulant');
            if (!menu || !menu.contains(e.target)) p.classList.remove('visible');
        });
    });

    // Champ « Nom du fichier » : nomme les fichiers telecharges (.hex, .py, capture .png).
    // Vide : les noms d'origine sont conserves. Les caracteres interdits par Windows sont retires.
    const champNomFichier = document.getElementById('nom-fichier');
    function nomFichierPour(nomParDefaut) {
        const ext = nomParDefaut.slice(nomParDefaut.lastIndexOf('.'));
        const brut = champNomFichier ? champNomFichier.value : '';
        let base = brut.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\.(hex|py|png)$/i, '').trim().replace(/[. ]+$/, '');
        if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) base += '_';
        return base ? base + ext : nomParDefaut;
    }
    function definirNomFichier(nomDeFichier) {
        if (champNomFichier) champNomFichier.value = String(nomDeFichier || '').replace(/\.(hex|py)$/i, '');
    }
    window.nomFichierPour = nomFichierPour;
    if (champNomFichier) champNomFichier.addEventListener('keydown', e => { if (e.key === 'Enter') champNomFichier.blur(); });

    // ==========================================
    // 4. AFFICHAGE ET INJECTION AUTOMATIQUE DES ÉVÉNEMENTS
    // ==========================================

    // Chaque fonction `on_…` que peuvent produire les blocs « lorsque … » doit
    // figurer ici, sinon le bloc correspondant ne serait jamais exécuté.
    const GESTIONNAIRES = [
        // Un declenchement par appui (voir P.forBlock['lorsque_bouton']) ; A+B en premier : il consomme les appuis.
        ['def on_button_pressed_ab(', 'if _boutons_ab(): on_button_pressed_ab()'],
        ['def on_button_pressed_a(',  'if button_a.was_pressed(): on_button_pressed_a()'],
        ['def on_button_pressed_b(',  'if button_b.was_pressed(): on_button_pressed_b()'],
        ['def on_logo_touched(',      'if pin_logo.is_touched(): on_logo_touched()'],
        ['def on_logo_released(',     'if not pin_logo.is_touched(): on_logo_released()'],
        ['def on_pin_pin0_touched(',  'if pin0.is_touched(): on_pin_pin0_touched()'],
        ['def on_pin_pin1_touched(',  'if pin1.is_touched(): on_pin_pin1_touched()'],
        ['def on_pin_pin2_touched(',  'if pin2.is_touched(): on_pin_pin2_touched()'],
        ['def on_pin_pin0_released(', 'if not pin0.is_touched(): on_pin_pin0_released()'],
        ['def on_pin_pin1_released(', 'if not pin1.is_touched(): on_pin_pin1_released()'],
        ['def on_pin_pin2_released(', 'if not pin2.is_touched(): on_pin_pin2_released()'],
        ['def on_gesture_shake(',     "if accelerometer.was_gesture('shake'): on_gesture_shake()"],
        ['def on_gesture_up(',        "if accelerometer.was_gesture('up'): on_gesture_up()"],
        ['def on_gesture_down(',      "if accelerometer.was_gesture('down'): on_gesture_down()"],
        ['def on_sound_LOUD(',        'if microphone.was_event(SoundEvent.LOUD): on_sound_LOUD()'],
        ['def on_sound_QUIET(',       'if microphone.was_event(SoundEvent.QUIET): on_sound_QUIET()'],
        // La radio n'a pas d'interruption : on releve la boite aux lettres a
        // chaque tour, et le pilote appelle le gestionnaire qui convient.
        ['def on_radio_',             '_radio_traiter()'],
        // IA : meme principe (lecture de l'USB a chaque tour). Declenche des qu'un
        // bloc IA est utilise, pas seulement un gestionnaire : « l'IA reconnait »
        // et « derniere classe » ont aussi besoin que l'etat soit tenu a jour.
        ['def _ia_traiter(',          '_ia_traiter()'],
        // Meme principe que la radio : pas d'interruption materielle non plus
        // pour l'infrarouge, une seule fonction de tri appelee a chaque tour.
        ['def on_ir_',                '_ir_traiter()'],
        // Bouton poussoir Grove : front montant (un declenchement par appui), une ligne par broche.
        ...BROCHES_GROVE.map(([, broche]) =>
            ['def on_grove_bouton_' + broche + '(', 'if _grove_bouton_front(' + broche + '): on_grove_bouton_' + broche + '()']),
        // Capteurs de ligne du Maqueen Lite : condition directement
        // calculable a chaque tour, comme les boutons/broches ci-dessus —
        // pas besoin d'un dispatcher dedie.
        ['def on_ml_ligne_gauche_haut(', "if _ml_ligne('gauche') == 1: on_ml_ligne_gauche_haut()"],
        ['def on_ml_ligne_gauche_bas(',  "if _ml_ligne('gauche') == 0: on_ml_ligne_gauche_bas()"],
        ['def on_ml_ligne_droit_haut(',  "if _ml_ligne('droit') == 1: on_ml_ligne_droit_haut()"],
        ['def on_ml_ligne_droit_bas(',   "if _ml_ligne('droit') == 0: on_ml_ligne_droit_bas()"],
    ];

    // ------------------------------------------
    // AFFICHAGE DE LA TRANSCRIPTION
    // ------------------------------------------
    // Les pilotes des modules Grove et des servos font plusieurs dizaines de
    // lignes et noyaient le programme de l'eleve. Ils sont replies derriere un
    // resume depliable. Le code envoye a la carte, lui, est complet : seul
    // l'affichage change.

    const pilotesOuverts = new Set();

    function afficherTranscription(code) {
        const zone = document.getElementById('code-display');
        if (!zone) return;
        if (!code) {
            zone.textContent = '# Glissez des blocs pour voir le code...';
            return;
        }
        zone.textContent = '';
        const motif = /# >>> pilote (\S+)\r?\n([\s\S]*?)\r?\n# <<< pilote \S+\r?\n?/g;
        let position = 0;
        let premier = true;
        let trouve;
        while ((trouve = motif.exec(code)) !== null) {
            // Un resume replie occupe deja sa propre ligne : les sauts de ligne
            // qui l'entouraient dans le code sont donc en trop a l'affichage.
            let avant = resserrer(code.slice(position, trouve.index));
            if (!premier) avant = avant.replace(/^\n+/, '\n');
            avant = avant.replace(/\n+$/, '');
            if (avant) zone.appendChild(document.createTextNode(avant));
            zone.appendChild(replierPilote(trouve[1], trouve[2]));
            premier = false;
            position = trouve.index + trouve[0].length;
        }
        let reste = resserrer(code.slice(position));
        if (!premier) reste = reste.replace(/^\n+/, '\n');
        if (reste) zone.appendChild(document.createTextNode(reste));
    }

    /** Retirer un pilote laisse un trou de lignes vides : on le resserre. */
    function resserrer(texte) {
        return texte.replace(/\n{3,}/g, '\n\n');
    }

    function replierPilote(nom, corps) {
        const bloc = document.createElement('details');
        bloc.className = 'pilote-replie';
        // On garde ouvert ce que l'utilisateur avait deplie : la transcription
        // est reconstruite a chaque modification du programme.
        bloc.open = pilotesOuverts.has(nom);
        bloc.addEventListener('toggle', () => {
            if (bloc.open) pilotesOuverts.add(nom); else pilotesOuverts.delete(nom);
        });

        const resume = document.createElement('summary');
        const nbLignes = corps.split('\n').length;
        resume.textContent = 'pilote ' + nom + ' — ' + nbLignes +
                             (nbLignes > 1 ? ' lignes' : ' ligne');
        const contenu = document.createElement('div');
        contenu.className = 'pilote-corps';
        contenu.textContent = corps;

        bloc.appendChild(resume);
        bloc.appendChild(contenu);
        return bloc;
    }

    // Declaree avant usage : updatePythonCode() (appelee tout de suite plus
    // bas) la lit, avant que la section EDITION MANUELLE ne soit atteinte.
    let editionManuelleActive = false;

    /** Le code tel que les blocs le decrivent, scrutation des evenements comprise. */
    // `espace` : par defaut l'espace de travail de l'eleve ; l'aide sur un bloc
    // (voir AIDE SUR UN BLOC) passe un espace temporaire pour calculer le
    // code d'un exemple sans toucher au programme en cours.
    function genererCodeDepuisBlocs(espace) {
        let codePython = Blockly.Python.workspaceToCode(espace || window.workspace);

        const appels = GESTIONNAIRES
            .filter(([signature]) => codePython.includes(signature))
            .map(([, appel]) => appel);

        if (appels.length) {
            // L'indentation doit suivre celle du générateur Python de Blockly
            // (P.INDENT), et non une valeur écrite en dur : mélanger 4 espaces et
            // 2 espaces dans la même suite donne un IndentationError.
            const boucles = /^([ \t]*)while True:[ \t]*$/gm;
            if (boucles.test(codePython)) {
                boucles.lastIndex = 0;
                // Toutes les boucles infinies reçoivent la scrutation, pas
                // seulement la première : sinon un programme à deux boucles
                // ignorerait les boutons dans l'une d'elles.
                codePython = codePython.replace(boucles, (ligne, marge) =>
                    ligne + '\n' + appels.map(a => marge + P.INDENT + a).join('\n'));
            } else {
                codePython += '\n# --- Boucle des événements (générée automatiquement) ---\n' +
                    'while True:\n' +
                    appels.map(a => P.INDENT + a).join('\n') + '\n' +
                    P.INDENT + 'sleep(100)\n';
            }
        }
        return codePython;
    }

    /**
     * Met a jour tout ce qui depend du code actuellement actif — qu'il vienne
     * des blocs ou d'une saisie manuelle (voir la section EDITION MANUELLE
     * plus bas) : la variable globale que lisent le simulateur et les
     * telechargements, le panneau Grove et le porte-broches A+B.
     */
    function definirCodeActuel(codePython) {
        window.currentPythonCode = codePython;

        if (panneauGrovePret) rafraichirPanneauGrove();
        if (panneauMaqueenPret) rafraichirPanneauMaqueen();
        if (panneauKitrobotPret) rafraichirPanneauKitrobot();
        if (panneauLidarPret) rafraichirPanneauLidar();
        if (panneauMaqueenLitePret) rafraichirPanneauMaqueenLite();

        const wrapAB = document.getElementById('wrap-ab');
        if (wrapAB) {
            wrapAB.style.display =
                (codePython.includes('button_a.is_pressed() and button_b.is_pressed()') ||
                 codePython.includes('_ab()')) ? 'flex' : 'none';
        }
    }

    /**
     * Un bloc « conteneur » (au démarrage, répéter indéfiniment, tous les
     * "lorsque ..." y compris radio_quand_recu) est légitimement seul en
     * haut de l'espace de travail : son utilité vient de son contenu (DO),
     * pas d'être accroché à un autre bloc. La plupart n'ont structurellement
     * ni previousConnection ni outputConnection (ils ne PEUVENT pas être
     * accrochés) — seul `boucle_infinie` fait exception (il a les deux,
     * pour pouvoir en théorie être chaîné) et doit donc être ajouté à la
     * main plutôt que déduit par la structure.
     */
    function estContainerLegitime(bloc) {
        return (!bloc.previousConnection && !bloc.outputConnection) || bloc.type === 'boucle_infinie';
    }

    /**
     * Un bloc posé sur l'espace de travail mais pas accroché à un conteneur
     * légitime (déposé seul, ou détaché d'une pile existante) ne fait rien :
     * il n'apparaissait avant nulle part dans `Blockly.Python.workspaceToCode`
     * qu'en tête de programme (un bloc `boucle_infinie`/`lorsque_...` orphelin
     * n'a pas de code propre hors de son DO, donc rien ne s'exécutait), ce qui
     * pouvait laisser croire à tort qu'il était actif. Demandé par
     * l'utilisateur : l'afficher visuellement désactivé (grisé/hachuré,
     * rendu Blockly standard) via `setEnabled()`, qui a aussi pour effet
     * d'exclure le bloc — et tout ce qu'il contient — de la génération de
     * code (`Generator.blockToCode` saute les blocs désactivés). Un seul
     * passage sur tous les blocs (pas seulement les blocs de haut niveau) :
     * `getRootBlock()` remonte jusqu'à l'ancêtre commun quel que soit le
     * type d'emboîtement (pile "suivant", entrée d'instruction, entrée de
     * valeur), donc un bloc qui devient correctement accroché est
     * automatiquement réactivé au prochain passage, sans cas particulier.
     *
     * Ne réagit qu'aux TRANSITIONS (orphelin ↔ rattaché), pas à chaque appel :
     * un premier jet forçait `setEnabled(actif)` à chaque passage, donc sur
     * CHAQUE changement de l'espace de travail — y compris le menu contextuel
     * natif de Blockly « Activer/Désactiver le bloc », dont le clic déclenche
     * lui-même un changement, aussitôt écrasé au passage suivant. Signalé par
     * l'utilisateur : « la fonction Activer le bloc n'a pas l'air de
     * fonctionner » — en fait le clic fonctionnait bel et bien, mais ce
     * correctif le rétablissait desactivé une fraction de seconde plus tard,
     * silencieusement. Pire : un bloc correctement accroché mais désactivé À
     * LA MAIN (pour le mettre de côté sans le retirer) se retrouvait réactivé
     * de force au même titre, cassant cette fonctionnalité native de Blockly
     * pour TOUT bloc, pas seulement les orphelins. Mémoriser le dernier état
     * structurel connu de chaque bloc (`legitimeOrphelin_`, propriété posée
     * directement dessus) permet de ne forcer `setEnabled()` que lorsque cet
     * état vient de changer (accroché → détaché, ou l'inverse) ; entre deux
     * transitions, l'état choisi par l'utilisateur — via le menu contextuel —
     * reste intact.
     */
    function mettreAJourBlocsOrphelins() {
        for (const bloc of window.workspace.getAllBlocks(false)) {
            const legitime = estContainerLegitime(bloc.getRootBlock());
            const etaitLegitime = bloc.legitimeOrphelin_;
            if (etaitLegitime === undefined || legitime !== etaitLegitime) {
                bloc.setEnabled(legitime);
            }
            bloc.legitimeOrphelin_ = legitime;
        }
    }
    window.blocsOrphelinsTest = { estContainerLegitime, mettreAJourBlocsOrphelins };
    // Expose aussi pour les verifications de la reconstruction (voir plus
    // bas) : les connexions de blocs posees par programme (tests) ne
    // declenchent pas toujours le change listener qui met a jour
    // window.currentPythonCode, contrairement a un vrai glisser-deposer.
    window.genererCodeTest = genererCodeDepuisBlocs;

    function updatePythonCode() {
        mettreAJourBlocsOrphelins();
        const codePython = genererCodeDepuisBlocs();
        // Pendant l'edition manuelle, les blocs restent geles (voile-blocs-figes)
        // donc ce listener ne devrait pas se declencher — filet de securite au
        // cas ou un evenement de workspace echapperait au gel.
        if (editionManuelleActive) return;
        definirCodeActuel(codePython);
        afficherTranscription(codePython);
    }
    window.workspace.addChangeListener(updatePythonCode);
    updatePythonCode();

    // ------------------------------------------
    // ANNULER / REFAIRE
    // ------------------------------------------
    // Blockly gere deja sa propre pile annuler/refaire (et les raccourcis
    // clavier Ctrl+Z / Ctrl+Maj+Z) ; ces deux boutons ne font qu'exposer
    // `workspace.undo()` dans la barre d'outils, avec le meme grisage que
    // les autres boutons desactives (`disabled`, pas la classe `.inactif`
    // qui sert aux boutons a bascule comme le theme).
    const boutonAnnuler = document.getElementById('btn-annuler');
    const boutonRefaire = document.getElementById('btn-refaire');
    function mettreAJourAnnulerRefaire() {
        if (boutonAnnuler) boutonAnnuler.disabled = window.workspace.getUndoStack().length === 0;
        if (boutonRefaire) boutonRefaire.disabled = window.workspace.getRedoStack().length === 0;
    }
    // `workspace.undo()` déclenche bien le change listener général, mais
    // celui-ci s'exécute avant que la pile inverse (refaire) ne soit à jour :
    // constaté en testant un aller-retour annuler/refaire complet, où le
    // bouton restait grisé à tort. On rafraîchit donc aussi explicitement
    // juste après l'appel, en plus du change listener pour les autres cas
    // (glisser un bloc, etc.).
    if (boutonAnnuler) boutonAnnuler.addEventListener('click', () => {
        window.workspace.undo(false);
        mettreAJourAnnulerRefaire();
    });
    if (boutonRefaire) boutonRefaire.addEventListener('click', () => {
        window.workspace.undo(true);
        mettreAJourAnnulerRefaire();
    });
    window.workspace.addChangeListener(mettreAJourAnnulerRefaire);
    mettreAJourAnnulerRefaire();

    // ------------------------------------------
    // ÉDITION MANUELLE DU CODE
    // ------------------------------------------
    // Blockly sait transformer des blocs en Python, jamais l'inverse de façon
    // fiable : du code tapé à la main ne peut donc pas revenir en blocs. Le
    // compromis retenu est un mode exclusif — soit les blocs pilotent le code
    // (comme avant), soit une saisie manuelle le remplace entièrement, jamais
    // les deux en même temps. « Revenir aux blocs » abandonne la saisie et
    // resynchronise sur ce que les blocs décrivent à cet instant.

    const btnEditerCode = document.getElementById('btn-editer-code');
    const zoneCodeAffichage = document.getElementById('code-display');
    const zoneCodeTexte = document.getElementById('code-edit');
    const banniereEdition = document.getElementById('banniere-edition-code');
    const voileBlocsFiges = document.getElementById('voile-blocs-figes');

    function entrerEditionManuelle() {
        editionManuelleActive = true;
        zoneCodeAffichage.style.display = 'none';
        zoneCodeTexte.classList.add('visible');
        zoneCodeTexte.value = window.currentPythonCode;
        banniereEdition.classList.add('visible');
        voileBlocsFiges.classList.add('visible');
        btnEditerCode.textContent = '↩ Revenir aux blocs';
        btnEditerCode.classList.add('actif');
        btnEditerCode.title = 'Abandonner la saisie manuelle et revenir au code généré par les blocs';
        zoneCodeTexte.focus();
    }

    function sortirEditionManuelle() {
        editionManuelleActive = false;
        zoneCodeTexte.classList.remove('visible');
        zoneCodeAffichage.style.display = '';
        banniereEdition.classList.remove('visible');
        voileBlocsFiges.classList.remove('visible');
        btnEditerCode.textContent = '✎ Éditer';
        btnEditerCode.classList.remove('actif');
        btnEditerCode.title = 'Saisir du code MicroPython à la main';

        const codePython = genererCodeDepuisBlocs();
        definirCodeActuel(codePython);
        afficherTranscription(codePython);
    }

    if (btnEditerCode) {
        btnEditerCode.addEventListener('click', () => {
            if (editionManuelleActive) sortirEditionManuelle(); else entrerEditionManuelle();
        });
    }
    if (zoneCodeTexte) {
        zoneCodeTexte.addEventListener('input', () => definirCodeActuel(zoneCodeTexte.value));
    }

    // Expose pour les verifications : taper dans un textarea ne se simule pas
    // depuis la console comme un clic.
    window.editionCodeTest = {
        activer: entrerEditionManuelle,
        desactiver: sortirEditionManuelle,
        estActif: () => editionManuelleActive,
        saisir: texte => { zoneCodeTexte.value = texte; definirCodeActuel(texte); }
    };

    // ------------------------------------------
    // NOUVEAU PROJET — menu "Fichier"
    // ------------------------------------------
    // Demande de l'utilisateur. Efface les blocs actuels et recharge l'espace
    // de depart (« au démarrage » + « répéter indéfiniment »), comme au tout
    // premier chargement de la page — confirmation prealable car rien n'est
    // jamais sauvegarde automatiquement (voir aussi la confirmation de
    // fermeture juste apres, meme raison).
    const nouveauProjetBtn = document.getElementById('nouveau-projet-btn');
    if (nouveauProjetBtn) {
        nouveauProjetBtn.addEventListener('click', () => {
            const confirme = window.confirm(
                'Créer un nouveau projet ? Le programme actuel sera perdu ' +
                '(téléchargez-le avant si vous voulez le garder).'
            );
            if (!confirme) return;
            if (editionManuelleActive) sortirEditionManuelle();
            window.workspace.clear();
            window.workspace.clearUndo();
            chargerEspaceDeDepart();
            if (typeof window.montageRestaurer === 'function') window.montageRestaurer(null);   // modules a nouveau ranges seuls
            definirNomFichier('');
            afficherEtat('Nouveau projet créé.', false);
            // L'eleve nomme tout de suite son projet (fenetre de bandeau.js), comme la version Arduino R4 ; Annuler le
            // laisse sans nom (le nom sera demande au premier bloc pose).
            if (window.demanderNomProgramme) {
                window.demanderNomProgramme('Nouveau projet', 'Comment s\'appelle votre nouveau projet ?', '', true)
                    .then(nom => { if (nom) definirNomFichier(nom); });
            }
        });
    }

    // ------------------------------------------
    // CONFIRMATION A LA FERMETURE DE L'ONGLET/FENETRE
    // ------------------------------------------
    // Demande de l'utilisateur : « Etes-vous sûr ? » avant de fermer l'appli.
    // Aucune sauvegarde automatique (le programme est perdu au rechargement,
    // voir readme.txt) : ce filet de securite couvre la fermeture de
    // l'onglet/fenetre, le rechargement (F5) et toute navigation qui quitte
    // la page. Les navigateurs modernes ignorent le texte passe ici et
    // affichent systematiquement leur propre message generique (« Quitter
    // le site ? »/« Leave site? »), par securite — pour empecher un site de
    // faire croire a un faux message trompeur — donc le texte exact demande
    // par l'utilisateur ne peut pas s'afficher tel quel, seul le PRINCIPE
    // d'une confirmation est reglable ici.
    window.addEventListener('beforeunload', (evenement) => {
        if (window.CHANGEMENT_LANGUE) return;   // changement de langue : le programme est garde (langue.js)
        evenement.preventDefault();
        evenement.returnValue = '';
    });

    // ==========================================
    // RECONSTRUCTION DE BLOCS DEPUIS UN FICHIER GÉNÉRÉ PAR CETTE APPLI
    // ==========================================
    // Demande de l'utilisateur : « je veux pouvoir reconstruire les fichiers
    // générés par l'appli » — portée volontairement limitée à CES fichiers-là
    // (pas du Python arbitraire, voir la discussion qui a précédé cette
    // fonctionnalité) : chaque export porte désormais une signature en
    // première ligne, qui déclenche une tentative de reconstruction à
    // l'import. Sans elle (fichier étranger, ou trop ancien), comportement
    // inchangé : édition manuelle directe.
    //
    // Principe : `window.analyserCodePython()` (Brython, index.html) rend le
    // texte importé sous forme d'arbre syntaxique (module `ast` standard,
    // jamais de regex sur le texte — un commentaire ou une indentation
    // différente ne doit pas faire échouer l'analyse). Ce module JS parcourt
    // ensuite cet arbre et tente de faire correspondre chaque instruction/
    // expression à l'un des blocs de ce projet, en s'appuyant sur le fait que
    // CHAQUE générateur (voir plus haut, `P.forBlock[...]`) produit un motif
    // Python fixe et déterministe — jamais deux formulations différentes pour
    // le même bloc. C'est ce qui rend la reconstruction possible : impossible
    // pour du Python quelconque (plusieurs écritures valides n'ont pas de
    // bloc unique correspondant), réaliste seulement parce qu'on sait à
    // l'avance exactement ce que nos propres générateurs produisent.
    //
    // Couverture volontairement partielle : reconnaître les 165 blocs de ce
    // projet un par un est un chantier qui dépasse largement une seule passe
    // (voir l'ampleur déjà mesurée dans le fichier de suivi Excel). Tout ce
    // qui n'est pas encore reconnu retombe sur un bloc générique "code
    // personnalisé" qui garde le fragment Python d'origine tel quel — jamais
    // d'échec silencieux, jamais de code perdu, juste un bloc de moins que
    // l'idéal. La liste de ce qui EST couvert aujourd'hui est documentée
    // dans ETAT_DU_PROJET.md et PROMPT_RECREATION.md.

    const SIGNATURE_MARQUEUR = '# --BLOCKLY-MICROBIT-V2--';
    const SIGNATURE_EXPORT = SIGNATURE_MARQUEUR +
        ' genere par cette appli : reconstruction automatique possible a l\'import\n';
    // Place des modules deplaces dans la simulation (montage.js, nov. 2026) : une ligne de commentaire juste apres la
    // signature, ignoree par la carte, relue a l'import (importerCodeTexte).
    const MOTIF_MONTAGE = /^# montage : (\{.*\})\s*$/m;
    // Plan de la vue Reseau (reseau-vue.js, nov. 2026) : ligne « # reseau : {...} » juste apres celle du montage.
    const commentaireMontage = () => (typeof window.montageCommentaire === 'function' ? window.montageCommentaire() : '') +
        (window.EB_reseauVue ? window.EB_reseauVue.commentaire() : '');

    // ------------------------------------------
    // Bloc de repli : "code personnalisé" (instruction) et son équivalent
    // pour une expression, utilisés partout où l'arbre importé ne correspond
    // à aucun motif reconnu. Une simple boîte de texte, générée telle quelle.
    // ------------------------------------------
    Blockly.Blocks['code_brut'] = { init: function() {
        this.appendDummyInput().appendField("code")
            .appendField(new Blockly.FieldTextInput(''), 'CODE');
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#5b5b5b');
        this.setTooltip("Fragment de code importé que cette appli ne sait pas encore " +
            "reconvertir en blocs. Le texte Python est conservé tel quel : rien n'est perdu, " +
            "ce fragment se comportera exactement comme dans le fichier importé.");
    }};
    P.forBlock['code_brut'] = function(block) {
        return (block.getFieldValue('CODE') || 'pass') + '\n';   // vide : « pass », sinon bloc Python sans corps
    };

    Blockly.Blocks['expression_brute'] = { init: function() {
        this.appendDummyInput().appendField("(")
            .appendField(new Blockly.FieldTextInput(''), 'CODE')
            .appendField(")");
        this.setOutput(true, null);
        this.setColour('#5b5b5b');
        this.setTooltip("Expression importée que cette appli ne sait pas encore reconvertir " +
            "en blocs — le texte Python d'origine est conservé tel quel.");
    }};
    P.forBlock['expression_brute'] = function(block) {
        return [block.getFieldValue('CODE') || '0', P.ORDER_ATOMIC];
    };

    // ------------------------------------------
    // Aides bas niveau sur l'arbre JSON produit par ast_vers_json (Brython)
    // ------------------------------------------
    function estAppel(noeud, nomAttendu) {
        // Appel du style `nom(...)` — func est un Name direct.
        return noeud && noeud._type === 'Call' && noeud.func && noeud.func._type === 'Name' &&
               (!nomAttendu || noeud.func.id === nomAttendu);
    }
    function estAppelAttribut(noeud, objetAttendu, methodeAttendue) {
        // Appel du style `objet.methode(...)`.
        return noeud && noeud._type === 'Call' && noeud.func && noeud.func._type === 'Attribute' &&
               noeud.func.value && noeud.func.value._type === 'Name' &&
               (!objetAttendu || noeud.func.value.id === objetAttendu) &&
               (!methodeAttendue || noeud.func.attr === methodeAttendue);
    }
    /** Retire un habillage `str(...)` s'il est present, sinon renvoie le noeud tel quel. */
    function sansStr(noeud) {
        if (estAppel(noeud, 'str') && noeud.args.length === 1) return noeud.args[0];
        return noeud;
    }
    function valeurConstante(noeud) {
        return noeud && noeud._type === 'Constant' ? noeud.value : undefined;
    }
    /**
     * Certains champs "broche" (servo_angle, kitrobot_definir_ultrason...)
     * ont des valeurs d'option ("pin0", "pin1"...) séparées sans guillemets
     * dans le générateur — ce sont donc des identifiants Python nus (noeud
     * `Name`) une fois importés, pas des chaînes littérales (`Constant`).
     * Vérifié en comparant le code réellement généré par ces blocs, pas
     * deviné depuis la lecture du générateur seule (une première version
     * de ce fichier s'était trompée sur ce point précis).
     */
    function identifiantNom(noeud) {
        return noeud && noeud._type === 'Name' ? noeud.id : undefined;
    }

    /** L'inverse exact de conditionBouton() (voir plus haut) : trois motifs fixes. */
    function inverserConditionBouton(noeud) {
        const estPressA = n => n && n._type === 'Call' && n.func && n.func._type === 'Attribute' &&
            n.func.value && n.func.value._type === 'Name' && n.func.value.id === 'button_a' && n.func.attr === 'is_pressed';
        const estPressB = n => n && n._type === 'Call' && n.func && n.func._type === 'Attribute' &&
            n.func.value && n.func.value._type === 'Name' && n.func.value.id === 'button_b' && n.func.attr === 'is_pressed';
        if (estPressA(noeud)) return 'a';
        if (estPressB(noeud)) return 'b';
        if (noeud && noeud._type === 'BoolOp' && noeud.op && noeud.op._type === 'And' &&
            noeud.values && noeud.values.length === 2 &&
            estPressA(noeud.values[0]) && estPressB(noeud.values[1])) return 'ab';
        return null;
    }

    // ------------------------------------------
    // Reconstruction des EXPRESSIONS (valeurs) — table + cas particuliers
    // ------------------------------------------
    /** Blocs "litteraux" natifs de Blockly, pour un Constant Python. */
    function reconstruireLitteral(noeud) {
        const v = valeurConstante(noeud);
        if (typeof v === 'number') return { type: 'math_number', fields: { NUM: String(v) } };
        if (typeof v === 'string') return { type: 'text', fields: { TEXT: v } };
        if (typeof v === 'boolean') return { type: 'logic_boolean', fields: { BOOL: v ? 'TRUE' : 'FALSE' } };
        return null;
    }

    const OP_ARITH = { Add: 'ADD', Sub: 'MINUS', Mult: 'MULTIPLY', Div: 'DIVIDE' };
    const OP_COMPARE = { Eq: 'EQ', NotEq: 'NEQ', Lt: 'LT', LtE: 'LTE', Gt: 'GT', GtE: 'GTE' };
    const OP_BOOL = { And: 'AND', Or: 'OR' };

    /** Appels Python `nom(...)` -> bloc de valeur, pour les blocs les plus simples. */
    const APPELS_VALEUR_SIMPLES = {
        // fonction Python : [type de bloc, [ordre des ENTREES de valeur (une seule ici, ou aucune)]]
        'abs': ['math_absolue', ['NUM']],
        '_mq_distance': ['maqueen_distance', []],
        '_ml_distance': ['maqueenlite_distance', []],
        '_grove_distance_cm': ['grove_ultrason_cm', []],
        '_grove_distance_pouces': ['grove_ultrason_pouces', []],
    };
    /** Idem, mais le premier argument est un CHAMP texte (menu deroulant), pas une valeur. */
    const APPELS_VALEUR_AVEC_CHAMP = {
        '_mq_ligne_etat': ['maqueen_ligne_etat', 'CAPTEUR'],
        '_mq_ligne_valeur': ['maqueen_ligne_valeur', 'CAPTEUR'],
        '_ml_ligne': ['maqueenlite_ligne', 'COTE'],
    };

    function reconstruireExpression(noeud) {
        if (!noeud) return { type: 'logic_null' };

        const litteral = reconstruireLitteral(noeud);
        if (litteral) return litteral;

        // Avant les cas generiques : `_ia_qr_texte` n'est pas une variable, `_ia_dernier[...] == "x"`
        // n'est pas une simple comparaison.
        const ia = reconstruireExpressionIA(noeud);
        if (ia) return ia;
        const grove = reconstruireExpressionGrove(noeud);
        if (grove) return grove;

        if (noeud._type === 'Name') {
            // Variable Blockly : le nom sert aussi d'identifiant Blockly, une
            // variable de meme nom deja existante est reutilisee sinon creee.
            try {
                window.workspace.createVariable(noeud.id);
            } catch (erreur) { /* deja existante : tant mieux */ }
            return { type: 'variables_get', fields: { VAR: { name: noeud.id } } };
        }

        if (noeud._type === 'BinOp' && OP_ARITH[noeud.op._type]) {
            return { type: 'math_arithmetic', fields: { OP: OP_ARITH[noeud.op._type] },
                inputs: { A: { block: reconstruireExpression(noeud.left) },
                          B: { block: reconstruireExpression(noeud.right) } } };
        }
        if (noeud._type === 'Compare' && noeud.ops.length === 1 && OP_COMPARE[noeud.ops[0]._type]) {
            return { type: 'logic_compare', fields: { OP: OP_COMPARE[noeud.ops[0]._type] },
                inputs: { A: { block: reconstruireExpression(noeud.left) },
                          B: { block: reconstruireExpression(noeud.comparators[0]) } } };
        }
        if (noeud._type === 'BoolOp' && OP_BOOL[noeud.op._type] && noeud.values.length === 2) {
            return { type: 'logic_operation', fields: { OP: OP_BOOL[noeud.op._type] },
                inputs: { A: { block: reconstruireExpression(noeud.values[0]) },
                          B: { block: reconstruireExpression(noeud.values[1]) } } };
        }
        if (noeud._type === 'UnaryOp' && noeud.op._type === 'Not') {
            return { type: 'logic_negate', inputs: { BOOL: { block: reconstruireExpression(noeud.operand) } } };
        }
        // Un nombre negatif ("-100") n'est PAS un Constant negatif en Python :
        // c'est un UnaryOp(USub) enveloppant un Constant positif. Sans ce cas,
        // -100 tombait dans le repli generique (verifie sur un round-trip reel).
        if (noeud._type === 'UnaryOp' && noeud.op._type === 'USub' &&
            typeof valeurConstante(noeud.operand) === 'number') {
            return { type: 'math_number', fields: { NUM: String(-valeurConstante(noeud.operand)) } };
        }

        const boutonExpr = inverserConditionBouton(noeud);
        if (boutonExpr) return { type: 'bouton_est_appuye', fields: { BOUTON: boutonExpr } };

        if (estAppelAttribut(noeud, 'accelerometer', 'get_strength') && noeud.args.length === 0) {
            return { type: 'capteur_acceleration', fields: { AXIS: 'strength' } };
        }
        if (noeud._type === 'Call' && noeud.func._type === 'Attribute' &&
            noeud.func.value && noeud.func.value._type === 'Name' && noeud.func.value.id === 'accelerometer' &&
            /^get_[xyz]$/.test(noeud.func.attr) && noeud.args.length === 0) {
            return { type: 'capteur_acceleration', fields: { AXIS: noeud.func.attr.slice(4) } };
        }
        if (estAppelAttribut(noeud, 'display', 'read_light_level') && noeud.args.length === 0) {
            return { type: 'capteur_luminosite' };
        }

        if (noeud._type === 'Call' && noeud.func._type === 'Name') {
            const nomFonction = noeud.func.id;
            if (APPELS_VALEUR_SIMPLES[nomFonction]) {
                const [typeBloc, entrees] = APPELS_VALEUR_SIMPLES[nomFonction];
                const inputs = {};
                entrees.forEach((nomEntree, i) => {
                    inputs[nomEntree] = { block: reconstruireExpression(noeud.args[i]) };
                });
                return { type: typeBloc, inputs };
            }
            // _grove_potentiometre(pinX, "unite"), _grove_lumiere(pinX, "unite") : broche nue et unite en texte.
            const AVEC_UNITE = { '_grove_potentiometre': 'grove_potentiometre', '_grove_lumiere': 'grove_lumiere' };
            if (AVEC_UNITE[nomFonction] && noeud.args.length === 2 &&
                identifiantNom(noeud.args[0]) !== undefined && typeof valeurConstante(noeud.args[1]) === 'string') {
                return { type: AVEC_UNITE[nomFonction], fields: { BROCHE: identifiantNom(noeud.args[0]), UNITE: valeurConstante(noeud.args[1]) } };
            }
            // _grove_bouton(pinX), _grove_pir(pinX) : une broche nue.
            const SUR_BROCHE = { '_grove_bouton': 'grove_bouton_appuye', '_grove_pir': 'grove_pir' };
            if (SUR_BROCHE[nomFonction] && noeud.args.length === 1 && identifiantNom(noeud.args[0]) !== undefined) {
                return { type: SUR_BROCHE[nomFonction], fields: { BROCHE: identifiantNom(noeud.args[0]) } };
            }
            if (APPELS_VALEUR_AVEC_CHAMP[nomFonction] && noeud.args.length === 1) {
                const [typeBloc, nomChamp] = APPELS_VALEUR_AVEC_CHAMP[nomFonction];
                const v = valeurConstante(noeud.args[0]);
                if (typeof v === 'string') return { type: typeBloc, fields: { [nomChamp]: v } };
            }
        }

        // Repli : rien reconnu. `_source` (voir _ast_vers_json, index.html)
        // porte le texte Python EXACT de ce noeud, jamais un texte reconstruit.
        return { type: 'expression_brute', fields: { CODE: noeud._source || '0' } };
    }

    // ------------------------------------------
    // Reconstruction des INSTRUCTIONS — table + cas particuliers
    // ------------------------------------------
    /** `nom(champ_texte, valeur)` -> bloc, le plus frequent des motifs. */
    const APPELS_INSTRUCTION_CHAMP_VALEUR = {
        '_mq_moteur': ['maqueen_moteur', 'COTE', 'VITESSE'],
        '_ml_moteur': ['maqueenlite_moteur', 'COTE', 'VITESSE'],
    };
    /** `nom(valeur)` -> bloc, une seule entree de valeur. */
    const APPELS_INSTRUCTION_VALEUR = {
        '_lidar_distance_evitement': ['lidar_distance_evitement', 'DISTANCE'],
    };
    /** `nom()` -> bloc, aucun argument. */
    const APPELS_INSTRUCTION_SIMPLES = {
        '_lidar_acquerir': 'lidar_acquerir',
    };
    /** `nom(champ1, champ2)` -> bloc, deux champs litteraux (pas des valeurs). */

    /**
     * Tente de faire correspondre l'instruction en tete de `liste[i]` (et
     * eventuellement les suivantes) a un bloc connu. Renvoie soit
     * {bloc, consommees} (bloc JSON Blockly + nombre d'instructions
     * absorbees, au moins 1), soit null si rien ne correspond ici — auquel
     * cas l'appelant retombe sur le bloc "code personnalisé" générique.
     */
    function reconstruireInstructionUnique(liste, i) {
        const n = liste[i];

        // ---- import X / from Y import * : pur passe-partout, jamais posé
        // par l'utilisateur lui-même — chaque bloc qui en a besoin
        // réinjecte lui-même son import (importerMicrobit(), importerModule(),
        // piloteXxx()...) dès qu'on le repose. L'afficher comme un bloc
        // "code personnalisé" ne ferait qu'encombrer le haut du programme
        // reconstruit sans rien apporter — `bloc: null` fait sauter
        // l'instruction plutôt que de générer un bloc pour elle (voir
        // reconstruireListeInstructions). ----
        if (n._type === 'Import' || n._type === 'ImportFrom') {
            return { bloc: null, consommees: 1 };
        }
        // ---- pass : ecrit par le generateur pour un corps de bloc VIDE (« lorsque… » sans
        // rien dedans, « si » vide) ; un corps vide le redonne tout seul. ----
        if (n._type === 'Pass') {
            return { bloc: null, consommees: 1 };
        }

        // ---- Assign : reset_chrono, kitrobot_definir_ultrason ----
        if (n._type === 'Assign' && n.targets.length === 1) {
            const cible = n.targets[0];
            // _grove_objets["pca9685"] = _PiloteServos(0x7F ou 0x40) : bloc « initialiser le pilote 16 servos ».
            if (cible._type === 'Subscript' && cible.value._type === 'Name' && cible.value.id === '_grove_objets' &&
                valeurConstante(cible.slice) === 'pca9685' && estAppel(n.value, '_PiloteServos') && n.value.args.length === 1 &&
                (valeurConstante(n.value.args[0]) === 0x7F || valeurConstante(n.value.args[0]) === 0x40)) {
                return { bloc: { type: 'grove_pca_init', fields: { ADRESSE: valeurConstante(n.value.args[0]) === 0x40 ? '0x40' : '0x7F' } },
                         consommees: 1 };
            }
            // _grove_objets["oled"] = _EcranOLED() : bloc « initialiser l'ecran OLED ».
            if (cible._type === 'Subscript' && cible.value._type === 'Name' && cible.value.id === '_grove_objets' &&
                valeurConstante(cible.slice) === 'oled' && estAppel(n.value, '_EcranOLED')) {
                return { bloc: { type: 'grove_oled_init' }, consommees: 1 };
            }
            if (cible._type === 'Name' && cible.id === '_timer_start' &&
                estAppel(n.value, 'running_time')) {
                return { bloc: { type: 'reset_chrono' }, consommees: 1 };
            }
            if (cible._type === 'Subscript' && cible.value._type === 'Name' &&
                cible.value.id === '_KB_BROCHES' && valeurConstante(cible.slice) === 'ultrason') {
                const broche = identifiantNom(n.value);
                if (broche !== undefined) {
                    return { bloc: { type: 'kitrobot_definir_ultrason', fields: { BROCHE: broche } }, consommees: 1 };
                }
            }
            return null;
        }

        if (n._type !== 'Expr') return null;
        const appel = n.value;

        // ---- _ia_traiter(), _radio_traiter(), _ir_traiter() : scrutation injectee
        // automatiquement en tete de « répéter indéfiniment » (voir GESTIONNAIRES),
        // jamais posee par l'utilisateur : sautee, comme les imports. ----
        if (appel._type === 'Call' && appel.func._type === 'Name' && appel.args.length === 0 &&
            ['_ia_traiter', '_radio_traiter', '_ir_traiter'].includes(appel.func.id)) {
            return { bloc: null, consommees: 1 };
        }

        // ---- pinX.set_touch_mode(pinX.CAPACITIVE) : pur passe-partout
        // injecte automatiquement par lorsque_broche/broche_est_pressee
        // (voir activerToucheCapacitive plus haut), jamais pose par
        // l'utilisateur lui-meme - meme traitement que les imports
        // (bloc: null) : sauter l'instruction plutot que de generer un
        // bloc "code personnalisé" pour elle. ----
        if (estAppelAttribut(appel, null, 'set_touch_mode') && appel.args.length === 1 &&
            ['pin0', 'pin1', 'pin2'].includes(appel.func.value.id) &&
            appel.args[0]._type === 'Attribute' && appel.args[0].value._type === 'Name' &&
            appel.args[0].value.id === appel.func.value.id && appel.args[0].attr === 'CAPACITIVE') {
            return { bloc: null, consommees: 1 };
        }

        // ---- Deuxieme lot Grove : barre de LED, horloge, pilote 16 servos ----
        let mg;
        if ((mg = appelMethodeGrove(appel, '_grove_barre')) && mg[2].length === 2 &&
            identifiantNom(mg[2][0]) !== undefined && identifiantNom(mg[2][1]) !== undefined) {
            const port = identifiantNom(mg[2][0]) + ', ' + identifiantNom(mg[2][1]);
            if (mg[0] === 'niveau' && mg[1].length === 1) {
                return { bloc: { type: 'grove_barre_niveau', fields: { PORT: port },
                                 inputs: { NIVEAU: { block: reconstruireExpression(mg[1][0]) } } }, consommees: 1 };
            }
            if (mg[0] === 'led' && mg[1].length === 2 && (valeurConstante(mg[1][1]) === 0 || valeurConstante(mg[1][1]) === 1)) {
                return { bloc: { type: 'grove_barre_led', fields: { PORT: port, ETAT: String(valeurConstante(mg[1][1])) },
                                 inputs: { LED: { block: reconstruireExpression(mg[1][0]) } } }, consommees: 1 };
            }
        }
        if ((mg = appelMethodeGrove(appel, '_grove_rtc')) && mg[0] === 'regler' && mg[1].length === 6) {
            const noms = ['ANNEE', 'MOIS', 'JOUR', 'HEURE', 'MINUTE', 'SECONDE'], inputs = {};
            noms.forEach((nom, i) => { inputs[nom] = { block: reconstruireExpression(mg[1][i]) }; });
            return { bloc: { type: 'grove_rtc_regler', inputs }, consommees: 1 };
        }
        if ((mg = appelMethodeGrove(appel, '_grove_servos')) && mg[1].length === 2 && (mg[0] === 'angle' || mg[0] === 'continu')) {
            return { bloc: { type: mg[0] === 'angle' ? 'grove_pca_angle' : 'grove_pca_continu', inputs: {
                VOIE: { block: reconstruireExpression(mg[1][0]) },
                [mg[0] === 'angle' ? 'ANGLE' : 'VITESSE']: { block: reconstruireExpression(mg[1][1]) } } }, consommees: 1 };
        }

        // ---- STOP:bit : _stopbit_feu(r, o, v) avec 0 ou 1, _stopbit_led(pin0 | pin1 | pin2, 0 ou 1) ----
        // Plusieurs feux (dec. 2026) : 4e argument de _stopbit_feu = numero du feu ; _stopbit_led : broche de l'un des feux.
        if (estAppel(appel, '_stopbit_feu') && (appel.args.length === 3 || appel.args.length === 4)) {
            const etat = appel.args.slice(0, 3).map(valeurConstante).join(', ');
            const feu = numeroImport(appel.args[3]);
            if (etat === '0, 0, 0') return { bloc: { type: 'stopbit_eteindre', fields: { FEU: feu } }, consommees: 1 };
            if (['1, 0, 0', '1, 1, 0', '0, 0, 1', '0, 1, 0'].includes(etat)) {
                return { bloc: { type: 'stopbit_etat', fields: { ETAT: etat, FEU: feu } }, consommees: 1 };
            }
        }
        if (estAppel(appel, '_stopbit_led') && appel.args.length === 2) {
            // Broche cablee -> couleur (rouge, orange, vert = rang 0, 1, 2 du cablage relu dans le pilote, P0 a P2 sinon).
            const broche = identifiantNom(appel.args[0]), etat = valeurConstante(appel.args[1]);
            const k = cablagesStopbitImport.findIndex(c => c.includes(broche));
            const rang = k >= 0 ? cablagesStopbitImport[k].indexOf(broche) : -1, feu = String(k + 1);
            if (rang >= 0 && (etat === 0 || etat === 1)) {
                return { bloc: { type: 'stopbit_led', fields: { COULEUR: 'pin' + rang, ETAT: String(etat), FEU: feu } }, consommees: 1 };
            }
        }

        // ---- IoT:bit : _iot_wifi(ssid, mdp), _iot_thingspeak(cle, [v1, v2, v3]), _iot_mqtt(hote, port),
        // _iot_publier(msg, sujet), _iot_abonner(sujet) ----
        if (appel._type === 'Call' && appel.func._type === 'Name' && /^_iot_/.test(appel.func.id)) {
            const a = appel.args, e = n => ({ block: reconstruireExpression(a[n]) });
            const id = appel.func.id;
            if (id === '_iot_wifi' && a.length === 2) return { bloc: { type: 'iotbit_wifi', inputs: { SSID: e(0), MDP: e(1) } }, consommees: 1 };
            if (id === '_iot_mqtt' && a.length === 2) return { bloc: { type: 'iotbit_mqtt', inputs: { HOTE: e(0), PORT: e(1) } }, consommees: 1 };
            if (id === '_iot_publier' && a.length === 2) return { bloc: { type: 'iotbit_publier', inputs: { MSG: e(0), SUJET: e(1) } }, consommees: 1 };
            if (id === '_iot_abonner' && a.length === 1) return { bloc: { type: 'iotbit_abonner', inputs: { SUJET: e(0) } }, consommees: 1 };
            if (id === '_iot_thingspeak' && a.length === 2 && a[1]._type === 'List') {
                const inputs = { CLE: e(0) };
                a[1].elts.slice(0, 3).forEach((v, i) => { if (!(v._type === 'Constant' && v.value === null)) inputs['V' + (i + 1)] = { block: reconstruireExpression(v) }; });
                return { bloc: { type: 'iotbit_thingspeak', inputs }, consommees: 1 };
            }
        }

        // ---- LAMP:bit : _lampbit_lampe(0 ou 1) ; ACCESS:bit : _accessbit_barriere(0 ou 90), _accessbit_bip(200 ou 800, n) ----
        // Plusieurs exemplaires (dec. 2026) : numero en dernier argument (absent = 1).
        if (estAppel(appel, '_lampbit_lampe') && (appel.args.length === 1 || appel.args.length === 2)) {
            const etat = valeurConstante(appel.args[0]);
            if (etat === 0 || etat === 1) return { bloc: { type: 'lampbit_lampe', fields: { ETAT: String(etat), NUM: numeroImport(appel.args[1]) } }, consommees: 1 };
        }
        if (estAppel(appel, '_accessbit_barriere') && (appel.args.length === 1 || appel.args.length === 2)) {
            const angle = valeurConstante(appel.args[0]);
            if (angle === 0 || angle === 90) return { bloc: { type: 'accessbit_barriere', fields: { POSITION: String(angle), NUM: numeroImport(appel.args[1]) } }, consommees: 1 };
        }
        if (estAppel(appel, '_accessbit_bip') && (appel.args.length === 2 || appel.args.length === 3)) {
            const duree = valeurConstante(appel.args[0]);
            if (duree === 200 || duree === 800) {
                return { bloc: { type: 'accessbit_bip', fields: { DUREE: String(duree), NUM: numeroImport(appel.args[2]) },
                                 inputs: { NOMBRE: { block: reconstruireExpression(appel.args[1]) } } }, consommees: 1 };
            }
        }

        // ---- Premier lot Grove : _grove_buzzer / _grove_relais(pinX, 0 ou 1), _grove_buzzer_bip(pinX, duree),
        // _grove_oled().texte(texte, x, y) et _grove_oled().effacer(). ----
        if (appel._type === 'Call' && appel.func._type === 'Attribute' && estAppel(appel.func.value, '_grove_oled')) {
            if (appel.func.attr === 'effacer' && appel.args.length === 0) {
                return { bloc: { type: 'grove_oled_effacer' }, consommees: 1 };
            }
            if (appel.func.attr === 'texte' && appel.args.length === 3) {
                return { bloc: { type: 'grove_oled_texte', inputs: {
                    TEXTE: { block: reconstruireExpression(sansStr(appel.args[0])) },
                    X: { block: reconstruireExpression(appel.args[1]) },
                    Y: { block: reconstruireExpression(appel.args[2]) } } }, consommees: 1 };
            }
        }
        if (appel._type === 'Call' && appel.func._type === 'Name' && appel.args.length === 2 &&
            identifiantNom(appel.args[0]) !== undefined) {
            const broche = identifiantNom(appel.args[0]), etat = valeurConstante(appel.args[1]);
            if ((appel.func.id === '_grove_buzzer' || appel.func.id === '_grove_relais') && (etat === 0 || etat === 1)) {
                return { bloc: { type: appel.func.id === '_grove_buzzer' ? 'grove_buzzer_etat' : 'grove_relais',
                                 fields: { BROCHE: broche, ETAT: String(etat) } }, consommees: 1 };
            }
            if (appel.func.id === '_grove_buzzer_bip') {
                return { bloc: { type: 'grove_buzzer_bip', fields: { BROCHE: broche },
                                 inputs: { DUREE: { block: reconstruireExpression(appel.args[1]) } } }, consommees: 1 };
            }
        }

        // ---- attendre_temps : sleep(x) ou sleep(x * 1000) ----
        if (estAppel(appel, 'sleep') && appel.args.length === 1) {
            const arg = appel.args[0];
            if (arg._type === 'BinOp' && arg.op._type === 'Mult' && valeurConstante(arg.right) === 1000) {
                return { bloc: { type: 'attendre_temps', fields: { UNITE: 's' },
                    inputs: { TEMPS: { block: reconstruireExpression(arg.left) } } }, consommees: 1 };
            }
            return { bloc: { type: 'attendre_temps', fields: { UNITE: 'ms' },
                inputs: { TEMPS: { block: reconstruireExpression(arg) } } }, consommees: 1 };
        }

        // ---- print(x) : afficher_console ----
        if (estAppel(appel, 'print') && appel.args.length === 1 && !(appel.keywords && appel.keywords.length)) {
            return { bloc: { type: 'afficher_console', inputs: { VALEUR: { block: reconstruireExpression(appel.args[0]) } } }, consommees: 1 };
        }

        // ---- display.show/scroll/clear ----
        if (estAppelAttribut(appel, 'display', 'show') && appel.args.length === 1) {
            return { bloc: { type: 'afficher_valeur', inputs: { VALEUR: { block: reconstruireExpression(sansStr(appel.args[0])) } } }, consommees: 1 };
        }
        if (estAppelAttribut(appel, 'display', 'scroll') && appel.args.length === 1) {
            return { bloc: { type: 'faire_defiler', inputs: { VALEUR: { block: reconstruireExpression(sansStr(appel.args[0])) } } }, consommees: 1 };
        }
        if (estAppelAttribut(appel, 'display', 'clear') && appel.args.length === 0) {
            return { bloc: { type: 'effacer_ecran' }, consommees: 1 };
        }

        // ---- audio / radio (methodes d'objet) ----
        if (estAppelAttribut(appel, 'audio', 'play') && appel.args.length === 1 &&
            appel.args[0]._type === 'Attribute' && appel.args[0].value._type === 'Name' && appel.args[0].value.id === 'Sound') {
            return { bloc: { type: 'audio_jouer', fields: { SON: appel.args[0].attr } }, consommees: 1 };
        }
        if (estAppelAttribut(appel, 'audio', 'stop') && appel.args.length === 0) {
            return { bloc: { type: 'audio_arreter' }, consommees: 1 };
        }
        if (estAppelAttribut(appel, 'radio', 'on') && appel.args.length === 0) {
            return { bloc: { type: 'radio_activer' }, consommees: 1 };
        }
        if (estAppelAttribut(appel, 'radio', 'send') && appel.args.length === 1) {
            return { bloc: { type: 'radio_envoyer_texte', inputs: { MESSAGE: { block: reconstruireExpression(sansStr(appel.args[0])) } } }, consommees: 1 };
        }
        if (estAppelAttribut(appel, 'radio', 'config') && appel.keywords && appel.keywords.length === 1 &&
            appel.keywords[0].arg === 'group') {
            return { bloc: { type: 'radio_groupe', inputs: { GROUPE: { block: reconstruireExpression(appel.keywords[0].value) } } }, consommees: 1 };
        }

        // ---- servo ----
        if (estAppel(appel, '_servo_angle') && appel.args.length === 3) {
            const broche = identifiantNom(appel.args[0]);
            if (broche !== undefined) {
                return { bloc: { type: 'servo_angle', fields: { BROCHE: broche },
                    inputs: { ANGLE: { block: reconstruireExpression(appel.args[2]) } } }, consommees: 1 };
            }
        }
        if (estAppel(appel, '_servo_arreter') && appel.args.length === 2) {
            const broche = identifiantNom(appel.args[0]);
            if (broche !== undefined) return { bloc: { type: 'servo_arreter', fields: { BROCHE: broche } }, consommees: 1 };
        }

        // ---- grove_ruban_couleur : DEUX instructions consommees d'un coup ----
        // COULEUR est un CHAMP (menu deroulant, valeurs hexadecimales fixes
        // "0xRRGGBB"), pas une entree de valeur — a la difference de la
        // plupart des autres blocs Grove. Verifie en generant reellement le
        // bloc plutot que suppose : `ast` transforme un litteral hexadecimal
        // Python en un entier decimal (Constant.value), d'ou la table de
        // correspondance plutot qu'une reconversion en base 16 a la main
        // (qui ne retrouverait pas forcement la meme casse/notation).
        if (appel._type === 'Call' && appel.func._type === 'Attribute' && appel.func.attr === 'fill' &&
            estAppel(appel.func.value, '_grove_ruban') && appel.args.length === 1 &&
            estAppel(appel.args[0], '_grove_teinte') && appel.args[0].args.length === 1) {
            const suivante = liste[i + 1];
            // `_grove_ruban().show()` : l'objet ("func.value") est lui-meme
            // un appel a _grove_ruban(), pas un simple nom — estAppelAttribut
            // ne couvre que le cas "nom.methode()", d'ou la verification directe.
            const suiteValide = suivante && suivante._type === 'Expr' && suivante.value._type === 'Call' &&
                suivante.value.func._type === 'Attribute' && suivante.value.func.attr === 'show' &&
                suivante.value.args.length === 0 && estAppel(suivante.value.func.value, '_grove_ruban');
            const valeurCouleur = valeurConstante(appel.args[0].args[0]);
            const optionCouleur = COULEURS_GROVE.find(([, hex]) => Number(hex) === valeurCouleur);
            if (suiteValide && optionCouleur) {
                return { bloc: { type: 'grove_ruban_couleur', fields: { COULEUR: optionCouleur[1] } }, consommees: 2 };
            }
        }
        if (appel._type === 'Call' && appel.func._type === 'Attribute' && appel.func.attr === 'clear' &&
            estAppel(appel.func.value, '_grove_ruban') && appel.args.length === 0) {
            return { bloc: { type: 'grove_ruban_effacer' }, consommees: 1 };
        }

        // ---- appels simples par table ----
        if (appel._type === 'Call' && appel.func._type === 'Name') {
            const nomFonction = appel.func.id;
            if (APPELS_INSTRUCTION_SIMPLES[nomFonction] && appel.args.length === 0) {
                return { bloc: { type: APPELS_INSTRUCTION_SIMPLES[nomFonction] }, consommees: 1 };
            }
            if (APPELS_INSTRUCTION_VALEUR[nomFonction] && appel.args.length === 1) {
                const [typeBloc, nomEntree] = APPELS_INSTRUCTION_VALEUR[nomFonction];
                return { bloc: { type: typeBloc, inputs: { [nomEntree]: { block: reconstruireExpression(appel.args[0]) } } }, consommees: 1 };
            }
            if (APPELS_INSTRUCTION_CHAMP_VALEUR[nomFonction] && appel.args.length === 2) {
                const [typeBloc, nomChamp, nomEntree] = APPELS_INSTRUCTION_CHAMP_VALEUR[nomFonction];
                const champ = valeurConstante(appel.args[0]);
                if (typeof champ === 'string') {
                    return { bloc: { type: typeBloc, fields: { [nomChamp]: champ },
                        inputs: { [nomEntree]: { block: reconstruireExpression(appel.args[1]) } } }, consommees: 1 };
                }
            }
        }

        // ---- lidar_initialiser : ADRESSE est un nombre, MODE un identifiant
        // nu ("TRUE"/"FALSE", tel quel dans le générateur — pas de quotes) ----
        if (estAppel(appel, '_lidar_initialiser') && appel.args.length === 2) {
            const adresse = valeurConstante(appel.args[0]);
            const mode = identifiantNom(appel.args[1]);
            if (adresse !== undefined && mode !== undefined) {
                return { bloc: { type: 'lidar_initialiser', fields: { ADRESSE: String(adresse), MODE: mode } }, consommees: 1 };
            }
        }

        return null;
    }

    /** If dont le test correspond a un des blocs "si ... alors" a une seule branche. */
    function reconstruireSiSpecial(noeud) {
        if (noeud.orelse && noeud.orelse.length) return null; // ces blocs n'ont pas de "sinon"
        const boutonIf = inverserConditionBouton(noeud.test);
        if (boutonIf) return { type: 'si_bouton_appuye', fields: { BOUTON: boutonIf },
            inputs: { DO: { block: reconstruireListeInstructions(noeud.body) } } };
        if (estAppelAttribut(noeud.test, 'pin_logo', 'is_touched') && noeud.test.args.length === 0) {
            return { type: 'si_logo_touche', inputs: { DO: { block: reconstruireListeInstructions(noeud.body) } } };
        }
        if (estAppelAttribut(noeud.test, 'accelerometer', 'was_gesture') && noeud.test.args.length === 1 &&
            valeurConstante(noeud.test.args[0]) === 'shake') {
            return { type: 'si_secoue_alors', inputs: { DO: { block: reconstruireListeInstructions(noeud.body) } } };
        }
        return null;
    }

    /** `while not (<cond>): sleep(10)` -> attendre_jusqua. */
    function reconstruireAttendreJusqua(noeud) {
        if (noeud._type !== 'While') return null;
        if (!(noeud.test._type === 'UnaryOp' && noeud.test.op._type === 'Not')) return null;
        if (!(noeud.body.length === 1 && noeud.body[0]._type === 'Expr' &&
              estAppel(noeud.body[0].value, 'sleep') && noeud.body[0].value.args.length === 1 &&
              valeurConstante(noeud.body[0].value.args[0]) === 10)) return null;
        return { type: 'attendre_jusqua', inputs: { CONDITION: { block: reconstruireExpression(noeud.test.operand) } } };
    }

    /** controls_if standard (Blockly natif), y compris elif/else en cascade. */
    function reconstruireControlsIf(noeud) {
        if (noeud._type !== 'If') return null;
        const mutation = { elseIfCount: 0, hasElse: false };
        const conditions = [noeud.test];
        const branches = [noeud.body];
        let reste = noeud.orelse;
        while (reste && reste.length === 1 && reste[0]._type === 'If') {
            mutation.elseIfCount++;
            conditions.push(reste[0].test);
            branches.push(reste[0].body);
            reste = reste[0].orelse;
        }
        const inputs = {};
        conditions.forEach((cond, idx) => { inputs['IF' + idx] = { block: reconstruireExpression(cond) }; });
        branches.forEach((corps, idx) => { inputs['DO' + idx] = { block: reconstruireListeInstructions(corps) }; });
        if (reste && reste.length) {
            mutation.hasElse = true;
            inputs['ELSE'] = { block: reconstruireListeInstructions(reste) };
        }
        return { type: 'controls_if', extraState: mutation, inputs };
    }

    /** controls_whileUntil natif : while <t> / while not <t>. */
    function reconstruireControlsWhile(noeud) {
        if (noeud._type !== 'While' || (noeud.orelse && noeud.orelse.length)) return null;
        if (noeud.test._type === 'UnaryOp' && noeud.test.op._type === 'Not') {
            return { type: 'controls_whileUntil', fields: { MODE: 'UNTIL' },
                inputs: { BOOL: { block: reconstruireExpression(noeud.test.operand) },
                          DO: { block: reconstruireListeInstructions(noeud.body) } } };
        }
        return { type: 'controls_whileUntil', fields: { MODE: 'WHILE' },
            inputs: { BOOL: { block: reconstruireExpression(noeud.test) },
                      DO: { block: reconstruireListeInstructions(noeud.body) } } };
    }

    /** controls_repeat_ext natif : `for count in range(<n>): ...` (nom de variable fixe cote Blockly). */
    function reconstruireControlsRepeat(noeud) {
        if (noeud._type !== 'For') return null;
        if (!(noeud.target._type === 'Name' && /^count\d*$/.test(noeud.target.id))) return null;
        if (!estAppel(noeud.iter, 'range') || noeud.iter.args.length !== 1) return null;
        return { type: 'controls_repeat_ext',
            inputs: { TIMES: { block: reconstruireExpression(noeud.iter.args[0]) },
                      DO: { block: reconstruireListeInstructions(noeud.body) } } };
    }

    /** FunctionDef `on_xxx_yyy` -> bloc "lorsque ..." correspondant (voir GESTIONNAIRES). */
    function reconstruireGestionnaire(noeud) {
        if (noeud._type !== 'FunctionDef') return null;
        const nom = noeud.name;
        let m;
        if ((m = /^on_button_pressed_(a|b|ab)$/.exec(nom))) {
            return { type: 'lorsque_bouton', fields: { BOUTON: m[1] }, corps: noeud.body };
        }
        if ((m = /^on_gesture_(shake|up|down)$/.exec(nom))) {
            return { type: 'lorsque_geste', fields: { GESTE: m[1] }, corps: noeud.body };
        }
        if ((m = /^on_pin_(pin[012])_(touched|released)$/.exec(nom))) {
            return { type: 'lorsque_broche', fields: { BROCHE: m[1], ETAT: m[2] }, corps: noeud.body };
        }
        if ((m = /^on_sound_(LOUD|QUIET)$/.exec(nom))) {
            return { type: 'lorsque_son_detecte', fields: { SON: m[1] }, corps: noeud.body };
        }
        if ((m = /^on_logo_(touched|released)$/.exec(nom))) {
            return { type: 'lorsque_logo', fields: { ACTION: m[1] }, corps: noeud.body };
        }
        if ((m = /^on_radio_(nombre|valeur|texte)$/.exec(nom))) {
            return { type: 'radio_quand_recu', fields: { TYPE: m[1] }, corps: noeud.body };
        }
        // IA : le nom de la fonction ne garde que la classe passee par slugIA() ; on retrouve
        // son vrai nom (accents, majuscules) parmi les classes connues du panneau IA, dont
        // l'apprentissage relu dans le meme .py (lireAnnexePy passe AVANT la reconstruction).
        if ((m = /^on_grove_bouton_(pin\d+)$/.exec(nom))) {
            return { type: 'grove_bouton_lorsque', fields: { BROCHE: m[1] }, corps: noeud.body };
        }
        if (nom === 'on_ia_qr_lu') {
            return { type: 'ia_qr_lorsque_lu', fields: {}, corps: noeud.body };
        }
        if ((m = /^on_ia_(vision|son)_([a-z0-9_]+)$/.exec(nom))) {
            return { type: 'ia_lorsque_reconnu', fields: { TYPE: m[1], CLASSE: nomClasseIA(m[1], m[2]) }, corps: noeud.body };
        }
        return null;
    }

    /** Classe IA d'apres son identifiant slugIA : vrai nom si le panneau IA la connait, sinon l'identifiant. */
    function nomClasseIA(genre, identifiant) {
        const connues = typeof window.iaClassesConnues === 'function' ? window.iaClassesConnues(genre) : [];
        return connues.find(n => window.slugIA(n) === identifiant) || identifiant;
    }

    /** `_ia_dernier["vision"]`, `_ia_proba["son"]`... -> [table, genre], sinon null. */
    function lectureIA(noeud) {
        if (!noeud || noeud._type !== 'Subscript' || !noeud.value || noeud.value._type !== 'Name') return null;
        if (noeud.value.id !== '_ia_dernier' && noeud.value.id !== '_ia_proba') return null;
        const genre = valeurConstante(noeud.slice);
        return ['vision', 'son', 'qr'].includes(genre) ? [noeud.value.id, genre] : null;
    }

    /** `_fabrique().methode(args)` -> [methode, args] si le motif correspond, sinon null. */
    function appelMethodeGrove(noeud, fabrique) {
        if (!noeud || noeud._type !== 'Call' || !noeud.func || noeud.func._type !== 'Attribute') return null;
        if (!estAppel(noeud.func.value, fabrique)) return null;
        return [noeud.func.attr, noeud.args, noeud.func.value.args];
    }

    /** Expressions du deuxieme lot Grove (BMP280, SGP30, horloge) -> bloc, sinon null. */
    function reconstruireExpressionGrove(noeud) {
        let m;
        if ((m = appelMethodeGrove(noeud, '_grove_bmp280')) && m[0] === 'mesure' && typeof valeurConstante(m[1][0]) === 'string') {
            return { type: 'grove_bmp280', fields: { GRANDEUR: valeurConstante(m[1][0]) } };
        }
        if ((m = appelMethodeGrove(noeud, '_grove_sgp30')) && m[0] === 'mesure' && typeof valeurConstante(m[1][0]) === 'string') {
            return { type: 'grove_sgp30', fields: { GRANDEUR: valeurConstante(m[1][0]) } };
        }
        if ((m = appelMethodeGrove(noeud, '_grove_rtc'))) {
            if (m[0] === 'lire' && typeof valeurConstante(m[1][0]) === 'string') return { type: 'grove_rtc_lire', fields: { CHAMP: valeurConstante(m[1][0]) } };
            if (m[0] === 'texte' && m[1].length === 0) return { type: 'grove_rtc_texte' };
        }
        return null;
    }

    /** Expressions des blocs IA (generateurs de un.js, section « IA ») -> bloc, sinon null. */
    function reconstruireExpressionIA(noeud) {
        if (noeud._type === 'Name' && noeud.id === '_ia_qr_texte') return { type: 'ia_qr_texte' };
        const lecture = lectureIA(noeud);
        if (lecture && lecture[1] !== 'qr') {
            return { type: lecture[0] === '_ia_dernier' ? 'ia_derniere_classe' : 'ia_confiance', fields: { TYPE: lecture[1] } };
        }
        if (noeud._type === 'Compare' && noeud.ops.length === 1 && typeof valeurConstante(noeud.comparators[0]) === 'string') {
            const gauche = lectureIA(noeud.left), texte = valeurConstante(noeud.comparators[0]);
            if (!gauche || gauche[0] !== '_ia_dernier') return null;
            if (gauche[1] === 'qr' && noeud.ops[0]._type === 'NotEq' && texte === '') return { type: 'ia_qr_visible' };
            if (gauche[1] !== 'qr' && noeud.ops[0]._type === 'Eq') {
                return { type: 'ia_classe_est', fields: { TYPE: gauche[1], CLASSE: nomClasseIA(gauche[1], texte) } };
            }
        }
        return null;
    }

    /**
     * Convertit une liste de noeuds AST (corps d'un bloc, d'une fonction...)
     * en une chaine de blocs Blockly (chainage `next`). Essaie chaque
     * matcher d'instruction dans l'ordre ; celui qui reconnait le motif
     * indique combien d'instructions il a absorbees (1 la plupart du temps,
     * 2 pour grove_ruban_couleur). Repli sur "code personnalisé" sinon.
     */
    function reconstruireListeInstructions(liste) {
        if (!liste || !liste.length) return null;
        const blocs = [];
        let i = 0;
        while (i < liste.length) {
            let resultat = null;
            for (const matcher of [reconstruireSiSpecial, reconstruireAttendreJusqua,
                                    reconstruireControlsIf, reconstruireControlsWhile, reconstruireControlsRepeat]) {
                const r = matcher(liste[i]);
                if (r) { resultat = { bloc: r, consommees: 1 }; break; }
            }
            if (!resultat) resultat = reconstruireInstructionUnique(liste, i);
            if (!resultat) {
                // `_source` (voir _ast_vers_json, index.html) porte le texte
                // Python EXACT de cette instruction, jamais un texte reconstruit :
                // rien de perdu, ce fragment se comportera comme dans le fichier importé.
                resultat = { bloc: { type: 'code_brut', fields: { CODE: liste[i]._source || '# (instruction non reconnue)' } }, consommees: 1 };
            }
            // `bloc: null` (import reconnu, voir reconstruireInstructionUnique) :
            // omis plutôt qu'affiché en "code personnalisé" — c'est du
            // passe-partout que les générateurs réinjectent tout seuls dès
            // qu'un bloc en a besoin (importerMicrobit(), importerModule()...),
            // jamais quelque chose que l'utilisateur pose lui-même.
            if (resultat.bloc) blocs.push(resultat.bloc);
            i += resultat.consommees;
        }
        // Chainage next.
        for (let k = blocs.length - 2; k >= 0; k--) blocs[k].next = { block: blocs[k + 1] };
        return blocs[0];
    }

    /**
     * Point d'entree : transforme le texte Python importe en arbre JSON pret
     * pour `Blockly.serialization.workspaces.load()`, ou renvoie null si
     * l'analyse syntaxique elle-meme a echoue (fichier corrompu, tronque...)
     * — dans ce cas l'appelant retombe sur l'edition manuelle, comme avant
     * cette fonctionnalite.
     */
    /**
     * Retire les sections "pilote" auto-injectées (bibliothèques Maqueen,
     * Kitrobot, LiDAR, servos, modules Grove...) avant l'analyse syntaxique :
     * ce sont des dizaines voire des centaines de lignes de définitions de
     * fonctions internes, jamais posées par l'utilisateur comme des blocs —
     * les laisser passer produisait un "code personnalisé" par instruction
     * (jusqu'à 80 sur un programme de test pourtant simple), noyant le
     * résultat utile sous du bruit. Même motif que `afficherTranscription()`
     * plus haut (qui les replie à l'affichage) : les délimiteurs `# >>> pilote
     * NOM`/`# <<< pilote NOM` sont écrits par ce fichier lui-même (voir
     * `piloteServo()`, `piloteMaqueen()`...), donc fiables sur un fichier
     * réellement généré par cette appli.
     */
    function retirerPilotes(code) {
        return code.replace(/# >>> pilote \S+\r?\n[\s\S]*?\r?\n# <<< pilote \S+\r?\n?/g, '');
    }

    /**
     * Cablage des cartes Kitronik relu dans les pilotes du fichier (nov. 2026) : le bloc « cabler » n'ecrit qu'un
     * commentaire, perdu a l'analyse, mais les pilotes portent les vraies broches (_STOPBIT = (...), pinX.write_digital,
     * pin=pinY...). Renvoie les blocs « cabler » a recreer : seulement si les broches different de celles de Kitronik
     * et que le pilote n'est pas en « cablage automatique » (que l'appli retrouvera toute seule).
     */
    function cablagesDuCode(code) {
        const pilotes = {};
        code.replace(/# >>> pilote (\S+)\r?\n([\s\S]*?)\r?\n# <<< pilote \S+/g, (tout, nom, corps) => { pilotes[nom] = corps; return tout; });
        const blocs = [];
        const ajouter = (ext, champs, valeurs) => {
            const corps = pilotes[ext], c = CABLAGE_KITRONIK[ext];
            if (!corps || /cablage automatique/.test(corps) || valeurs.some(v => !v)) return;
            if (valeurs.every((v, i) => v === c.defaut[i])) return;
            const fields = {};
            champs.forEach((ch, i) => { fields[ch] = valeurs[i]; });
            blocs.push({ type: c.bloc, fields });
        };
        const lire = (ext, motif) => { const m = pilotes[ext] && motif.exec(pilotes[ext]); return m ? m.slice(1) : []; };
        // Plusieurs exemplaires (dec. 2026) : pilote a lignes « _NOM2 = (broches)   # ... » et tuple « _NOMS ». Un bloc
        // « cabler » par exemplaire, recree meme sur les broches d'origine (sinon le cablage automatique les deplacerait) ;
        // un exemplaire en cablage automatique n'en a pas besoin.
        const multi = {};
        Object.keys(pilotes).forEach(nom => {
            const base = extDeCle(nom), c = CABLAGE_KITRONIK[base];
            if (!c || !new RegExp('^_' + base.toUpperCase() + 'S = ', 'm').test(pilotes[nom])) return;
            multi[base] = true;
            const motif = new RegExp('^_' + base.toUpperCase() + '(\\d?) = \\(([^)]*)\\)(.*)$', 'gm');
            let m;
            while ((m = motif.exec(pilotes[nom]))) {
                const broches = m[2].split(',').map(x => x.trim()).filter(Boolean);
                if (/cablage automatique/.test(m[3]) || broches.length !== c.champs.length || broches.some(x => !/^pin\d+$/.test(x))) continue;
                const fields = { [base === 'stopbit' ? 'FEU' : 'NUM']: m[1] || '1' };
                c.champs.forEach((ch, i) => { fields[ch] = broches[i]; });
                blocs.push({ type: c.bloc, fields });
            }
        });
        if (!multi.stopbit) ajouter('stopbit', ['ROUGE', 'ORANGE', 'VERT'], lire('stopbit', /_STOPBIT = \((pin\d+), (pin\d+), (pin\d+)\)/));
        if (!multi.lampbit) ajouter('lampbit', ['LAMPE', 'CAPTEUR'], [lire('lampbit', /(pin\d+)\.write_digital/)[0], lire('lampbit', /return (pin\d+)\.read_analog/)[0]]);
        if (!multi.accessbit) ajouter('accessbit', ['SERVO', 'BUZZER'], [lire('accessbit', /(pin\d+)\.set_analog_period/)[0], lire('accessbit', /pin=(pin\d+)/)[0]]);
        return blocs;
    }

    // Broches de la STOP:bit pendant une reconstruction (reconstruction de « feu ... allume / eteint »).
    // Broches de chaque feu relues dans le pilote (feu 1, 2, 3) ; numero d'exemplaire en dernier argument d'un appel.
    let cablagesStopbitImport = [['pin0', 'pin1', 'pin2']];
    const numeroImport = arg => { const v = arg ? valeurConstante(arg) : 1; return v === 2 || v === 3 ? String(v) : '1'; };
    function reconstruireDepuisCode(code) {
        const cablages = cablagesDuCode(code);
        cablagesStopbitImport = [1, 2, 3].map(n => {
            const feu = new RegExp('_STOPBIT' + (n > 1 ? n : '') + ' = \\((pin\\d+), (pin\\d+), (pin\\d+)\\)').exec(code);
            return feu ? feu.slice(1) : n === 1 ? ['pin0', 'pin1', 'pin2'] : [];
        });
        const resultatJson = window.analyserCodePython(retirerPilotes(code));
        const resultat = JSON.parse(resultatJson);
        if (!resultat.ok) return null;

        const corpsModule = resultat.arbre.body;

        // Definitions de fonctions "on_xxx" (gestionnaires "lorsque ...") a
        // part, le reste (au demarrage / boucle infinie) va dans l'ordre.
        const gestionnaires = [];
        const instructionsPrincipales = [];
        for (const n of corpsModule) {
            const g = n._type === 'FunctionDef' ? reconstruireGestionnaire(n) : null;
            if (g) gestionnaires.push(g); else instructionsPrincipales.push(n);
        }

        // Scission Au demarrage / Repeter indefiniment : tout ce qui precede
        // le premier `while True:` de premier niveau est le demarrage, ce
        // while lui-meme est la boucle infinie (scrutation auto-injectee
        // retiree au passage), le reste (rare) suit la boucle.
        let indexBoucle = instructionsPrincipales.findIndex(n =>
            n._type === 'While' && valeurConstante(n.test) === true);

        const blocsPrincipaux = [];
        if (indexBoucle === -1) {
            const demarrage = { type: 'au_demarrage', x: 40, y: 40 };
            const corpsDemarrage = reconstruireListeInstructions(instructionsPrincipales);
            if (corpsDemarrage) demarrage.inputs = { DO: { block: corpsDemarrage } };
            blocsPrincipaux.push(demarrage);
        } else {
            const avant = instructionsPrincipales.slice(0, indexBoucle);
            const boucleNoeud = instructionsPrincipales[indexBoucle];
            const apres = instructionsPrincipales.slice(indexBoucle + 1);

            const demarrage = { type: 'au_demarrage', x: 40, y: 40 };
            const corpsDemarrage = reconstruireListeInstructions(avant);
            if (corpsDemarrage) demarrage.inputs = { DO: { block: corpsDemarrage } };

            // Retirer les lignes de scrutation auto-injectees (voir GESTIONNAIRES
            // plus bas dans ce fichier) : elles ne correspondent a aucun bloc,
            // ce sont nos propres blocs "lorsque ..." qui les remplacent.
            const nomsGestionnaires = new Set(gestionnaires.map(g => {
                if (g.type === 'lorsque_bouton') return 'on_button_pressed_' + g.fields.BOUTON;
                if (g.type === 'lorsque_geste') return 'on_gesture_' + g.fields.GESTE;
                if (g.type === 'lorsque_broche') return 'on_pin_' + g.fields.BROCHE + '_' + g.fields.ETAT;
                if (g.type === 'lorsque_son_detecte') return 'on_sound_' + g.fields.SON;
                if (g.type === 'lorsque_logo') return 'on_logo_' + g.fields.ACTION;
                if (g.type === 'radio_quand_recu') return 'on_radio_' + g.fields.TYPE;
                if (g.type === 'grove_bouton_lorsque') return 'on_grove_bouton_' + g.fields.BROCHE;
                return '';
            }));
            const corpsBoucleFiltre = boucleNoeud.body.filter(n => !(
                n._type === 'If' && n.test._type === 'Call' &&
                n.body.length === 1 && n.body[0]._type === 'Expr' &&
                n.body[0].value._type === 'Call' && n.body[0].value.func._type === 'Name' &&
                nomsGestionnaires.has(n.body[0].value.func.id)
            ));

            const boucle = { type: 'boucle_infinie' };
            const corpsBoucle = reconstruireListeInstructions(corpsBoucleFiltre);
            if (corpsBoucle) boucle.inputs = { DO: { block: corpsBoucle } };
            demarrage.next = { block: boucle };

            if (apres.length) {
                const suite = reconstruireListeInstructions(apres);
                if (suite) boucle.next = { block: suite };
            }
            blocsPrincipaux.push(demarrage);
        }

        // Blocs "lorsque ..." positionnes a cote, decales verticalement pour
        // ne pas se superposer.
        gestionnaires.forEach((g, idx) => {
            const bloc = { type: g.type, fields: g.fields, x: 400, y: 40 + idx * 150 };
            const corps = reconstruireListeInstructions(g.corps);
            if (corps) bloc.inputs = { DO: { block: corps } };
            blocsPrincipaux.push(bloc);
        });

        // Blocs « cabler » des cartes Kitronik en tete de « au demarrage » (cablagesDuCode).
        const demarrageReconstruit = blocsPrincipaux.find(b => b.type === 'au_demarrage');
        if (cablages.length && demarrageReconstruit) {
            const premier = demarrageReconstruit.inputs && demarrageReconstruit.inputs.DO && demarrageReconstruit.inputs.DO.block;
            cablages.forEach((b, i) => { if (cablages[i + 1]) b.next = { block: cablages[i + 1] }; });
            if (premier) cablages[cablages.length - 1].next = { block: premier };
            demarrageReconstruit.inputs = Object.assign(demarrageReconstruit.inputs || {}, { DO: { block: cablages[0] } });
        }

        return { blocks: { languageVersion: 0, blocks: blocsPrincipaux } };
    }

    // Expose pour les verifications : reconstruire un texte sans passer par
    // un vrai import de fichier (input file non simulable depuis la console).
    window.reconstructionTest = { reconstruireDepuisCode, SIGNATURE_EXPORT, SIGNATURE_MARQUEUR };

    // ------------------------------------------
    // IMPORT D'UN FICHIER .py OU .hex — menu "Fichier"
    // ------------------------------------------
    // Blockly ne sait pas transformer du Python en blocs de façon générale
    // (voir plus haut) : un fichier importé bascule donc en édition manuelle,
    // SAUF s'il porte la signature de cette appli (SIGNATURE_MARQUEUR), auquel
    // cas une reconstruction en blocs est tentée d'abord (voir ci-dessus).
    // Pour un .hex, le texte n'est pas directement le programme — c'est un
    // binaire encodé Intel hex qui embarque tout le firmware ;
    // `extraireCodeDepuisHex` (deux.js) relit sa zone système de fichiers
    // avec la même bibliothèque microbit-fs que la génération, pour en
    // ressortir `main.py`.
    function importerCodeTexte(texte, origine) {
        // Place des modules (ligne « # montage : {...} ») : relue, puis retiree du code (elle n'est pas un bloc).
        let montage = null;
        const ligneMontage = texte.match(MOTIF_MONTAGE);
        if (ligneMontage) {
            try { montage = JSON.parse(ligneMontage[1]); } catch (erreur) { montage = null; }
            texte = texte.replace(/^# montage : \{.*\}[ \t]*\r?\n?/m, '');
        }
        if (typeof window.montageRestaurer === 'function') window.montageRestaurer(montage);
        // Plan du reseau (ligne « # reseau : {...} ») : relu s'il est present, sinon le plan en cours est garde.
        const ligneReseau = texte.match(/^# reseau : (\{.*\})\s*$/m);
        if (ligneReseau) {
            try { if (window.EB_reseauVue) window.EB_reseauVue.restaurer(JSON.parse(ligneReseau[1])); } catch (erreur) { /* plan illisible : ignore */ }
            texte = texte.replace(/^# reseau : \{.*\}[ \t]*\r?\n?/m, '');
        }
        if (texte.trimStart().startsWith(SIGNATURE_MARQUEUR)) {
            try {
                const workspaceJson = reconstruireDepuisCode(texte);
                if (workspaceJson) {
                    if (editionManuelleActive) sortirEditionManuelle();
                    window.workspace.clear();
                    window.workspace.clearUndo();
                    Blockly.serialization.workspaces.load(workspaceJson, window.workspace);
                    Blockly.svgResize(window.workspace);
                    const nbBrut = window.workspace.getAllBlocks(false).filter(b => b.type === 'code_brut' || b.type === 'expression_brute').length;
                    afficherEtat(origine + ' reconstruit en blocs' +
                        (nbBrut ? ` (${nbBrut} fragment${nbBrut > 1 ? 's' : ''} non reconnu${nbBrut > 1 ? 's' : ''}, en gris).` : '.'), false);
                    return;
                }
            } catch (erreur) {
                console.error('Reconstruction en blocs échouée, repli sur édition manuelle :', erreur);
            }
        }
        if (!editionManuelleActive) entrerEditionManuelle();
        zoneCodeTexte.value = texte;
        definirCodeActuel(texte);
        afficherTranscription(texte);
        afficherEtat(origine + ' importé — édition manuelle activée.', false);
    }

    const importHexBtn = document.getElementById('import-hex-btn');
    const importHexInput = document.getElementById('import-hex-input');
    if (importHexBtn && importHexInput) {
        importHexBtn.addEventListener('click', () => importHexInput.click());
        importHexInput.addEventListener('change', async () => {
            const fichier = importHexInput.files[0];
            importHexInput.value = ''; // permet de réimporter le même fichier ensuite
            if (!fichier) return;
            try {
                const texteHex = await fichier.text();
                const codePython = await extraireCodeDepuisHex(texteHex);
                importerCodeTexte(codePython, 'Fichier .hex');
                definirNomFichier(fichier.name);
            } catch (erreur) {
                afficherEtat('Import .hex échoué : ' + erreur.message, true);
            }
        });
    }

    const importPyBtn = document.getElementById('import-py-btn');
    const importPyInput = document.getElementById('import-py-input');
    if (importPyBtn && importPyInput) {
        importPyBtn.addEventListener('click', () => importPyInput.click());
        importPyInput.addEventListener('change', async () => {
            const fichier = importPyInput.files[0];
            importPyInput.value = '';
            if (!fichier) return;
            try {
                let texte = await fichier.text();
                // L'apprentissage IA eventuellement range a la fin est recharge, puis retire du code.
                if (window.iaImmediat) texte = window.iaImmediat.lireAnnexePy(texte);
                importerCodeTexte(texte, 'Script .py');
                definirNomFichier(fichier.name);
            } catch (erreur) {
                afficherEtat('Import .py échoué : ' + erreur.message, true);
            }
        });
    }

    // ==========================================
    // CAPTURE D'ÉCRAN DES BLOCS — export PNG, menu "Fichier"
    // ==========================================
    // Blockly ne pose AUCUN attribut `fill`/`font` inline sur le texte des blocs
    // (vérifié en direct : `.blocklyText` n'a pas d'attribut `fill`) — tout son
    // rendu vient des feuilles de style qu'il injecte dans <head>, jamais dans le
    // <svg> lui-même. Un SVG autonome exporté sans ces règles affiche donc des
    // blocs sans aucun texte : il faut les recopier dans un <style> embarqué.
    // Les @font-face de la page (police Inter, lib/polices/inter.css) sont omis : une image SVG ne peut charger aucun
    // fichier ; la police est ajoutee a part, rangee DANS l'image (policeInterCss).
    function collecterCssBlockly() {
        let css = '';
        for (const feuille of document.styleSheets) {
            try {
                for (const regle of feuille.cssRules) if (!(regle instanceof CSSFontFaceRule)) css += regle.cssText + '\n';
            } catch (erreur) {
                // Feuille d'une autre origine (CDN) : illisible depuis JS, ignorée.
            }
        }
        return css;
    }
    window.collecterCssCapture = collecterCssBlockly;

    // Police Inter rangee DANS l'image capturee, comme la version Arduino R4 (stylePoliceInter, nov. 2026) : une image
    // lue par <img> ne charge aucune police externe, et les textes sortaient dans une autre police. Fichier lu une fois.
    let policeInterBase64 = null;
    async function policeInterCss() {
        if (policeInterBase64 === null) {
            try {
                const octets = new Uint8Array(await (await fetch('lib/polices/InterVariable.woff2')).arrayBuffer());
                let binaire = '';
                for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
                policeInterBase64 = btoa(binaire);
            } catch (erreur) { policeInterBase64 = ''; }   // sans police : la capture se fait quand meme
        }
        return policeInterBase64
            ? "@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;src:url(data:font/woff2;base64," + policeInterBase64 + ") format('woff2');}\n"
            : '';
    }
    window.policeInterCss = policeInterCss;

    async function exporterCaptureBlocs() {
        const blocs = window.workspace.getAllBlocks(false);
        if (!blocs.length) {
            afficherEtat("Aucun bloc à capturer : ajoutez d'abord des blocs sur l'espace de travail.", true);
            return;
        }

        const MARGE = 20;
        const ECHELLE_EXPORT = 2; // export en 2x pour un PNG net sur écrans HiDPI

        try {
            const boite = window.workspace.getBlocksBoundingBox();
            const largeur = (boite.right - boite.left) + MARGE * 2;
            const hauteur = (boite.bottom - boite.top) + MARGE * 2;

            const theme = window.workspace.getTheme();
            const couleurFond = (theme && theme.getComponentStyle('workspaceBackgroundColour')) || '#ffffff';

            const NS_SVG = 'http://www.w3.org/2000/svg';
            const svgExport = document.createElementNS(NS_SVG, 'svg');
            svgExport.setAttribute('xmlns', NS_SVG);
            svgExport.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
            // Les règles de thème/contraste sont écrites `:root[data-theme=...] ...` :
            // dans un SVG autonome (chargé seul comme image), `:root` désigne le
            // <svg> racine lui-même, pas le <html> de la page — sans ces deux
            // attributs recopiés ici, ces règles ne correspondent jamais et le
            // contraste élevé, par exemple, exporte les couleurs du thème normal.
            svgExport.setAttribute('data-theme', document.documentElement.dataset.theme || '');
            svgExport.setAttribute('data-contrast', document.documentElement.dataset.contrast || '');
            // Classes du dessin de Blockly (« thrasos-renderer », « clairmicrobitv2-theme »...) : les regles de Blockly sur
            // la police des blocs et le fond des cases de saisie en dependent ; sans elles, texte en police serif et cases noires.
            // (classes posees par Blockly sur le cadre .injectionDiv qui entoure le dessin)
            const cadreBlockly = document.querySelector('#blocklyDiv .injectionDiv');
            if (cadreBlockly) svgExport.setAttribute('class', cadreBlockly.className);
            svgExport.setAttribute('width', String(largeur));
            svgExport.setAttribute('height', String(hauteur));
            svgExport.setAttribute('viewBox', `0 0 ${largeur} ${hauteur}`);

            const style = document.createElementNS(NS_SVG, 'style');
            style.textContent = (await policeInterCss()) + collecterCssBlockly();
            svgExport.appendChild(style);

            const fond = document.createElementNS(NS_SVG, 'rect');
            fond.setAttribute('width', '100%');
            fond.setAttribute('height', '100%');
            fond.setAttribute('fill', couleurFond);
            svgExport.appendChild(fond);

            // Les champs (menus déroulants, icônes) référencent des `clip-path`
            // définis dans les <defs> du <svg> principal — sans eux, recopiés tels
            // quels, les références `url(#...)` de la copie pointent dans le vide.
            const defsOriginal = window.workspace.getParentSvg().querySelector('defs');
            if (defsOriginal) svgExport.appendChild(defsOriginal.cloneNode(true));

            const groupe = window.workspace.getCanvas().cloneNode(true);
            groupe.setAttribute('transform', `translate(${MARGE - boite.left}, ${MARGE - boite.top})`);
            svgExport.appendChild(groupe);

            const texteSvg = new XMLSerializer().serializeToString(svgExport);
            const blobSvg = new Blob([texteSvg], { type: 'image/svg+xml;charset=utf-8' });
            const urlSvg = URL.createObjectURL(blobSvg);

            const image = new Image();
            await new Promise((resolue, echoue) => {
                image.onload = resolue;
                image.onerror = () => echoue(new Error("Le SVG généré n'a pas pu être chargé comme image."));
                image.src = urlSvg;
            });

            const canevas = document.createElement('canvas');
            canevas.width = largeur * ECHELLE_EXPORT;
            canevas.height = hauteur * ECHELLE_EXPORT;
            const contexte = canevas.getContext('2d');
            contexte.drawImage(image, 0, 0, canevas.width, canevas.height);
            URL.revokeObjectURL(urlSvg);

            const blobPng = await new Promise((resolue) => canevas.toBlob(resolue, 'image/png'));
            if (!blobPng) throw new Error("La conversion en PNG a échoué.");

            const urlPng = URL.createObjectURL(blobPng);
            const a = document.createElement('a');
            a.href = urlPng;
            a.download = nomFichierPour('programme-microbit.png');
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(urlPng);

            afficherEtat('Capture d\'écran téléchargée.', false);
        } catch (erreur) {
            console.error('Erreur lors de la capture des blocs :', erreur);
            afficherEtat('Capture échouée : ' + erreur.message, true);
        }
    }

    // Simulation agrandie : le bouton « Capture » enregistre la simulation telle qu'on la voit (montage.js), comme la
    // version Arduino R4 ; sinon il capture le programme.
    const btnCaptureEcran = document.getElementById('capture-ecran-btn');
    if (btnCaptureEcran) btnCaptureEcran.addEventListener('click', () => {
        if (typeof window.simulationAgrandie === 'function' && window.simulationAgrandie() && typeof window.capturerSimulation === 'function') {
            window.capturerSimulation().then(ok => afficherEtat(ok ? 'Capture de la simulation téléchargée.' : 'Capture de la simulation échouée.', !ok));
        } else exporterCaptureBlocs();
    });

    // ==========================================
    // 5. FONCTIONS GRAPHIQUES POUR LE SIMULATEUR (AVEC ANIMATION TEXTE)
    // ==========================================
    const ledGrid = document.getElementById('led-grid');
    const leds = [];
    for (let i = 0; i < 25; i++) {
        const led = document.createElement('div');
        led.classList.add('led');
        ledGrid.appendChild(led);
        leds.push(led);
    }

    // Police 5 x 5 des LED (dec. 2026) : dessin original pour les caracteres ASCII imprimables. Chaque caractere
    // = 5 rangees, bit 4 = colonne de gauche. Les accents sont retires (« é » devient « e »), comme sur la vraie carte.
    const POLICE_DEL = {" ": [0,0,0,0,0], "!": [4,4,4,0,4], "\"": [10,10,0,0,0], "#": [10,31,10,31,10], "$": [15,20,14,5,30], "%": [25,26,4,11,19], "&": [12,18,12,18,13], "'": [4,4,0,0,0], "(": [2,4,4,4,2], ")": [8,4,4,4,8], "*": [0,10,4,10,0], "+": [0,4,14,4,0], ",": [0,0,0,4,8], "-": [0,0,14,0,0], ".": [0,0,0,0,4], "/": [1,2,4,8,16], "0": [12,18,18,18,12], "1": [4,12,4,4,14], "2": [28,2,12,16,30], "3": [30,2,4,18,12], "4": [6,10,18,31,2], "5": [31,16,30,1,30], "6": [2,4,14,17,14], "7": [31,2,4,8,16], "8": [14,17,14,17,14], "9": [14,17,14,4,8], ":": [0,8,0,8,0], ";": [0,4,0,4,8], "<": [2,4,8,4,2], "=": [0,14,0,14,0], ">": [8,4,2,4,8], "?": [14,1,6,0,4], "@": [14,17,21,22,12], "A": [12,18,30,18,18], "B": [28,18,28,18,28], "C": [14,16,16,16,14], "D": [28,18,18,18,28], "E": [30,16,28,16,30], "F": [30,16,28,16,16], "G": [14,16,19,17,14], "H": [18,18,30,18,18], "I": [14,4,4,4,14], "J": [7,2,2,18,12], "K": [18,20,24,20,18], "L": [16,16,16,16,30], "M": [17,27,21,17,17], "N": [17,25,21,19,17], "O": [12,18,18,18,12], "P": [28,18,28,16,16], "Q": [12,18,18,12,3], "R": [28,18,28,20,18], "S": [14,16,12,2,28], "T": [31,4,4,4,4], "U": [18,18,18,18,12], "V": [17,17,17,10,4], "W": [17,17,21,27,17], "X": [17,10,4,10,17], "Y": [17,10,4,4,4], "Z": [30,2,4,8,30], "[": [14,8,8,8,14], "\\": [16,8,4,2,1], "]": [14,2,2,2,14], "^": [4,10,0,0,0], "_": [0,0,0,0,31], "`": [8,4,0,0,0], "a": [0,14,18,18,15], "b": [16,16,28,18,28], "c": [0,14,16,16,14], "d": [2,2,14,18,14], "e": [12,18,28,16,14], "f": [6,8,28,8,8], "g": [14,18,14,2,12], "h": [16,16,28,18,18], "i": [4,0,4,4,4], "j": [2,0,2,18,12], "k": [16,20,24,20,18], "l": [8,8,8,8,6], "m": [0,10,21,21,21], "n": [0,28,18,18,18], "o": [0,12,18,18,12], "p": [0,28,18,28,16], "q": [0,14,18,14,2], "r": [0,14,16,16,16], "s": [0,6,8,4,24], "t": [8,30,8,8,6], "u": [0,18,18,18,14], "v": [0,17,17,10,4], "w": [0,17,21,21,10], "x": [0,18,12,12,18], "y": [0,18,14,2,12], "z": [0,30,4,8,30], "{": [6,8,24,8,6], "|": [4,4,4,4,4], "}": [24,4,6,4,24], "~": [0,8,21,2,0]};
    function glypheDel(c) {
        const g = POLICE_DEL[c] || POLICE_DEL[c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')] || POLICE_DEL['?'];
        const colonnes = [];
        for (let x = 0; x < 5; x++) colonnes.push(g.map(rang => (rang >> (4 - x)) & 1));
        return colonnes;
    }
    const COLONNE_VIDE = [0, 0, 0, 0, 0];
    // « faire défiler » : le texte entre par la droite et sort par la gauche, une colonne toutes les 150 ms (vitesse de
    // la vraie carte). Les colonnes vides autour de chaque caractere sont retirees, une colonne separe deux caracteres.
    function etapesDefilement(texte) {
        const colonnes = [COLONNE_VIDE, COLONNE_VIDE, COLONNE_VIDE, COLONNE_VIDE, COLONNE_VIDE];
        for (const c of String(texte)) {
            let g = glypheDel(c);
            if (c === ' ') g = [COLONNE_VIDE, COLONNE_VIDE];
            else {
                while (g.length > 1 && !g[0].some(Boolean)) g = g.slice(1);
                while (g.length > 1 && !g[g.length - 1].some(Boolean)) g = g.slice(0, -1);
            }
            colonnes.push(...g, COLONNE_VIDE);
        }
        colonnes.push(COLONNE_VIDE, COLONNE_VIDE, COLONNE_VIDE, COLONNE_VIDE);
        const etapes = [];
        for (let p = 1; p + 5 <= colonnes.length; p++) etapes.push({ colonnes: colonnes.slice(p, p + 5), duree: 150 });
        return etapes;
    }
    // « afficher » un texte ou un nombre : un caractere a la fois, 400 ms chacun ; le dernier reste affiche.
    function etapesAffichage(texte) {
        return Array.from(String(texte)).map(c => ({ colonnes: glypheDel(c), duree: 400 }));
    }
    function dessinerColonnesDel(colonnes) {
        for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) leds[y * 5 + x].classList.toggle('on', !!colonnes[x][y]);
    }

    window.simuQueue = [];

    // Numéro de l'exécution en cours. Les suites différées (pauses, défilement,
    // notes, parole) ne reprennent la file que si elles appartiennent encore à
    // l'exécution courante : sans cela, un minuteur laissé par une exécution
    // interrompue ferait avancer la suivante d'un cran de trop.
    let jetonSimulation = 0;
    // Vrai si une pause (action 'sleep') a ete jouee depuis la fin du dernier passage de 5 tours
    // (voir simu_lancerTours : sinon, 20 ms de temps implicite font avancer les robots).
    let pauseDansPassage = false;

    /** Reprend la file après un délai, sauf si la simulation a été relancée entre-temps. */
    function suiteApres(ms) {
        const jeton = jetonSimulation;
        setTimeout(() => { if (jeton === jetonSimulation) window.simu_playQueue(); }, ms);
    }

    // Relancer la simulation coupe ce qui jouait encore : sinon deux exécutions
    // se superposent.
    window.simu_clearQueue = function() {
        window.simuQueue = []; jetonSimulation++; arreterSon();
        if (window.arreterBuzzerGrove) window.arreterBuzzerGrove();
    };
    // Lu par index.html (_executer_morceaux) pour savoir si une attente en
    // cours a ete interrompue (reinitialisation, nouveau declenchement).
    window.simu_jeton = function() { return jetonSimulation; };

    // Sert de base a running_time() (index.html), qui doit avancer avec le
    // temps reellement ecoule pour que les blocs "chronometre" (reset_chrono/
    // valeur_chrono) et "temps d'execution" restent utilisables en
    // simulation - performance.now() est du vrai temps d'horloge, coherent
    // avec les delais reels que ce simulateur impose deja (sleep, attendre).
    // Remis a zero dans simu_reinitialiser() (bouton "Reinitialiser" ou bloc
    // reset() du programme), comme un vrai redemarrage de carte remettrait
    // running_time() a 0.
    window.simu_tempsDepart = performance.now();
    window.simu_tempsEcoule = function() { return Math.round(performance.now() - window.simu_tempsDepart); };

    /** Demande une remise à zéro de la carte depuis le programme (bloc reset()). */
    window.simu_resetCarte = function() { window.simuQueue.push({ type: 'reset' }); };
    window.simu_effacerEcran = function() { window.simuQueue.push({ type: 'clear' }); };
    window.simu_afficherIcone = function(icone) { window.simuQueue.push({ type: 'show', value: icone }); };
    window.simu_sleep = function(ms) { window.simuQueue.push({ type: 'sleep', value: ms }); };
    // Utilise par sleep() (index.html) quand une boucle "attendre jusqu'à"
    // depasse sa limite d'iterations dans un exec() : ce cas queue quand
    // meme, avant d'abandonner, jusqu'a plusieurs milliers de faux
    // "sleep(10)" (voir _sleep_compteur, index.html) - les rejouer coute de
    // vraies secondes d'attente pour un resultat qui de toute facon
    // n'affiche jamais rien. On les retire donc de la file avant qu'elle
    // ne soit videe (simu_playQueue), plutot que de laisser l'utilisateur
    // attendre pour rien.
    window.simu_longueurFile = function() { return window.simuQueue.length; };
    window.simu_tronquerFile = function(longueur) { window.simuQueue.length = longueur; };
    // Pas de vrai signal infrarouge dans un navigateur : le bouton "Simuler
    // l'appui" du panneau Maqueen dépose ici la touche choisie, et le mock
    // Brython de _ir_traiter() (voir index.html) la consomme au tour suivant
    // — même principe que was_gesture() pour le geste "secouer".
    let irCommandeAttente = null;
    window.simu_irDeclencher = function(telecommande, touche) {
        const table = telecommande === 'grise' ? IR_CODE_GRISE : IR_CODE_NOIRE;
        const code = table[touche] === undefined ? -1 : table[touche];
        irCommandeAttente = { telecommande: String(telecommande), touche: String(touche), code: Number(code) };
    };
    // Fonctions plutôt qu'un objet lu directement : la lecture d'une propriété
    // JS imbriquée depuis Brython n'est pas fiable (voir PIÈGE dédié), un
    // appel de fonction qui renvoie un type simple (bool/str/int) l'est.
    window.simu_irEnAttente = function() { return irCommandeAttente !== null; };
    window.simu_irTelecommande = function() { return irCommandeAttente ? irCommandeAttente.telecommande : ''; };
    window.simu_irToucheAttente = function() { return irCommandeAttente ? irCommandeAttente.touche : ''; };
    window.simu_irCodeAttente = function() { return irCommandeAttente ? irCommandeAttente.code : -1; };
    window.simu_irConsommer = function() { irCommandeAttente = null; };

    // NOUVELLES FONCTIONS POUR LE TEXTE
    window.simu_showTexte = function(txt) { window.simuQueue.push({ type: 'showText', value: txt }); };
    window.simu_scrollTexte = function(txt) { window.simuQueue.push({ type: 'scrollText', value: txt }); };

    // ------------------------------------------
    // SORTIE SONORE (Web Audio)
    // ------------------------------------------
    // Le haut-parleur de la carte est un buzzer : une onde carrée en donne un
    // timbre proche. Les notes sont des couples [fréquence en Hz, durée en ms],
    // une fréquence nulle valant silence.
    //
    // Les mélodies de `music` suivent le decoupage officiel (1 temps = 4 tics,
    // 120 bpm, donc 1 tic = 125 ms). Les sons de `audio`, eux, sont des
    // approximations : ce sont des echantillons expressifs sur la vraie carte.

    const MELODIES = {
        DADADADUM: [[0, 250], [392, 250], [392, 250], [392, 250], [311.13, 1000],
                    [0, 250], [349.23, 250], [349.23, 250], [349.23, 250], [293.66, 1000]],
        PUNCHLINE: [[523.25, 375], [164.81, 125], [164.81, 125], [523.25, 125],
                    [164.81, 375], [196, 125], [0, 125], [155.56, 125]],
        ENTERTAINER: [[293.66, 125], [311.13, 125], [329.63, 125], [523.25, 250],
                      [329.63, 125], [523.25, 250], [329.63, 125], [523.25, 375],
                      [523.25, 125], [587.33, 125], [622.25, 125], [659.25, 125],
                      [523.25, 125], [587.33, 125], [659.25, 250], [493.88, 125],
                      [587.33, 250], [523.25, 500]],
    };

    const SONS = {
        GIGGLE:  [[659.25, 80], [783.99, 80], [659.25, 80], [880, 120]],
        HAPPY:   [[523.25, 120], [659.25, 120], [783.99, 120], [1046.5, 200]],
        HELLO:   [[783.99, 120], [523.25, 200]],
        SAD:     [[440, 200], [392, 200], [329.63, 300], [261.63, 400]],
        TWINKLE: [[1046.5, 80], [1318.51, 80], [1567.98, 80], [2093, 150]],
    };

    let ctxAudio = null;
    let oscillateursActifs = [];

    function contexteAudio() {
        const Constructeur = window.AudioContext || window.webkitAudioContext;
        if (!Constructeur) return null;
        if (!ctxAudio) ctxAudio = new Constructeur();
        // Les navigateurs suspendent le son tant qu'aucun clic n'a eu lieu.
        if (ctxAudio.state === 'suspended') ctxAudio.resume();
        return ctxAudio;
    }

    /**
     * Programme une suite de notes dans un contexte audio.
     *
     * Séparée de la lecture pour être vérifiable hors ligne (OfflineAudioContext).
     *
     * @returns {number} la durée totale, en secondes
     */
    function programmerNotes(ctx, sortie, notes, debut) {
        let t = debut;
        for (const [frequence, dureeMs] of notes) {
            const duree = dureeMs / 1000;
            if (frequence > 0) {
                const osc = ctx.createOscillator();
                const enveloppe = ctx.createGain();
                osc.type = 'square';
                osc.frequency.value = frequence;
                // Montée et descente rapides : sans elles, chaque note claque.
                enveloppe.gain.setValueAtTime(0, t);
                enveloppe.gain.linearRampToValueAtTime(1, t + 0.008);
                enveloppe.gain.setValueAtTime(1, Math.max(t + 0.008, t + duree - 0.015));
                enveloppe.gain.linearRampToValueAtTime(0, t + duree);
                osc.connect(enveloppe);
                enveloppe.connect(sortie);
                osc.start(t);
                osc.stop(t + duree);
                oscillateursActifs.push(osc);
                osc.onended = () => {
                    oscillateursActifs = oscillateursActifs.filter(o => o !== osc);
                };
            }
            t += duree;
        }
        return t - debut;
    }
    // Exposée pour pouvoir vérifier le rendu sonore sans haut-parleur.
    window.simu_programmerNotes = programmerNotes;
    window.simu_MELODIES = MELODIES;
    window.simu_SONS = SONS;

    /** Joue une suite de notes et renvoie sa durée en millisecondes. */
    function jouerNotes(notes) {
        const ctx = contexteAudio();
        if (!ctx) return 0;
        const volume = ctx.createGain();
        volume.gain.value = 0.18;
        volume.connect(ctx.destination);
        return programmerNotes(ctx, volume, notes, ctx.currentTime + 0.02) * 1000;
    }

    function arreterSon() {
        oscillateursActifs.forEach(osc => { try { osc.stop(); } catch (e) { /* déjà arrêté */ } });
        oscillateursActifs = [];
        if (window.speechSynthesis) window.speechSynthesis.cancel();
    }

    function parler(texte, suite) {
        const synthese = window.speechSynthesis;
        if (!synthese || typeof SpeechSynthesisUtterance === 'undefined') {
            alert("La micro:bit dit : " + texte);
            suite();
            return;
        }
        let termine = false;
        const continuer = () => { if (!termine) { termine = true; suite(); } };
        const enonce = new SpeechSynthesisUtterance(texte);
        enonce.lang = 'en-GB';   // le module speech de la micro:bit parle anglais
        enonce.onend = continuer;
        enonce.onerror = continuer;
        synthese.cancel();
        synthese.speak(enonce);
        // Filet de sécurité : certains navigateurs n'émettent jamais onend.
        setTimeout(continuer, 1500 + texte.length * 90);
    }

    // ------------------------------------------
    // PÉRIPHÉRIQUES GROVE
    // ------------------------------------------
    // Les sorties (ruban, afficheur) passent par la file, pour rester dans
    // l'ordre du programme. Les entrées (distance, joystick, geste) sont lues
    // directement : ce sont des capteurs, pas des actions.

    const zoneRuban = document.getElementById('grove-ruban');
    const ecran4Digit = document.getElementById('grove-4digit-ecran');

    // Sept segments, dans l'ordre des bits du TM1637 : a b c d e f g.
    const SEGMENTS_7 = [
        ['a', '10,2 30,2 34,6 30,10 10,10 6,6'],
        ['b', '35,7 39,11 39,29 35,33 31,29 31,11'],
        ['c', '35,37 39,41 39,59 35,63 31,59 31,41'],
        ['d', '10,60 30,60 34,64 30,68 10,68 6,64'],
        ['e', '5,37 9,41 9,59 5,63 1,59 1,41'],
        ['f', '5,7 9,11 9,29 5,33 1,29 1,11'],
        ['g', '10,31 30,31 34,35 30,39 10,39 6,35'],
    ];
    let chiffres7 = [];
    let pointsDeuxPoints = null;

    function construireAfficheur7() {
        if (!ecran4Digit || chiffres7.length) return;
        const svgNS = 'http://www.w3.org/2000/svg';
        for (let i = 0; i < 4; i++) {
            const svg = document.createElementNS(svgNS, 'svg');
            svg.setAttribute('class', 'digit7');
            svg.setAttribute('viewBox', '0 0 40 70');
            const segments = {};
            for (const [nom, points] of SEGMENTS_7) {
                const p = document.createElementNS(svgNS, 'polygon');
                p.setAttribute('class', 'seg');
                p.setAttribute('points', points);
                svg.appendChild(p);
                segments[nom] = p;
            }
            ecran4Digit.appendChild(svg);
            chiffres7.push(segments);
            // Les deux points du TM1637 se placent entre le 2e et le 3e chiffre.
            if (i === 1) {
                pointsDeuxPoints = document.createElement('div');
                pointsDeuxPoints.className = 'digit7-points';
                pointsDeuxPoints.innerHTML = '<span></span><span></span>';
                ecran4Digit.appendChild(pointsDeuxPoints);
            }
        }
    }

    /**
     * Allume les segments d'après le motif envoyé par le pilote.
     *
     * @param {string} motifs  quatre octets en hexadécimal, séparés par des virgules
     * @param {boolean} points les deux points du milieu
     */
    function afficher7Segments(motifs, points) {
        construireAfficheur7();
        if (!chiffres7.length) return;
        const octets = String(motifs).split(',');
        chiffres7.forEach((segments, i) => {
            const valeur = parseInt(octets[i], 16) || 0;
            SEGMENTS_7.forEach(([nom], bit) => {
                segments[nom].classList.toggle('on', (valeur & (1 << bit)) !== 0);
            });
        });
        if (pointsDeuxPoints) pointsDeuxPoints.classList.toggle('on', !!points);
    }
    const curseurDistance = document.getElementById('grove-distance');
    const valeurDistance = document.getElementById('grove-distance-val');
    const curseurJX = document.getElementById('grove-jx');
    const curseurJY = document.getElementById('grove-jy');
    const valeurJX = document.getElementById('grove-jx-val');
    const valeurJY = document.getElementById('grove-jy-val');
    const caseBoutonJoystick = document.getElementById('grove-jbtn');
    const curseurPotentiometre = document.getElementById('grove-pot');
    // Premier lot Grove : commandes et zones d'affichage du panneau.
    const boutonPoussoirGrove = document.getElementById('grove-bouton-appui');
    const caseBoutonPoussoir = document.getElementById('grove-bouton-maintenu');
    const curseurLumiere = document.getElementById('grove-lumiere');
    const valeurLumiere = document.getElementById('grove-lumiere-val');
    const casePir = document.getElementById('grove-pir');
    const zoneBuzzer = document.getElementById('grove-buzzer');
    const zoneRelais = document.getElementById('grove-relais');
    const toileOled = document.getElementById('grove-oled');
    let boutonPoussoirEnfonce = false;
    // Deuxieme lot Grove
    const curseurPression = document.getElementById('grove-pression');
    const curseurCov = document.getElementById('grove-cov');
    const zoneBarreLed = document.getElementById('grove-barreled');
    const zoneRtc = document.getElementById('grove-rtc');
    let decalageRtc = 0;            // ms entre l'horloge simulee et celle du PC (reglee par le programme)
    const valeurPotentiometre = document.getElementById('grove-pot-val');
    const menuGesteGrove = document.getElementById('grove-geste');
    const boutonGesteGrove = document.getElementById('grove-geste-btn');

    const zoneLcd = document.getElementById('grove-lcd');
    const lignesLcd = [document.getElementById('grove-lcd-l0'), document.getElementById('grove-lcd-l1')];
    const curseurTemp = document.getElementById('grove-temp');
    const curseurHumi = document.getElementById('grove-humi');
    const curseurCo2 = document.getElementById('grove-co2');
    const selecteurCouleur = document.getElementById('grove-couleur');
    const zoneMoteurs = document.getElementById('grove-moteurs');
    const zoneLeds = document.getElementById('grove-leds');

    let ledsRuban = [];
    let etatLeds = {};
    let gesteGroveEnAttente = '';
    let tamponLcd = ['                ', '                '];
    // Un texte par canal du multiplexeur I2C : tamponLcd est celui du dernier canal utilise (montre dans
    // « Peripheriques ») ; les autres attendent dans lcdCanaux. Le montage dessine chaque ecran avec celui de son canal.
    let canalLcd = null, lcdCanaux = {};
    function changerCanalLcd(canal) {
        if (canal === canalLcd) return;
        lcdCanaux[canalLcd] = tamponLcd;
        tamponLcd = lcdCanaux[canal] || ['                ', '                '];
        canalLcd = canal;
    }
    window.lcdParCanal = canal => (canal === canalLcd ? tamponLcd : lcdCanaux[canal]) || ['                ', '                '];
    // Module LCD RGB Backlight : couleur du fond [r, v, b] et fond allume ou
    // non. null = module v1 (fond bleu fixe, voir le CSS de #grove-lcd).
    let fondLcdRgb = null;
    let retroLcdAllume = true;
    function appliquerFondLcd() {
        if (!zoneLcd) return;
        if (!fondLcdRgb) {
            zoneLcd.style.background = '';
            zoneLcd.style.removeProperty('--lcd-texte');
            zoneLcd.style.removeProperty('--lcd-ombre');
            return;
        }
        // Comme le vrai ecran et le modele R4 (choix du professeur, nov. 2026) : retroeclairage eteint = vitre
        // vert-gris ; les caracteres restent fonces, seul le fond prend la couleur du retroeclairage.
        const [r, v, b] = retroLcdAllume ? fondLcdRgb : [91, 118, 80];
        const haut = 'rgb(' + Math.min(255, Math.round(r * 1.08)) + ',' + Math.min(255, Math.round(v * 1.08)) + ',' + Math.min(255, Math.round(b * 1.08)) + ')';
        const bas = 'rgb(' + Math.round(r * 0.85) + ',' + Math.round(v * 0.85) + ',' + Math.round(b * 0.85) + ')';
        zoneLcd.style.background = 'linear-gradient(180deg, ' + haut + ' 0%, ' + bas + ' 100%)';
        zoneLcd.style.setProperty('--lcd-texte', '#1a1a1a');
        zoneLcd.style.setProperty('--lcd-ombre', 'none');
    }
    // Etat du retroeclairage RGB, lu par le montage (montage.js) pour dessiner l'ecran comme le tableau.
    window.etatLcdRgb = () => ({ rgb: fondLcdRgb, retro: retroLcdAllume });
    let etatMoteurs = { 1: 'arrêt', 2: 'arrêt' };
    const zoneServos = document.getElementById('grove-servos');
    let etatServos = {};
    const cadransServos = {};

    /** Crée le cadran d'une broche, ou rend celui qui existe déjà. */
    function cadranServo(nom) {
        if (cadransServos[nom]) return cadransServos[nom];
        const bloc = document.createElement('div');
        bloc.className = 'servo';
        // Servo « realiste » vu de dessus (choix de l'utilisateur parmi 4 modeles) : boitier bleu
        // type SG90 a deux oreilles, palonnier blanc a un bras qui tourne autour de l'axe (42, 52).
        bloc.innerHTML =
            '<svg class="servo-cadran" viewBox="0 0 120 96" width="60" height="48" aria-hidden="true">' +
            '<rect class="servo-corps" x="14" y="30" width="92" height="44" rx="5"/>' +
            '<rect class="servo-corps" x="4" y="44" width="112" height="14" rx="3"/>' +
            '<circle class="servo-trou" cx="9" cy="51" r="3"/><circle class="servo-trou" cx="111" cy="51" r="3"/>' +
            '<rect class="servo-dessus" x="20" y="36" width="80" height="32" rx="3"/>' +
            '<g class="servo-rotor"><path class="servo-bras" d="M42 52 L42 18"/>' +
            '<circle class="servo-trou-bras" cx="42" cy="24" r="1.5"/><circle class="servo-trou-bras" cx="42" cy="31" r="1.5"/>' +
            '<circle class="servo-trou-bras" cx="42" cy="38" r="1.5"/></g>' +
            '<circle class="servo-moyeu" cx="42" cy="52" r="7"/><circle class="servo-trou-bras" cx="42" cy="52" r="2.5"/>' +
            '</svg>' +
            '<div class="servo-nom"></div><div class="servo-etat"></div>';
        bloc.querySelector('.servo-nom').textContent = nom;
        zoneServos.appendChild(bloc);
        cadransServos[nom] = {
            cadran: bloc.querySelector('.servo-cadran'),
            rotor: bloc.querySelector('.servo-rotor'),
            texte: bloc.querySelector('.servo-etat')
        };
        return cadransServos[nom];
    }

    function dessinerServos() {
        if (!zoneServos) return;
        const noms = Object.keys(etatServos).sort();

        if (!noms.length) {
            zoneServos.textContent = 'aucun';
            for (const cle of Object.keys(cadransServos)) delete cadransServos[cle];
            return;
        }
        // Le texte « aucun » n'est pas un cadran : on le retire avant d'en poser un.
        if (zoneServos.firstChild && zoneServos.firstChild.nodeType === Node.TEXT_NODE) {
            zoneServos.textContent = '';
        }

        for (const nom of noms) {
            const info = etatServos[nom];
            const c = cadranServo(nom);
            // Le bras pointe vers le haut à 90° : l'angle du servo est donc
            // décalé de 90° pour l'affichage.
            const orientation = (Number(info.angle) || 0) - 90;

            c.cadran.classList.toggle('arret', info.mode === 'arret');
            if (info.mode === 'continu' && info.valeur !== 0) {
                // Deux secondes par tour à 100 %, proportionnellement plus lent
                // en dessous. Le sens vient du signe de la vitesse.
                const duree = Math.min(20, 200 / Math.abs(info.valeur));
                c.cadran.classList.add('continu');
                c.cadran.classList.toggle('inverse', info.valeur < 0);
                c.rotor.style.setProperty('--duree', duree.toFixed(2) + 's');
                c.texte.textContent = info.valeur + ' %';
            } else {
                c.cadran.classList.remove('continu', 'inverse');
                c.rotor.style.transform = 'rotate(' + orientation + 'deg)';
                if (info.mode === 'arret') c.texte.textContent = 'arrêt';
                else if (info.mode === 'impulsion') c.texte.textContent = info.valeur + ' µs';
                else if (info.mode === 'continu') c.texte.textContent = '0 %';
                else c.texte.textContent = info.valeur + '°';
            }
        }
    }

    // Les 32 cellules sont creees une seule fois, puis seul leur contenu
    // change : reconstruire le balisage a chaque ecriture ferait clignoter
    // l'ecran, et le vrai afficheur ne se rafraichit pas ainsi.
    const cellulesLcd = [];

    function preparerLcd() {
        if (cellulesLcd.length) return;
        lignesLcd.forEach((ligne, i) => {
            if (!ligne) return;
            cellulesLcd[i] = [];
            for (let c = 0; c < 16; c++) {
                const cellule = document.createElement('span');
                cellule.className = 'lcd-cell';
                ligne.appendChild(cellule);
                cellulesLcd[i].push(cellule);
            }
        });
    }

    function dessinerLcd() {
        preparerLcd();
        cellulesLcd.forEach((ligne, i) => {
            const texte = tamponLcd[i] || '';
            ligne.forEach((cellule, c) => {
                const caractere = texte.charAt(c) || ' ';
                // Une espace laisse la cellule vide : son fond suffit a la
                // rendre visible, comme les points eteints du composant.
                const contenu = caractere === ' ' ? '' : caractere;
                if (cellule.textContent !== contenu) cellule.textContent = contenu;
            });
        });
    }

    // Carte moteurs DFR0548 : vitesse signee de chaque moteur pilote (-255 a 255, negatif = antihoraire) et position
    // cumulee de chaque moteur pas a pas (degres), avec la duree du dernier mouvement pour animer l'axe.
    // Dessins (choix de l'utilisateur, modele A) : motoreducteur jaune « TT » et sa roue ; pas a pas dessine selon
    // le modele du bloc (28BYJ-48 rond argente, 42BYGH carre noir) avec un repere sur l'axe. Chaque vignette est
    // creee une fois puis seulement mise a jour : la reconstruire relancerait l'animation de la roue.
    let etatDfrMoteurs = {};
    let etatDfrPas = {};
    const zoneDfrMoteurs = document.getElementById('dfr-moteurs');
    const zoneDfrPas = document.getElementById('dfr-pas');
    const SVG_MOTEUR_TT =
        '<svg viewBox="0 0 170 90" aria-hidden="true">' +
        '<rect x="6" y="30" width="92" height="30" rx="5" fill="#f2c230" stroke="#8a6d10" stroke-width="1.5"/>' +
        '<rect x="98" y="35" width="10" height="20" fill="#f2c230" stroke="#8a6d10" stroke-width="1.5"/>' +
        '<rect x="20" y="38" width="44" height="14" rx="3" fill="#e2b020"/>' +
        '<circle cx="14" cy="45" r="3" fill="#8a6d10"/><rect x="0" y="40" width="6" height="10" fill="#9e9e9e"/>' +
        '<g class="dfr-roue">' +
        '<circle cx="130" cy="45" r="34" fill="#2b2b2b"/><circle cx="130" cy="45" r="24" fill="#fafafa" stroke="#9e9e9e"/>' +
        '<path d="M130 23 L130 67 M108 45 L152 45 M114.4 29.4 L145.6 60.6 M145.6 29.4 L114.4 60.6" stroke="#9e9e9e" stroke-width="3"/>' +
        '<circle cx="130" cy="45" r="6" fill="#f2c230" stroke="#8a6d10"/></g></svg>';
    const SVG_PAS = {
        '28BYJ-48': '<svg viewBox="0 0 100 100" aria-hidden="true">' +
            '<rect x="2" y="44" width="96" height="12" rx="3" fill="#c0c4c8" stroke="#6b7075"/>' +
            '<circle cx="8" cy="50" r="3" class="dfr-trou"/><circle cx="92" cy="50" r="3" class="dfr-trou"/>' +
            '<circle cx="50" cy="50" r="40" fill="#cfd4d8" stroke="#6b7075" stroke-width="1.5"/>' +
            '<rect x="34" y="84" width="32" height="12" rx="2" fill="#1e5fbf"/>' +
            '<circle cx="50" cy="36" r="13" fill="#e9eef2" stroke="#6b7075"/>' +
            '<g class="dfr-axe" style="transform-origin: 50px 36px">' +
            '<circle cx="50" cy="36" r="6" fill="#f2c230" stroke="#8a6d10"/><rect x="48" y="22" width="4" height="12" rx="1" fill="#c62828"/></g></svg>',
        '42BYGH': '<svg viewBox="0 0 100 100" aria-hidden="true">' +
            '<rect x="8" y="8" width="84" height="84" rx="8" fill="#2e2e2e" stroke="#111" stroke-width="1.5"/>' +
            '<circle cx="20" cy="20" r="4" fill="#9e9e9e"/><circle cx="80" cy="20" r="4" fill="#9e9e9e"/>' +
            '<circle cx="20" cy="80" r="4" fill="#9e9e9e"/><circle cx="80" cy="80" r="4" fill="#9e9e9e"/>' +
            '<circle cx="50" cy="50" r="20" fill="#3d3d3d" stroke="#6b7075"/>' +
            '<g class="dfr-axe" style="transform-origin: 50px 50px">' +
            '<circle cx="50" cy="50" r="7" fill="#c0c4c8"/><rect x="48" y="33" width="4" height="15" rx="1" fill="#f2c230"/></g></svg>',
    };
    // Memes dessins dans la vue montage (montage.js) : une seule source pour les moteurs.
    window.dessinsMoteursDfr = { tt: SVG_MOTEUR_TT, pas: SVG_PAS };
    /** « 1 tour + 90° », « 3 tours », « 45° » : plus lisible qu'un angle cumule de plusieurs milliers de degres. */
    function texteTours(degres) {
        const d = Math.round(Math.abs(degres)), tours = Math.floor(d / 360), reste = d % 360;
        const t = tours ? tours + (tours > 1 ? ' tours' : ' tour') : '';
        return (degres < 0 ? '↺ ' : '↻ ') + (t && reste ? t + ' + ' + reste + '°' : t || reste + '°');
    }
    /** Vignette d'un moteur (cle), creee au premier appel puis reutilisee. */
    function vignetteDfr(zone, cle, modele, svg) {
        let el = zone.querySelector('[data-cle="' + cle + '"]');
        if (el && el.dataset.modele !== modele) { el.remove(); el = null; }
        if (!el) {
            el = document.createElement('div');
            el.className = 'dfr-vignette';
            el.dataset.cle = cle;
            el.dataset.modele = modele;
            el.innerHTML = svg + '<div class="dfr-jauge"><div></div></div><div class="dfr-nom"></div>';
            const suivant = [...zone.children].find(x => x.dataset.cle > cle);
            zone.insertBefore(el, suivant || null);
        }
        return el;
    }
    // Carte Motor:bit : memes vignettes de moteur que la DFR0548, dans sa propre section.
    let etatMotorbit = {};
    const zoneMotorbit = document.getElementById('motorbit-moteurs');
    function dessinerMotorbit() {
        if (!zoneMotorbit) return;
        const numeros = Object.keys(etatMotorbit).sort();
        zoneMotorbit.hidden = !numeros.length;
        for (const n of numeros) {
            const v = etatMotorbit[n];
            const el = vignetteDfr(zoneMotorbit, n, 'tt', SVG_MOTEUR_TT);
            const roue = el.querySelector('.dfr-roue');
            el.classList.toggle('arret', v === 0);
            roue.classList.toggle('tourne', v !== 0);
            roue.classList.toggle('inverse', v < 0);
            if (v !== 0) roue.style.setProperty('--duree', Math.min(10, 255 / Math.abs(v)).toFixed(2) + 's');
            el.querySelector('.dfr-jauge div').style.width = Math.round(Math.abs(v) / 255 * 100) + '%';
            el.querySelector('.dfr-nom').textContent = 'M' + n + ' · ' + (v === 0 ? 'arrêt' : (v > 0 ? '↻ ' : '↺ ') + Math.abs(v));
        }
        for (const el of [...zoneMotorbit.children]) if (!(el.dataset.cle in etatMotorbit)) el.remove();
    }
    function dessinerDfr() {
        if (zoneDfrMoteurs) {
            const numeros = Object.keys(etatDfrMoteurs).sort();
            zoneDfrMoteurs.hidden = !numeros.length;
            for (const n of numeros) {
                const v = etatDfrMoteurs[n];
                const el = vignetteDfr(zoneDfrMoteurs, n, 'tt', SVG_MOTEUR_TT);
                const roue = el.querySelector('.dfr-roue');
                el.classList.toggle('arret', v === 0);
                roue.classList.toggle('tourne', v !== 0);
                roue.classList.toggle('inverse', v < 0);
                // Un tour en 1 s a pleine vitesse, plus lent en dessous ; le sens suit le signe.
                if (v !== 0) roue.style.setProperty('--duree', Math.min(10, 255 / Math.abs(v)).toFixed(2) + 's');
                el.querySelector('.dfr-jauge div').style.width = Math.round(Math.abs(v) / 255 * 100) + '%';
                el.querySelector('.dfr-nom').textContent = 'M' + n + ' · ' + (v === 0 ? 'arrêt' : (v > 0 ? '↻ ' : '↺ ') + Math.abs(v));
            }
            for (const el of [...zoneDfrMoteurs.children]) if (!(el.dataset.cle in etatDfrMoteurs)) el.remove();
        }
        if (zoneDfrPas) {
            const paires = Object.keys(etatDfrPas).sort();
            zoneDfrPas.hidden = !paires.length;
            for (const paire of paires) {
                const p = etatDfrPas[paire];
                const el = vignetteDfr(zoneDfrPas, paire, p.modele, SVG_PAS[p.modele] || SVG_PAS['28BYJ-48']);
                const axe = el.querySelector('.dfr-axe');
                axe.style.transition = 'transform ' + (p.duree / 1000).toFixed(2) + 's linear';
                axe.style.transform = 'rotate(' + p.position + 'deg)';
                el.querySelector('.dfr-nom').textContent = (paire === '1' ? 'M1-M2' : 'M3-M4') + ' · ' + p.modele + ' · ' + texteTours(p.position);
            }
            for (const el of [...zoneDfrPas.children]) if (!etatDfrPas[el.dataset.cle]) el.remove();
        }
    }

    function dessinerMoteurs() {
        if (zoneMoteurs) {
            zoneMoteurs.textContent = 'canal 1 : ' + etatMoteurs[1] + ' · canal 2 : ' + etatMoteurs[2];
        }
    }

    /**
     * LED simples : une pastille par broche effectivement pilotée.
     *
     * Rien n'est affiché tant que le programme n'a rien écrit — on ne sait pas
     * d'avance sur quelle broche la LED est câblée, et montrer les neuf broches
     * ferait un mur de pastilles éteintes.
     */
    // ---- PLUSIEURS EXEMPLAIRES (dec. 2026, demande de l'utilisateur : jusqu'a 3 de chaque module, cote a cote) ----
    // Dans chaque section, les exemplaires sont dans « .exemplaires » : le premier est dans la page, les suivants sont des
    // copies dont les id prennent « -2 », « -3 » (idN). Titre « Lampadaire 1 », « Lampadaire 2 »... montre a partir de deux.
    const MAX_EXEMPLAIRES_SIMU = 3;
    const idN = (id, n) => (Number(n) > 1 ? id + '-' + Number(n) : id);
    const elN = (id, n) => document.getElementById(idN(id, n));
    const nbExemplaires = ext => (window.nombreExemplaires ? window.nombreExemplaires(ext) : 1);
    const TITRES_EXEMPLAIRE = { stopbit: 'Feu', lampbit: 'Lampadaire', accessbit: 'Barrière', pergola: 'Pergola', portail: 'Portail', porte: 'Porte' };
    function exemplairesSection(ext, nb) {
        const conteneur = document.querySelector('#grove-sec-' + ext + ' .exemplaires');
        if (!conteneur) return;
        const tr = t => (window.tr ? window.tr(t) : t);
        const liste = [...conteneur.children].filter(e => e.classList.contains('exemplaire'));
        const modele = liste[0];
        while (modele && liste.length < nb) {
            const n = liste.length + 1, copie = modele.cloneNode(true);
            copie.dataset.n = String(n);
            copie.querySelectorAll('[id]').forEach(e => { e.id = idN(e.id, n); });
            copie.querySelectorAll('label[for]').forEach(e => e.setAttribute('for', idN(e.getAttribute('for'), n)));
            copie.querySelectorAll('[aria-label]').forEach(e => e.setAttribute('aria-label', e.getAttribute('aria-label') + ' (' + n + ')'));
            copie.querySelectorAll('input[type="range"]').forEach(e => { e.value = e.defaultValue; });
            copie.querySelectorAll('.allume, .actif').forEach(e => e.classList.remove('allume', 'actif'));
            conteneur.appendChild(copie);
            liste.push(copie);
        }
        liste.forEach((e, k) => {
            e.hidden = k >= nb;
            const t = e.querySelector('.exemplaire-titre');
            if (t) { t.hidden = nb < 2; t.textContent = tr(TITRES_EXEMPLAIRE[ext]) + ' ' + (k + 1); }
        });
        conteneur.classList.toggle('plusieurs', nb > 1);
    }
    /** Numero de l'exemplaire qui contient un element (1 hors copie). */
    const numeroExemplaire = el => { const e = el && el.closest && el.closest('.exemplaire'); return e ? Number(e.dataset.n || 1) : 1; };

    // Feu Kitronik STOP:bit : rouge P0, orange P1, vert P2 (allume des que la broche n'est pas a 0, comme la vraie LED).
    const FEUX_STOPBIT = [['rouge', 0, 'Rouge'], ['orange', 1, 'Orange'], ['vert', 2, 'Vert']];
    function dessinerStopbit() {
        const tr = t => (window.tr ? window.tr(t) : t);
        const nb = nbExemplaires('stopbit');
        exemplairesSection('stopbit', nb);
        for (let n = 1; n <= nb; n++) {
            const svg = elN('grove-stopbit-visuel', n);
            if (!svg) continue;
            const lignes = FEUX_STOPBIT.map(([classe, i, nom]) => {
                const broche = window.simu_kitronikBroche('stopbit', i, n);   // broche cablee (bloc « STOP:bit : cabler »)
                const allume = (etatLeds[broche] || 0) > 0;
                svg.querySelector('.stopbit-feu.' + classe).classList.toggle('allume', allume);
                return '<div><b>' + tr(nom) + '</b> (P' + broche + ') : ' + tr(allume ? 'allumé' : 'éteint') + '</div>';
            });
            const zone = elN('grove-stopbit-etat', n);
            if (zone) zone.innerHTML = lignes.join('');
        }
    }

    // LAMP:bit : lampe allumee d'apres sa broche (_lampbit_lampe passe par simu_led), lumiere ambiante lue sur son curseur.
    function dessinerLampbit() {
        const tr = t => (window.tr ? window.tr(t) : t);
        const nb = nbExemplaires('lampbit');
        exemplairesSection('lampbit', nb);
        for (let n = 1; n <= nb; n++) {
            const svg = elN('grove-lampbit-visuel', n);
            if (!svg) continue;
            const brocheLampe = window.simu_kitronikBroche('lampbit', 0, n);
            const capteur = elN('grove-lampbit-capteur', n);
            if (capteur) capteur.textContent = 'P' + window.simu_kitronikBroche('lampbit', 1, n);
            const allumee = (etatLeds[brocheLampe] || 0) > 0;
            svg.classList.toggle('allume', allumee);
            const zone = elN('grove-lampbit-etat', n);
            if (zone) zone.textContent = tr('Lampe') + ' (P' + brocheLampe + ') : ' + tr(allumee ? 'allumée' : 'éteinte');
        }
    }
    function afficherLumiereLampbit(n) {
        const v = elN('grove-lampbit-lumiere-val', n), c = elN('grove-lampbit-lumiere', n);
        if (v && c) v.textContent = c.value;
    }
    // Curseurs des copies : un seul ecouteur sur la section (les copies sont creees plus tard)
    const secLampbit = document.getElementById('grove-sec-lampbit');
    if (secLampbit) secLampbit.addEventListener('input', e => {
        if (e.target && /^grove-lampbit-lumiere(-\d)?$/.test(e.target.id)) afficherLumiereLampbit(numeroExemplaire(e.target));
    });
    afficherLumiereLampbit(1);
    window.simu_lampbitLumiere = n => { const c = elN('grove-lampbit-lumiere', n || 1); return c ? Number(c.value) : 600; };

    // ACCESS:bit : barriere dessinee, baissee (90 deg) au depart comme apres l'initialisation de Kitronik.
    let anglesAccessbit = new Array(MAX_EXEMPLAIRES_SIMU).fill(90);
    function dessinerAccessbit() {
        const tr = t => (window.tr ? window.tr(t) : t);
        const nb = nbExemplaires('accessbit');
        exemplairesSection('accessbit', nb);
        for (let n = 1; n <= nb; n++) {
            const angle = anglesAccessbit[n - 1];
            const bras = elN('grove-accessbit-bras', n);
            if (bras) bras.setAttribute('transform', 'rotate(' + (angle - 90) + ' 20 70)');
            const zone = elN('grove-accessbit-etat', n);
            if (zone) zone.textContent = tr('Barrière') + ' : ' + tr(angle < 45 ? 'levée' : 'baissée');
        }
    }
    // ---- Extension IoT:bit (nov. 2026) : etat affiche dans « Peripheriques » (aucune vraie connexion) ----
    let etatIot = null;
    const iotVide = () => ({ wifi: null, thingspeak: null, mqtt: null, journal: [] });
    function dessinerIot() {
        const zone = document.getElementById('grove-iotbit-etat');
        if (!zone) return;
        const e = etatIot || iotVide(), tr = t => (window.tr ? window.tr(t) : t);
        const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const ligne = (etat, texte) => '<div class="iotbit-ligne"><span class="iotbit-voyant' + (etat === null ? '' : etat ? ' ok' : ' ko') +
                                       '"></span><span>' + texte + '</span></div>';
        let h = ligne(e.wifi && e.wifi.ok, e.wifi ? (e.wifi.ok ? tr('WiFi : connecté à') + ' « ' + esc(e.wifi.texte) + ' »' : tr('WiFi : échec de connexion'))
                                                   : tr('WiFi : pas encore connecté'));
        if (e.thingspeak) h += ligne(e.thingspeak.ok, tr('ThingSpeak, dernier envoi :')) +
            '<div class="iotbit-journal">' + esc(e.thingspeak.ok ? e.thingspeak.texte || '—' : tr('refusé (WiFi ou clé manquante)')) + '</div>';
        if (e.mqtt) h += ligne(e.mqtt.ok, 'MQTT : ' + esc(e.mqtt.texte) + (e.mqtt.ok ? '' : ' (' + tr('non connecté') + ')'));
        if (e.journal.length) h += '<div class="iotbit-journal">' + e.journal.slice(-4).map(esc).join('<br>') + '</div>';
        zone.innerHTML = h;
    }
    window.simu_iot = function(action, texte, ok) {
        window.simuQueue.push({ type: 'iot', action: String(action), texte: String(texte), ok: !!ok });
    };
    let messageIotEnAttente = '';
    window.simu_iotRecevoir = function() { const m = messageIotEnAttente; messageIotEnAttente = ''; return m; };
    window.iotTest = { etat: () => etatIot };

    // ---- Kit pergola Technologie Services (dec. 2026) : lames inclinees, 10 LED, curseur « Pluie » ; un etat par pergola ----
    let anglesPergola = new Array(MAX_EXEMPLAIRES_SIMU).fill(0);
    let ledsPergolas = Array.from({ length: MAX_EXEMPLAIRES_SIMU }, () => new Array(10).fill(0));
    function dessinerPergola() {
        const tr = t => (window.tr ? window.tr(t) : t);
        const nb = nbExemplaires('pergola');
        exemplairesSection('pergola', nb);
        for (let n = 1; n <= nb; n++) {
            const angle = anglesPergola[n - 1], leds = ledsPergolas[n - 1];
            const svg = elN('grove-pergola-visuel', n);
            if (svg) {
                svg.querySelectorAll('.pergola-lame').forEach(l => { l.style.transform = 'rotate(' + (-angle) + 'deg)'; });
                svg.querySelectorAll('.pergola-led').forEach((c, i) => {
                    const v = leds[i] || 0, hex = '#' + v.toString(16).padStart(6, '0');
                    c.setAttribute('fill', v ? hex : '#3b3b3b');
                    c.style.filter = v ? 'drop-shadow(0 0 2.5px ' + hex + ')' : '';
                });
            }
            if (window.pergola3D) window.pergola3D.maj(angle, leds, n);   // vues 3D (pergola-3d.js, scene commune)
            const servo = window.simu_pergolaBroche(0, n), led = window.simu_pergolaBroche(1, n);
            const capteur = elN('grove-pergola-capteur', n);
            if (capteur) capteur.textContent = 'P' + window.simu_pergolaBroche(2, n);
            const lames = angle <= 5 ? tr('fermées') : (angle >= 80 && angle <= 95) ? tr('ouvertes') : tr('inclinées à') + ' ' + angle + '°';
            const allumees = leds.filter(v => v).length;
            const zone = elN('grove-pergola-etat', n);
            if (zone) zone.innerHTML = '<div><b>' + tr('Lames') + '</b> (P' + servo + ') : ' + lames + '</div>' +
                '<div><b>' + tr('Éclairage') + '</b> (P' + led + ') : ' + (allumees ? allumees + ' LED ' + tr('allumée(s)') : tr('éteint')) + '</div>';
        }
    }
    function afficherPluiePergola(n) {
        const c = elN('grove-pergola-pluie', n);
        if (!c) return;
        const v = elN('grove-pergola-pluie-val', n);
        if (v) v.textContent = c.value;
        const gouttes = elN('grove-pergola-gouttes', n);
        if (gouttes) gouttes.style.opacity = String(Math.min(1, Number(c.value) / 600));
        if (window.pergola3D) window.pergola3D.pluie(Number(c.value), n);
    }
    const secPergola = document.getElementById('grove-sec-pergola');
    if (secPergola) secPergola.addEventListener('input', e => {
        if (e.target && /^grove-pergola-pluie(-\d)?$/.test(e.target.id)) afficherPluiePergola(numeroExemplaire(e.target));
    });
    afficherPluiePergola(1);
    window.simu_pergolaEau = n => { const c = elN('grove-pergola-pluie', n || 1); return c ? Number(c.value) : 0; };
    window.simu_pergola = function(action, a, b, n) {
        window.simuQueue.push({ type: 'pergola', action: String(action), a: Number(a), b: Number(b), n: Number(n) || 1 });
    };
    window.pergolaTest = { etat: n => ({ angle: anglesPergola[(n || 1) - 1], leds: ledsPergolas[(n || 1) - 1].slice() }) };

    // ---- Kit portail a bras articule (dec. 2026) : angle du servomoteur de chaque portail, vues 3D (portail-3d.js) ----
    let anglesPortail = new Array(MAX_EXEMPLAIRES_SIMU).fill(0);
    function dessinerPortail() {
        const tr = t => (window.tr ? window.tr(t) : t);
        const nb = nbExemplaires('portail');
        exemplairesSection('portail', nb);
        const dp = window.LANGUE === 'en' ? ': ' : ' : ';
        for (let n = 1; n <= nb; n++) {
            const angle = anglesPortail[n - 1];
            if (window.portail3D) window.portail3D.maj(angle, n);
            const etat = angle <= 5 ? tr('fermé') : angle >= 170 ? tr('ouvert') : tr('entrouvert');
            const zone = elN('grove-portail-etat', n);
            if (zone) zone.innerHTML = '<div><b>' + tr('Portail') + '</b>' + dp + etat + '</div>' +
                '<div><b>' + tr('Servomoteur') + '</b> (P' + window.simu_portailBroche(n) + ')' + dp + angle + '°</div>';
        }
    }
    window.simu_portail = function(angle, n) { window.simuQueue.push({ type: 'portail', angle: Number(angle), n: Number(n) || 1 }); };
    window.simu_portailAngle = n => anglesPortail[(n || 1) - 1];
    window.portailTest = { etat: n => ({ angle: anglesPortail[(n || 1) - 1] }) };

    // ---- Kit porte d'entree (dec. 2026) : porte ouverte ou fermee (aimant), passage devant le PIR, vues 3D (porte-3d.js) ----
    // Fermee, l'aimant donne 150 µT sur l'axe x ; ouverte, il ne reste que le champ terrestre (30 µT). Un passage garde le
    // detecteur actif 3 secondes, comme le PIR Grove. Plusieurs portes : chacune s'ouvre et a son detecteur, mais la
    // boussole de la micro:bit ne mesure que l'aimant de la porte 1 (choix de l'utilisateur).
    const FORCE_PORTE_FERMEE = 150, FORCE_PORTE_OUVERTE = 30, DUREE_PASSAGE_PORTE = 3000;
    let portesOuvertes = new Array(MAX_EXEMPLAIRES_SIMU).fill(false);
    let passagesPorte = new Array(MAX_EXEMPLAIRES_SIMU).fill(0);
    const minuteursPorte = [];
    const mouvementPorte = n => Date.now() < passagesPorte[(n || 1) - 1];
    function dessinerPorte() {
        const tr = t => (window.tr ? window.tr(t) : t);
        const nb = nbExemplaires('porte');
        exemplairesSection('porte', nb);
        const dp = window.LANGUE === 'en' ? ': ' : ' : ';
        for (let n = 1; n <= nb; n++) {
            const ouverte = portesOuvertes[n - 1], mouvement = mouvementPorte(n);
            if (window.porte3D) window.porte3D.maj({ ouverte, mouvement }, n);
            const aimant = n === 1 ? ' (' + tr('aimant') + dp + (ouverte ? FORCE_PORTE_OUVERTE : FORCE_PORTE_FERMEE) + ' µT)' : ' (' + tr('aimant non mesuré') + ')';
            const zone = elN('grove-porte-etat', n);
            if (zone) zone.innerHTML = '<div><b>' + tr('Porte') + '</b>' + dp + tr(ouverte ? 'ouverte' : 'fermée') + aimant + '</div>' +
                '<div><b>' + tr('Mouvement') + '</b> (P' + window.simu_porteBroche(n) + ')' + dp + tr(mouvement ? 'oui' : 'non') + '</div>';
            [['grove-porte-fermee', !ouverte], ['grove-porte-ouverte', ouverte]].forEach(([id, oui]) => {
                const b = elN(id, n); if (b) b.setAttribute('aria-pressed', oui ? 'true' : 'false'); });
            const passage = elN('grove-porte-passage', n);
            if (passage) passage.classList.toggle('actif', mouvement);
        }
    }
    const secPorte = document.getElementById('grove-sec-porte');
    if (secPorte) secPorte.addEventListener('click', e => {
        const b = e.target && e.target.closest && e.target.closest('button');
        if (!b || !b.id) return;
        const n = numeroExemplaire(b);
        if (/^grove-porte-(fermee|ouverte)(-\d)?$/.test(b.id)) { portesOuvertes[n - 1] = /ouverte/.test(b.id); dessinerPorte(); }
        else if (/^grove-porte-passage(-\d)?$/.test(b.id)) {
            passagesPorte[n - 1] = Date.now() + DUREE_PASSAGE_PORTE;
            dessinerPorte();
            clearTimeout(minuteursPorte[n - 1]);
            minuteursPorte[n - 1] = setTimeout(dessinerPorte, DUREE_PASSAGE_PORTE + 50);
        }
    });
    window.simu_porteForce = () => (portesOuvertes[0] ? FORCE_PORTE_OUVERTE : FORCE_PORTE_FERMEE);
    window.simu_porteMouvement = n => mouvementPorte(n);
    window.porteTest = { etat: n => ({ ouverte: portesOuvertes[(n || 1) - 1], mouvement: mouvementPorte(n), force: window.simu_porteForce() }) };

    window.simu_accessbit = function(angle, n) { window.simuQueue.push({ type: 'accessbit', angle: Number(angle), n: Number(n) || 1 }); };

    function dessinerLeds() {
        dessinerStopbit();
        dessinerLampbit();
        if (!zoneLeds) return;
        const broches = Object.keys(etatLeds);
        if (!broches.length) {
            zoneLeds.innerHTML = '<span class="grove-vide">aucune broche pilotée</span>';
            return;
        }
        // Ordre des broches : celui du menu, pas celui des écritures, sinon
        // les pastilles sauteraient d'une exécution à l'autre.
        broches.sort((a, b) => Number(a) - Number(b));
        zoneLeds.innerHTML = broches.map(broche => {
            const niveau = etatLeds[broche];
            const f = niveau / 1023;
            // La luminosité perçue ne suit pas le rapport cyclique : une racine
            // rapproche l'affichage de ce que voit l'œil.
            const eclat = niveau ? 0.15 + 0.85 * Math.sqrt(f) : 0;
            return '<div class="led-broche" data-broche="' + broche + '">' +   // data-broche : couleur choisie dans le montage (montage.js)
                   '<span class="led-socle"><span class="led-pastille" style="opacity:' +
                   eclat.toFixed(3) + '"></span></span>' +
                   '<span class="led-nom">P' + broche + '</span>' +
                   '<span class="led-val">' + niveau + '</span></div>';
        }).join('');
    }

    // Chaque section du panneau Grove n'apparaît que si un bloc du module
    // correspondant est posé dans le programme : sur un projet qui n'utilise
    // qu'un ruban, les neuf autres n'ont rien à faire à l'écran.
    const SECTIONS_GROVE = [
        ['grove-sec-led',      /^grove_led_/],
        ['grove-sec-ruban',    /^(grove_ruban_|bitmaker_led)/],
        ['grove-sec-4digit',   /^grove_4d_/],
        ['grove-sec-ultrason', /^grove_ultrason_/],
        ['grove-sec-joystick', /^grove_joystick_/],
        ['grove-sec-potentiometre', /^grove_potentiometre$/],
        ['grove-sec-bouton',   /^grove_bouton_/],
        ['grove-sec-lumiere',  /^grove_lumiere$/],
        ['grove-sec-pir',      /^grove_pir$/],
        ['grove-sec-buzzer',   /^grove_buzzer_/],
        ['grove-sec-mp3',      /^grove_mp3_/],
        ['grove-sec-relais',   /^grove_relais$/],
        ['grove-sec-stopbit',  /^stopbit_/],
        ['grove-sec-lampbit',  /^lampbit_/],
        ['grove-sec-accessbit', /^accessbit_/],
        ['grove-sec-pergola',  /^pergola_/],
        ['grove-sec-portail',  /^portail_/],
        ['grove-sec-porte',    /^porte_/],
        ['grove-sec-iotbit',   /^iotbit_/],
        ['grove-sec-oled',     /^grove_oled_/],
        ['grove-sec-gestes',   /^grove_gestes_/],
        ['grove-sec-lcd',      /^grove_lcd(rgb)?_/],
        // Les SCD mesurent aussi température et humidité : leurs curseurs
        // servent donc aux trois capteurs.
        ['grove-sec-th',       /^grove_(th_|scd30_|scd41_|bmp280$)/],
        ['grove-sec-co2',      /^grove_(scd(30|41)_|sgp30$)/],
        ['grove-sec-pression', /^grove_bmp280$/],
        ['grove-sec-cov',      /^grove_sgp30$/],
        ['grove-sec-rtc',      /^grove_rtc_/],
        ['grove-sec-barreled', /^grove_barre_/],
        ['grove-sec-couleur',  /^grove_couleur_/],
        ['grove-sec-moteurs',  /^grove_moteur_/],
        ['grove-sec-servos',   /^(servo_|grove_pca_|dfr_servo$)/],
        ['grove-sec-dfr',      /^dfr_(moteur|moteur_arreter|pas_a_pas)$/],
        ['grove-sec-motorbit', /^motorbit_/],
        ['grove-sec-radio',    /^radio_quand_recu$/],
    ];

    function rafraichirPanneauGrove() {
        // Legendes des cartes Kitronik : broches du bloc « cabler », a jour des qu'il change (sans attendre la simulation).
        dessinerStopbit();
        dessinerPergola();
        dessinerPortail();
        dessinerPorte();
        dessinerLampbit();
        dessinerAccessbit();
        const types = window.workspace.getAllBlocks(false).map(b => b.type);
        let auMoinsUne = false;
        for (const [id, motif] of SECTIONS_GROVE) {
            const section = document.getElementById(id);
            if (!section) continue;
            const utilise = types.some(t => motif.test(t));
            section.classList.toggle('replie', !utilise);
            if (utilise) auMoinsUne = true;
        }
        const panneau = document.getElementById('grove-panneau');
        if (panneau) panneau.classList.toggle('replie', !auMoinsUne);
        // Au moins deux des trois kits (pergola, portail, porte d'entree) : une seule scene 3D (section « Maquettes »,
        // maquettes-3d.js) remplace leurs vues et ne montre que les kits utilises ; legendes et commandes restent.
        // Plusieurs exemplaires (dec. 2026) : nombre de chaque kit ; deux exemplaires du meme kit suffisent a la scene commune.
        const nbKit = ext => (types.some(t => t.startsWith(ext + '_')) ? nombreExemplaires(ext) : 0);
        const kitsUtilises = { pergola: nbKit('pergola'), portail: nbKit('portail'), porte: nbKit('porte') };
        const commune = Object.values(kitsUtilises).reduce((a, b) => a + b, 0) >= 2
            && !!(window.maquettes3D && window.maquettes3D.disponible());
        if (commune) window.maquettes3D.kits(kitsUtilises);
        const secMaquettes = document.getElementById('grove-sec-maquettes');
        if (secMaquettes) secMaquettes.classList.toggle('replie', !commune);
        // Scene retiree pendant qu'elle est agrandie : on la reduit (sinon le plein cadre et son voile restent a l'ecran)
        if (!commune && window.maquettes3D && window.maquettes3D.agrandir) window.maquettes3D.agrandir(false);
        ['grove-sec-pergola', 'grove-sec-portail', 'grove-sec-porte'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.toggle('vue3d-commune', commune); });
        [window.maquettes3D, window.pergola3D, window.portail3D, window.porte3D].forEach(v => { if (v && v.reevaluer) v.reevaluer(); });
        // Au moins deux cartes Kitronik (feu, lampadaire, barriere ; dec. 2026) : scene 3D commune (section « Cartes
        // Kitronik », kitronik-3d.js) avec les cartes utilisees ; leurs petits dessins 2D sont masques, legendes et curseur restent.
        // Plusieurs exemplaires (dec. 2026) : nombre de cartes de chaque sorte (deux feux suffisent a montrer la scene).
        const cartesKitronik = { stopbit: nbKit('stopbit'), lampbit: nbKit('lampbit'), accessbit: nbKit('accessbit') };
        const sceneKitronik = Object.values(cartesKitronik).reduce((a, b) => a + b, 0) >= 2
            && !!(window.kitronik3D && window.kitronik3D.disponible());
        if (sceneKitronik) window.kitronik3D.cartes(cartesKitronik);
        const secKitronik = document.getElementById('grove-sec-kitronik');
        if (secKitronik) secKitronik.classList.toggle('replie', !sceneKitronik);
        if (!sceneKitronik && window.kitronik3D && window.kitronik3D.agrandir) window.kitronik3D.agrandir(false);
        ['grove-sec-stopbit', 'grove-sec-lampbit', 'grove-sec-accessbit'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.toggle('vue3d-commune', sceneKitronik); });
        if (window.kitronik3D) window.kitronik3D.reevaluer();

        // Montrer ou masquer ces sections change la hauteur de la colonne de
        // droite, donc celle du canevas. Sans cet avertissement, Blockly garde
        // en cache une hauteur perimee et place la corbeille hors de l'ecran.
        // Lire la geometrie force le navigateur a recalculer la mise en page :
        // l'appel synchrone voit donc deja les sections montrees ou masquees.
        Blockly.svgResize(window.workspace);
    }

    // ---- Premier lot Grove : buzzer, relais, ecran OLED ----
    let etatSortiesGrove = { buzzer: {}, relais: {} };
    let tamponOled = new Array(8).fill(' '.repeat(21));
    let oledActif = false;

    // Son du buzzer actif : un seul oscillateur (2,3 kHz, faible volume) tant qu'au moins un buzzer sonne.
    let sonBuzzer = null;
    function majSonBuzzer() {
        const sonne = Object.values(etatSortiesGrove.buzzer).some(v => v);
        if (sonne && !sonBuzzer) {
            try {
                const Contexte = window.AudioContext || window.webkitAudioContext;
                const contexte = new Contexte();
                const osc = contexte.createOscillator(), gain = contexte.createGain();
                osc.type = 'square'; osc.frequency.value = 2300; gain.gain.value = 0.03;
                osc.connect(gain); gain.connect(contexte.destination); osc.start();
                sonBuzzer = contexte;
            } catch (erreur) { sonBuzzer = null; }
        } else if (!sonne && sonBuzzer) {
            sonBuzzer.close().catch(() => {});
            sonBuzzer = null;
        }
    }
    // Arret de la simulation : le buzzer se tait (appele par simu_clearQueue).
    window.arreterBuzzerGrove = function() {
        etatSortiesGrove.buzzer = {};
        majSonBuzzer();
        dessinerSortiesGrove();
        reinitialiserMp3();
    };

    // Lecteur MP3 Grove : etat (piste, lecture, volume, mode) dans « Peripheriques », comme le comprendrait le vrai
    // module, et musique jouee par le navigateur : les pistes 1 a 6 sont les melodies de musiques-mp3.js (libres de
    // droits), a la place des fichiers de la carte microSD. Suivant / Precedent tournent en boucle sur ces pistes.
    const MODES_MP3 = ['une fois', 'répéter la piste', 'tout répéter', 'aléatoire'];
    const DEMI_TONS_MP3 = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    /** « A4 » -> 440 Hz ; « R » (silence) ou note inconnue -> 0. */
    function frequenceNoteMp3(nom) {
        const m = /^([A-G])([#b]?)(\d)$/.exec(nom);
        if (!m) return 0;
        const midi = DEMI_TONS_MP3[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
        return 440 * Math.pow(2, (midi - 69) / 12);
    }
    const pistesMp3 = () => window.MUSIQUES_MP3 || [];
    let etatMp3 = null;
    let sonMp3 = null;   // { contexte, gain, reste (ms), debut, fin (minuterie de fin de piste) }
    function arreterSonMp3() {
        if (!sonMp3) return;
        clearTimeout(sonMp3.fin);
        sonMp3.contexte.close().catch(() => {});
        sonMp3 = null;
    }
    // Volume 0 a 31 du module -> gain du navigateur (courbe quadratique, plafond modere : ce n'est qu'un essai)
    const gainMp3 = () => Math.pow(etatMp3.volume / 31, 2) * 0.3;
    function jouerPisteMp3() {
        arreterSonMp3();
        const morceau = pistesMp3()[etatMp3.piste - 1];
        etatMp3.absente = !morceau;
        if (!morceau) { etatMp3.lecture = 'arrêt'; return; }
        try {
            const Contexte = window.AudioContext || window.webkitAudioContext;
            const contexte = new Contexte(), gain = contexte.createGain();
            gain.gain.value = gainMp3();
            gain.connect(contexte.destination);
            const temps = 60 / morceau.tempo, jetons = morceau.notes.trim().split(/\s+/);
            let t = contexte.currentTime + 0.05;
            for (let i = 0; i + 1 < jetons.length; i += 2) {
                const f = frequenceNoteMp3(jetons[i]), d = Number(jetons[i + 1]) * temps;
                if (f && d > 0) {
                    // Son « triangle » doux, attaque et relache courtes : les notes repetees restent distinctes
                    const osc = contexte.createOscillator(), env = contexte.createGain();
                    osc.type = 'triangle'; osc.frequency.value = f;
                    env.gain.setValueAtTime(0, t);
                    env.gain.linearRampToValueAtTime(1, t + 0.012);
                    env.gain.setValueAtTime(1, Math.max(t + 0.012, t + d * 0.82));
                    env.gain.linearRampToValueAtTime(0, t + d * 0.92);
                    osc.connect(env); env.connect(gain);
                    osc.start(t); osc.stop(t + d);
                }
                t += d;
            }
            const duree = (t - contexte.currentTime) * 1000 + 150;
            sonMp3 = { contexte, gain, reste: duree, debut: performance.now(), fin: setTimeout(finPisteMp3, duree) };
        } catch (erreur) { sonMp3 = null; }
    }
    function pauseSonMp3(enPause) {
        if (!sonMp3) return;
        clearTimeout(sonMp3.fin);
        if (enPause) {
            sonMp3.reste -= performance.now() - sonMp3.debut;
            sonMp3.contexte.suspend().catch(() => {});
        } else {
            sonMp3.debut = performance.now();
            sonMp3.contexte.resume().catch(() => {});
            sonMp3.fin = setTimeout(finPisteMp3, Math.max(0, sonMp3.reste));
        }
    }
    // Fin d'une piste : selon le mode de lecture, comme le module (une fois, repeter, tout repeter, aleatoire)
    function finPisteMp3() {
        const n = pistesMp3().length;
        if (!etatMp3 || etatMp3.lecture !== 'lecture' || !n) return;
        if (etatMp3.mode === 0) { arreterSonMp3(); etatMp3.lecture = 'arrêt'; dessinerMp3(); return; }
        if (etatMp3.mode === 2) etatMp3.piste = etatMp3.piste >= n ? 1 : etatMp3.piste + 1;
        if (etatMp3.mode === 3) etatMp3.piste = 1 + Math.floor(Math.random() * n);
        jouerPisteMp3();
        dessinerMp3();
    }
    function reinitialiserMp3() {
        arreterSonMp3();
        etatMp3 = { piste: 1, lecture: 'arrêt', volume: 20, mode: 0, utilise: false, absente: false };
        dessinerMp3();
    }
    function dessinerMp3() {
        const zone = document.getElementById('grove-mp3');
        if (!zone || !etatMp3) return;
        if (!etatMp3.utilise) { zone.innerHTML = '<span class="grove-vide">' + window.tr('aucun ordre reçu') + '</span>'; return; }
        const symbole = { 'lecture': '▶', 'pause': '❚❚', 'arrêt': '■' }[etatMp3.lecture];
        const morceau = pistesMp3()[etatMp3.piste - 1];
        const titre = morceau ? window.tr(morceau.titre) : window.tr('piste absente (le simulateur en a {n})', { n: pistesMp3().length });
        zone.innerHTML = '<div class="grove-sortie mp3-etat"><span class="mp3-symbole' + (etatMp3.lecture === 'lecture' ? ' on' : '') +
            '" aria-hidden="true">' + symbole + '</span><span>' +
            window.tr('Piste {p} : {t}', { p: etatMp3.piste, t: titre }) + '<br>' +
            window.tr('{l} · volume {v} · {m}', { l: window.tr(etatMp3.lecture === 'arrêt' ? 'à l\'arrêt' : etatMp3.lecture),
                                                  v: etatMp3.volume, m: window.tr(MODES_MP3[etatMp3.mode] || '') }) + '</span></div>';
    }
    window.etatMp3Test = () => etatMp3 && Object.assign({ son: !!sonMp3, suspendu: !!(sonMp3 && sonMp3.contexte.state === 'suspended') }, etatMp3);
    function appliquerMp3(action) {
        const e = etatMp3, n = Math.max(1, pistesMp3().length);
        e.utilise = true;
        if (action.quoi === 'piste') { e.piste = Math.max(1, Math.round(action.valeur)); e.lecture = 'lecture'; jouerPisteMp3(); }
        else if (action.quoi === 'volume') e.volume = Math.max(0, Math.min(31, Math.round(action.valeur)));
        else if (action.quoi === 'mode') e.mode = Math.round(action.valeur);
        else if (action.ordre === 'lecture_pause') {
            if (e.lecture === 'lecture') { e.lecture = 'pause'; pauseSonMp3(true); }
            else if (e.lecture === 'pause' && sonMp3) { e.lecture = 'lecture'; pauseSonMp3(false); }
            else { e.lecture = 'lecture'; jouerPisteMp3(); }
        }
        else if (action.ordre === 'stop') { e.lecture = 'arrêt'; arreterSonMp3(); }
        else if (action.ordre === 'suivant') { e.piste = e.piste >= n ? 1 : e.piste + 1; e.lecture = 'lecture'; jouerPisteMp3(); }
        else if (action.ordre === 'precedent') { e.piste = e.piste <= 1 ? n : e.piste - 1; e.lecture = 'lecture'; jouerPisteMp3(); }
        else if (action.ordre === 'volume+') e.volume = Math.min(31, e.volume + 2);
        else if (action.ordre === 'volume-') e.volume = Math.max(0, e.volume - 2);
        if (sonMp3) sonMp3.gain.gain.value = gainMp3();
        dessinerMp3();
    }
    window.simu_mp3 = function(quoi, ordre, valeur) {
        window.simuQueue.push({ type: 'mp3', quoi: String(quoi), ordre: String(ordre), valeur: Number(valeur) });
    };
    reinitialiserMp3();

    function dessinerSortiesGrove() {
        const lignes = (etat, dessin) => {
            const broches = Object.keys(etat).sort();
            return broches.length ? broches.map(b => dessin(b.replace(/^pin/, 'P').replace(/^(\d)/, 'P$1'), etat[b])).join('')
                                  : '<span class="grove-vide">aucun</span>';
        };
        if (zoneBuzzer) {
            zoneBuzzer.innerHTML = lignes(etatSortiesGrove.buzzer, (nom, on) =>
                '<div class="grove-sortie"><span class="buzzer-pastille' + (on ? ' on' : '') + '"></span>' + nom + ' : ' +
                (on ? 'sonne' : 'silencieux') + '</div>');
        }
        if (zoneRelais) {
            // Relais : module Grove dessine (modele A, choix de l'utilisateur), voyant rouge quand le contact est ferme.
            zoneRelais.innerHTML = lignes(etatSortiesGrove.relais, (nom, on) =>
                '<div class="relais-module' + (on ? ' actif' : '') + '">' +
                '<svg viewBox="0 0 120 100" width="72" height="60" aria-hidden="true">' +
                '<rect class="pot-carte" x="18" y="8" width="84" height="88" rx="6"/>' +
                '<circle class="pot-trou" cx="26" cy="16" r="3"/><circle class="pot-trou" cx="94" cy="16" r="3"/>' +
                '<rect class="relais-boitier" x="34" y="22" width="52" height="38" rx="3"/>' +
                '<text class="relais-marque" x="60" y="45" text-anchor="middle">RELAY</text>' +
                '<rect class="relais-bornier" x="30" y="68" width="24" height="14" rx="2"/>' +
                '<circle class="relais-vis" cx="37" cy="75" r="3"/><circle class="relais-vis" cx="47" cy="75" r="3"/>' +
                '<circle class="module-led" cx="80" cy="75" r="5"/></svg>' +
                '<span>' + nom + ' : ' + (on ? 'fermé (marche)' : 'ouvert (arrêt)') + '</span></div>');
        }
        majSonBuzzer();
    }

    // Ecran OLED 128 x 64 dessine point par point avec la meme police que le pilote (POLICE_OLED).
    function dessinerOled() {
        if (!toileOled) return;
        const ctx = toileOled.getContext('2d');
        const p = toileOled.width / 128;
        ctx.fillStyle = '#04070b';
        ctx.fillRect(0, 0, toileOled.width, toileOled.height);
        if (!oledActif) return;
        ctx.fillStyle = '#d6f1ff';
        tamponOled.forEach((ligne, y) => {
            for (let x = 0; x < ligne.length; x++) {
                const o = (ligne.charCodeAt(x) - 32) * 5;
                if (o <= 0) continue;
                for (let k = 0; k < 5; k++) {
                    const colonne = window.POLICE_OLED[o + k];
                    for (let b = 0; b < 8; b++) {
                        if (colonne & (1 << b)) ctx.fillRect((x * 6 + k) * p, (y * 8 + b) * p, p, p);
                    }
                }
            }
        });
    }

    function reinitialiserGrove() {
        if (zoneRuban) {
            zoneRuban.innerHTML = '<span class="grove-vide">non défini</span>';
            ledsRuban = [];
        }
        afficher7Segments('00,00,00,00', false);
        gesteGroveEnAttente = '';
        tamponLcd = ['                ', '                '];
        canalLcd = null;
        lcdCanaux = {};
        canalMuxSimu = null;
        pileMuxSimu.length = 0;
        if (zoneLcd) zoneLcd.classList.remove('eteint');
        fondLcdRgb = null;
        retroLcdAllume = true;
        appliquerFondLcd();
        dessinerLcd();
        etatMoteurs = { 1: 'arrêt', 2: 'arrêt' };
        dessinerMoteurs();
        etatDfrMoteurs = {};
        etatDfrPas = {};
        dessinerDfr();
        etatMotorbit = {};
        dessinerMotorbit();
        etatLeds = {};
        dessinerLeds();
        anglesAccessbit = anglesAccessbit.map(() => 90);
        dessinerAccessbit();
        anglesPergola = anglesPergola.map(() => 0);
        ledsPergolas = ledsPergolas.map(() => new Array(10).fill(0));
        dessinerPergola();
        anglesPortail = anglesPortail.map(() => 0);
        dessinerPortail();
        passagesPorte = passagesPorte.map(() => 0);   // la position des portes reste celle choisie par l'utilisateur
        dessinerPorte();
        etatIot = null;
        dessinerIot();
        etatServos = {};
        dessinerServos();
        etatSortiesGrove = { buzzer: {}, relais: {} };
        dessinerSortiesGrove();
        tamponOled = tamponOled.map(() => ' '.repeat(21));
        oledActif = false;
        dessinerOled();
        dessinerBarreLed('');
        afficherRtc();
    }

    window.simu_rubanDefinir = function(nombre) {
        window.simuQueue.push({ type: 'rubanDef', nombre: Number(nombre) });
    };
    window.simu_rubanAfficher = function(couleurs) {
        window.simuQueue.push({ type: 'rubanShow', couleurs: String(couleurs) });
    };
    window.simu_afficheur = function(motifs, points) {
        window.simuQueue.push({ type: 'afficheur', motifs: String(motifs), points: !!points });
    };
    window.simu_afficheurLuminosite = function(niveau) {
        window.simuQueue.push({ type: 'afficheurLum', niveau: Number(niveau) });
    };

    window.simu_led = function(broche, niveau) {
        window.simuQueue.push({ type: 'led', broche: String(broche), niveau: Number(niveau) });
    };

    window.simu_lcd = function(action, texte, x, y) {
        window.simuQueue.push({ type: 'lcd', action: String(action),
                                texte: String(texte), x: Number(x), y: Number(y), canal: canalMuxSimu });
    };
    // Multiplexeur I2C (bloc « sur le canal … ») : canal ouvert au moment ou le programme ecrit sur l'ecran. Chaque
    // canal a son propre ecran LCD simule (dec. 2026, demande de l'utilisateur : deux ecrans, deux textes).
    let canalMuxSimu = null;
    const pileMuxSimu = [];
    window.simu_mux = function(canal) { pileMuxSimu.push(canalMuxSimu); canalMuxSimu = Number(canal); };
    window.simu_muxFin = function() { canalMuxSimu = pileMuxSimu.length ? pileMuxSimu.pop() : null; };
    window.simu_motorbitMoteur = function(numero, vitesse) {
        window.simuQueue.push({ type: 'motorbitMoteur', numero: Number(numero), vitesse: Number(vitesse) });
    };
    window.simu_dfrMoteur = function(numero, vitesse) {
        window.simuQueue.push({ type: 'dfrMoteur', numero: Number(numero), vitesse: Number(vitesse) });
    };
    window.simu_dfrPas = function(paire, modele, degres, duree) {
        window.simuQueue.push({ type: 'dfrPas', paire: String(paire), modele: modele === 28 ? '28BYJ-48' : '42BYGH',
                                degres: Number(degres), duree: Number(duree) });
    };
    window.simu_moteur = function(canal, vitesse) {
        window.simuQueue.push({ type: 'moteur', canal: Number(canal), vitesse: vitesse });
    };
    // Un seul message est delivre par declenchement, comme une vraie boite aux
    // lettres qu'on vide : sans cela le meme message reviendrait a chaque tour.
    let messageRadioEnAttente = '';
    window.simu_radioRecevoir = function() {
        const m = messageRadioEnAttente;
        messageRadioEnAttente = '';
        return m;
    };

    // ---- Radio entre simulateurs (multi-editeur radio, multi.html, ou deux onglets du meme navigateur) ----
    // radio.send() du simulateur publie le message sur un BroadcastChannel ; chaque autre editeur dont la radio est
    // allumee sur le meme groupe et le meme canal le recoit comme avec « Simuler la reception ». Reglages par defaut de
    // MicroPython : groupe 0, canal 7. Tant que le programme recepteur n'a pas tourne, ses reglages sont lus dans son
    // code (radio.on(), radio.config(group=N) / channel=N ecrits en nombres).
    const ID_RADIO = Math.random().toString(36).slice(2);
    const radioSimu = { connue: false, code: '', allumee: false, groupe: 0, canal: 7 };
    window.simu_radioEtat = function(quoi, valeur) {
        const code = String(window.currentPythonCode || '');
        if (!radioSimu.connue || radioSimu.code !== code) Object.assign(radioSimu, reglagesRadioDuCode(), { connue: true, code });
        radioSimu[quoi] = quoi === 'allumee' ? !!valeur : Number(valeur);
    };
    function reglagesRadioDuCode() {
        const code = String(window.currentPythonCode || '');
        const nombre = (motif, defaut) => { const m = code.match(motif); return m ? Number(m[1]) : defaut; };
        return { allumee: /radio\.on\(\)/.test(code), groupe: nombre(/radio\.config\([^)]*group\s*=\s*(\d+)/, 0),
                 canal: nombre(/radio\.config\([^)]*channel\s*=\s*(\d+)/, 7) };
    }
    // Reglages vus pendant l'execution, tant que le programme n'a pas change depuis ; sinon ceux ecrits dans le code.
    const reglagesRadio = () => (radioSimu.connue && radioSimu.code === String(window.currentPythonCode || '') ? radioSimu : reglagesRadioDuCode());
    let busRadio = null;
    try { busRadio = 'BroadcastChannel' in window ? new BroadcastChannel('microbit-radio-v1') : null; } catch (erreur) { busRadio = null; }
    window.simu_radioEmettre = function(message) {
        const r = reglagesRadio();
        if (!busRadio || !r.allumee) return;
        busRadio.postMessage({ id: ID_RADIO, groupe: r.groupe, canal: r.canal, message: String(message) });
        if (typeof window.consoleAjouterLigne === 'function') window.consoleAjouterLigne('Radio, envoyé : ' + message, 'info');
    };
    // Messages recus en file, un seul par declenchement (comme « Simuler la reception », qui poursuit la simulation
    // en cours ou la lance) ; 60 ms entre deux messages pour que chacun soit traite par le programme.
    const fileRadio = [];
    function distribuerRadio() {
        if (!fileRadio.length) return;
        messageRadioEnAttente = fileRadio.shift();
        if (typeof window.consoleAjouterLigne === 'function') window.consoleAjouterLigne('Radio, reçu : ' + messageRadioEnAttente, 'info');
        window.simu_continuerOuLancer();
        messageRadioEnAttente = '';
        if (fileRadio.length) setTimeout(distribuerRadio, 60);
    }
    if (busRadio) {
        busRadio.onmessage = (ev) => {
            const d = ev.data || {}, r = reglagesRadio();
            if (d.id === ID_RADIO || !r.allumee || d.groupe !== r.groupe || d.canal !== r.canal) return;
            if (typeof window.simu_continuerOuLancer !== 'function') return;
            if (fileRadio.length < 20) fileRadio.push(String(d.message));   // au-dela, perdus comme sur la carte
            if (fileRadio.length === 1) distribuerRadio();
        };
    }

    window.simu_servo = function(broche, mode, valeur, angle) {
        window.simuQueue.push({ type: 'servo', broche: String(broche), mode: String(mode),
                                valeur: Math.round(Number(valeur)), angle: Number(angle) });
    };

    // ------------------------------------------
    // MAQUEEN PLUS — position réelle sur une piste
    // ------------------------------------------
    // Le robot avance vraiment (position + cap) selon la vitesse de chaque
    // roue, et les capteurs de ligne lisent la couleur du pixel de la piste
    // sous eux. Pour que ça ait un sens boucle après boucle (pas seulement un
    // aller simple), l'exécution du programme est retravaillée plus bas
    // (« TOURS DE BOUCLE ») pour qu'un tour ne démarre qu'une fois le
    // précédent visuellement terminé — un capteur lu au tour 2 voit donc la
    // position mise à jour par le tour 1, pas celle du tour 0.

    // Piste et canevas PARTAGÉS par les trois robots (Maqueen Plus, Kitrobot
    // v2, Maqueen Lite) : un seul actif à la fois, celui dont un bloc est
    // posé sur l'espace de travail. Les blocs IR (lorsque_ir_*) comptent
    // pour Maqueen Plus (même chassis), la télécommande n'a pas son propre
    // robot. Function déclarée tôt (hoisting) : utilisée par les trois
    // sections qui suivent avant que celle-ci ne soit "physiquement" lue.
    function robotActifDetecte() {
        const blocs = window.workspace.getAllBlocks(false);
        if (blocs.some(b => b.type.startsWith('maqueen_') || b.type === 'lorsque_ir_noire' || b.type === 'lorsque_ir_grise')) return 'maqueen';
        if (blocs.some(b => b.type.startsWith('kitrobot_'))) return 'kitrobot';
        if (blocs.some(b => b.type.startsWith('maqueenlite_') || b.type === 'lorsque_maqueenlite_ligne')) return 'maqueenlite';
        return null;
    }

    const MQ_LARGEUR = 300, MQ_HAUTEUR = 220;
    const MQ_EMPATTEMENT = 20;        // distance entre les deux roues, en px
    const MQ_VITESSE_MAX = 70;        // px/s a vitesse moteur 255
    const MQ_AVANT_CAPTEURS = 12;     // distance des capteurs devant le centre du robot
    const MQ_DECALAGE_CAPTEUR = { L2: -16, L1: -8, M: 0, R1: 8, R2: 16 };
    // Réglable par le curseur "Largeur de la piste" du panneau : plus étroit,
    // plus facile de perdre la ligne (utile pour un suiveur de ligne plus
    // exigeant) ; relu par les DEUX fonctions de dessin (normale et aperçu
    // d'édition), jamais recalculé ailleurs.
    let MQ_LARGEUR_LIGNE = 26;
    // Réglable par le curseur "Échelle du robot" : purement visuel (transform
    // scale, appliqué après translate/rotate), sans effet sur MQ.x/y/cap ni
    // sur la position des capteurs — le robot peut donc paraître plus gros
    // que la piste sans que la simulation en soit changée. La piste garde
    // overflow:hidden : à forte échelle, le robot peut être rogné près des
    // bords, c'est attendu.
    let MQ_ECHELLE_ROBOT = 1;

    // Plusieurs tracés possibles pour la même piste (même fond, même trait
    // blanc dont la largeur se règle via MQ_LARGEUR_LIGNE) : chacun fournit
    // son propre point de départ, un point qui a du sens sur SON tracé n'en
    // a pas forcément sur un autre.
    const PISTES_MAQUEEN = {
        ovale: {
            nom: 'Boucle ovale',
            depart: { x: 150, y: 42, cap: 0 },
            dessiner(ctx) {
                ctx.beginPath();
                ctx.roundRect(34, 30, MQ_LARGEUR - 68, MQ_HAUTEUR - 60, 44);
                ctx.stroke();
            }
        },
        rectangulaire: {
            nom: 'Circuit rectangulaire',
            depart: { x: 150, y: 30, cap: 0 },
            dessiner(ctx) {
                // Coins presque vifs (petit rayon) : virages plus brusques
                // qu'un simple ovale, pour mettre un peu plus a l'epreuve un
                // programme suiveur de ligne.
                ctx.beginPath();
                ctx.roundRect(34, 30, MQ_LARGEUR - 68, MQ_HAUTEUR - 60, 8);
                ctx.stroke();
            }
        },
        huit: {
            nom: 'Circuit en huit',
            depart: { x: 90, y: 30, cap: 0 },
            dessiner(ctx) {
                // Deux boucles qui se chevauchent au milieu : le trait blanc
                // se croise tout seul dans la zone commune, pas besoin de
                // calculer une intersection a la main.
                ctx.beginPath();
                ctx.roundRect(20, 30, 140, MQ_HAUTEUR - 60, 38);
                ctx.stroke();
                ctx.beginPath();
                ctx.roundRect(120, 30, 140, MQ_HAUTEUR - 60, 38);
                ctx.stroke();
            }
        },
        depart_arrivee: {
            // Tracé ouvert (pas refermé), à l'origine dédié au Kitrobot v2 —
            // désormais un choix de piste comme un autre, utilisable par
            // n'importe quel robot. Les fanions "Départ"/"Arrivée" (voir
            // rafraichirPisteEtRobots) ne s'affichent que sur ce tracé.
            nom: 'Ligne droite (départ/arrivée)',
            depart: { x: 40, y: MQ_HAUTEUR / 2, cap: 0 },
            dessiner(ctx) {
                ctx.beginPath();
                ctx.moveTo(30, MQ_HAUTEUR / 2);
                ctx.lineTo(MQ_LARGEUR - 30, MQ_HAUTEUR / 2);
                ctx.stroke();
            }
        }
    };

    // --- Piste personnalisée : éditeur à points de passage ---
    //
    // Un tracé personnalisé se résume à une liste de points {x, y} reliés par
    // des segments droits, refermée du dernier au premier — même technique de
    // rendu que les pistes fixes (trait blanc épais sur fond vert), donc la
    // lecture des capteurs de ligne (qui relit le pixel du canevas) marche
    // sans rien y changer.

    const CLE_PISTE_PERSO_MAQUEEN = 'easybloc_ts_piste_maqueen_perso';
    // Nom Easybloc (31 oct. 2026) : reglages enregistres sous l'ancienne cle repris une fois.
    try { if (localStorage.getItem(CLE_PISTE_PERSO_MAQUEEN) === null && localStorage.getItem('blockly_ts_piste_maqueen_perso') !== null)
              localStorage.setItem(CLE_PISTE_PERSO_MAQUEEN, localStorage.getItem('blockly_ts_piste_maqueen_perso')); } catch (erreur) { /* stockage indisponible */ }

    function dessinerPolylineFermeeMaqueen(ctx, points) {
        if (points.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
        if (points.length >= 3) ctx.closePath();
        ctx.stroke();
    }

    /** Le robot démarre en direction du deuxième point : face à la piste, pas au hasard. */
    function calculerDepartPisteMaqueen(points) {
        const cap = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) * 180 / Math.PI;
        return { x: points[0].x, y: points[0].y, cap };
    }

    function construirePisteMaqueenDepuisPoints(points) {
        return {
            nom: 'Piste personnalisée',
            points,   // conservés à part (pas seulement dans la fermeture dessiner) pour pouvoir rouvrir l'édition
            depart: calculerDepartPisteMaqueen(points),
            dessiner(ctx) { dessinerPolylineFermeeMaqueen(ctx, points); }
        };
    }

    function chargerPistePersoMaqueen() {
        try {
            const brut = localStorage.getItem(CLE_PISTE_PERSO_MAQUEEN);
            if (!brut) return;
            const points = JSON.parse(brut);
            if (Array.isArray(points) && points.length >= 3) {
                PISTES_MAQUEEN.perso = construirePisteMaqueenDepuisPoints(points);
            }
        } catch (erreur) { /* stockage indisponible ou corrompu : pas de piste perso */ }
    }

    function sauvegarderPistePersoMaqueen(points) {
        try { localStorage.setItem(CLE_PISTE_PERSO_MAQUEEN, JSON.stringify(points)); }
        catch (erreur) { /* stockage indisponible : la piste vaut pour la session */ }
    }

    chargerPistePersoMaqueen();

    let pisteMaqueenActuelle = 'ovale';
    // Pas une constante : glisser le robot sur la piste (voir plus bas) deplace
    // le point de depart lui-meme, pour que "Reinitialiser" reparte de la ou
    // il a ete pose plutot que d'annuler le placement a chaque reinitialisation.
    // Changer de piste (voir changerPisteMaqueen) le remplace aussi : le point
    // de depart d'une piste n'a aucune raison de tomber sur le trace d'une
    // autre.
    let MQ_DEPART = { ...PISTES_MAQUEEN[pisteMaqueenActuelle].depart };

    const MQ = {
        actif: false,               // un bloc Maqueen a-t-il ete pose ?
        x: MQ_DEPART.x, y: MQ_DEPART.y, cap: MQ_DEPART.cap,
        vGauche: 0, vDroite: 0,
        phareG: false, phareD: false,
        rgb: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]   // L1, L2, R2, R1
    };

    const canevasPisteMaqueen = document.getElementById('maqueen-piste-canevas');
    const robotMaqueenEl = document.getElementById('maqueen-robot');
    const selecteurPisteMaqueen = document.getElementById('maqueen-piste-select');
    const phareGEl = document.getElementById('maqueen-phare-g');
    const phareDEl = document.getElementById('maqueen-phare-d');
    const delsMaqueen = [
        document.getElementById('maqueen-del-l1'), document.getElementById('maqueen-del-l2'),
        document.getElementById('maqueen-del-r2'), document.getElementById('maqueen-del-r1')
    ];
    // Les deux LED dessinées sur le robot lui-même (pas seulement dans le
    // panneau) : L1 à gauche, R1 à droite, mêmes indices que delsMaqueen.
    const delsSpriteMaqueen = [
        document.getElementById('maqueen-sprite-del-1'), document.getElementById('maqueen-sprite-del-2')
    ];
    const curseurDistanceMaqueen = document.getElementById('maqueen-distance');
    // willReadFrequently : les capteurs de ligne relisent des pixels du
    // canevas a chaque deplacement du robot, plus souvent depuis que les
    // indicateurs ci-dessous en ajoutent jusqu'a cinq de plus a chaque fois.
    const ctxPisteMaqueen = canevasPisteMaqueen
        ? canevasPisteMaqueen.getContext('2d', { willReadFrequently: true }) : null;
    const ligneCapteursMaqueenEl = document.getElementById('maqueen-ligne-capteurs');
    const chipsCapteursLigneMaqueen = {};
    if (ligneCapteursMaqueenEl) {
        ligneCapteursMaqueenEl.querySelectorAll('.maqueen-capteur-ligne').forEach(chip => {
            chipsCapteursLigneMaqueen[chip.dataset.capteur] = chip;
        });
    }
    // Même capteurs, affichés directement sur le robot (bord avant) plutôt
    // que seulement dans la ligne sous la piste — mêmes règles de
    // visibilité/état, juste un second endroit où les lire d'un coup d'œil.
    const chipsCapteursLigneSpriteMaqueen = {};
    if (robotMaqueenEl) {
        robotMaqueenEl.querySelectorAll('.mq-capteur-sprite').forEach(chip => {
            chipsCapteursLigneSpriteMaqueen[chip.dataset.capteur] = chip;
        });
    }
    const btnEditerPisteMaqueen = document.getElementById('maqueen-piste-editer');
    const barreEditionPisteMaqueen = document.getElementById('maqueen-edition-barre');
    const btnTerminerPisteMaqueen = document.getElementById('maqueen-piste-terminer');
    const btnAnnulerPisteMaqueen = document.getElementById('maqueen-piste-annuler');
    const btnEffacerPisteMaqueen = document.getElementById('maqueen-piste-effacer');

    /** Dessinée à chaque changement de piste ; c'est aussi elle qu'on relit pour les capteurs de ligne. */
    // Kitrobot v2 lit un pixel SOMBRE comme "sur la ligne" (inverse des deux
    // autres robots) : la piste doit donc s'inverser avec lui, pas seulement
    // changer de déco — sinon ses capteurs ne détecteraient jamais rien.
    function couleursPisteRobotActif() {
        return robotActifDetecte() === 'kitrobot'
            ? { fond: '#ffffff', trait: '#111111' }
            : { fond: '#3aa66b', trait: '#ffffff' };
    }

    function dessinerPisteMaqueen() {
        if (!ctxPisteMaqueen) return;
        const ctx = ctxPisteMaqueen;
        const couleurs = couleursPisteRobotActif();
        ctx.clearRect(0, 0, MQ_LARGEUR, MQ_HAUTEUR);
        ctx.fillStyle = couleurs.fond;
        ctx.fillRect(0, 0, MQ_LARGEUR, MQ_HAUTEUR);
        ctx.strokeStyle = couleurs.trait;
        ctx.lineWidth = MQ_LARGEUR_LIGNE;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        PISTES_MAQUEEN[pisteMaqueenActuelle].dessiner(ctx);
    }

    /** Change de tracé : redessine, ramène le robot au départ propre à cette piste. */
    function changerPisteMaqueen(cle) {
        if (!PISTES_MAQUEEN[cle]) return;
        pisteMaqueenActuelle = cle;
        MQ_DEPART = { ...PISTES_MAQUEEN[cle].depart };
        // Les trois robots partagent MQ_DEPART : réinitialiser les trois est
        // sans effet sur celui qui n'est pas affiché, inutile de savoir
        // lequel est actif ici.
        reinitialiserMaqueen();
        reinitialiserKitrobot();
        reinitialiserMaqueenLite();
        rafraichirPisteEtRobots();
    }

    function remplirSelecteurPisteMaqueen() {
        if (!selecteurPisteMaqueen) return;
        selecteurPisteMaqueen.innerHTML = '';
        for (const cle in PISTES_MAQUEEN) {
            const option = document.createElement('option');
            option.value = cle;
            option.textContent = PISTES_MAQUEEN[cle].nom;
            selecteurPisteMaqueen.appendChild(option);
        }
        selecteurPisteMaqueen.value = pisteMaqueenActuelle;
    }

    // --- Éditeur de piste à points de passage ---
    //
    // Clic sur la piste : ajoute un point a la fin du trace. Glisser un point
    // existant (poignee jaune) : le deplace. Double-clic dessus : le
    // supprime. Le canevas sert d'apercu en direct pendant l'edition — meme
    // fonction de dessin que l'affichage normal, juste avec le trace encore
    // ouvert (pas referme) tant qu'il y a moins de 3 points.

    let modeEditionPisteMaqueen = false;
    let pointsEditionPisteMaqueen = [];
    const poigneesEditionPisteMaqueen = [];

    function redessinerApercuEditionPisteMaqueen() {
        if (!ctxPisteMaqueen) return;
        const ctx = ctxPisteMaqueen;
        const couleurs = couleursPisteRobotActif();
        ctx.clearRect(0, 0, MQ_LARGEUR, MQ_HAUTEUR);
        ctx.fillStyle = couleurs.fond;
        ctx.fillRect(0, 0, MQ_LARGEUR, MQ_HAUTEUR);
        ctx.strokeStyle = couleurs.trait;
        ctx.lineWidth = MQ_LARGEUR_LIGNE;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        dessinerPolylineFermeeMaqueen(ctx, pointsEditionPisteMaqueen);
        synchroniserPoigneesEditionPisteMaqueen();
    }

    function creerPoigneeEditionPisteMaqueen() {
        const poignee = document.createElement('div');
        poignee.className = 'mq-poignee';
        poignee.title = 'Glisser pour déplacer, double-clic pour supprimer';
        let enDeplacement = false;
        poignee.addEventListener('pointerdown', e => {
            enDeplacement = true;
            // Peut lever (pointeur deja relache, id inconnu du navigateur) :
            // le glisser marche quand meme via les ecouteurs sur la poignee,
            // seul le suivi hors de l'element serait perdu.
            try { poignee.setPointerCapture(e.pointerId); } catch (erreur) { /* tant pis */ }
            e.preventDefault();
            e.stopPropagation();
        });
        poignee.addEventListener('pointermove', e => {
            if (!enDeplacement) return;
            const rect = canevasPisteMaqueen.getBoundingClientRect();
            const i = Number(poignee.dataset.index);
            pointsEditionPisteMaqueen[i] = {
                x: Math.max(0, Math.min(MQ_LARGEUR, (e.clientX - rect.left) / rect.width * MQ_LARGEUR)),
                y: Math.max(0, Math.min(MQ_HAUTEUR, (e.clientY - rect.top) / rect.height * MQ_HAUTEUR))
            };
            redessinerApercuEditionPisteMaqueen();
        });
        const finDeplacement = () => { enDeplacement = false; };
        poignee.addEventListener('pointerup', finDeplacement);
        poignee.addEventListener('pointercancel', finDeplacement);
        poignee.addEventListener('dblclick', e => {
            e.stopPropagation();
            pointsEditionPisteMaqueen.splice(Number(poignee.dataset.index), 1);
            redessinerApercuEditionPisteMaqueen();
        });
        return poignee;
    }

    function synchroniserPoigneesEditionPisteMaqueen() {
        const conteneur = document.getElementById('maqueen-piste');
        while (poigneesEditionPisteMaqueen.length > pointsEditionPisteMaqueen.length) {
            poigneesEditionPisteMaqueen.pop().remove();
        }
        while (poigneesEditionPisteMaqueen.length < pointsEditionPisteMaqueen.length) {
            const poignee = creerPoigneeEditionPisteMaqueen();
            if (conteneur) conteneur.appendChild(poignee);
            poigneesEditionPisteMaqueen.push(poignee);
        }
        poigneesEditionPisteMaqueen.forEach((poignee, i) => {
            const p = pointsEditionPisteMaqueen[i];
            poignee.dataset.index = i;
            poignee.style.left = (p.x / MQ_LARGEUR * 100) + '%';
            poignee.style.top = (p.y / MQ_HAUTEUR * 100) + '%';
            poignee.classList.toggle('mq-poignee-depart', i === 0);
        });
    }

    function afficherBarreEditionPisteMaqueen(visible) {
        if (barreEditionPisteMaqueen) barreEditionPisteMaqueen.classList.toggle('active', visible);
        if (btnEditerPisteMaqueen) btnEditerPisteMaqueen.style.display = visible ? 'none' : '';
        if (selecteurPisteMaqueen) selecteurPisteMaqueen.disabled = visible;
    }

    function entrerEditionPisteMaqueen() {
        modeEditionPisteMaqueen = true;
        pointsEditionPisteMaqueen = PISTES_MAQUEEN.perso
            ? PISTES_MAQUEEN.perso.points.map(p => ({ x: p.x, y: p.y }))
            : [];
        // Cache les trois sprites (un seul est normalement visible, mais
        // l'éditeur ne dépend d'aucun robot précis) le temps de l'édition.
        if (robotMaqueenEl) robotMaqueenEl.style.display = 'none';
        if (robotKitrobotEl) robotKitrobotEl.style.display = 'none';
        if (robotMaqueenLiteEl) robotMaqueenLiteEl.style.display = 'none';
        if (canevasPisteMaqueen) canevasPisteMaqueen.style.cursor = 'crosshair';
        afficherBarreEditionPisteMaqueen(true);
        redessinerApercuEditionPisteMaqueen();
    }

    function sortirEditionPisteMaqueen() {
        modeEditionPisteMaqueen = false;
        while (poigneesEditionPisteMaqueen.length) poigneesEditionPisteMaqueen.pop().remove();
        if (robotMaqueenEl) robotMaqueenEl.style.display = '';
        if (robotKitrobotEl) robotKitrobotEl.style.display = '';
        if (robotMaqueenLiteEl) robotMaqueenLiteEl.style.display = '';
        if (canevasPisteMaqueen) canevasPisteMaqueen.style.cursor = '';
        afficherBarreEditionPisteMaqueen(false);
    }

    function annulerEditionPisteMaqueen() {
        sortirEditionPisteMaqueen();
        rafraichirPisteEtRobots();   // redessine la piste reellement active, pas l'ebauche abandonnee,
                                      // et remontre le bon sprite (celui du robot actif)
    }

    function terminerEditionPisteMaqueen() {
        if (pointsEditionPisteMaqueen.length < 3) {
            afficherEtat('Il faut au moins 3 points pour fermer une piste.', true);
            return;
        }
        const points = pointsEditionPisteMaqueen.map(p => ({ x: p.x, y: p.y }));
        PISTES_MAQUEEN.perso = construirePisteMaqueenDepuisPoints(points);
        sauvegarderPistePersoMaqueen(points);
        sortirEditionPisteMaqueen();
        remplirSelecteurPisteMaqueen();
        changerPisteMaqueen('perso');
        afficherEtat('Piste personnalisée enregistrée.', false);
    }

    function effacerEditionPisteMaqueen() {
        pointsEditionPisteMaqueen = [];
        redessinerApercuEditionPisteMaqueen();
    }

    function pixelPisteMaqueen(x, y) {
        if (!ctxPisteMaqueen || x < 0 || y < 0 || x >= MQ_LARGEUR || y >= MQ_HAUTEUR) return null;
        return ctxPisteMaqueen.getImageData(Math.round(x), Math.round(y), 1, 1).data;
    }

    /** Position d'un capteur (décalage latéral en px) selon la position/cap actuels du robot. */
    function positionCapteurMaqueen(decalageLateral) {
        const rad = MQ.cap * Math.PI / 180;
        const avantX = Math.cos(rad), avantY = Math.sin(rad);
        // Perpendiculaire pointant vers la DROITE du robot (axe Y vers le bas) :
        // un decalage positif (R1/R2) va donc bien a droite, negatif (L1/L2) a
        // gauche. Coherent avec le sens de omega dans avancerMaqueen().
        const lateralX = -avantY, lateralY = avantX;
        return {
            x: MQ.x + avantX * MQ_AVANT_CAPTEURS + lateralX * decalageLateral,
            y: MQ.y + avantY * MQ_AVANT_CAPTEURS + lateralY * decalageLateral
        };
    }

    function dessinerRobotMaqueen() {
        if (!robotMaqueenEl) return;
        robotMaqueenEl.style.left = (MQ.x / MQ_LARGEUR * 100) + '%';
        robotMaqueenEl.style.top = (MQ.y / MQ_HAUTEUR * 100) + '%';
        robotMaqueenEl.style.transform =
            'translate(-50%, -50%) rotate(' + MQ.cap + 'deg) scale(' + MQ_ECHELLE_ROBOT + ')';
        mettreAJourIndicateursLigneMaqueen();
        if (window.pisteObstaclesMaj) window.pisteObstaclesMaj();   // distance mesuree sur les obstacles
    }

    /** Allume/eteint le point de chaque capteur de ligne visible, d'apres la position actuelle du robot. */
    function mettreAJourIndicateursLigneMaqueen() {
        for (const capteur in chipsCapteursLigneMaqueen) {
            const chip = chipsCapteursLigneMaqueen[capteur];
            if (!chip.classList.contains('visible')) continue;
            const point = chip.querySelector('.maqueen-capteur-point');
            if (point) point.classList.toggle('sur-ligne', window.simu_maqueenLigneEtat(capteur));
        }
        for (const capteur in chipsCapteursLigneSpriteMaqueen) {
            const chip = chipsCapteursLigneSpriteMaqueen[capteur];
            if (!chip.classList.contains('visible')) continue;
            chip.classList.toggle('sur-ligne', window.simu_maqueenLigneEtat(capteur));
        }
    }

    /** Les capteurs L2/L1/M/R1/R2 effectivement lus par un bloc du programme. */
    function capteursLigneUtilisesMaqueen() {
        const utilises = new Set();
        for (const bloc of window.workspace.getAllBlocks(false)) {
            if (bloc.type === 'maqueen_ligne_etat' || bloc.type === 'maqueen_ligne_valeur') {
                const capteur = bloc.getFieldValue('CAPTEUR');
                if (capteur) utilises.add(capteur);
            }
        }
        return utilises;
    }

    /** Deplace le robot sans transition CSS : glisser-deposer, reinitialisation,
     *  ou tout appel qui doit se voir tout de suite plutot que s'animer. */
    function deplacerRobotMaqueenInstantanement() {
        if (robotMaqueenEl) robotMaqueenEl.style.transition = 'none';
        dessinerRobotMaqueen();
    }

    function dessinerPharesMaqueen() {
        if (phareGEl) phareGEl.classList.toggle('allume', MQ.phareG);
        if (phareDEl) phareDEl.classList.toggle('allume', MQ.phareD);
    }

    function dessinerDelsMaqueen() {
        delsMaqueen.forEach((el, i) => {
            if (!el) return;
            const [r, v, b] = MQ.rgb[i];
            el.style.background = (r || v || b) ? 'rgb(' + r + ',' + v + ',' + b + ')' : '#333';
        });
        // L1 (indice 0) et R1 (indice 3) : les deux LED les plus visibles sur
        // le petit gabarit du robot, gauche et droite.
        [0, 3].forEach((indiceRgb, i) => {
            const el = delsSpriteMaqueen[i];
            if (!el) return;
            const [r, v, b] = MQ.rgb[indiceRgb];
            el.style.background = (r || v || b) ? 'rgb(' + r + ',' + v + ',' + b + ')' : '#333';
            el.style.boxShadow = (r || v || b) ? '0 0 3px rgb(' + r + ',' + v + ',' + b + ')' : 'none';
        });
    }

    /**
     * Avance le robot du temps simulé écoulé (ms), à la vitesse courante des
     * deux roues : cinématique différentielle standard. Appelée depuis le
     * traitement de l'action 'sleep' de la file, donc avec le même temps que
     * celui réellement écoulé à l'écran.
     */
    function avancerMaqueen(ms) {
        if (!MQ.actif) return;
        const dt = ms / 1000;
        const vG = MQ.vGauche / 255 * MQ_VITESSE_MAX;
        const vD = MQ.vDroite / 255 * MQ_VITESSE_MAX;
        const v = (vG + vD) / 2;
        // Roue droite plus rapide que la gauche : le robot pivote autour de la
        // roue la plus lente, le nez part vers la gauche. Verifie par calcul :
        // avec l'axe Y vers le bas (ecran), (vG - vD) fait tourner le cap dans
        // le bon sens vers les capteurs L1/L2 (decalage negatif = cote gauche).
        const omega = (vG - vD) / MQ_EMPATTEMENT;   // rad/s
        const rad = MQ.cap * Math.PI / 180;
        const x0 = MQ.x, y0 = MQ.y;
        MQ.x += v * dt * Math.cos(rad);
        MQ.y += v * dt * Math.sin(rad);
        if (window.pisteObstaclesBloquer) window.pisteObstaclesBloquer(MQ, robotMaqueenEl, x0, y0);   // arret au contact d'un obstacle
        // Surtout ne pas ramener dans [0, 360[ : une transition CSS interpole
        // numeriquement entre l'ancien et le nouvel angle, donc un saut du
        // genre 350 -> 10 (repli) se lirait comme -340 (tour complet a
        // l'envers) au lieu de +20. Laisser grandir sans limite est a la fois
        // plus simple et correct ; cos/sin s'en moquent.
        MQ.cap += omega * dt * 180 / Math.PI;

        // Anime le deplacement sur la duree reelle du sleep() qui l'a
        // declenche, plutot que de teleporter le robot puis figer l'affichage
        // jusqu'au prochain tour : c'est ce qui rendait les deplacements
        // saccades.
        if (robotMaqueenEl) {
            robotMaqueenEl.style.transition =
                'left ' + ms + 'ms linear, top ' + ms + 'ms linear, transform ' + ms + 'ms linear';
        }
        dessinerRobotMaqueen();
    }

    function reinitialiserMaqueen() {
        // Le cap n'est plus ramene dans [0, 360[ pendant la conduite (voir
        // avancerMaqueen) : le reinitialiser explicitement ici evite qu'il ne
        // grandisse sans fin d'une simulation a l'autre.
        MQ.x = MQ_DEPART.x; MQ.y = MQ_DEPART.y; MQ.cap = MQ_DEPART.cap;
        MQ.vGauche = 0; MQ.vDroite = 0;
        MQ.phareG = false; MQ.phareD = false;
        MQ.rgb = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
        deplacerRobotMaqueenInstantanement();
        dessinerPharesMaqueen();
        dessinerDelsMaqueen();
    }

    // N'apparaît que si un bloc Maqueen est posé, comme les sections Grove.
    function rafraichirPanneauMaqueen() {
        rafraichirPisteEtRobots();
    }

    window.simu_maqueenMoteur = function(cote, vitesse) {
        window.simuQueue.push({ type: 'maqueenMoteur', cote: String(cote),
                                vitesse: Math.max(-255, Math.min(255, Math.round(Number(vitesse)))) });
    };
    window.simu_maqueenPhare = function(cote, etat) {
        window.simuQueue.push({ type: 'maqueenPhare', cote: String(cote), etat: !!etat });
    };
    window.simu_maqueenRgb = function(index, couleur) {
        window.simuQueue.push({ type: 'maqueenRgb', index: Number(index), couleur: Number(couleur) });
    };
    // Lues directement, comme la distance Grove : pas de délai visuel a respecter.
    window.simu_maqueenLigneEtat = function(capteur) {
        const decalage = MQ_DECALAGE_CAPTEUR[capteur];
        if (decalage === undefined) return false;
        const p = positionCapteurMaqueen(decalage);
        const pix = pixelPisteMaqueen(p.x, p.y);
        return !!pix && pix[0] > 200 && pix[1] > 200 && pix[2] > 200;
    };
    window.simu_maqueenLigneValeur = function(capteur) {
        const decalage = MQ_DECALAGE_CAPTEUR[capteur];
        if (decalage === undefined) return 0;
        const p = positionCapteurMaqueen(decalage);
        const pix = pixelPisteMaqueen(p.x, p.y);
        if (!pix) return 0;
        return Math.round((pix[0] + pix[1] + pix[2]) / 3 / 255 * 1023);
    };
    window.simu_maqueenDistance = function() {
        return curseurDistanceMaqueen ? Number(curseurDistanceMaqueen.value) : 0;
    };

    // Expose pour les verifications : la position du robot n'est pas pilotable
    // depuis un programme, seule la vitesse des roues l'est.
    window.maqueenTest = {
        etat: () => ({ x: MQ.x, y: MQ.y, cap: MQ.cap, vGauche: MQ.vGauche, vDroite: MQ.vDroite, actif: MQ.actif }),
        definirPosition: (x, y, cap) => { MQ.x = x; MQ.y = y; MQ.cap = cap; deplacerRobotMaqueenInstantanement(); },
        avancer: ms => avancerMaqueen(ms),
        surLaLigne: capteur => window.simu_maqueenLigneEtat(capteur),
        valeurLigne: capteur => window.simu_maqueenLigneValeur(capteur),
        forcerActif: actif => { MQ.actif = actif; },
        rafraichirPanneau: rafraichirPanneauMaqueen,
        changerPiste: changerPisteMaqueen,
        pisteActuelle: () => pisteMaqueenActuelle,
        editerPiste: entrerEditionPisteMaqueen,
        ajouterPointEdition: (x, y) => {
            pointsEditionPisteMaqueen.push({ x, y });
            redessinerApercuEditionPisteMaqueen();
        },
        deplacerPointEdition: (i, x, y) => {
            if (!pointsEditionPisteMaqueen[i]) return;
            pointsEditionPisteMaqueen[i] = { x, y };
            redessinerApercuEditionPisteMaqueen();
        },
        supprimerPointEdition: i => {
            pointsEditionPisteMaqueen.splice(i, 1);
            redessinerApercuEditionPisteMaqueen();
        },
        terminerEdition: terminerEditionPisteMaqueen,
        annulerEdition: annulerEditionPisteMaqueen,
        effacerEdition: effacerEditionPisteMaqueen,
        etatEdition: () => ({
            actif: modeEditionPisteMaqueen,
            points: pointsEditionPisteMaqueen.map(p => ({ ...p }))
        }),
        capteursLigneUtilises: () => [...capteursLigneUtilisesMaqueen()],
        etatIndicateursLigne: () => {
            const etat = {};
            for (const capteur in chipsCapteursLigneMaqueen) {
                const chip = chipsCapteursLigneMaqueen[capteur];
                etat[capteur] = {
                    visible: chip.classList.contains('visible'),
                    surLigne: chip.querySelector('.maqueen-capteur-point').classList.contains('sur-ligne')
                };
            }
            return etat;
        },
        etatIndicateursLigneSprite: () => {
            const etat = {};
            for (const capteur in chipsCapteursLigneSpriteMaqueen) {
                const chip = chipsCapteursLigneSpriteMaqueen[capteur];
                etat[capteur] = {
                    visible: chip.classList.contains('visible'),
                    surLigne: chip.classList.contains('sur-ligne')
                };
            }
            return etat;
        }
    };

    // ------------------------------------------
    // KITROBOT V2 — même piste partagée que Maqueen Plus (voir plus haut)
    // ------------------------------------------
    // Même principe que Maqueen Plus (position réelle, avancée sur les
    // 'sleep', capteurs qui relisent le canevas), mais lit un pixel SOMBRE
    // comme "sur la ligne" (inverse de Maqueen) : la piste s'inverse en
    // couleurs (blanc sur noir) quand ce robot est actif, voir
    // couleursPisteRobotActif() plus haut. Deux capteurs de ligne seulement
    // (gauche/droit), comme le vrai jeu de blocs. Partage le canevas
    // (canevasPisteMaqueen/ctxPisteMaqueen) et le point de départ courant
    // (MQ_DEPART) de la piste active : pas de piste ni de départ à lui.

    const KB_EMPATTEMENT = 20;
    const KB_VITESSE_MAX = 70;          // px/s a vitesse moteur 100 (%)
    const KB_AVANT_CAPTEURS = 12;
    const KB_DECALAGE_CAPTEUR = { gauche: -8, droit: 8 };

    const KB = {
        actif: false,
        x: MQ_DEPART.x, y: MQ_DEPART.y, cap: MQ_DEPART.cap,
        vGauche: 0, vDroite: 0
    };

    const robotKitrobotEl = document.getElementById('kitrobot-robot');
    const curseurDistanceKitrobot = document.getElementById('kitrobot-distance');
    const ligneCapteursKitrobotEl = document.getElementById('kitrobot-ligne-capteurs');
    const chipsCapteursLigneKitrobot = {};
    if (ligneCapteursKitrobotEl) {
        ligneCapteursKitrobotEl.querySelectorAll('.maqueen-capteur-ligne').forEach(chip => {
            chipsCapteursLigneKitrobot[chip.dataset.capteur] = chip;
        });
    }

    /** Lecture d'un pixel du canevas partagé — nom générique, utilisé par les trois robots. */
    function pixelPiste(x, y) {
        if (!ctxPisteMaqueen || x < 0 || y < 0 || x >= MQ_LARGEUR || y >= MQ_HAUTEUR) return null;
        return ctxPisteMaqueen.getImageData(Math.round(x), Math.round(y), 1, 1).data;
    }

    function positionCapteurKitrobot(decalageLateral) {
        const rad = KB.cap * Math.PI / 180;
        const avantX = Math.cos(rad), avantY = Math.sin(rad);
        const lateralX = -avantY, lateralY = avantX;
        return {
            x: KB.x + avantX * KB_AVANT_CAPTEURS + lateralX * decalageLateral,
            y: KB.y + avantY * KB_AVANT_CAPTEURS + lateralY * decalageLateral
        };
    }

    function dessinerRobotKitrobot() {
        if (!robotKitrobotEl) return;
        robotKitrobotEl.style.left = (KB.x / MQ_LARGEUR * 100) + '%';
        robotKitrobotEl.style.top = (KB.y / MQ_HAUTEUR * 100) + '%';
        robotKitrobotEl.style.transform =
            'translate(-50%, -50%) rotate(' + KB.cap + 'deg) scale(' + MQ_ECHELLE_ROBOT + ')';
        mettreAJourIndicateursLigneKitrobot();
        if (window.pisteObstaclesMaj) window.pisteObstaclesMaj();   // distance mesuree sur les obstacles
    }

    function deplacerRobotKitrobotInstantanement() {
        if (robotKitrobotEl) robotKitrobotEl.style.transition = 'none';
        dessinerRobotKitrobot();
    }

    function mettreAJourIndicateursLigneKitrobot() {
        for (const capteur in chipsCapteursLigneKitrobot) {
            const chip = chipsCapteursLigneKitrobot[capteur];
            if (!chip.classList.contains('visible')) continue;
            const point = chip.querySelector('.maqueen-capteur-point');
            if (point) point.classList.toggle('sur-ligne', window.simu_kitrobotLigne(capteur));
        }
    }

    function capteursLigneUtilisesKitrobot() {
        const utilises = new Set();
        for (const bloc of window.workspace.getAllBlocks(false)) {
            if (bloc.type === 'kitrobot_ligne') {
                const capteur = bloc.getFieldValue('COTE');
                if (capteur) utilises.add(capteur);
            }
        }
        return utilises;
    }

    /** Cinématique différentielle identique à Maqueen (voir avancerMaqueen) : vitesse en %, pas en -255..255. */
    function avancerKitrobot(ms) {
        if (!KB.actif) return;
        const dt = ms / 1000;
        const vG = KB.vGauche / 100 * KB_VITESSE_MAX;
        const vD = KB.vDroite / 100 * KB_VITESSE_MAX;
        const v = (vG + vD) / 2;
        const omega = (vG - vD) / KB_EMPATTEMENT;
        const rad = KB.cap * Math.PI / 180;
        const x0 = KB.x, y0 = KB.y;
        KB.x += v * dt * Math.cos(rad);
        KB.y += v * dt * Math.sin(rad);
        if (window.pisteObstaclesBloquer) window.pisteObstaclesBloquer(KB, robotKitrobotEl, x0, y0);   // arret au contact d'un obstacle
        KB.cap += omega * dt * 180 / Math.PI;   // jamais replié dans [0,360[ : voir PIÈGE nº 31 (Maqueen)
        if (robotKitrobotEl) {
            robotKitrobotEl.style.transition =
                'left ' + ms + 'ms linear, top ' + ms + 'ms linear, transform ' + ms + 'ms linear';
        }
        dessinerRobotKitrobot();
    }

    function reinitialiserKitrobot() {
        KB.x = MQ_DEPART.x; KB.y = MQ_DEPART.y; KB.cap = MQ_DEPART.cap;
        KB.vGauche = 0; KB.vDroite = 0;
        deplacerRobotKitrobotInstantanement();
    }

    function rafraichirPanneauKitrobot() {
        rafraichirPisteEtRobots();
    }

    window.simu_kitrobotMoteur = function(cote, vitesse) {
        window.simuQueue.push({ type: 'kitrobotMoteur', cote: String(cote),
                                vitesse: Math.max(-100, Math.min(100, Math.round(Number(vitesse)))) });
    };
    window.simu_kitrobotBuzzer = function(frequence, duree) {
        window.simuQueue.push({ type: 'son', notes: [[Number(frequence), Number(duree)]] });
    };
    window.simu_kitrobotDistance = function() {
        return curseurDistanceKitrobot ? Number(curseurDistanceKitrobot.value) : 0;
    };
    window.simu_kitrobotLigne = function(capteur) {
        const decalage = KB_DECALAGE_CAPTEUR[capteur];
        if (decalage === undefined) return false;
        const p = positionCapteurKitrobot(decalage);
        const pix = pixelPiste(p.x, p.y);
        // Piste noire sur blanc (inverse de Maqueen) : ligne detectee = pixel sombre.
        return !!pix && pix[0] < 100 && pix[1] < 100 && pix[2] < 100;
    };

    window.kitrobotTest = {
        etat: () => ({ x: KB.x, y: KB.y, cap: KB.cap, vGauche: KB.vGauche, vDroite: KB.vDroite, actif: KB.actif }),
        definirPosition: (x, y, cap) => { KB.x = x; KB.y = y; KB.cap = cap; deplacerRobotKitrobotInstantanement(); },
        avancer: ms => avancerKitrobot(ms),
        surLaLigne: capteur => window.simu_kitrobotLigne(capteur),
        forcerActif: actif => { KB.actif = actif; },
        rafraichirPanneau: rafraichirPanneauKitrobot,
        capteursLigneUtilises: () => [...capteursLigneUtilisesKitrobot()],
        etatIndicateursLigne: () => {
            const etat = {};
            for (const capteur in chipsCapteursLigneKitrobot) {
                const chip = chipsCapteursLigneKitrobot[capteur];
                etat[capteur] = {
                    visible: chip.classList.contains('visible'),
                    surLigne: chip.querySelector('.maqueen-capteur-point').classList.contains('sur-ligne')
                };
            }
            return etat;
        }
    };

    // ------------------------------------------
    // LIDAR MATRICIEL — trois curseurs (gauche/avant/droite), pas de robot
    // ------------------------------------------
    // Capteur independant, pas de piste : un panneau simple a curseurs,
    // comme les autres capteurs Grove (distance, luminosite...).

    const LIDAR = { seuilEvitement: 200 };
    const curseurLidarGauche = document.getElementById('lidar-gauche');
    const curseurLidarAvant = document.getElementById('lidar-avant');
    const curseurLidarDroite = document.getElementById('lidar-droite');

    function lireCurseurLidar(el) { return el ? Number(el.value) : 1000; }

    function rafraichirPanneauLidar() {
        const panneau = document.getElementById('lidar-panneau');
        if (!panneau) return;
        const actif = window.workspace.getAllBlocks(false).some(b => b.type.startsWith('lidar_'));
        panneau.classList.toggle('replie', !actif);
        Blockly.svgResize(window.workspace);
    }

    window.simu_lidarDistanceEvitement = function(mm) { LIDAR.seuilEvitement = Number(mm); };
    window.simu_lidarCote = function(cote) {
        if (cote === 'gauche') return lireCurseurLidar(curseurLidarGauche);
        if (cote === 'droite') return lireCurseurLidar(curseurLidarDroite);
        return lireCurseurLidar(curseurLidarAvant);
    };
    window.simu_lidarUrgence = function() {
        const m = Math.min(lireCurseurLidar(curseurLidarGauche), lireCurseurLidar(curseurLidarAvant), lireCurseurLidar(curseurLidarDroite));
        return m < 100;
    };
    window.simu_lidarDirection = function() {
        const g = lireCurseurLidar(curseurLidarGauche), a = lireCurseurLidar(curseurLidarAvant), d = lireCurseurLidar(curseurLidarDroite);
        if (a > LIDAR.seuilEvitement) return 3;
        return g > d ? 1 : 2;
    };
    window.simu_lidarPoint = function(x) {
        // Simplification : colonne gauche/milieu/droite de la matrice 8x8
        // renvoie respectivement le curseur gauche/avant/droite.
        if (x < 3) return lireCurseurLidar(curseurLidarGauche);
        if (x > 4) return lireCurseurLidar(curseurLidarDroite);
        return lireCurseurLidar(curseurLidarAvant);
    };

    window.lidarTest = {
        rafraichirPanneau: rafraichirPanneauLidar,
        definirDistances: (gauche, avant, droite) => {
            if (curseurLidarGauche) curseurLidarGauche.value = gauche;
            if (curseurLidarAvant) curseurLidarAvant.value = avant;
            if (curseurLidarDroite) curseurLidarDroite.value = droite;
        },
        direction: () => window.simu_lidarDirection(),
        urgence: () => window.simu_lidarUrgence()
    };

    // ------------------------------------------
    // MAQUEEN LITE — même piste partagée que Maqueen Plus/Kitrobot v2
    // ------------------------------------------
    // Même principe que les deux autres (position réelle, capteurs qui
    // relisent le canevas), avec la même convention de couleur que Maqueen
    // Plus (pixel clair = sur la ligne, pas d'inversion comme Kitrobot,
    // même famille de chassis). Deux capteurs de ligne (gauche/droit),
    // comme le vrai jeu de blocs (P13/P14).

    const ML_EMPATTEMENT = 20;
    const ML_VITESSE_MAX = 70;
    const ML_AVANT_CAPTEURS = 12;
    const ML_DECALAGE_CAPTEUR = { gauche: -8, droit: 8 };

    const ML = {
        actif: false,
        x: MQ_DEPART.x, y: MQ_DEPART.y, cap: MQ_DEPART.cap,
        vGauche: 0, vDroite: 0
    };

    const robotMaqueenLiteEl = document.getElementById('maqueenlite-robot');
    const curseurDistanceMaqueenLite = document.getElementById('maqueenlite-distance');
    const ligneCapteursMaqueenLiteEl = document.getElementById('maqueenlite-ligne-capteurs');
    const chipsCapteursLigneMaqueenLite = {};
    if (ligneCapteursMaqueenLiteEl) {
        ligneCapteursMaqueenLiteEl.querySelectorAll('.maqueen-capteur-ligne').forEach(chip => {
            chipsCapteursLigneMaqueenLite[chip.dataset.capteur] = chip;
        });
    }
    const delsSpriteMaqueenLite = {
        gauche: document.getElementById('maqueenlite-sprite-del-g'),
        droit: document.getElementById('maqueenlite-sprite-del-d')
    };
    const chipsCapteursLigneSpriteMaqueenLite = {};
    if (robotMaqueenLiteEl) {
        robotMaqueenLiteEl.querySelectorAll('.mlite-capteur-sprite').forEach(chip => {
            chipsCapteursLigneSpriteMaqueenLite[chip.dataset.capteur] = chip;
        });
    }

    function positionCapteurMaqueenLite(decalageLateral) {
        const rad = ML.cap * Math.PI / 180;
        const avantX = Math.cos(rad), avantY = Math.sin(rad);
        const lateralX = -avantY, lateralY = avantX;
        return {
            x: ML.x + avantX * ML_AVANT_CAPTEURS + lateralX * decalageLateral,
            y: ML.y + avantY * ML_AVANT_CAPTEURS + lateralY * decalageLateral
        };
    }

    function dessinerRobotMaqueenLite() {
        if (!robotMaqueenLiteEl) return;
        robotMaqueenLiteEl.style.left = (ML.x / MQ_LARGEUR * 100) + '%';
        robotMaqueenLiteEl.style.top = (ML.y / MQ_HAUTEUR * 100) + '%';
        robotMaqueenLiteEl.style.transform =
            'translate(-50%, -50%) rotate(' + ML.cap + 'deg) scale(' + MQ_ECHELLE_ROBOT + ')';
        mettreAJourIndicateursLigneMaqueenLite();
        if (window.pisteObstaclesMaj) window.pisteObstaclesMaj();   // distance mesuree sur les obstacles
    }

    function deplacerRobotMaqueenLiteInstantanement() {
        if (robotMaqueenLiteEl) robotMaqueenLiteEl.style.transition = 'none';
        dessinerRobotMaqueenLite();
    }

    function mettreAJourIndicateursLigneMaqueenLite() {
        for (const capteur in chipsCapteursLigneMaqueenLite) {
            const chip = chipsCapteursLigneMaqueenLite[capteur];
            if (!chip.classList.contains('visible')) continue;
            const point = chip.querySelector('.maqueen-capteur-point');
            if (point) point.classList.toggle('sur-ligne', window.simu_mlLigne(capteur) === 1);
        }
        for (const capteur in chipsCapteursLigneSpriteMaqueenLite) {
            const chip = chipsCapteursLigneSpriteMaqueenLite[capteur];
            if (!chip.classList.contains('visible')) continue;
            chip.classList.toggle('sur-ligne', window.simu_mlLigne(capteur) === 1);
        }
    }

    function capteursLigneUtilisesMaqueenLite() {
        const utilises = new Set();
        for (const bloc of window.workspace.getAllBlocks(false)) {
            if (bloc.type === 'maqueenlite_ligne' || bloc.type === 'lorsque_maqueenlite_ligne') {
                const capteur = bloc.getFieldValue('COTE');
                if (capteur) utilises.add(capteur);
            }
        }
        return utilises;
    }

    /** Cinématique différentielle identique aux deux autres robots : vitesse en -255..255. */
    function avancerMaqueenLite(ms) {
        if (!ML.actif) return;
        const dt = ms / 1000;
        const vG = ML.vGauche / 255 * ML_VITESSE_MAX;
        const vD = ML.vDroite / 255 * ML_VITESSE_MAX;
        const v = (vG + vD) / 2;
        const omega = (vG - vD) / ML_EMPATTEMENT;
        const rad = ML.cap * Math.PI / 180;
        const x0 = ML.x, y0 = ML.y;
        ML.x += v * dt * Math.cos(rad);
        ML.y += v * dt * Math.sin(rad);
        if (window.pisteObstaclesBloquer) window.pisteObstaclesBloquer(ML, robotMaqueenLiteEl, x0, y0);   // arret au contact d'un obstacle
        ML.cap += omega * dt * 180 / Math.PI;   // jamais replié dans [0,360[, comme les deux autres robots
        if (robotMaqueenLiteEl) {
            robotMaqueenLiteEl.style.transition =
                'left ' + ms + 'ms linear, top ' + ms + 'ms linear, transform ' + ms + 'ms linear';
        }
        dessinerRobotMaqueenLite();
    }

    function reinitialiserMaqueenLite() {
        ML.x = MQ_DEPART.x; ML.y = MQ_DEPART.y; ML.cap = MQ_DEPART.cap;
        ML.vGauche = 0; ML.vDroite = 0;
        deplacerRobotMaqueenLiteInstantanement();
    }

    function rafraichirPanneauMaqueenLite() {
        rafraichirPisteEtRobots();
    }

    window.simu_mlMoteur = function(cote, vitesse) {
        window.simuQueue.push({ type: 'mlMoteur', cote: String(cote),
                                vitesse: Math.max(-255, Math.min(255, Math.round(Number(vitesse)))) });
    };
    window.simu_mlDistance = function() {
        return curseurDistanceMaqueenLite ? Number(curseurDistanceMaqueenLite.value) : 0;
    };
    window.simu_mlLigne = function(cote) {
        const decalage = ML_DECALAGE_CAPTEUR[cote];
        if (decalage === undefined) return 0;
        const p = positionCapteurMaqueenLite(decalage);
        const pix = pixelPiste(p.x, p.y);
        // Convention Maqueen (pas Kitrobot) : pixel CLAIR = sur la ligne.
        return (pix && pix[0] > 150) ? 1 : 0;
    };
    window.simu_mlDel = function(cote, etat) {
        const el = delsSpriteMaqueenLite[cote === 'droit' ? 'droit' : 'gauche'];
        if (!el) return;
        el.style.background = etat ? '#fff8dc' : '#333';
        el.style.boxShadow = etat ? '0 0 3px #fff8dc' : 'none';
    };

    window.maqueenLiteTest = {
        etat: () => ({ x: ML.x, y: ML.y, cap: ML.cap, vGauche: ML.vGauche, vDroite: ML.vDroite, actif: ML.actif }),
        definirPosition: (x, y, cap) => { ML.x = x; ML.y = y; ML.cap = cap; deplacerRobotMaqueenLiteInstantanement(); },
        avancer: ms => avancerMaqueenLite(ms),
        surLaLigne: cote => window.simu_mlLigne(cote) === 1,
        forcerActif: actif => { ML.actif = actif; },
        rafraichirPanneau: rafraichirPanneauMaqueenLite,
        capteursLigneUtilises: () => [...capteursLigneUtilisesMaqueenLite()],
        definirDistance: cm => { if (curseurDistanceMaqueenLite) curseurDistanceMaqueenLite.value = cm; },
        distance: () => window.simu_mlDistance(),
        etatIndicateursLigne: () => {
            const etat = {};
            for (const capteur in chipsCapteursLigneMaqueenLite) {
                const chip = chipsCapteursLigneMaqueenLite[capteur];
                etat[capteur] = {
                    visible: chip.classList.contains('visible'),
                    surLigne: chip.querySelector('.maqueen-capteur-point').classList.contains('sur-ligne')
                };
            }
            return etat;
        },
        etatIndicateursLigneSprite: () => {
            const etat = {};
            for (const capteur in chipsCapteursLigneSpriteMaqueenLite) {
                const chip = chipsCapteursLigneSpriteMaqueenLite[capteur];
                etat[capteur] = {
                    visible: chip.classList.contains('visible'),
                    surLigne: chip.classList.contains('sur-ligne')
                };
            }
            return etat;
        }
    };

    // ------------------------------------------
    // PISTE PARTAGÉE — un seul robot affiché/actif à la fois
    // ------------------------------------------
    // Regroupe ce que les trois rafraichirPanneauX() faisaient chacun de
    // leur côté : détecter le robot actif, (dés)activer son état physique,
    // montrer son sprite et ses indicateurs, redessiner la piste dans les
    // bonnes couleurs, afficher/masquer les fanions "Départ/Arrivée".

    const drapeauxPiste = [...document.querySelectorAll('.piste-drapeau')];
    const pisteTitreEl = document.getElementById('piste-titre');
    const NOM_ROBOT_ACTIF = { maqueen: 'Maqueen Plus', kitrobot: 'Kitrobot v2', maqueenlite: 'Maqueen Lite' };

    // ------------------------------------------
    // OBSTACLES DE LA PISTE (oct. 2026)
    // ------------------------------------------
    // Bouton « Obstacles » : on pose sur la piste des cubes, murs et canettes (coordonnees de la piste,
    // 300 x 220, gardees dans le navigateur). Tant qu'il y en a au moins un, la distance du robot actif
    // n'est plus reglee au curseur : elle est mesuree par un cone de 5 rayons (+/- 12 degres) partant de
    // l'avant du robot, comme un capteur a ultrasons (2 unites de piste = 1 cm). Rien de touche : la
    // portee du curseur (les bords de la piste ne comptent pas). Au contact d'un obstacle, le robot
    // s'arrete (il peut encore tourner sur place ou reculer).
    const PISTE_UNITES_PAR_CM = 2;
    const CLE_OBSTACLES = 'piste_obstacles_v1';
    const FORMES_OBSTACLES = {
        cube: { l: 22, h: 22 }, 'mur-h': { l: 80, h: 10 }, 'mur-v': { l: 10, h: 80 }, canette: { r: 9 },
    };
    const pisteObstaclesEl = document.getElementById('maqueen-piste');
    const calqueObstacles = document.getElementById('piste-obstacles');
    const barreObstacles = document.getElementById('piste-obstacles-barre');
    const btnObstacles = document.getElementById('piste-obstacles-btn');
    let obstacles = [];
    try { obstacles = JSON.parse(localStorage.getItem(CLE_OBSTACLES) || '[]').filter(o => FORMES_OBSTACLES[o.forme]); }
    catch (erreur) { obstacles = []; }
    let formeObstacle = 'cube';
    const sauverObstacles = () => { try { localStorage.setItem(CLE_OBSTACLES, JSON.stringify(obstacles)); } catch (erreur) { /* rien */ } };

    function dessinerObstacles() {
        if (!calqueObstacles) return;
        calqueObstacles.textContent = '';
        obstacles.forEach((o, i) => {
            const f = FORMES_OBSTACLES[o.forme], d = document.createElement('div');
            const l = f.r ? f.r * 2 : f.l, h = f.r ? f.r * 2 : f.h;
            d.className = 'piste-obstacle' + (f.r ? ' canette' : '');
            d.dataset.indice = i;
            d.title = 'Glisser pour déplacer, double-clic pour supprimer';
            Object.assign(d.style, { left: ((o.x - l / 2) / MQ_LARGEUR * 100) + '%', top: ((o.y - h / 2) / MQ_HAUTEUR * 100) + '%',
                                     width: (l / MQ_LARGEUR * 100) + '%', height: (h / MQ_HAUTEUR * 100) + '%' });
            calqueObstacles.appendChild(d);
        });
        const panneau = document.getElementById('piste-panneau');
        if (panneau) panneau.classList.toggle('avec-obstacles', obstacles.length > 0);
        [document.getElementById('maqueen-distance'), document.getElementById('kitrobot-distance'),
         document.getElementById('maqueenlite-distance')].forEach(c => { if (c) c.disabled = obstacles.length > 0; });
        majDistancesObstacles();
    }

    // Robot actif : etat (x, y, cap), sprite, curseur et etiquette de sa distance.
    function robotSurPiste() {
        if (MQ.actif) return { etat: MQ, el: robotMaqueenEl, curseur: 'maqueen-distance' };
        if (KB.actif) return { etat: KB, el: robotKitrobotEl, curseur: 'kitrobot-distance' };
        if (ML.actif) return { etat: ML, el: robotMaqueenLiteEl, curseur: 'maqueenlite-distance' };
        return null;
    }
    // Taille du sprite en unites de piste (il est affiche en pixels d'ecran, a l'echelle choisie).
    function demiTaillesRobot(el) {
        const k = MQ_LARGEUR / Math.max(1, pisteObstaclesEl ? pisteObstaclesEl.clientWidth : MQ_LARGEUR);
        const e = Number(MQ_ECHELLE_ROBOT) || 1;
        return { longueur: (el ? el.offsetWidth : 30) / 2 * e * k, largeur: (el ? el.offsetHeight : 30) / 2 * e * k };
    }

    function rayonVersObstacle(ox, oy, dx, dy, o) {   // distance jusqu'a l'obstacle le long du rayon, ou Infinity
        const f = FORMES_OBSTACLES[o.forme];
        if (f.r) {
            const fx = ox - o.x, fy = oy - o.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - f.r * f.r;
            const disc = b * b - c;
            if (disc < 0) return Infinity;
            const t = -b - Math.sqrt(disc);
            return t >= 0 ? t : (c <= 0 ? 0 : Infinity);
        }
        let tmin = -Infinity, tmax = Infinity;
        for (const [o0, d0, mini, maxi] of [[ox, dx, o.x - f.l / 2, o.x + f.l / 2], [oy, dy, o.y - f.h / 2, o.y + f.h / 2]]) {
            if (Math.abs(d0) < 1e-9) { if (o0 < mini || o0 > maxi) return Infinity; continue; }
            let t1 = (mini - o0) / d0, t2 = (maxi - o0) / d0;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
            if (tmin > tmax) return Infinity;
        }
        return tmax < 0 ? Infinity : Math.max(0, tmin);
    }

    function mesurerDistanceObstacles(robot) {   // en cm, ou null sans obstacle
        if (!obstacles.length || !robot) return null;
        const { etat, el, curseur } = robot;
        const portee = Number((document.getElementById(curseur) || {}).max) || 200;
        const t = demiTaillesRobot(el), cap = etat.cap * Math.PI / 180;
        const ox = etat.x + Math.cos(cap) * t.longueur, oy = etat.y + Math.sin(cap) * t.longueur;
        let mini = Infinity;
        for (let k = -2; k <= 2; k++) {
            const a = cap + k * 6 * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
            for (const o of obstacles) mini = Math.min(mini, rayonVersObstacle(ox, oy, dx, dy, o));
        }
        return Math.min(portee, Math.round(mini / PISTE_UNITES_PAR_CM));
    }

    function majDistancesObstacles() {
        const robot = robotSurPiste(), cm = mesurerDistanceObstacles(robot);
        if (cm === null) return;
        const c = document.getElementById(robot.curseur), v = document.getElementById(robot.curseur + '-val');
        if (c) c.value = cm;
        if (v) v.textContent = cm;
    }

    // Le robot (cercle) touche-t-il un obstacle a la position (x, y) ?
    function robotToucheObstacle(x, y, rayon) {
        return obstacles.some(o => {
            const f = FORMES_OBSTACLES[o.forme];
            if (f.r) return Math.hypot(x - o.x, y - o.y) < rayon + f.r;
            const px = Math.max(o.x - f.l / 2, Math.min(x, o.x + f.l / 2)), py = Math.max(o.y - f.h / 2, Math.min(y, o.y + f.h / 2));
            return Math.hypot(x - px, y - py) < rayon;
        });
    }
    // Deplace le robot de (x0, y0) vers (etat.x, etat.y) par petits pas et l'arrete au premier contact
    // (un grand pas pourrait sinon traverser un mur fin). Un robot deja au contact peut s'en eloigner.
    function bloquerAuxObstacles(etat, el, x0, y0) {
        if (!obstacles.length) return;
        const rayon = demiTaillesRobot(el).largeur * 0.9;
        const x1 = etat.x, y1 = etat.y, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5));
        const depart = robotToucheObstacle(x0, y0, rayon);
        let fx = x0, fy = y0;
        for (let i = 1; i <= n; i++) {
            const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
            const permis = !robotToucheObstacle(x, y, rayon) || (depart && !robotPlusProche(x, y, fx, fy));
            if (!permis) break;
            fx = x; fy = y;
        }
        etat.x = fx; etat.y = fy;
    }
    // Deja au contact : on n'autorise que les pas qui ne rapprochent pas de l'obstacle le plus proche.
    function robotPlusProche(x, y, x0, y0) {
        const dist = (px, py) => Math.min(...obstacles.map(o => {
            const f = FORMES_OBSTACLES[o.forme];
            if (f.r) return Math.hypot(px - o.x, py - o.y) - f.r;
            const qx = Math.max(o.x - f.l / 2, Math.min(px, o.x + f.l / 2)), qy = Math.max(o.y - f.h / 2, Math.min(py, o.y + f.h / 2));
            return Math.hypot(px - qx, py - qy);
        }));
        return dist(x, y) < dist(x0, y0);
    }

    // Mode Obstacles : clic = poser, glisser = deplacer, double-clic = supprimer.
    const coordPiste = ev => {
        const r = pisteObstaclesEl.getBoundingClientRect();
        return { x: (ev.clientX - r.left) / r.width * MQ_LARGEUR, y: (ev.clientY - r.top) / r.height * MQ_HAUTEUR };
    };
    function basculerModeObstacles(actif) {
        if (!pisteObstaclesEl) return;
        pisteObstaclesEl.classList.toggle('pose-obstacles', actif);
        if (barreObstacles) barreObstacles.classList.toggle('replie', !actif);
        if (btnObstacles) btnObstacles.classList.toggle('actif', actif);
    }
    if (btnObstacles && pisteObstaclesEl && calqueObstacles) {
        btnObstacles.addEventListener('click', () => basculerModeObstacles(!pisteObstaclesEl.classList.contains('pose-obstacles')));
        document.getElementById('piste-obstacles-terminer').addEventListener('click', () => basculerModeObstacles(false));
        document.getElementById('piste-obstacles-effacer').addEventListener('click', () => {
            if (obstacles.length && !confirm('Supprimer tous les obstacles de la piste ?')) return;
            obstacles = []; sauverObstacles(); dessinerObstacles();
        });
        document.querySelectorAll('.piste-obstacles-choix button').forEach(b => b.addEventListener('click', () => {
            formeObstacle = b.dataset.forme;
            document.querySelectorAll('.piste-obstacles-choix button').forEach(x => x.classList.toggle('choisi', x === b));
        }));
        let glisse = null;
        calqueObstacles.addEventListener('pointerdown', ev => {
            if (!pisteObstaclesEl.classList.contains('pose-obstacles')) return;
            const cible = ev.target.closest('.piste-obstacle');
            const p = coordPiste(ev);
            if (cible) {
                const o = obstacles[Number(cible.dataset.indice)];
                glisse = { o, dx: o.x - p.x, dy: o.y - p.y, bouge: false };
                calqueObstacles.setPointerCapture(ev.pointerId);
            } else {
                obstacles.push({ forme: formeObstacle, x: Math.round(p.x), y: Math.round(p.y) });
                sauverObstacles(); dessinerObstacles();
            }
            ev.preventDefault();
        });
        calqueObstacles.addEventListener('pointermove', ev => {
            if (!glisse) return;
            const p = coordPiste(ev);
            glisse.o.x = Math.round(Math.max(0, Math.min(MQ_LARGEUR, p.x + glisse.dx)));
            glisse.o.y = Math.round(Math.max(0, Math.min(MQ_HAUTEUR, p.y + glisse.dy)));
            glisse.bouge = true;
            dessinerObstacles();
        });
        const finirGlisse = () => { if (glisse && glisse.bouge) sauverObstacles(); glisse = null; };
        calqueObstacles.addEventListener('pointerup', finirGlisse);
        calqueObstacles.addEventListener('pointercancel', finirGlisse);
        calqueObstacles.addEventListener('dblclick', ev => {
            const cible = ev.target.closest('.piste-obstacle');
            if (!cible || !pisteObstaclesEl.classList.contains('pose-obstacles')) return;
            obstacles.splice(Number(cible.dataset.indice), 1);
            sauverObstacles(); dessinerObstacles();
        });
    }
    window.pisteObstaclesTest = { liste: () => obstacles, mesurer: () => mesurerDistanceObstacles(robotSurPiste()),
                                  touche: robotToucheObstacle, dessiner: dessinerObstacles };
    // Relais pour les robots (definis plus haut dans ce fichier, et appeles parfois avant cette section).
    window.pisteObstaclesMaj = majDistancesObstacles;
    window.pisteObstaclesBloquer = bloquerAuxObstacles;
    dessinerObstacles();

    function rafraichirPisteEtRobots() {
        const panneau = document.getElementById('piste-panneau');
        if (!panneau) return;
        const robot = robotActifDetecte();
        MQ.actif = robot === 'maqueen';
        KB.actif = robot === 'kitrobot';
        ML.actif = robot === 'maqueenlite';
        panneau.classList.toggle('replie', !robot);
        if (pisteTitreEl) pisteTitreEl.textContent = robot ? NOM_ROBOT_ACTIF[robot] : 'Piste';

        if (robotMaqueenEl) robotMaqueenEl.classList.toggle('replie', robot !== 'maqueen');
        if (robotKitrobotEl) robotKitrobotEl.classList.toggle('replie', robot !== 'kitrobot');
        if (robotMaqueenLiteEl) robotMaqueenLiteEl.classList.toggle('replie', robot !== 'maqueenlite');
        const maqueenExtraEl = document.getElementById('maqueen-extra');
        const kitrobotExtraEl = document.getElementById('kitrobot-extra');
        const maqueenliteExtraEl = document.getElementById('maqueenlite-extra');
        if (maqueenExtraEl) maqueenExtraEl.classList.toggle('replie', robot !== 'maqueen');
        if (kitrobotExtraEl) kitrobotExtraEl.classList.toggle('replie', robot !== 'kitrobot');
        if (maqueenliteExtraEl) maqueenliteExtraEl.classList.toggle('replie', robot !== 'maqueenlite');

        drapeauxPiste.forEach(d => d.classList.toggle('visible', pisteMaqueenActuelle === 'depart_arrivee'));

        dessinerPisteMaqueen();
        if (window.pisteObstaclesMaj) window.pisteObstaclesMaj();   // robot actif change : sa distance suit les obstacles poses

        const utilisesMaqueen = capteursLigneUtilisesMaqueen();
        if (ligneCapteursMaqueenEl) ligneCapteursMaqueenEl.classList.toggle('visible', utilisesMaqueen.size > 0);
        for (const capteur in chipsCapteursLigneMaqueen) {
            chipsCapteursLigneMaqueen[capteur].classList.toggle('visible', utilisesMaqueen.has(capteur));
        }
        for (const capteur in chipsCapteursLigneSpriteMaqueen) {
            chipsCapteursLigneSpriteMaqueen[capteur].classList.toggle('visible', utilisesMaqueen.has(capteur));
        }
        mettreAJourIndicateursLigneMaqueen();

        const utilisesKitrobot = capteursLigneUtilisesKitrobot();
        if (ligneCapteursKitrobotEl) ligneCapteursKitrobotEl.classList.toggle('visible', utilisesKitrobot.size > 0);
        for (const capteur in chipsCapteursLigneKitrobot) {
            chipsCapteursLigneKitrobot[capteur].classList.toggle('visible', utilisesKitrobot.has(capteur));
        }
        mettreAJourIndicateursLigneKitrobot();

        const utilisesLite = capteursLigneUtilisesMaqueenLite();
        if (ligneCapteursMaqueenLiteEl) ligneCapteursMaqueenLiteEl.classList.toggle('visible', utilisesLite.size > 0);
        for (const capteur in chipsCapteursLigneMaqueenLite) {
            chipsCapteursLigneMaqueenLite[capteur].classList.toggle('visible', utilisesLite.has(capteur));
        }
        for (const capteur in chipsCapteursLigneSpriteMaqueenLite) {
            chipsCapteursLigneSpriteMaqueenLite[capteur].classList.toggle('visible', utilisesLite.has(capteur));
        }
        mettreAJourIndicateursLigneMaqueenLite();

        Blockly.svgResize(window.workspace);
    }

    // Entrées : lues à l'instant où le programme les demande.
    window.simu_mesure = function(grandeur) {
        const g = String(grandeur);
        if (g === 'humidite') return curseurHumi ? Number(curseurHumi.value) : 0;
        if (g === 'co2') return curseurCo2 ? Number(curseurCo2.value) : 0;
        if (g === 'pression') return curseurPression ? Number(curseurPression.value) : 1013;
        if (g === 'cov') return curseurCov ? Number(curseurCov.value) : 0;
        return curseurTemp ? Number(curseurTemp.value) : 0;
    };
    window.simu_couleurCanal = function(canal) {
        if (!selecteurCouleur) return 0;
        const hexa = selecteurCouleur.value;                  // « #rrggbb »
        const r = parseInt(hexa.substr(1, 2), 16);
        const v = parseInt(hexa.substr(3, 2), 16);
        const b = parseInt(hexa.substr(5, 2), 16);
        // Le VEML6040 rend 16 bits : on transpose les 8 bits du sélecteur.
        const brut = { rouge: r, vert: v, bleu: b, blanc: Math.max(r, v, b) };
        return (brut[String(canal)] || 0) * 257;
    };
    window.simu_distanceCm = function() {
        return curseurDistance ? Number(curseurDistance.value) : 0;
    };
    window.simu_lireAnalogique = function(idBroche) {
        const id = String(idBroche);
        // L'appui sur le manche tire l'axe X presque à zéro, comme sur le module.
        if (id === '0' && caseBoutonJoystick && caseBoutonJoystick.checked) return 0;
        if (id === '1') return curseurJY ? Number(curseurJY.value) : 512;
        return curseurJX ? Number(curseurJX.value) : 512;
    };
    /** Barre de LED : etat des 10 LED (« 1,1,0,... »), mis en file comme les autres sorties. */
    window.simu_barreLed = function(leds) {
        window.simuQueue.push({ type: 'barreLed', leds: String(leds) });
    };
    /** Horloge temps reel : heure du PC decalee de ce que le programme a regle (comme la pile du module). */
    function heureRtc() { return new Date(Date.now() + decalageRtc); }
    window.simu_rtc = function(champ) {
        const d = heureRtc(), deux = v => String(v).padStart(2, '0');
        if (champ === 'texte') return deux(d.getHours()) + ':' + deux(d.getMinutes()) + ':' + deux(d.getSeconds());
        return { heure: d.getHours(), minute: d.getMinutes(), seconde: d.getSeconds(), jour: d.getDate(),
                 mois: d.getMonth() + 1, annee: d.getFullYear() }[champ] || 0;
    };
    window.simu_rtcRegler = function(annee, mois, jour, heure, minute, seconde) {
        decalageRtc = new Date(annee, mois - 1, jour, heure, minute, seconde).getTime() - Date.now();
        afficherRtc();
    };
    function afficherRtc() {
        if (!zoneRtc) return;
        const d = heureRtc(), deux = v => String(v).padStart(2, '0');
        zoneRtc.innerHTML = '<span class="rtc-heure">' + window.simu_rtc('texte') + '</span>' +
            '<span class="rtc-date">' + deux(d.getDate()) + '/' + deux(d.getMonth() + 1) + '/' + d.getFullYear() + '</span>';
    }
    setInterval(() => { if (zoneRtc && zoneRtc.offsetParent) afficherRtc(); }, 1000);

    function dessinerBarreLed(leds) {
        if (!zoneBarreLed) return;
        const etats = String(leds || '').split(',').map(Number);
        // Couleurs du module, comme le modele R4 (essai sur la vraie barre, choix du professeur nov. 2026) :
        // LED 1 a 8 vertes, 9 orange, 10 rouge.
        zoneBarreLed.innerHTML = Array.from({ length: 10 }, (_, i) =>
            '<span class="barre-led' + (i === 9 ? ' rouge' : i === 8 ? ' orange' : '') + (etats[i] ? ' on' : '') + '"></span>').join('');
    }

    /** Premier lot Grove : entrees lues a l'instant ou le programme les demande. */
    window.simu_groveEntree = function(nom) {
        if (nom === 'bouton') return boutonPoussoirEnfonce || (caseBoutonPoussoir && caseBoutonPoussoir.checked) ? 1 : 0;
        if (nom === 'lumiere') return curseurLumiere ? Number(curseurLumiere.value) : 512;
        if (nom === 'pir') return casePir && casePir.checked ? 1 : 0;
        return 0;
    };
    /** Buzzer et relais : etat mis en file, comme les LED, pour suivre le rythme du programme. */
    window.simu_groveSortie = function(nom, broche, valeur) {
        window.simuQueue.push({ type: 'groveSortie', nom: String(nom), broche: String(broche), valeur: Number(valeur) });
    };
    window.simu_oled = function(action, texte, x, y) {
        window.simuQueue.push({ type: 'oled', action: String(action), texte: String(texte), x: Number(x), y: Number(y) });
    };

    /** Potentiometre Grove : position du curseur du panneau (0 a 1023), quelle que soit la broche. */
    window.simu_potentiometre = function() {
        return curseurPotentiometre ? Number(curseurPotentiometre.value) : 512;
    };
    window.simu_joystickDirection = function(direction) {
        const x = caseBoutonJoystick && caseBoutonJoystick.checked ? 0 : Number(curseurJX.value);
        const y = Number(curseurJY.value);
        if (direction === 'gauche') return x < 350;
        if (direction === 'droite') return x > 700;
        if (direction === 'bas') return y < 350;
        if (direction === 'haut') return y > 700;
        return x >= 350 && x <= 700 && y >= 350 && y <= 700;
    };
    /** Le capteur réel vide son registre à la lecture : on fait de même. */
    window.simu_gesteGrove = function() {
        const geste = gesteGroveEnAttente;
        gesteGroveEnAttente = '';
        return geste;
    };

    function dessinerRuban(nombre) {
        zoneRuban.innerHTML = '';
        ledsRuban = [];
        for (let i = 0; i < nombre; i++) {
            const led = document.createElement('div');
            led.className = 'grove-led';
            led.title = 'LED n° ' + i;
            zoneRuban.appendChild(led);
            ledsRuban.push(led);
        }
    }

    function colorerRuban(couleurs) {
        const liste = couleurs ? couleurs.split(',') : [];
        liste.forEach((hexa, i) => {
            if (!ledsRuban[i]) return;
            const eteinte = hexa === '000000';
            ledsRuban[i].style.background = eteinte ? '#2a2a2a' : '#' + hexa;
            ledsRuban[i].style.boxShadow = eteinte ? 'inset 0 0 2px #000' : '0 0 6px #' + hexa;
        });
    }

    if (curseurDistance) {
        curseurDistance.addEventListener('input', () => {
            valeurDistance.textContent = curseurDistance.value;
        });
    }
    const valeurDistanceMaqueen = document.getElementById('maqueen-distance-val');
    if (curseurDistanceMaqueen) {
        curseurDistanceMaqueen.addEventListener('input', () => {
            valeurDistanceMaqueen.textContent = curseurDistanceMaqueen.value;
        });
    }
    const curseurLargeurPisteMaqueen = document.getElementById('maqueen-largeur-piste');
    const valeurLargeurPisteMaqueen = document.getElementById('maqueen-largeur-piste-val');
    if (curseurLargeurPisteMaqueen) {
        curseurLargeurPisteMaqueen.addEventListener('input', () => {
            MQ_LARGEUR_LIGNE = Number(curseurLargeurPisteMaqueen.value);
            valeurLargeurPisteMaqueen.textContent = curseurLargeurPisteMaqueen.value;
            // En édition, l'aperçu a sa propre fonction de dessin (le tracé
            // n'est pas forcément refermé) ; sinon la piste normale suffit.
            if (modeEditionPisteMaqueen) redessinerApercuEditionPisteMaqueen();
            else dessinerPisteMaqueen();
        });
    }
    const curseurEchelleRobotMaqueen = document.getElementById('maqueen-echelle-robot');
    const valeurEchelleRobotMaqueen = document.getElementById('maqueen-echelle-robot-val');
    if (curseurEchelleRobotMaqueen) {
        curseurEchelleRobotMaqueen.addEventListener('input', () => {
            MQ_ECHELLE_ROBOT = Number(curseurEchelleRobotMaqueen.value);
            valeurEchelleRobotMaqueen.textContent = '×' + curseurEchelleRobotMaqueen.value;
            // Purement visuel : pas de transition, le changement d'échelle
            // doit être immédiat, pas glisser comme un déplacement. Les
            // trois robots partagent le même curseur (un seul est affiché).
            deplacerRobotMaqueenInstantanement();
            deplacerRobotKitrobotInstantanement();
            deplacerRobotMaqueenLiteInstantanement();
        });
    }
    const valeurDistanceKitrobot = document.getElementById('kitrobot-distance-val');
    if (curseurDistanceKitrobot) {
        curseurDistanceKitrobot.addEventListener('input', () => {
            valeurDistanceKitrobot.textContent = curseurDistanceKitrobot.value;
        });
    }
    [['lidar-gauche', 'lidar-gauche-val'], ['lidar-avant', 'lidar-avant-val'],
     ['lidar-droite', 'lidar-droite-val'],
     ['maqueenlite-distance', 'maqueenlite-distance-val']].forEach(([idCurseur, idValeur]) => {
        const c = document.getElementById(idCurseur);
        const v = document.getElementById(idValeur);
        if (c && v) c.addEventListener('input', () => { v.textContent = c.value; });
    });

    // Panneau de simulation de la télécommande infrarouge : les listes de
    // touches viennent des mêmes tables que le générateur (MENU_TOUCHE_NOIRE
    // / MENU_TOUCHE_GRISE), pas dupliquées côté HTML.
    const selectIrTelecommande = document.getElementById('maqueen-ir-telecommande');
    const selectIrTouche = document.getElementById('maqueen-ir-touche');
    const btnIrSimuler = document.getElementById('maqueen-ir-simuler');
    function remplirTouchesIr() {
        if (!selectIrTouche) return;
        const menu = selectIrTelecommande.value === 'grise' ? MENU_TOUCHE_GRISE : MENU_TOUCHE_NOIRE;
        selectIrTouche.innerHTML = menu.map(([libelle, valeur]) => '<option value="' + valeur + '">' + libelle + '</option>').join('');
    }
    if (selectIrTelecommande) {
        remplirTouchesIr();
        selectIrTelecommande.addEventListener('change', remplirTouchesIr);
    }
    if (btnIrSimuler) {
        btnIrSimuler.addEventListener('click', () => {
            window.simu_irDeclencher(selectIrTelecommande.value, selectIrTouche.value);
        });
    }
    if (curseurJX) curseurJX.addEventListener('input', () => { valeurJX.textContent = curseurJX.value; });
    if (curseurJY) curseurJY.addEventListener('input', () => { valeurJY.textContent = curseurJY.value; });
    // Bouton poussoir Grove : enfonce tant que le pointeur (souris, doigt) appuie dessus.
    if (boutonPoussoirGrove) {
        // Le capuchon dessine reste enfonce tant qu'on appuie, ou tant que « maintenu enfonce » est coche.
        const majVisuel = () => boutonPoussoirGrove.classList.toggle('enfonce',
            boutonPoussoirEnfonce || !!(caseBoutonPoussoir && caseBoutonPoussoir.checked));
        const regler = enfonce => () => { boutonPoussoirEnfonce = enfonce; majVisuel(); };
        boutonPoussoirGrove.addEventListener('pointerdown', regler(true));
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => boutonPoussoirGrove.addEventListener(t, regler(false)));
        if (caseBoutonPoussoir) caseBoutonPoussoir.addEventListener('change', majVisuel);
    }
    const visuelPir = document.getElementById('grove-pir-visuel');
    if (visuelPir && casePir) {
        const majPir = () => visuelPir.classList.toggle('actif', casePir.checked);
        const basculer = () => { casePir.checked = !casePir.checked; majPir(); };
        visuelPir.addEventListener('click', basculer);
        visuelPir.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculer(); } });
        casePir.addEventListener('change', majPir);
        majPir();
    }
    [['grove-pression', 'grove-pression-val'], ['grove-cov', 'grove-cov-val']].forEach(([idCurseur, idValeur]) => {
        const c = document.getElementById(idCurseur), v = document.getElementById(idValeur);
        if (c && v) c.addEventListener('input', () => { v.textContent = c.value; });
    });
    dessinerBarreLed('');
    afficherRtc();
    if (curseurLumiere) curseurLumiere.addEventListener('input', () => {
        valeurLumiere.textContent = curseurLumiere.value + ' (' + Math.round(Number(curseurLumiere.value) * 100 / 1023) + ' %)';
    });
    // Potentiometre : valeur brute et angle correspondant (300° de course), bouton du module
    // dessine tourne d'autant (-150° a gauche, +150° a droite).
    const rotorPotentiometre = document.getElementById('grove-pot-rotor');
    const visuelPotentiometre = document.getElementById('grove-pot-visuel');
    function majPotentiometre() {
        const v = Number(curseurPotentiometre.value);
        const angle = v * 300 / 1023;
        valeurPotentiometre.textContent = v + ' (' + Math.round(angle) + '°)';
        if (rotorPotentiometre) rotorPotentiometre.style.transform = 'rotate(' + (angle - 150).toFixed(1) + 'deg)';
    }
    if (curseurPotentiometre) {
        curseurPotentiometre.addEventListener('input', majPotentiometre);
        majPotentiometre();
    }
    // Tourner le bouton a la souris : l'angle du pointeur autour de l'axe donne la position.
    // Au-dela des butees (zone morte en bas), le bouton reste a 0 ou a 300°.
    if (visuelPotentiometre && curseurPotentiometre) {
        const viser = evenement => {
            const r = visuelPotentiometre.getBoundingClientRect();
            const x = (evenement.clientX - r.left) * 120 / r.width - 60;
            const y = (evenement.clientY - r.top) * 100 / r.height - 52;
            let angle = Math.atan2(x, -y) * 180 / Math.PI + 150;       // 0 = butee gauche
            if (angle < 0) angle += 360;
            if (angle > 300) angle = angle > 330 ? 0 : 300;
            curseurPotentiometre.value = String(Math.round(angle * 1023 / 300));
            majPotentiometre();
        };
        visuelPotentiometre.addEventListener('pointerdown', evenement => {
            visuelPotentiometre.setPointerCapture(evenement.pointerId);
            viser(evenement);
        });
        visuelPotentiometre.addEventListener('pointermove', evenement => {
            if (visuelPotentiometre.hasPointerCapture(evenement.pointerId)) viser(evenement);
        });
    }
    [['grove-temp', 'grove-temp-val'], ['grove-humi', 'grove-humi-val'],
     ['grove-co2', 'grove-co2-val']].forEach(([idCurseur, idValeur]) => {
        const c = document.getElementById(idCurseur);
        const v = document.getElementById(idValeur);
        if (c && v) c.addEventListener('input', () => { v.textContent = c.value; });
    });
    dessinerLcd();
    dessinerMoteurs();
    dessinerDfr();
    dessinerServos();

    window.simu_jouerMelodie = function(nom) {
        window.simuQueue.push({ type: 'son', notes: MELODIES[nom] || MELODIES.DADADADUM });
    };
    window.simu_jouerSon = function(nom) {
        window.simuQueue.push({ type: 'son', notes: SONS[nom] || SONS.HELLO });
    };
    window.simu_jouerNote = function(frequence, dureeMs) {
        window.simuQueue.push({ type: 'son', notes: [[Number(frequence), Number(dureeMs)]] });
    };
    window.simu_arreterSon = function() { window.simuQueue.push({ type: 'stopSon' }); };
    window.simu_parler = function(texte) { window.simuQueue.push({ type: 'parler', texte: String(texte) }); };

    window.simu_playQueue = function() {
        if (window.simuQueue.length === 0) {
            // Utilisé par l'exécution tour par tour (voir TOURS DE BOUCLE plus
            // bas) : une fois la file d'un tour entièrement rejouée, enchaîner
            // sur le tour suivant. Sans rappel en attente, comportement inchangé.
            const suite = window._simuApresVidageFile;
            window._simuApresVidageFile = null;
            if (suite) suite();
            return;
        }
        let action = window.simuQueue.shift();

        const textContainer = document.getElementById('led-text-container');
        const textContent = document.getElementById('led-text-content');

        if (action.type === 'clear') {
            leds.forEach(led => led.classList.remove('on'));
            if(textContainer) textContainer.style.display = 'none';
            window.simu_playQueue();
        }
        else if (action.type === 'show') {
            leds.forEach(led => led.classList.remove('on'));
            if(textContainer) textContainer.style.display = 'none';
            let pattern = [];
            if (action.value === "HEART") pattern = [1,3,5,6,7,8,9,10,11,12,13,14,16,17,18,22];
            else if (action.value === "HAPPY") pattern = [6,8,15,19,21,22,23];
            else if (action.value === "SAD") pattern = [6,8,16,17,18,20,24];
            else if (action.value === "GHOST") pattern = [0,1,2,3,4,5,7,9,10,11,12,13,14,15,16,17,18,19,20,22,24];
            else if (typeof action.value === 'string' && action.value.includes(':')) {
                let rows = action.value.split(':');
                for (let y = 0; y < 5; y++) {
                    if (rows[y]) {
                        for (let x = 0; x < 5; x++) {
                            if (rows[y][x] && rows[y][x] !== '0') {
                                pattern.push(y * 5 + x);
                            }
                        }
                    }
                }
            }
            pattern.forEach(index => { if(leds[index]) leds[index].classList.add('on'); });
            window.simu_playQueue();
        }
        else if (action.type === 'showText' || action.type === 'scrollText') {
            // Texte dessine par les 25 LED (police POLICE_DEL), comme sur la vraie carte (dec. 2026).
            if (textContainer) textContainer.style.display = 'none';
            const etapes = action.type === 'scrollText' ? etapesDefilement(action.value) : etapesAffichage(action.value);
            const jeton = jetonSimulation;
            let i = 0;
            const suivante = () => {
                if (jeton !== jetonSimulation) return;
                if (i >= etapes.length) { window.simu_playQueue(); return; }
                dessinerColonnesDel(etapes[i].colonnes);
                setTimeout(suivante, etapes[i++].duree);
            };
            suivante();
        }
        else if (action.type === 'son') {
            // On enchaîne après la dernière note, pour que le son reste dans
            // l'ordre du programme vis-à-vis des affichages et des pauses.
            suiteApres(jouerNotes(action.notes));
        }
        else if (action.type === 'rubanDef') {
            dessinerRuban(action.nombre);
            window.simu_playQueue();
        }
        else if (action.type === 'rubanShow') {
            colorerRuban(action.couleurs);
            window.simu_playQueue();
        }
        else if (action.type === 'afficheur') {
            afficher7Segments(action.motifs, action.points);
            window.simu_playQueue();
        }
        else if (action.type === 'iot') {
            etatIot = etatIot || iotVide();
            const a = action.action;
            if (a === 'wifi' || a === 'thingspeak' || a === 'mqtt') etatIot[a] = { texte: action.texte, ok: action.ok };
            else if (a === 'publier') etatIot.journal.push('→ ' + action.texte + (action.ok ? '' : ' (non envoyé)'));
            else if (a === 'abonner') etatIot.journal.push((window.tr ? window.tr('abonné à') : 'abonné à') + ' ' + action.texte);
            dessinerIot();
            window.simu_playQueue();
        }
        else if (action.type === 'accessbit') {
            anglesAccessbit[(action.n || 1) - 1] = action.angle;
            dessinerAccessbit();
            window.simu_playQueue();
        }
        else if (action.type === 'pergola') {
            const k = (action.n || 1) - 1;
            if (action.action === 'lames') anglesPergola[k] = Math.max(0, Math.min(180, Math.round(action.a)));
            else if (action.action === 'tout') ledsPergolas[k] = ledsPergolas[k].map(() => action.a);
            else if (action.action === 'led' && action.a >= 1 && action.a <= 10) ledsPergolas[k][Math.floor(action.a) - 1] = action.b;
            dessinerPergola();
            window.simu_playQueue();
        }
        else if (action.type === 'portail') {
            anglesPortail[(action.n || 1) - 1] = Math.max(0, Math.min(180, Math.round(action.angle)));
            dessinerPortail();
            window.simu_playQueue();
        }
        else if (action.type === 'led') {
            etatLeds[action.broche] = Math.max(0, Math.min(1023, action.niveau));
            dessinerLeds();
            window.simu_playQueue();
        }
        else if (action.type === 'console') {
            ecrireConsole(action.texte, 'sim');
            window.simu_playQueue();
        }
        else if (action.type === 'lcd') {
            changerCanalLcd(action.canal === undefined ? null : action.canal);
            if (action.action === 'init' || action.action === 'effacer') {
                tamponLcd = ['                ', '                '];
                if (action.action === 'init') {
                    zoneLcd.classList.remove('eteint');
                    // 'rgb' : module RGB Backlight (fond blanc a l'init, comme
                    // sur la carte) ; sinon module v1 a fond bleu fixe.
                    fondLcdRgb = action.texte === 'rgb' ? [255, 255, 255] : null;
                    retroLcdAllume = true;
                    appliquerFondLcd();
                }
            } else if (action.action === 'fond') {
                const [r, v, b] = action.texte.split(',').map(Number);
                fondLcdRgb = [r, v, b];
                appliquerFondLcd();
            } else if (action.action === 'retro') {
                retroLcdAllume = action.texte === '1';
                appliquerFondLcd();
            } else if (action.action === 'allumer') {
                zoneLcd.classList.remove('eteint');
            } else if (action.action === 'eteindre') {
                zoneLcd.classList.add('eteint');
            } else if (action.action === 'texte') {
                const y = Math.max(0, Math.min(1, action.y));
                const x = Math.max(0, Math.min(15, action.x));
                const morceau = action.texte.slice(0, 16 - x);
                tamponLcd[y] = (tamponLcd[y].slice(0, x) + morceau +
                                tamponLcd[y].slice(x + morceau.length)).slice(0, 16);
            }
            dessinerLcd();
            window.simu_playQueue();
        }
        else if (action.type === 'groveSortie') {
            if (etatSortiesGrove[action.nom]) etatSortiesGrove[action.nom][action.broche] = action.valeur ? 1 : 0;
            dessinerSortiesGrove();
            window.simu_playQueue();
        }
        else if (action.type === 'mp3') {
            appliquerMp3(action);
            window.simu_playQueue();
        }
        else if (action.type === 'barreLed') {
            dessinerBarreLed(action.leds);
            window.simu_playQueue();
        }
        else if (action.type === 'oled') {
            if (action.action === 'init' || action.action === 'effacer') {
                tamponOled = tamponOled.map(() => ' '.repeat(21));
                oledActif = true;
            } else if (action.action === 'texte') {
                const y = Math.max(0, Math.min(7, action.y)), x = Math.max(0, Math.min(20, action.x));
                const morceau = window.oledAscii(action.texte).slice(0, 21 - x);
                tamponOled[y] = (tamponOled[y].slice(0, x) + morceau + tamponOled[y].slice(x + morceau.length)).slice(0, 21);
                oledActif = true;
            }
            dessinerOled();
            window.simu_playQueue();
        }
        else if (action.type === 'servo') {
            etatServos[action.broche] = { mode: action.mode, valeur: action.valeur, angle: action.angle };
            dessinerServos();
            window.simu_playQueue();
        }
        else if (action.type === 'moteur') {
            etatMoteurs[action.canal] = action.vitesse === 'frein' ? 'frein'
                : (action.vitesse === 0 ? 'arrêt' : 'vitesse ' + action.vitesse);
            dessinerMoteurs();
            window.simu_playQueue();
        }
        else if (action.type === 'maqueenMoteur') {
            if (action.cote !== 'droit') MQ.vGauche = action.vitesse;
            if (action.cote !== 'gauche') MQ.vDroite = action.vitesse;
            dessinerRobotMaqueen();
            window.simu_playQueue();
        }
        else if (action.type === 'maqueenPhare') {
            if (action.cote !== 'droit') MQ.phareG = action.etat;
            if (action.cote !== 'gauche') MQ.phareD = action.etat;
            dessinerPharesMaqueen();
            window.simu_playQueue();
        }
        else if (action.type === 'maqueenRgb') {
            const r = (action.couleur >> 16) & 0xFF, v = (action.couleur >> 8) & 0xFF, b = action.couleur & 0xFF;
            if (action.index === 4) MQ.rgb = [[r, v, b], [r, v, b], [r, v, b], [r, v, b]];
            else if (MQ.rgb[action.index]) MQ.rgb[action.index] = [r, v, b];
            dessinerDelsMaqueen();
            window.simu_playQueue();
        }
        else if (action.type === 'dfrMoteur') {
            // Un arret ne fait pas apparaitre un moteur jamais mis en marche (« arreter tous les moteurs »).
            if (action.vitesse !== 0 || action.numero in etatDfrMoteurs) etatDfrMoteurs[action.numero] = action.vitesse;
            dessinerDfr();
            window.simu_playQueue();
        }
        else if (action.type === 'motorbitMoteur') {
            if (action.vitesse !== 0 || action.numero in etatMotorbit) etatMotorbit[action.numero] = action.vitesse;
            dessinerMotorbit();
            window.simu_playQueue();
        }
        else if (action.type === 'dfrPas') {
            // L'aiguille tourne pendant la duree du mouvement ; la pause qui suit dans la file (sleep du
            // substitut Brython) occupe le programme ce meme temps, comme sur la carte.
            const p = etatDfrPas[action.paire] || { position: 0 };
            etatDfrPas[action.paire] = { position: p.position + action.degres, modele: action.modele, duree: action.duree };
            dessinerDfr();
            window.simu_playQueue();
        }
        else if (action.type === 'afficheurLum') {
            // 0 à 7 sur le module : on rend l'écart en opacité.
            ecran4Digit.style.opacity = String(0.25 + 0.75 * (action.niveau / 7));
            window.simu_playQueue();
        }
        else if (action.type === 'stopSon') {
            arreterSon();
            window.simu_playQueue();
        }
        else if (action.type === 'parler') {
            const jeton = jetonSimulation;
            parler(action.texte, () => { if (jeton === jetonSimulation) window.simu_playQueue(); });
        }
        else if (action.type === 'reset') {
            // Le bloc reset() redémarre la carte : l'écran s'éteint, le son se
            // tait, et ce qui suivait dans le programme n'est pas execute.
            window.simu_reinitialiser();
        }
        else if (action.type === 'sleep') {
            pauseDansPassage = true;   // du temps passe : pas de temps implicite en fin de passage (simu_lancerTours)
            // Avancer AVANT la vraie pause : au moment ou suiteApres() reprendra
            // la main, le robot doit deja avoir parcouru ce temps-la. Les
            // trois fonctions se protègent elles-mêmes via leur .actif —
            // appeler les trois à chaque pause, même quand un seul robot
            // est réellement posé, ne coûte rien.
            avancerMaqueen(action.value);
            avancerKitrobot(action.value);
            avancerMaqueenLite(action.value);
            suiteApres(action.value);
        }
        else if (action.type === 'kitrobotMoteur') {
            if (action.cote === 'g') KB.vGauche = action.vitesse;
            else KB.vDroite = action.vitesse;
            dessinerRobotKitrobot();
            window.simu_playQueue();
        }
        else if (action.type === 'mlMoteur') {
            if (action.cote !== 'droit') ML.vGauche = action.vitesse;
            if (action.cote !== 'gauche') ML.vDroite = action.vitesse;
            dessinerRobotMaqueenLite();
            window.simu_playQueue();
        }
    };

    // ------------------------------------------
    // TOURS DE BOUCLE — exécution qui laisse le temps de bouger
    // ------------------------------------------
    // exec() ne met jamais réellement en pause Python : sleep() se contente
    // d'empiler une action, tout le corps de la boucle s'exécute donc d'un
    // bloc. Pour un ruban LED ça n'a pas d'importance (rien ne dépend de son
    // état), mais un capteur de ligne DOIT voir la position mise à jour par
    // le tour précédent, pas 5 fois la même position de départ. La partie
    // Brython (index.html, lancer_simulation) isole donc le corps de la
    // PREMIERE boucle infinie de premier niveau et expose deux fonctions :
    // simu_tourSuivant() exécute un seul tour (et renvoie false en cas
    // d'erreur), simu_finDesTours() s'exécute une fois les tours épuisés.
    // C'est ici, côté JS, que le rythme réel (vider la file avec de vrais
    // délais avant d'enchaîner) est imposé.
    window.simu_lancerTours = function(nRestants) {
        if (nRestants <= 0) {
            if (typeof window.simu_finDesTours === 'function') window.simu_finDesTours();
            // Sur la vraie carte, "Repeter indefiniment" ne s'arrete jamais :
            // on enchaine donc un nouveau passage de 5 tours plutot que de
            // stopper la simulation, tant que rien n'a repris la main entre
            // temps (nouveau declenchement, reinitialisation - tous deux
            // passent par simu_clearQueue(), qui incremente jetonSimulation).
            // setTimeout(..., 0) casse la chaine d'appels synchrones a
            // chaque passage : sans lui, un programme sans aucun delai
            // (rien a rejouer dans la file) chainerait les passages en
            // recursion synchrone pure et finirait par depasser la pile.
            // Si le jeton a change, quelque chose de plus recent gere deja
            // simuEnCours correctement tout seul - rien a faire ici.
            const jeton = jetonSimulation;
            // Boucle sans aucune pause : sur la carte, les moteurs tournent quand meme pendant que la boucle
            // s'execute. Le robot simule n'avancant que pendant les pauses (voir l'action 'sleep'), on fait
            // passer ici 20 ms entre deux passages, pour lui comme pour l'ecran (signale : « Maqueen Lite :
            // moteur gauche a 150 » seul dans « Repeter indefiniment » laissait le robot immobile).
            const tempsImplicite = pauseDansPassage ? 0 : 20;
            pauseDansPassage = false;
            if (tempsImplicite) { avancerMaqueen(tempsImplicite); avancerKitrobot(tempsImplicite); avancerMaqueenLite(tempsImplicite); }
            setTimeout(() => {
                if (jeton === jetonSimulation) window.simu_lancerTours(5);
            }, tempsImplicite);
            return;
        }
        window.simuEnCours = true;
        const succes = typeof window.simu_tourSuivant === 'function' ? window.simu_tourSuivant() : false;
        if (succes === false) { window.simuEnCours = false; return; }   // l'erreur est déjà affichée côté Brython
        const jeton = jetonSimulation;
        window._simuApresVidageFile = () => {
            if (jeton === jetonSimulation) window.simu_lancerTours(nRestants - 1);
        };
        window.simu_playQueue();
    };

    // ==========================================
    // 6. GESTION DES CLICS (BOUTONS, LOGO, BROCHES)
    // ==========================================
    window.simu_btnA_pressed = false;
    window.simu_btnB_pressed = false;
    window.simu_logo_pressed = false;
    window.simu_pin0_pressed = false;
    window.simu_pin1_pressed = false;
    window.simu_pin2_pressed = false;

    // Compteurs pour button_x.get_presses() (bloc "nombre de clics du bouton").
    // CONSOMMATEURS, comme sur la vraie carte (renvoient le total de clics
    // depuis le DERNIER appel, puis se remettent a zero) : la version
    // precedente de ce commentaire expliquait pourquoi un premier jet les
    // avait rendus non consommateurs (un simple total, remis a zero
    // seulement a la reinitialisation) pour contourner le fait que ce
    // simulateur n'execute jamais le programme en continu — mais ca
    // decalait le simulateur du comportement REEL de get_presses(), qui EST
    // consommateur. Resultat signale par l'utilisateur : « le mode
    // simulation fonctionne bien, par contre ça ne fonctionne pas en réel » —
    // le correctif non-consommateur ne faisait que masquer, dans le
    // simulateur seulement, un vrai piège du bloc "nombre de clics du
    // bouton" (voir P.forBlock['nombre_clics_bouton'] plus haut) : appele
    // directement dans "si nombre de clics == 10", get_presses() consomme
    // le compteur avant d'avoir pu accumuler quoi que ce soit d'utile, aussi
    // bien sur la vraie carte qu'en simulation. Corrige a la source (le
    // bloc genere maintenant son propre compteur cumulatif cote Python) :
    // ces deux compteurs-ci peuvent donc redevenir fidèles au materiel reel,
    // le meme code Python se comportant alors correctement dans les deux
    // environnements plutot que de compter sur une difference de simulateur.
    window.simu_btnA_clics = 0;
    window.simu_btnB_clics = 0;
    // Appui memorise pour button_x.was_pressed() : pose a l'appui, consomme a la lecture (un declenchement par appui).
    window.simu_appuiA = false;
    window.simu_appuiB = false;
    window.simu_consommerAppui = function(bouton) {
        const cle = bouton === 'a' ? 'simu_appuiA' : bouton === 'b' ? 'simu_appuiB' : null;
        if (!cle || !window[cle]) return false;
        window[cle] = false;
        return true;
    };
    window.simu_lireClicsBouton = function(bouton) {
        if (bouton === 'a') { const n = window.simu_btnA_clics; window.simu_btnA_clics = 0; return n; }
        if (bouton === 'b') { const n = window.simu_btnB_clics; window.simu_btnB_clics = 0; return n; }
        return 0;
    };

    // Vrai pendant les 5 tours d'un passage (voir simu_lancerTours plus bas) :
    // permet aux boutons/broches virtuels de ne PAS relancer toute la
    // simulation quand elle tourne déjà (voir lierCapteurTactile) — sinon un
    // appui pendant un passage en cours redémarre le programme depuis « Au
    // démarrage » (position du robot, musique de lancement... tout repart de
    // zéro), au lieu d'être simplement vu par le passage déjà en cours.
    window.simuEnCours = false;

    // Geste en attente ('shake' ou null). Un geste est ponctuel : il ne vaut que
    // pour une exécution de la simulation, contrairement aux boutons qui sont
    // maintenus enfoncés.
    window.simu_geste = null;

    /** Lecture consommatrice, comme accelerometer.was_gesture() sur la carte. */
    window.simu_consommerGeste = function(geste) {
        if (window.simu_geste !== geste) return false;
        window.simu_geste = null;
        return true;
    };

    /** Lecture simple, comme accelerometer.is_gesture(). */
    window.simu_gesteActif = function(geste) {
        return window.simu_geste === geste;
    };

    const btnLancer = document.getElementById('run-sim');
    const carte = document.getElementById('microbit-board');

    // ------------------------------------------
    // MISE A L'ECHELLE DU SIMULATEUR
    // ------------------------------------------
    // La carte est dessinee en pixels fixes, a une taille volontairement
    // reduite d'un quart (elle ne doit pas remplir toute la largeur offerte,
    // ce qui laisse respirer les sections du panneau — peripheriques Grove,
    // radio, servomoteurs — placees au-dessous).
    //
    // Anciennement recalculee dynamiquement selon la largeur disponible
    // (agrandie jusqu'a 1.5x, reduite jusqu'a 0.55x) : demande explicite de
    // l'utilisateur de faire l'inverse, une fois le panneau redimensionnable
    // a la souris ajoute (voir plus haut) — agrandir le panneau ne doit PAS
    // agrandir la carte elle-meme, seulement lui laisser plus d'espace vide
    // autour (deja le cas tel quel : #simulator-container centre son contenu
    // via `align-items: center`, donc la carte se repositionne toute seule
    // sans qu'on ait besoin d'y toucher).
    const cadreCarte = document.getElementById('carte-cadre');
    const HAUTEUR_CARTE = 230;
    const REDUCTION = 0.75;

    function adapterEchelleSimulateur() {
        if (!cadreCarte || !carte) return;
        carte.style.transform = 'scale(' + REDUCTION + ')';
        // Un transform ne modifie pas la place occupee : le cadre s'en charge.
        cadreCarte.style.height = Math.round(HAUTEUR_CARTE * REDUCTION) + 'px';
    }

    adapterEchelleSimulateur();

    /**
     * Remet la simulation dans son état de départ.
     *
     * Vide la file, coupe le son et la parole, éteint les 25 LED et l'écran de
     * texte, relâche boutons, logo, broches et geste en attente, et efface le
     * message d'état. L'incrément du jeton neutralise les minuteurs encore en
     * vol : rien de l'exécution précédente ne peut plus reprendre la main.
     */
    window.simu_reinitialiser = function() {
        effacerConsole('sim');
        window.simu_uartFile = [];
        window.simuQueue = [];
        jetonSimulation++;
        arreterSon();
        // Sans quoi un appui sur un capteur virtuel juste apres "Reinitialiser"
        // poursuivrait la session perimee au lieu de repartir de "Au demarrage".
        if (window.simu_invaliderSession) window.simu_invaliderSession();
        window.simu_tempsDepart = performance.now();

        leds.forEach(led => led.classList.remove('on'));
        const conteneurTexte = document.getElementById('led-text-container');
        const contenuTexte = document.getElementById('led-text-content');
        if (conteneurTexte) conteneurTexte.style.display = 'none';
        if (contenuTexte) {
            contenuTexte.style.animation = 'none';
            contenuTexte.textContent = '';
        }
        if (carte) carte.classList.remove('secoue');

        window.simu_btnA_pressed = false;
        window.simu_btnB_pressed = false;
        window.simu_appuiA = window.simu_appuiB = false;
        window.simu_logo_pressed = false;
        window.simu_pin0_pressed = false;
        window.simu_pin1_pressed = false;
        window.simu_pin2_pressed = false;
        window.simu_btnA_clics = 0;
        window.simu_btnB_clics = 0;
        window.simu_geste = null;
        window.simuEnCours = false;
        window._simuApresVidageFile = null;

        reinitialiserGrove();
        reinitialiserMaqueen();
        reinitialiserKitrobot();
        reinitialiserMaqueenLite();
        afficherEtat('', false);
    };

    // Le geste Grove s'arme puis se joue, comme la secousse : il est ponctuel.
    if (boutonGesteGrove) {
        boutonGesteGrove.addEventListener('click', () => {
            gesteGroveEnAttente = menuGesteGrove.value;
            window.simu_continuerOuLancer();
            gesteGroveEnAttente = '';
        });
    }

    const btnReinit = document.getElementById('btn-reset');
    if (btnReinit) {
        btnReinit.addEventListener('click', () => {
            window.simu_reinitialiser();
            afficherEtat('Simulation réinitialisée.', false);
        });
    }

    /**
     * @param identifiantPython  L'identifiant MicroPython correspondant
     *   (`button_a`, `pin0`...) : si le code actuel ne le contient nulle
     *   part — ni lecture directe (`button_a.is_pressed()`), ni gestionnaire
     *   « lorsque » (`on_button_pressed_a`, qui scrute aussi `button_a`) —
     *   rien dans le programme ne peut réagir à cet appui, donc lancer une
     *   simulation pour lui n'aurait aucun effet visible : autant ne pas la
     *   déclencher. Signalé par l'utilisateur : « un appui sur A/B/broches
     *   0-1-2/logo déclenche la simulation même si aucun de ces connecteurs
     *   [n'est] affecté ». Simple recherche de sous-chaîne, pas une analyse
     *   du code : un faux positif (l'identifiant apparaît pour une autre
     *   raison, ex. une broche câblée à un module Grove) déclenche une
     *   simulation inutile mais inoffensive — c'est l'absence totale de
     *   l'identifiant qui est le seul cas visé ici.
     */
    function lierCapteurTactile(idHTML, nomVariableGlobale, identifiantPython) {
        const element = document.getElementById(idHTML);
        // Une simple sous-chaîne ne suffit pas : « pin1 » est aussi une
        // sous-chaîne de « pin12 »/« pin13 »/.../« pin16 » (broches Grove
        // valides, sans rapport avec la broche tactile 1) — un programme les
        // utilisant redéclenchait donc à tort la simulation en appuyant sur
        // la broche 1 virtuelle. `\b` (limite de mot) exclut ce cas : aucune
        // limite entre le « 1 » de « pin1 » et le « 2 » de « pin12», les deux
        // étant des caractères de mot.
        const motifIdentifiant = new RegExp('\\b' + identifiantPython + '\\b');
        if(element) {
            // La broche est un <rect> SVG transparent (voir .mb-edge) : ":active"
            // seul n'est pas assez fiable pour donner un retour visuel au clic,
            // d'ou une classe posee/retiree explicitement, comme le reste du
            // retour visuel de la carte (boutons, LED).
            element.addEventListener('mousedown', () => {
                window[nomVariableGlobale] = true;
                element.classList.add('mb-edge-zone-active');
                // Compte aussi comme un "clic" pour get_presses() (voir plus
                // haut) — uniquement les boutons A/B, seuls concernés par ce
                // bloc (pas les broches ni le logo).
                if (idHTML === 'btn-a') { window.simu_btnA_clics++; window.simu_appuiA = true; }
                if (idHTML === 'btn-b') { window.simu_btnB_clics++; window.simu_appuiB = true; }
                // Un passage (5 tours, voir simu_lancerTours) est déjà en
                // cours : le drapeau qu'on vient de poser sera vu par ses
                // prochains tours tout seul. Relancer ici redémarrerait tout
                // le programme depuis « au démarrage » — position du robot,
                // musique de lancement, etc. — pour un simple appui de
                // bouton pendant que ça tourne déjà.
                const codeUtiliseCeCapteur = motifIdentifiant.test(window.currentPythonCode || '');
                if (codeUtiliseCeCapteur && !window.simuEnCours) window.simu_continuerOuLancer();
            });
            element.addEventListener('mouseup', () => {
                window[nomVariableGlobale] = false;
                element.classList.remove('mb-edge-zone-active');
            });
            element.addEventListener('mouseleave', () => {
                window[nomVariableGlobale] = false;
                element.classList.remove('mb-edge-zone-active');
            });
        }
    }

    lierCapteurTactile('btn-a', 'simu_btnA_pressed', 'button_a');
    lierCapteurTactile('btn-b', 'simu_btnB_pressed', 'button_b');
    lierCapteurTactile('mb-logo', 'simu_logo_pressed', 'pin_logo');
    lierCapteurTactile('pin0', 'simu_pin0_pressed', 'pin0');
    lierCapteurTactile('pin1', 'simu_pin1_pressed', 'pin1');
    lierCapteurTactile('pin2', 'simu_pin2_pressed', 'pin2');

    // Bouton « Secouer la carte » : arme le geste, lance la simulation, puis
    // désarme. Le tout est synchrone — le gestionnaire Brython de #run-sim
    // s'exécute pendant l'appel à click() — donc le geste est bien vu par le
    // programme, et par lui seul.
    // IoT:bit : message MQTT a recevoir, lu par le prochain « dernier message MQTT recu » (le programme interroge en boucle).
    const btnIot = document.getElementById('grove-iotbit-envoi');
    if (btnIot) btnIot.addEventListener('click', () => {
        const champ = document.getElementById('grove-iotbit-msg');
        messageIotEnAttente = champ ? champ.value : '';
        if (etatIot && messageIotEnAttente) { etatIot.journal.push('← ' + messageIotEnAttente); dessinerIot(); }
    });

    const btnRadio = document.getElementById('grove-radio-envoi');
    if (btnRadio) {
        btnRadio.addEventListener('click', () => {
            const champ = document.getElementById('grove-radio-msg');
            messageRadioEnAttente = champ ? champ.value : '';
            window.simu_continuerOuLancer();
            messageRadioEnAttente = '';
        });
    }

    const btnSecouer = document.getElementById('btn-shake');
    if (btnSecouer) {
        btnSecouer.addEventListener('click', () => {
            if (carte) {
                carte.classList.remove('secoue');
                void carte.offsetWidth;      // force le redémarrage de l'animation
                carte.classList.add('secoue');
            }
            window.simu_geste = 'shake';
            window.simu_continuerOuLancer();
            window.simu_geste = null;
        });
    }

    // Tout le panneau Grove est en place : on peut le montrer, et le laisser
    // se mettre à jour à chaque modification du programme.
    panneauGrovePret = true;
    rafraichirPanneauGrove();

    deplacerRobotMaqueenInstantanement();
    deplacerRobotKitrobotInstantanement();
    deplacerRobotMaqueenLiteInstantanement();
    panneauMaqueenPret = true;
    panneauKitrobotPret = true;
    panneauMaqueenLitePret = true;
    rafraichirPisteEtRobots();   // dessine la piste une fois pour les trois

    panneauLidarPret = true;
    rafraichirPanneauLidar();

    if (selecteurPisteMaqueen) {
        remplirSelecteurPisteMaqueen();
        selecteurPisteMaqueen.addEventListener('change', () => {
            changerPisteMaqueen(selecteurPisteMaqueen.value);
        });
    }

    if (btnEditerPisteMaqueen) btnEditerPisteMaqueen.addEventListener('click', entrerEditionPisteMaqueen);
    if (btnTerminerPisteMaqueen) btnTerminerPisteMaqueen.addEventListener('click', terminerEditionPisteMaqueen);
    if (btnAnnulerPisteMaqueen) btnAnnulerPisteMaqueen.addEventListener('click', annulerEditionPisteMaqueen);
    if (btnEffacerPisteMaqueen) btnEffacerPisteMaqueen.addEventListener('click', effacerEditionPisteMaqueen);
    if (canevasPisteMaqueen) {
        canevasPisteMaqueen.addEventListener('click', e => {
            if (!modeEditionPisteMaqueen) return;
            const rect = canevasPisteMaqueen.getBoundingClientRect();
            pointsEditionPisteMaqueen.push({
                x: (e.clientX - rect.left) / rect.width * MQ_LARGEUR,
                y: (e.clientY - rect.top) / rect.height * MQ_HAUTEUR
            });
            redessinerApercuEditionPisteMaqueen();
        });
    }

    // Glisser-deposer : place le robot n'importe ou sur la piste, a la souris
    // comme au doigt. Pointer Events unifie les deux sans code separe.
    // Factorise pour les trois robots (piste partagee, voir robotActifDetecte) :
    // seul celui reellement affiche recoit des pointerdown, mais le meme
    // mecanisme doit fonctionner quel que soit le robot actif.
    function positionPisteDepuisEvenement(e) {
        const rect = canevasPisteMaqueen.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width * MQ_LARGEUR;
        const y = (e.clientY - rect.top) / rect.height * MQ_HAUTEUR;
        return {
            x: Math.max(0, Math.min(MQ_LARGEUR, x)),
            y: Math.max(0, Math.min(MQ_HAUTEUR, y))
        };
    }

    function activerGlisserDeposerRobot(el, etat, deplacerInstantanement) {
        if (!el || !canevasPisteMaqueen) return;
        let enCours = false;
        el.addEventListener('pointerdown', e => {
            enCours = true;
            try { el.setPointerCapture(e.pointerId); } catch (erreur) { /* tant pis */ }
            e.preventDefault();
        });
        el.addEventListener('pointermove', e => {
            if (!enCours) return;
            const p = positionPisteDepuisEvenement(e);
            etat.x = p.x; etat.y = p.y;
            deplacerInstantanement();
        });
        el.addEventListener('pointerup', () => {
            if (!enCours) return;
            enCours = false;
            // La position deposee devient le nouveau depart : "Reinitialiser"
            // doit repartir de la, pas annuler le placement choisi.
            MQ_DEPART = { x: etat.x, y: etat.y, cap: MQ_DEPART.cap };
        });
        el.addEventListener('pointercancel', () => { enCours = false; });
    }

    activerGlisserDeposerRobot(robotMaqueenEl, MQ, deplacerRobotMaqueenInstantanement);
    activerGlisserDeposerRobot(robotKitrobotEl, KB, deplacerRobotKitrobotInstantanement);
    activerGlisserDeposerRobot(robotMaqueenLiteEl, ML, deplacerRobotMaqueenLiteInstantanement);

    const btnAB = document.getElementById('btn-ab');
    if (btnAB) {
        btnAB.addEventListener('mousedown', () => {
            window.simu_btnA_pressed = true;
            window.simu_btnB_pressed = true;
            window.simu_appuiA = window.simu_appuiB = true;   // comme sur la carte : A et B sont tous deux appuyes
            window.simu_continuerOuLancer();
        });
        btnAB.addEventListener('mouseup', () => {
            window.simu_btnA_pressed = false;
            window.simu_btnB_pressed = false;
        });
        btnAB.addEventListener('mouseleave', () => {
            window.simu_btnA_pressed = false;
            window.simu_btnB_pressed = false;
        });
    }

} catch(erreur) {
    console.error(erreur);
    const zone = document.getElementById('etat');
    if (zone) {
        zone.textContent = "Chargement de l'interface impossible : " + erreur.message;
        zone.classList.add('erreur');
    } else {
        alert("Une erreur est survenue lors du chargement de Blockly : " + erreur.message);
    }
}
