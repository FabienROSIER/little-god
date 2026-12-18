import type { State } from "./sim.ts";

export type DawnIssue = "empty" | "profile" | "campaign" | "refund";

function dawnRelief(town: State) {
  town.dry = 0;
  town.energy = 100;
  town.recovery = town.t;
  town.food = Math.min(70 + town.level * 70, town.food + 40);
  for (const site of town.sites) {
    site.fire = 0;
    site.ruinsUntil = town.t;
  }
  for (const person of town.people) {
    person.hunger = 0;
    person.bless = 350;
  }
  town.log.unshift("Aube · Feux éteints et peuple béni");
  town.log.length = Math.min(8, town.log.length);
}

export function redeemDawn<P extends { dawns: number }>(
  town: State,
  profile: P,
  storeProfile: (next: P) => boolean,
  storeTown: (next: State) => boolean,
): DawnIssue | undefined {
  if (!profile.dawns) return "empty";
  const nextTown = structuredClone(town);
  const nextProfile = { ...profile, dawns: profile.dawns - 1 };
  dawnRelief(nextTown);
  if (!storeProfile(nextProfile)) return "profile";
  // The two localStorage keys cannot be written atomically. Compensate a
  // refused campaign write immediately, without touching the live world.
  if (!storeTown(nextTown))
    return storeProfile(profile) ? "campaign" : "refund";

  profile.dawns = nextProfile.dawns;
  // Keep the references used by the renderer and by the current UI selection.
  dawnRelief(town);
}

const issues: Record<DawnIssue, string> = {
  empty: "Aucune Aube disponible.",
  profile: "Profil des défis non enregistré. Aube conservée.",
  campaign: "Village non enregistré. Aube conservée.",
  refund:
    "Village non enregistré. Le remboursement de l’Aube n’a pas pu être sauvegardé. Réessaie sans quitter.",
};

export function announceDawnIssue(container: HTMLElement, issue: DawnIssue) {
  let alert = container.querySelector<HTMLElement>("[data-dawn-error]");
  if (!alert) {
    alert = document.createElement("p");
    alert.dataset.dawnError = "";
    alert.setAttribute("role", "alert");
    const summary = container.querySelector(
      "#modal-description, #arena-menu-summary",
    );
    if (summary) summary.after(alert);
    else container.prepend(alert);
  }
  alert.textContent = issues[issue];
  alert.scrollIntoView({ block: "nearest", inline: "nearest" });
}
