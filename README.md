# Little God

A 3D game project planned with Three.js, Rapier, TypeScript, and Vite.

## Development

```sh
npm install
npm run dev
```

The repository contains only the initial build scaffold; game development has not started.

## Build

```sh
npm run build
npm run preview
```

## Deployment

Every push or merge to `main` builds the Vite site and deploys it to GitHub Pages. The workflow is in `.github/workflows/deploy.yml`; it can also be started manually from the Actions tab.

The Pages site is configured to use GitHub Actions and will be available at <https://fabienrosier.github.io/little-god/> once the first deployment succeeds.
