import "./style.css";

const resume = document.querySelector<HTMLButtonElement>("#resume")!;
const start = document.querySelector<HTMLButtonElement>("#new")!;
const retry = document.querySelector<HTMLButtonElement>("#retry-start")!;
const problem = document.querySelector<HTMLElement>("#startup-error")!;

retry.onclick = () => location.reload();
async function boot() {
  try {
    // Vite may reject the preload (e.g. CSS) before invoking the import.
    await import("./main");
    resume.disabled = start.disabled = false;
  } catch (error: unknown) {
    const webglUnavailable =
      error instanceof Error &&
      error.message.startsWith(
        "THREE.WebGLRenderer: Error creating WebGL context",
      );
    console.error(
      webglUnavailable
        ? "WebGL 2 indisponible au démarrage de Little God"
        : "Chargement initial de Little God impossible",
      error,
    );
    resume.hidden = start.hidden = true;
    if (webglUnavailable) {
      problem.textContent =
        "La 3D n’a pas démarré. Little God nécessite WebGL 2. Essaie d’ouvrir le jeu dans un navigateur à jour, hors de l’aperçu intégré à une autre application.";
    } else {
      problem.textContent =
        "Le jeu n’a pas fini de se charger. Recharge la page pour réessayer.";
      retry.textContent = "Recharger la page";
    }
    problem.hidden = retry.hidden = false;
  }
}

void boot();
