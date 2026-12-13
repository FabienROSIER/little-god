# LITTLE GOD — Les îles du ciel

Jeu de divinité en 3D pour navigateur WebGL 2. Le village construit, récolte et grandit seul. Guidez-le, déclenchez une catastrophe ou observez son évolution. Le paysage est recommandé sur smartphone.

## Jouer

- Ouvrez [GitHub Pages](https://fabienrosier.github.io/little-god/) et choisissez **Nouvelle partie** ou **Continuer**. Une nouvelle île remplace la sauvegarde après confirmation.
- Glissez pour tourner, pincez pour zoomer, déplacez deux doigts pour translater. Sur ordinateur, utilisez le clic droit pour déplacer la vue et la molette pour zoomer. Les flèches permettent aussi de tourner et zoomer.
- Touchez un habitant ou un bâtiment pour voir son état. Le bouton de niveau détaille les réserves et le prochain objectif. Touchez le dernier événement pour ouvrir les chroniques.
- Sélectionnez une icône ou utilisez les touches 1 à 7, puis touchez la terre. Annulez avec Échap ou en touchant à nouveau le pouvoir. Espace suspend le temps.
- La pluie met fin à la sécheresse et éteint les feux proches. La végétation restaure les ressources. La nourriture apporte des vivres et la bénédiction accélère le travail. La foudre embrase, le vent déplace le feu et la météorite ravage la zone ciblée.
- La croyance accélère la recharge. La ferveur cumulée débloque les pouvoirs marqués d’une étoile. Agrandissez le parc de maisons pour atteindre la cité sacrée. En cas d’extinction, utilisez **Repeupler l’île**.
- La partie est conservée toutes les 20 secondes et à la sortie, dans le stockage local du navigateur pour cette origine. Elle ne suit pas le joueur sur un autre appareil. Aucun compte ni service externe requis en jeu.

Les six maisons se répartissent en deux quartiers séparés par une prairie. Leurs améliorations permettent de loger jusqu’à 60 habitants. Dans les réglages, choisissez **Observer sans interface** pour laisser le monde vivre à son rythme. Touchez l’île ou appuyez sur Échap pour faire revenir les commandes.

## Prières et conséquences

Le bouton ⊕ rapproche la caméra, puis ⌖ la ramène à la vue d’ensemble. Une auréole signale la sélection. Les prières s’affichent en doré dans les chroniques et indiquent le pouvoir utile. Ouvrez-les pour choisir ce pouvoir puis touchez la zone concernée. Exaucer une prière peut donner 8 points de ferveur et avancer une naissance. Le bonus est limité à une fois toutes les 15 secondes simulées.

Une sécheresse épuise les réserves et interrompt les naissances. La pluie arrête la sécheresse sur toute l’île et éteint les foyers proches du point visé. Les feux laissés sans intervention peuvent détruire des vivres et laisser des ruines. Une météorite sur un bâtiment interrompt la croissance et retarde sa reconstruction. Le vent accélère les porteurs pendant 23 secondes et peut déplacer les flammes.

## Développement

Node.js 22 récent (22.18 ou supérieur) ou 24, npm et navigateur WebGL 2.

```sh
npm ci
npm run dev
npm run typecheck
npm test
node tests/balance.mjs
npm run build
npx playwright install --with-deps chromium
npm run e2e
npm run preview
```

Le comparatif de simulation suit douze graines pendant douze minutes, sans intervention, avec assistance ou avec des attaques répétées sur la première maison. Il tente un pouvoir toutes les vingt secondes dans les deux derniers cas, selon la ferveur et l’énergie disponibles.

Le serveur de test Playwright démarre automatiquement sur le port 4173. Arrêtez la prévisualisation manuelle avant les tests. Pour utiliser un navigateur déjà présent, définissez CHROMIUM_PATH avec son chemin. Les scénarios enregistrent les images dans captures/. Pour vérifier une publication, définir PUBLIC_URL sur son URL complète avec barre finale et lancer npm run e2e. Playwright utilise des contextes isolés.

## Publication

Le workflow Deploy to GitHub Pages teste chaque pull request et chaque push sur main. Après réussite sur main, il publie dist/ dans l’environnement github-pages et vérifie le HTML. Déclenchement manuel possible depuis Actions sur main. La source Pages doit rester GitHub Actions. Les chemins Vite utilisent /little-god/ et Rapier Compat embarque son WebAssembly dans un module chargé séparément.

## Organisation

La simulation avance par pas de 100 ms et conserve sa propre séquence pseudo-aléatoire. La géométrie de l’île dépend de la graine. Les objets décoratifs, le son et les débris physiques restent indépendants de la sauvegarde. Les modèles et effets sont procéduraux. Le mode Auto réduit la résolution si les images sont lentes. Le mode Éco désactive les ombres dynamiques.
