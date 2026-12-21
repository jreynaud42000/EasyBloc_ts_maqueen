// en-classe.js — rubrique « En classe » du menu Fichier (Mode classe, dec. 2026, maquette B choisie par l'utilisateur).
//
// Trois entrees ouvrent chacune un sous-menu a droite du menu Fichier : Programmes exemple, Espace seance, Espace
// enseignant. Ouverture au clic, au toucher ou au clavier (Entree, Espace, fleche droite), jamais au seul survol : en
// classe, l'editeur sert aussi sur tableau interactif. Echap ou fleche gauche referme le sous-menu.
//
// Les sous-menus sont deplaces hors du panneau Fichier (qui defile et masque ce qui deborde) dans son conteneur.
// Les boutons des seances et de l'evaluation gardent leur id : seances.js et exercices.js les branchent toujours.
//
// Programmes exemple : solutions des exercices pas a pas (exercices.json), deja verifiees par les regles des
// exercices ; elles se chargent par window.essayerExemple (un.js), qui demande l'accord avant de remplacer un
// programme et se defait par Ctrl+Z.

const EXEMPLES = [
    { groupe: 'micro:bit', titre: 'Cœur qui bat', exercice: '2.1', aide: 'Un cœur clignote sans arrêt' },
    { groupe: 'micro:bit', titre: 'Dé électronique', exercice: '4.3', aide: 'Secouer la carte : un nombre de 1 à 6' },
    { groupe: 'micro:bit', titre: 'Thermomètre', exercice: '5.1', aide: 'Affiche la température mesurée par la carte' },
    { groupe: 'micro:bit', titre: 'Boussole', exercice: '5.5', aide: 'Affiche N quand la carte pointe vers le nord' },
    { groupe: 'micro:bit', titre: 'Chronomètre', exercice: '2.5', aide: 'Affiche les secondes écoulées depuis le démarrage' },
    { groupe: 'micro:bit', titre: 'Alarme radio', exercice: '5.3', aide: 'Bouton A : un message radio fait sonner l\'autre carte' },
    { groupe: 'Robots', titre: 'Maqueen Plus : stop devant l\'obstacle', exercice: '9.4', aide: 'Le robot avance et s\'arrête à moins de 15 cm d\'un obstacle' },
    { groupe: 'Robots', titre: 'Maqueen Lite : l\'aller-retour', exercice: '10.1', aide: 'Le robot avance 2 secondes puis recule 2 secondes' },
    { groupe: 'Robots', titre: 'Kitrobot v2 : le carré', exercice: '11.2', aide: 'Le robot parcourt un carré : 4 fois avancer puis pivoter' },
];

const $ = id => document.getElementById(id);
const tr = texte => (window.tr ? window.tr(texte) : texte);

let solutions = null;   // promesse : id d'exercice -> blocs de sa solution
function chargerSolutions() {
    if (!solutions) {
        solutions = fetch('exercices.json', { cache: 'no-cache' })
            .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(d => {
                const table = {};
                d.niveaux.forEach(n => n.exercices.forEach(e => { if (e.solution && e.solution.blocks) table[e.id] = e.solution.blocks; }));
                return table;
            })
            .catch(erreur => { solutions = null; throw erreur; });
    }
    return solutions;
}

