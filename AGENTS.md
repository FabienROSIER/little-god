# LITTLE GOD

- Conserver TypeScript strict, Three.js et Rapier Compat. Aucun serveur requis en jeu. Interface et documentation en français.
- Garder la simulation déterministe à 10 Hz. Utiliser le générateur du monde pour les décisions persistantes. Réserver Rapier aux effets physiques temporaires.
- Préserver les sauvegardes versionnées, les gestes tactiles sans lancement involontaire et les chemins sous /little-god/.
- Mutualiser géométries et matériaux. Borner les effets et contrôler les vues paysage et portrait.
- Installer avec npm ci. Lancer npm run dev. Vérifier npm run typecheck, npm test, npm run build, puis npm run e2e après installation de Chromium avec npx playwright install --with-deps chromium.
- Inspecter les images dans captures/. Ne pas versionner dist/ ni les artefacts de tests.
- La publication est automatique après validation de main. Vérifier le workflow et le jeu public avant de confirmer le déploiement.
