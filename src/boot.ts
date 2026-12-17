import "./style.css";

const resume = document.querySelector<HTMLButtonElement>("#resume")!;
const start = document.querySelector<HTMLButtonElement>("#new")!;
const retry = document.querySelector<HTMLButtonElement>("#retry-start")!;
const problem = document.querySelector<HTMLElement>("#startup-error")!;

retry.onclick = () => location.reload();
void import("./main").then(
  () => {
    resume.disabled = start.disabled = false;
  },
  (error: unknown) => {
    console.error("Démarrage de Little God impossible", error);
    resume.hidden = start.hidden = true;
    problem.textContent =
      "La 3D n’a pas démarré. Little God nécessite WebGL 2. Essaie d’ouvrir le jeu dans un navigateur à jour, hors de l’aperçu intégré à une autre application.";
    problem.hidden = retry.hidden = false;
  },
);