function installer() {
    const conteneur = $('menu-fichier-conteneur'), panneau = $('menu-fichier-panneau');
    if (!conteneur || !panneau) return;
    const entrees = [...panneau.querySelectorAll('.menu-sous-btn')];
    const sous = id => $(id);

    // Programmes exemple : une ligne par exemple, sous le titre de son groupe.
    const exemples = $('menu-sous-exemples');
    let groupe = null;
    EXEMPLES.forEach(ex => {
        if (ex.groupe !== groupe) {
            groupe = ex.groupe;
            const titre = document.createElement('div');
            titre.className = 'menu-titre';
            titre.textContent = groupe;
            exemples.appendChild(titre);
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = ex.titre;
        b.title = ex.aide;
        b.dataset.exercice = ex.exercice;
        exemples.appendChild(b);
    });
    // Editeur sans certains exercices (editeur micro:bit sans les series robots, dec. 2026) : l'exemple qui s'appuie sur
    // un exercice absent est masque, et le titre d'un groupe sans exemple aussi. Meme fichier dans tous les editeurs.
    chargerSolutions().then(table => {
        let titre = null, visibles = 0;
        const fermerGroupe = () => { if (titre) titre.hidden = visibles === 0; };
        [...exemples.children].forEach(el => {
            if (el.classList.contains('menu-titre')) { fermerGroupe(); titre = el; visibles = 0; return; }
            el.hidden = !table[el.dataset.exercice];
            if (!el.hidden) visibles++;
        });
        fermerGroupe();
    }).catch(() => { /* banque illisible : tout reste affiche, le clic previent */ });
    exemples.addEventListener('click', async e => {
        const b = e.target.closest('button[data-exercice]');
        if (!b) return;
        try {
            const blocs = (await chargerSolutions())[b.dataset.exercice];
            if (!blocs || typeof window.essayerExemple !== 'function') throw new Error('exemple absent');
            window.essayerExemple(blocs);
        } catch (erreur) {
            alert(tr('Impossible de charger ce programme exemple.'));
        }
    });

    // Les sous-menus sortent du panneau (qui defile) : places dans le conteneur, a droite du panneau.
    entrees.forEach(entree => { const s = sous(entree.dataset.sous); if (s) conteneur.appendChild(s); });

    const toutFermer = () => {
        entrees.forEach(entree => {
            entree.setAttribute('aria-expanded', 'false');
            const s = sous(entree.dataset.sous); if (s) s.classList.remove('visible');
        });
    };
    const ouvrir = (entree, auClavier) => {
        toutFermer();
        const s = sous(entree.dataset.sous); if (!s) return;
        s.classList.add('visible');
        entree.setAttribute('aria-expanded', 'true');
        // A droite du panneau, a la hauteur de l'entree, sans sortir de la fenetre.
        const base = conteneur.getBoundingClientRect(), r = entree.getBoundingClientRect();
        s.style.left = (panneau.offsetLeft + panneau.offsetWidth - 2) + 'px';
        let haut = r.top - base.top - 6;
        const depasse = base.top + haut + s.offsetHeight - (window.innerHeight - 8);
        if (depasse > 0) haut = Math.max(r.bottom - base.top - s.offsetHeight, 8 - base.top, haut - depasse);
        s.style.top = haut + 'px';
        if (auClavier) { const premier = [...s.querySelectorAll('button')].find(b => !b.hidden && !b.disabled); if (premier) premier.focus(); }
    };

    entrees.forEach(entree => {
        // Phase de capture : passe avant l'ecouteur de un.js qui referme le menu a chaque clic sur une entree.
        entree.addEventListener('click', e => {
            e.stopImmediatePropagation();
            if (entree.getAttribute('aria-expanded') === 'true') toutFermer();
            else ouvrir(entree, e.detail === 0);
        }, true);
        entree.addEventListener('keydown', e => {
            if (e.key === 'ArrowRight') { e.preventDefault(); ouvrir(entree, true); }
        });
    });

    // Un choix dans un sous-menu referme tout ; Echap ou fleche gauche revient a l'entree.
    entrees.forEach(entree => {
        const s = sous(entree.dataset.sous); if (!s) return;
        s.addEventListener('click', e => {
            if (!e.target.closest('button')) return;
            toutFermer();
            panneau.classList.remove('visible');
        });
        s.addEventListener('keydown', e => {
            const boutons = [...s.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled);
            const i = boutons.indexOf(document.activeElement);
            if (e.key === 'Escape' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); toutFermer(); entree.focus(); }
            else if (e.key === 'ArrowDown' && boutons.length) { e.preventDefault(); boutons[(i + 1) % boutons.length].focus(); }
            else if (e.key === 'ArrowUp' && boutons.length) { e.preventDefault(); boutons[(i - 1 + boutons.length) % boutons.length].focus(); }
        });
    });

    // Panneau Fichier referme (clic ailleurs, autre menu, choix d'une entree) : les sous-menus aussi.
    new MutationObserver(() => { if (!panneau.classList.contains('visible')) toutFermer(); })
        .observe(panneau, { attributes: true, attributeFilter: ['class'] });
    // Survol d'une autre entree du panneau : le sous-menu ouvert se referme (aucun sous-menu ne s'ouvre au survol).
    panneau.addEventListener('mouseover', e => {
        const b = e.target.closest('button');
        if (b && !b.classList.contains('menu-sous-btn')) toutFermer();
    });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer);
else installer();
