// verifier-solutions.js : chaque solution d'exercices.json valide-t-elle sa propre regle ? (dec. 2026)
// A charger DANS l'editeur (console ou outil de navigateur), dans un onglet de controle : la zone de blocs est remplacee.
//     await verifierSolutions();        // ou verifierSolutions(['1.1', '8.4'])
// Resultat : { controles, refusees, dejaValides, erreurs, nonControles }. Les trois listes du milieu doivent etre vides.
//   refusees     : la solution affichee a l'eleve ne valide pas l'exercice ;
//   dejaValides  : l'exercice est valide avant que l'eleve ait pose un bloc (regle trop souple) ;
//   nonControles : exercices de la vue Reseau (plan et actions de l'eleve) ou sans solution en blocs, a essayer a la main.
window.verifierSolutions = async function (ids) {
    const T = window.exercicesTest, r = { controles: 0, refusees: [], dejaValides: [], erreurs: [], nonControles: [] };
    const defs = await (await fetch('exercices.json', { cache: 'no-store' })).json();
    const attendre = () => new Promise(ok => setTimeout(ok, 0));
    for (const e of defs.niveaux.flatMap(n => n.exercices)) {
        if (ids && !ids.includes(e.id)) continue;
        if (!e.solution || JSON.stringify(e.regle).includes('"reseau"')) { r.nonControles.push(e.id); continue; }
        try {
            if (e.depart && e.depart.blocks) T.charger(e.depart.blocks, e.depart.variables); else T.reinitialiserEspace();
            await attendre();
            if (T.regleOk(e.regle)) r.dejaValides.push(e.id);
            T.charger(e.solution.blocks, e.solution.variables);
            await attendre();
            if (!T.regleOk(e.regle)) r.refusees.push(e.id);
            r.controles++;
        } catch (erreur) { r.erreurs.push(e.id + ' : ' + erreur.message); }
    }
    T.reinitialiserEspace();
    return r;
};
