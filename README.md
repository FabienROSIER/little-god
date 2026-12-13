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

Before the first deployment, enable Pages in **Settings → Pages** and select **GitHub Actions** as the build and deployment source. The creation session cannot apply this repository setting; after enabling it, rerun the workflow from the Actions tab if no newer push has triggered it.

The Pages site will be available at <https://fabienrosier.github.io/little-god/> once the first deployment succeeds.
