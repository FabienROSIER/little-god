import { villageGoal, nextHouseMaterials } from "./campaign-goals";
import { atlasBalanceLabels, navigation } from "./atlas";
import {
  advance,
  CAPITAL_NAME,
  WELCOME_DELIVERED,
  WELCOME_CANCELLED,
} from "./realm";

import { arena } from "./arena";
import {
  create,
  cast,
  tick,
  belief,
  request,
  powers,
  costs,
  unlock,
  BLESSING_SECONDS,
  levels,
  VILLAGE_RETURN,
  startVillageReturn,
  settleVillageReturn,
  BUILD_MATERIALS,
  activeHarvestPriority,
  prioritizeHarvest,
  canChooseVillagePlan,
  housingPopulationWait,
  chooseVillagePlan,
  windPlan,
  type HarvestMaterial,
  type Site,
  type Person,
  type State,
} from "./sim";
import { dist, height, type Point } from "./world";
import { view } from "./view";
import { sound, tone } from "./audio";
import {
  CAMPAIGN_SAVE_KEY,
  campaignChangedElsewhere,
  openCampaign,
  save,
  selectCampaignWriting,
} from "./save";
import { replayPoint } from "./turning-point";
import { announceDawnIssue } from "./dawn";
import { loadPreferences, savePreferences } from "./preferences";
const el = (id: string) => document.querySelector<HTMLElement>(id)!;
const dialog = document.querySelector("dialog")!;
const preferences = loadPreferences();
const fresh = () => create(crypto.getRandomValues(new Uint32Array(1))[0]);
const saved = openCampaign();
const practice = saved && location.hash === "#bifurcation" ? replayPoint(saved) : null;
selectCampaignWriting(!practice);
const s = practice?.state ?? saved ?? fresh();
if (location.hash === "#bifurcation" && !practice)
  history.replaceState(null, "", location.pathname + location.search);
let title = true,
  pause = false,
  speed = 1,
  power = -1,
  focus: Person | Site | undefined;
let message = "",
  until = 0;
let replacingWorld = false;
let shownWelcome = s.realm?.welcomeCrate;
function say(text: string) {
  message = text;
  until = performance.now() + 3200;
}
function notifyCampaignConflict() {
  if (!campaignChangedElsewhere()) return false;
  if (
    !document.hidden &&
    !trials.active() &&
    !dialog.hasAttribute("data-campaign-conflict")
  ) {
    if (dialog.open) dialog.close();
    modal(
      "Partie mise à jour ailleurs",
      "Un autre onglet a enregistré cette partie. Cet onglet n’écrasera pas cette sauvegarde. Recharge pour reprendre la dernière partie enregistrée.",
      [["Recharger la partie", () => location.reload()]],
    );
    dialog.setAttribute("data-campaign-conflict", "");
    dialog.setAttribute("aria-describedby", "modal-description");
    el("#close").hidden = true;
  }
  return true;
}
function persist() {
  if (practice) return;
  if (!title && !replacingWorld && !save(s) && !notifyCampaignConflict())
    say("Sauvegarde locale indisponible");
}
function replaceWorld(next: State): boolean {
  if (replacingWorld) return true;
  if (!save(next)) return false;
  // The old document can still render and receive pagehide during navigation.
  replacingWorld = true;
  history.replaceState(
    null,
    "",
    location.pathname + location.search + "#nouvelle",
  );
  location.reload();
  return true;
}
function beginPractice() {
  if (practice || !replayPoint(s) || !save(s, { keepTurningPoint: true })) return false;
  replacingWorld = true;
  history.replaceState(null, "", location.pathname + location.search + "#bifurcation");
  location.reload();
  return true;
}
function leavePractice() {
  modal(
    "Revenir à mon royaume",
    "Ton royaume est intact. Les décisions de cet essai ne sont pas enregistrées. Au menu, Continuer reprendra ton royaume.",
    [["Quitter l’essai", () => {
      history.replaceState(null, "", location.pathname + location.search);
      location.reload();
    }]],
  );
}
const landTargetHint = "Visez la terre ferme";
function tap(q: Point | undefined, pick?: Person | Site, inspectOnly?: Site) {
  if (title) return;
  if (el("main").hidden) {
    if (q) el("main").hidden = false;
    return;
  }
  if (pause || dialog.open) return;
  if (!q) {
    if (power >= 0) {
      say(landTargetHint);
      hud();
    }
    return;
  }
  if (power !== -1) {
    const point = pick ?? q;
    if (power === 6 && height(s.seed, point.x, point.z) >= 0.1) {
      const plan = windPlan(s, point);
      if (plan.spread.length) {
        const places =
          plan.spread
            .slice(0, 3)
            .map(({ kind }) => kind.toLowerCase())
            .join(", ") + (plan.spread.length > 3 ? " et d’autres sites" : "");
        modal(
          "Vent près d’un feu",
          "Le vent éteindra le feu visé mais le propagera vers : " +
            places +
            ". Les porteurs iront plus vite pendant 23 s. La pluie éteint sans déplacer le feu.",
          [
            [
              "Souffler quand même · " + costs[6] + " énergie",
              () => {
                dialog.close();
                castAt(6, point);
              },
            ],
            [
              "Préparer la pluie · " + costs[0] + " énergie",
              () => {
                dialog.close();
                power = -1;
                buttons[0].click();
              },
            ],
          ],
          true,
        );
        return;
      }
    }
    castAt(power, point);
    return;
  } else {
    focus =
      pick ??
      inspectOnly ??
      [...s.people, ...s.sites.filter((v) => v.stock >= 0)]
        .filter((v) => dist(q, v) < ("name" in v ? 0.94 : 1.55))
        .sort((a, b) => dist(a, q) - dist(b, q))[0];
    if (focus && s.tutorial === 1) s.tutorial = 2;
  }
  hud();
}
function castAt(spell: number, point: Point) {
  if (!cast(s, spell, point)) {
    say(
      spell === 3
        ? "Visez un groupe d’habitants"
        : spell === 2 && s.food >= 70 + 70 * s.level
          ? "Grenier plein"
          : landTargetHint,
    );
    hud();
    return;
  }
  burst(spell, point);
  say(s.log[0]);
  power = -1;
  if (s.tutorial === 0) s.tutorial = 1;
  hud();
}
document.body.dataset.physics = "deferred";
const game = view(s, document.querySelector("canvas")!, tap, (status) => {
  document.body.dataset.physics = status;
});
if (preferences.quality) game.quality(preferences.quality);
function burst(i: number, q: Point) {
  game.fx.burst(i, q);
  tone([690, 550, 830, 1046, 118, 65, 215][i], i >= 4 ? 1.4 : 0.6, 0.23);
}
function start() {
  if (notifyCampaignConflict()) return;
  title = false;
  el("#title").hidden = true;
  el("main").hidden = false;
  sound(preferences.audio);
  tone(390);
  game.home();
  persist();
  hud();
}
el("#resume").hidden = !saved;
el("#resume").onclick = start;
el("#new").onclick = () => {
  if (notifyCampaignConflict()) return;
  if (!saved) return start();
  modal("Nouvelle île", "Votre sauvegarde actuelle sera remplacée.", [
    [
      "Créer une île",
      () => {
        if (save(fresh())) {
          location.hash = "nouvelle";
          location.reload();
        } else if (!notifyCampaignConflict()) say("Stockage indisponible");
      },
    ],
  ]);
};
type ModalAction = [label: string, run: () => void, disabled?: boolean];
type ModalLead = { text?: string; action: ModalAction };
type ModalPriority = { objective: string; status: string; action?: ModalAction };
let ignoreOpeningTap = false;
dialog.addEventListener(
  "pointerdown",
  () => {
    ignoreOpeningTap = false;
  },
  true,
);
dialog.addEventListener(
  "mousedown",
  (event) => {
    // The compatibility mouse sequence must not steal focus from Retour.
    if (ignoreOpeningTap) event.preventDefault();
  },
  true,
);
dialog.addEventListener(
  "click",
  (event) => {
    if (ignoreOpeningTap && event.detail > 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      ignoreOpeningTap = false;
    }
  },
  true,
);
function modal(
  name: string,
  body: string,
  actions: ModalAction[] = [],
  opening: boolean | "offensive-confirmation" | "trade-confirmation" | "founding-crew" = false,
  lead?: ModalLead,
  priority?: ModalPriority,
) {
  game.fx.resetTradeReceipt();
  const openedOnPointerUp = opening === true;
  const fixedActions = opening === "offensive-confirmation" || opening === "trade-confirmation";
  dialog.toggleAttribute("data-offensive-confirmation", opening === "offensive-confirmation");
  dialog.toggleAttribute("data-trade-confirmation", opening === "trade-confirmation");
  dialog.toggleAttribute("data-founding-crew", opening === "founding-crew");
  // A mobile tap on the canvas can synthesize its click after opening a modal.
  ignoreOpeningTap = openedOnPointerUp;
  const heading = el("dialog h2");
  heading.textContent = name;
  const article = el("dialog article");
  const description = document.createElement("div");
  description.id = "modal-description";
  description.innerText = body;
  if (fixedActions || opening === "founding-crew") description.tabIndex = 0;
  article.replaceChildren(description);
  dialog.setAttribute("aria-label", name);
  if (openedOnPointerUp || fixedActions || opening === "founding-crew")
    dialog.setAttribute("aria-describedby", description.id);
  else dialog.removeAttribute("aria-describedby");
  const actionButton = ([text, fn, disabled]: ModalAction) => {
    const b = document.createElement("button");
    b.textContent = text;
    b.disabled = disabled ?? false;
    b.onclick = fn;
    return b;
  };
  if (lead) {
    const row = document.createElement("div");
    row.className = "modal-lead";
    if (lead.text) {
      const introduction = document.createElement("p");
      introduction.textContent = lead.text;
      row.append(introduction);
    }
    row.append(actionButton(lead.action));
    article.prepend(row);
  }
  if (priority) {
    const summary = document.createElement("div");
    summary.className = "modal-priority";
    const objective = document.createElement("div");
    objective.textContent = priority.objective;
    const row = document.createElement("div");
    row.className = "modal-build-status";
    const status = document.createElement("span");
    status.textContent = priority.status;
    row.append(status);
    if (priority.action) row.append(actionButton(priority.action));
    summary.append(objective, row);
    article.prepend(summary);
  }
  for (const action of actions) article.append(actionButton(action));
  const close = el("#close") as HTMLButtonElement;
  close.autofocus = openedOnPointerUp;
  dialog.showModal();
  if (openedOnPointerUp) close.focus();
  else {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    article.scrollTop = 0;
    dialog.scrollTop = 0;
  }
}
el("#close").onclick = () => dialog.close();
const fps = el("#fps");
let sampleStart = 0,
  frames = 0;
function measure(now: number) {
  if (fps.hidden) return;
  if (dialog.open || document.hidden || pause) {
    sampleStart = 0;
    return;
  }
  if (!sampleStart) {
    sampleStart = now;
    frames = 0;
    return;
  }
  frames++;
  if (now - sampleStart < 1000) return;
  fps.textContent =
    Math.round((1000 * frames) / (now - sampleStart)) +
    " i/s · " +
    game.renderer.domElement.width +
    " × " +
    game.renderer.domElement.height;
  sampleStart = now;
  frames = 0;
}
function settings() {
  function setting(label: () => string, change: () => void): ModalAction {
    return [
      label(),
      function (this: HTMLButtonElement) {
        change();
        // Keep the focused control and the player's place in the scrolled menu.
        this.textContent = label();
      },
    ];
  }
  modal(
    "Réglages",
    "Glissez pour tourner · Pincez pour zoomer\nDeux doigts ou clic droit pour déplacer\n⊕ Vue du village · ⌖ Vue de l’île\nEn observation, touchez l’île pour revenir.",
    [
      [
        "Observer sans interface",
        () => {
          power = -1;
          focus = undefined;
          hud();
          el("main").hidden = true;
          dialog.close();
        },
      ],
      setting(
        () => "Son · " + (preferences.audio ? "Actif" : "Coupé"),
        () => {
          preferences.audio = !preferences.audio;
          savePreferences(preferences);
          sound(preferences.audio);
        },
      ),
      setting(
        () => "Qualité · " + ["Auto", "Éco", "Haute"][preferences.quality],
        () => {
          preferences.quality =
            preferences.quality === 0 ? 1 : preferences.quality === 1 ? 2 : 0;
          savePreferences(preferences);
          game.quality(preferences.quality);
        },
      ),
      setting(
        () => "Compteur de fluidité · " + (fps.hidden ? "Masqué" : "Visible"),
        () => {
          fps.hidden = !fps.hidden;
          fps.textContent = "Mesure…";
          sampleStart = 0;
        },
      ),
      ...(document.fullscreenEnabled
        ? [
            [
              "Plein écran",
              () =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen(),
            ] as [string, () => void],
          ]
        : []),
      [
        practice ? "Revenir à mon royaume" : "Sauvegarder et quitter",
        () => {
          if (practice) return leavePractice();
          if (save(s)) location.reload();
          else if (!notifyCampaignConflict())
            el("article").innerText = "Stockage indisponible";
        },
      ],
    ],
  );
}
el("#options").onclick = settings;
el("#home").onclick = () => {
  game.toggle();
  hud();
};
function winterAction(): [string, () => void] {
  return [
    "Voir Le Grand Hiver",
    () => {
      if (practice) return leavePractice();
      dialog.close();
      trials.previewWinter();
    },
  ];
}
el("#journal").onclick = () => {
  const wish = request(s);
  const relief = wish?.i === 0;
  const dawns = practice ? 0 : trials.dawns();
  const actions: [string, () => void][] = [];
  if (wish && !wish.pending)
    actions.push([
      "Choisir · " + powers[wish.i],
      () => {
        dialog.close();
        power = -1;
        buttons[wish.i].click();
      },
    ]);
  if (dawns)
    actions.push([
      "Utiliser une Aube (" + dawns + ")",
      () => {
        const issue = trials.applyDawn();
        if (issue) announceDawnIssue(el("dialog article"), issue);
        else dialog.close();
      },
    ]);
  if (relief && !practice) actions.push(winterAction());
  modal(
    "Chroniques",
    [
      wish &&
        (wish.pending
          ? "Prière · Bois planté. Attends le premier dépôt de bois au village pour gagner 8 points de ferveur."
          : "Prière · " +
            wish.message +
            " · " +
            powers[wish.i] +
            (wish.i === 1
              ? " (récompense à la livraison)"
              : (s.answeredAt ?? -150) + 150 <= s.t
                ? " (+8 ferveur)"
                : "")),
      dawns
        ? "Aube · Éteint les feux, lève la sécheresse et ravitaille le village."
        : relief
          ? "La pluie répond à la prière. En option, remportez une Aube au Grand Hiver pour secourir le village."
          : "",
      s.log.join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n"),
    actions,
  );
};
const constructionGap = () => ({
  wood: Math.max(0, BUILD_MATERIALS.wood - s.wood),
  stone: Math.max(0, BUILD_MATERIALS.stone - s.stone),
});
const stoneQuantity = (count: number) =>
  `${count} pierre${count === 1 ? "" : "s"}`;
function openVillage() {
  const builder = worksInProgress();
  const population = housingPopulationWait(s);
  const missing = nextHouseMaterials(s);
  const goal = villageGoal(s);
  const status = builder
    ? builder.kind + " en chantier · " + Math.floor(builder.built * 100) + " %"
    : missing
      ? "Manque pour un chantier : " + missing
      : population
        ? "En attente de population : " +
          population.people + " / " + population.required + " habitants."
        : "Un chantier démarre quand les ressources et les besoins le permettent.";
  const objective = s.level < 5
    ? "Objectif · " + goal.title +
      " — Maisons achevées : " + goal.homes + " / " + goal.needed +
      (goal.renovations ? " (dont " + goal.renovations + " en rénovation)" : "")
    : "Objectif · Cité sacrée atteinte. Ouvre l’archipel pour développer ton royaume.";
  const priority: ModalPriority = {
    objective,
    status,
    action: builder
      ? ["Voir le chantier", () => {
          if (worksInProgress() !== builder) return;
          dialog.close();
          game.viewConstruction(builder);
          hud();
        }]
      : undefined,
  };
  const wish = request(s);
  const planAvailable = canChooseVillagePlan(s);
  const harborFirst = s.harborFirst === true;
  const actions: [string, () => void][] = [];
  if (wish && !wish.pending)
    actions.push([
      "Choisir · " + powers[wish.i],
      () => {
        dialog.close();
        power = -1;
        buttons[wish.i].click();
      },
    ]);
  const planChoice: ModalLead | undefined = planAvailable
    ? {
        text: harborFirst
          ? "4e maison d’abord pour ouvrir le port. Le champ viendra après."
          : "Champ d’abord pour les vivres. La 4e maison peut ouvrir le port plus tôt.",
        action: [
          harborFirst ? "Revenir au champ d’abord" : "4e maison d’abord",
          () => {
            dialog.close();
            if (chooseVillagePlan(s, harborFirst ? "field" : "harbor")) {
              say(
                harborFirst
                  ? "Champ d’abord"
                  : "4e maison d’abord · Le champ viendra après",
              );
              persist();
            }
            hud();
          },
        ],
      }
    : undefined;
  if (s.tutorial < 3)
    actions.push([
      "Masquer les conseils",
      () => {
        s.tutorial = 3;
        dialog.close();
        persist();
        hud();
      },
    ]);
  if (!practice) actions.push(winterAction());
  modal(
    levels[s.level - 1],
    [
      "Les habitants construisent seuls. Aide-les avec tes pouvoirs.",
      !builder && missing
        ? "La végétation fait pousser des arbres ; les habitants récoltent les pierres."
        : "",
      s.level < 3 ? "Le port s’ouvre avec quatre maisons." : "",
      wish ? "Prière · " + wish.message : "",
      CAPITAL_NAME +
        " · Jour " +
        (1 + Math.floor(s.t / 3600)) +
        " · " +
        s.people.length +
        " habitants · " +
        (s.favors ?? 0) +
        " prières exaucées\n" +
        "Vivres " +
        s.food +
        " · Bois " +
        s.wood +
        " · Pierre " +
        s.stone +
        "\n" +
        "Croyance " +
        Math.round(belief(s)) +
        " % · Ferveur " +
        Math.floor(s.glory),
      (s.recovery ?? 0) > s.t
        ? "Naissances suspendues · " +
          Math.ceil((s.recovery! - s.t) / 10) +
          " s"
        : s.dry
          ? "La sécheresse suspend les naissances."
          : "",
      "Épreuve facultative · Le Grand Hiver permet de gagner une Aube, à utiliser dans les Chroniques.",
    ]
      .filter(Boolean)
      .join("\n\n"),
    actions,
    false,
    planChoice,
    priority,
  );
}
el("#village").onclick = openVillage;
el("#pause").onclick = () => {
  pause = !pause;
  // A paused tab should not push its unsaved pause tick while another tab plays.
  if (pause) persist();
  for (const id of ["#pause", "#seaPause"]) {
    const button = el(id);
    button.classList.toggle("resumeTime", pause);
    button.setAttribute("aria-label", pause ? "Reprendre" : "Pause");
  }
  hud();
};
el("#speed").onclick = () => {
  speed = speed === 4 ? 1 : speed * 2;
  el("#speed").textContent = "×" + speed;
};
el("aside").onclick = () => {
  focus = undefined;
  hud();
};
const atlas = navigation(s, game, {
  replaceWorld,
  beginPractice,
  leavePractice: practice ? leavePractice : undefined,
  practiceGoal: practice?.originalTitle,
  practiceOrigin: practice
    ? { island: practice.island, tick: practice.state.t }
    : undefined,
  pause: () => pause,
  speed: () => speed,
  toggle: () => el("#pause").click(),
  faster: () => el("#speed").click(),
  restore: () => {
    power = -1;
    focus = undefined;
    until = 0;
    hud();
  },
  slow: () => {
    speed = 1;
    el("#speed").textContent = "×1";
  },
  modal,
});
const paths = [
  "M5 17C0 16 1 9 6 9C7 1 18 2 19 9C25 10 23 17 20 17H5M8 20L7 22M13 20L12 22M18 20L17 22",
  "M4 22L17 9M6 20Q0 5 21 3Q22 23 6 20M12 14V9M12 14H17",
  "M12 7C1 1 0 17 9 22L12 21L15 22C24 18 23 2 12 7M12 7Q11 2 17 2M8 10L6 13",
  "M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9ZM3 3L6 6M18 18L21 21",
  "M15 1L3 14H11L8 23L22 9H14Z",
  "M2 13L16 2L14 7L23 2L18 10L22 9L13 21M15 16A6 6 0 1 1 3 16A6 6 0 1 1 15 16M6 15L8 13",
  "M2 8H14A3 3 0 1 0 11 5M3 12H20A2 2 0 1 0 18 10M5 16H14A3 3 0 1 1 11 19",
];
const trials = arena(s, game, paths, (alreadySaved) => {
  power = -1;
  focus = undefined;
  until = 0;
  if (!alreadySaved) persist();
  hud();
});
if (practice) {
  el("#trials").textContent = "↶ Fin";
  el("#trials").setAttribute("aria-label", "Revenir à mon royaume");
  el("#trials").onclick = leavePractice;
}
const guide = [
  "Éteint les feux et combat la sécheresse",
  "Plante des arbres sur les terres libres",
  "Ajoute 18 vivres et crée un verger",
  "Accélère le travail à proximité",
  "Enflamme la zone ciblée",
  "Détruit les bâtiments et les réserves",
  "Accélère le transport et déplace le feu",
];
const shortPowers = [
  "Pluie",
  "Plantes",
  "Vivres",
  "Bénir",
  "Foudre",
  "Météore",
  "Vent",
];
const buttons = powers.map((name, i) => {
  const b = document.createElement("button");
  b.setAttribute("aria-label", name);
  b.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="' +
    paths[i] +
    '"/></svg><span class="power-name">' +
    name +
    '</span><span class="power-short" aria-hidden="true">' +
    shortPowers[i] +
    "</span><small></small>";
  b.onclick = () => {
    if (s.glory < unlock[i] || s.energy < costs[i]) power = -1;
    if (s.glory < unlock[i]) say(name + " · " + unlock[i] + " ferveur requise");
    else if (s.energy < costs[i]) say("Énergie insuffisante");
    else {
      until = 0;
      focus = undefined;
      power = power === i ? -1 : i;
      tone(340 + i * 60);
    }
    hud();
  };
  el("nav").append(b);
  return b;
});
const hint = el("#hint");
hint.onclick = () => {
  if (pause) {
    el("#pause").click();
    return;
  }
  if (!s.people.length) {
    if (s.resettlementAt !== undefined) return;
    if (s.food < VILLAGE_RETURN.food) {
      if (s.energy >= costs[2] && power !== 2) buttons[2].click();
      return;
    }
    if (startVillageReturn(s)) {
      power = -1;
      until = 0;
      persist();
      hud();
    }
    return;
  }
  if (power >= 0) power = -1;
  else if (performance.now() >= until) {
    if (hint.hasAttribute("data-first-port")) {
      el("#archipel").click();
      return;
    }
    if (hint.hasAttribute("data-stone-shortcut")) {
      // Give the native dialog an explicit return target, including after a touch.
      hint.focus({ preventScroll: true });
      return openResource(3);
    }
    return openVillage();
  }
  until = 0;
  hud();
};
const symbols = [
  "M8 11a4 4 0 1 1 0-8a4 4 0 0 1 0 8M1 21v-2a7 6 0 0 1 14 0v2ZM15 4q8 4 0 8M17 14q5 1 5 7h-4",
  paths[2],
  "M2 14L15 2L22 9L10 22ZM5 11Q12 11 12 19M11 12L19 5",
  "M1 13L7 4L17 3L23 14L16 21L6 20ZM1 13L11 10L17 3M11 10L16 21M11 10L23 14",
  paths[3],
];
function resources(symbols: string[], labels: readonly string[]) {
  return symbols
    .map(
      (d, i) =>
        '<i title="' +
        labels[i] +
        '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
        d +
        '"/></svg><b></b></i>',
    )
    .join("");
}
const labels = ["Habitants", "Vivres", "Bois", "Pierre", "Ferveur"];
const materialNames = { wood: "le bois", stone: "la pierre" };
const finishedHomes = () =>
  s.sites.filter((site) => site.kind === "Maison" && site.built === 1);
const worksInProgress = () =>
  s.sites.find(
    (site) =>
      ["Maison", "Champ", "Sanctuaire"].includes(site.kind) &&
      site.built < 1 &&
      site.stock >= 0 &&
      !site.fire &&
      (site.ruinsUntil ?? 0) <= s.t,
  );
const reserves = () =>
  "Bois " +
  s.wood +
  " / " +
  BUILD_MATERIALS.wood +
  " · Pierre " +
  s.stone +
  " / " +
  BUILD_MATERIALS.stone;

function openResource(index: number) {
  const people = s.people.length;
  const lessFood = s.food < people * 2;
  const foodFirst = s.food < people * 4;
  const actions: ModalAction[] = [];
  const castShortcut = (name: string, slot: number) => {
    const cost = costs[slot];
    if (s.energy < cost) {
      actions.push([
        powers[slot] +
          " · " +
          cost +
          " énergie requise (" +
          Math.floor(s.energy) +
          " disponible)",
        () => {},
        true,
      ]);
      return;
    }
    actions.push([
      pause ? name + " · reprendre pour lancer" : name,
      () => {
        dialog.close();
        power = -1;
        buttons[slot].click();
      },
    ]);
  };
  let detail = "";
  if (index === 0) {
    const capacity = Math.min(
      60,
      finishedHomes().reduce(
        (count, site) => count + 4 + Math.floor((site.tier - 1) * 1.5),
        0,
      ),
    );
    const blocked = s.dry
      ? "La sécheresse suspend les naissances. La pluie peut y mettre fin."
      : (s.recovery ?? 0) > s.t
        ? "Le village se remet d’un sinistre. Les naissances sont temporairement suspendues."
        : people >= capacity
          ? "Plus de place : il faut une maison achevée ou agrandie."
          : s.food <= people * 2
            ? "Il faut dépasser " + people * 2 + " vivres pour une naissance."
            : "Il reste de la place et assez de vivres pour une naissance.";
    detail =
      people +
      " habitants · " +
      capacity +
      " places dans les maisons achevées.\n\n" +
      (people
        ? blocked
        : "L’île est vide : prépare l’accueil d’arrivants depuis le bouton du village.");
    if (s.dry && people) castShortcut("Préparer la pluie", 0);
  } else if (index === 1) {
    detail =
      s.food +
      " vivres pour " +
      people +
      " habitants. Les vergers et les champs alimentent le village.\n\n" +
      (lessFood
        ? "Réserve basse. Le village a besoin de vivres en priorité."
        : people
          ? "Le village a besoin de plus de " +
            people * 2 +
            " vivres, et d’une place libre, pour une naissance."
          : "Sans habitants, personne ne récolte.") +
      "\n\nLe pouvoir Nourriture ajoute jusqu’à 18 vivres pour " +
      costs[2] +
      " énergie.";
    if (foodFirst && !lessFood)
      detail +=
        "\n\nAvec " +
        s.food +
        " / " +
        people * 4 +
        " vivres, les nouvelles récoltes donnent la priorité à la nourriture.";
    if (s.dry && people) castShortcut("Préparer la pluie", 0);
    if (people && s.food < 70 + 70 * s.level)
      castShortcut("Préparer le pouvoir Nourriture", 2);
  } else if (index < 4) {
    const material: HarvestMaterial = index === 2 ? "wood" : "stone";
    const name = materialNames[material];
    const site = worksInProgress();
    const priority = activeHarvestPriority(s);
    const enough = s[material] >= BUILD_MATERIALS[material];
    const carriers = s.people.filter(
      (p) => p.carry === (material === "wood" ? "Arbre" : "Roche"),
    ).length;
    detail =
      (site
        ? site.kind +
          " en chantier · " +
          Math.floor(site.built * 100) +
          " %. Réserves pour le chantier suivant :"
        : "Un chantier demande les deux matériaux :") +
      "\n" +
      reserves() +
      "\n\n" +
      (material === "wood"
        ? "Les habitants coupent les arbres et rapportent le bois. Végétation fait pousser des arbres ; le bois n’arrive qu’une fois livré."
        : "Les habitants extraient la pierre et la rapportent au village.") +
      (carriers
        ? "\n" +
          carriers +
          (carriers === 1
            ? " personne en route avec "
            : " personnes en route avec ") +
          name +
          "."
        : "") +
      (priority
        ? "\n\nPriorité : " +
          materialNames[priority.material] +
          " · " +
          Math.ceil((priority.until - s.t) / 10) +
          " s max." +
          (s.food < people * 4
            ? " Elle attend tant que les vivres passent en premier."
            : "")
        : "");
    if (foodFirst)
      detail +=
        "\n\nVivres d’abord : " +
        s.food +
        " / " +
        people * 4 +
        " vivres avant d’orienter les prochaines récoltes.";
    const depositsRemain = s.sites.some(
      (b) =>
        b.kind === (material === "wood" ? "Arbre" : "Roche") &&
        b.stock >= 1 &&
        !b.fire &&
        (b.ruinsUntil ?? 0) <= s.t,
    );
    if (!enough && !depositsRemain)
      detail +=
        "\n\n" +
        (material === "wood"
          ? "Aucun arbre exploitable."
          : "Aucun rocher exploitable.");
    if (
      people &&
      !enough &&
      depositsRemain &&
      priority?.material !== material
    ) {
      if (s.wood < BUILD_MATERIALS.wood && s.stone < BUILD_MATERIALS.stone)
        detail +=
          "\n\nLes deux matériaux manquent : favoriser l’un peut faire attendre l’autre.";
      detail +=
        "\n\nTu peux orienter les prochaines récoltes, jusqu’au minimum du chantier ou pendant 45 s au plus. Les vivres passent toujours en premier.";
      actions.push([
        "Prioriser " + name,
        () => {
          if (prioritizeHarvest(s, material))
            say(
              foodFirst
                ? "Priorité en attente : vivres d’abord"
                : "Récolte prioritaire : " + name,
            );
          dialog.close();
          hud();
        },
      ]);
    }
    if (priority)
      actions.push([
        "Annuler la priorité",
        () => {
          prioritizeHarvest(s, null);
          dialog.close();
          say("Répartition habituelle des récoltes");
          hud();
        },
      ]);
    if (material === "wood") castShortcut("Préparer la végétation", 1);
    else if (carriers && s.glory >= unlock[6])
      castShortcut("Préparer le vent", 6);
  } else {
    const value = Math.floor(s.glory);
    const next = unlock
      .map((threshold, i) => ({ threshold, i }))
      .filter(({ threshold }) => threshold > s.glory)
      .sort((a, b) => a.threshold - b.threshold)[0];
    const wish = request(s);
    const blessBuilders = wish?.i === 3 && !wish.pending;
    const summary = blessBuilders
      ? `Bénis les bâtisseurs : ${costs[3]} énergie pour ${BLESSING_SECONDS} s de travail accéléré.`
      : next
        ? value +
          " / " +
          next.threshold +
          " de ferveur pour débloquer " +
          powers[next.i] +
          " (" +
          costs[next.i] +
          " énergie par lancer)."
        : value + " de ferveur · Tous les pouvoirs du village sont débloqués.";
    detail =
      summary +
      "\n\nLa croyance des habitants fait monter la ferveur. Exaucer une prière au bon moment peut en donner 8." +
      "\n\nSur l’île, la ferveur débloque et l’énergie paie les sorts." +
      (s.level >= 3
        ? " Les grands miracles de l’archipel dépensent aussi de la ferveur."
        : "");
    if (wish && !wish.pending)
      castShortcut(
        blessBuilders
          ? "Préparer la bénédiction"
          : "Préparer le pouvoir de la prière",
        wish.i,
      );
    // Keep the requested prayer reachable even when the explanation scrolls.
    const action = actions.shift();
    return modal(labels[index], detail, actions, false, action && { action });
  }
  modal(labels[index], detail, actions);
}

const resourceButtons = symbols.map((d, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "stat";
  button.setAttribute("aria-haspopup", "dialog");
  button.innerHTML =
    '<span class="stat-count"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    d +
    '"/></svg><b>0</b></span><span class="stat-name">' +
    labels[index] +
    "</span>";
  button.onclick = () => openResource(index);
  el("#stats").append(button);
  return button;
});
el("#balance").innerHTML = '<span class="balance-key">Réserves ›</span>' + resources(
  [
    ...symbols.slice(0, 4),
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M12 6l4 6-4 6-4-6Z",
    "M14 1L4 14H11L9 23L20 9H13Z",
    symbols[4],
  ],
  atlasBalanceLabels,
);
const debrisPowers = [4, 5];
function hud() {
  if (
    !title &&
    !el("main").hidden &&
    debrisPowers.some((i) => s.glory >= unlock[i] && s.energy >= costs[i])
  )
    game.fx.preloadDebris();
  // Menus can change the village without advancing its tick, including after a challenge.
  game.invalidateShadows();
  atlas.update();
  const welcome = s.realm?.welcomeCrate;
  if (!title && !pause && !atlas.active() && welcome !== shownWelcome) {
    if (welcome === "delivered") say(WELCOME_DELIVERED);
    else if (welcome === "cancelled") say(WELCOME_CANCELLED);
    shownWelcome = welcome;
  }
  const close = game.wide();
  el("#home").textContent = close ? "⊕" : "⌖";
  el("#home").setAttribute(
    "aria-label",
    close ? "Voir le village" : "Recentrer",
  );

  const village = el("#village");
  const cap = villageGoal(s);
  const goal =
    s.level < 5
      ? cap.homes + "/" + cap.needed + " maisons"
      : "Cité sacrée";
  const building = worksInProgress();
  if (village.getAttribute("data-cap") !== cap.title || village.getAttribute("data-progress") !== goal) {
    const title = document.createElement("span");
    title.textContent = cap.title;
    const count = document.createElement("small");
    count.textContent = goal;
    village.replaceChildren(title, count);
    village.setAttribute("data-cap", cap.title);
    village.setAttribute("data-progress", goal);
  }
  village.toggleAttribute("data-construction", !!building);
  const villageLabel =
    "Village · niveau " +
    s.level +
    " · " +
    cap.title + " · " +
    goal +
    (building ? " · " + building.kind + " en chantier" : "");
  if (village.getAttribute("aria-label") !== villageLabel)
    village.setAttribute("aria-label", villageLabel);
  const values = [
    s.people.length,
    s.food,
    s.wood,
    s.stone,
    Math.floor(s.glory),
  ];
  const priority = activeHarvestPriority(s);
  values.forEach((v, i) => {
    const tile = resourceButtons[i];
    const count = tile.querySelector("b")!;
    if (count.textContent !== String(v)) count.textContent = String(v);
    const active =
      (i === 2 && priority?.material === "wood") ||
      (i === 3 && priority?.material === "stone");
    const waiting = active && s.food < s.people.length * 4;
    if (active) tile.dataset.priority = waiting ? "waiting" : "active";
    else delete tile.dataset.priority;
    if (i === 1)
      tile.classList.toggle("stat-low", s.food < s.people.length * 2);
    const name =
      labels[i] +
      " : " +
      v +
      (waiting
        ? " · priorité en attente : vivres d’abord"
        : active
          ? " · récolte prioritaire"
          : "");
    if (tile.getAttribute("aria-label") !== name)
      tile.setAttribute("aria-label", name);
  });
  const wish = request(s);
  const journal = el("#journal");
  journal.classList.toggle("wish", !!wish && !wish.pending);
  const countdown = wish?.target?.fire ?? s.dry;
  const journalLabel = wish
    ? wish.pending
      ? wish.message
      : wish.i === 1
        ? "✦ Faire pousser des arbres · " + shortPowers[wish.i]
        : "✦ " +
          wish.message +
          " · " +
          powers[wish.i] +
          (countdown ? " · " + Math.ceil(countdown / 10) + " s" : "")
    : "Chroniques";
  if (journal.textContent !== journalLabel) journal.textContent = journalLabel;
  journal.title = wish?.pending
    ? "Prière · Attends le premier dépôt de bois"
    : wish
      ? "Prière en cours"
      : "Chroniques · " + s.log[0];
  if (focus && ("name" in focus ? !s.people.includes(focus) : focus.stock < 0))
    focus = undefined;
  game.highlight(focus ?? wish?.target);

  el("#energy span").style.width = s.energy + "%";
  el("#energy b").textContent = "ϟ " + Math.floor(s.energy) + " / 100";
  const pendingHome = s.sites.some(
    (site) => site.kind === "Maison" && site.built < 1,
  );
  const villagePlanHint =
    wish?.i !== 0 &&
    wish?.i !== 2 &&
    canChooseVillagePlan(s) &&
    (s.level === 2 || pendingHome)
      ? "Prochain chantier · Choisir ›"
      : undefined;
  const showingMessage = performance.now() < until;
  const firstPortHint =
    s.people.length && wish?.i !== 0 && wish?.i !== 2
      ? !s.realm && s.level >= 3
        ? "Port ouvert · Voir l’archipel ›"
        : el("#archipel").hasAttribute("data-foundation-ready")
          ? "Fondation possible · Port ›"
          : undefined
      : undefined;
  hint.toggleAttribute("data-first-port", !!firstPortHint);
  const gap = constructionGap();
  const stoneHint =
    s.people.length &&
    s.level === 1 &&
    s.tutorial < 3 &&
    !wish &&
    !building &&
    !pendingHome &&
    !villagePlanHint &&
    !pause &&
    !showingMessage &&
    power < 0 &&
    !gap.wood &&
    gap.stone > 0
      ? `Il manque ${stoneQuantity(gap.stone)} · Récolte ›`
      : undefined;
  hint.toggleAttribute("data-stone-shortcut", !!stoneHint);
  hint.textContent = !s.people.length
    ? pause
      ? "Temps suspendu · reprendre"
      : s.resettlementAt !== undefined
        ? "Arrivée de 4 habitants · " +
          Math.ceil(Math.max(0, s.resettlementAt - s.t) / 10) +
          " s"
        : s.food >= VILLAGE_RETURN.food
          ? "Accueillir 4 arrivants · 8 vivres · 12 s"
          : s.energy < costs[2]
            ? "Nourriture · 18 énergie requise"
            : power === 2
              ? "Nourriture · touche la terre"
              : "Préparer Nourriture · 8 vivres requis"
    : pause
      ? "Temps suspendu"
      : showingMessage
        ? message
        : power >= 0
          ? powers[power] + " · " + guide[power] + "  ×"
          : (firstPortHint ??
            villagePlanHint ??
            stoneHint ??
            [
              "Pouvoir : choisis une icône, puis touche l’île · Aide",
              "Touche un habitant ou une maison · Aide",
            ][s.tutorial] ??
            (s.level < 5
              ? cap.homes +
                "/" +
                cap.needed +
                " maisons · " +
                cap.title +
                " ›"
              : "Cité sacrée · Suite dans l’archipel ›"));
  buttons.forEach((b, i) => {
    const locked = s.glory < unlock[i];
    b.className = locked ? "locked" : power === i ? "active" : "";
    b.setAttribute("aria-pressed", String(power === i));
    b.classList.toggle("wanted", wish?.i === i && !wish.pending && power < 0);
    b.classList.toggle("empty", !locked && s.energy < costs[i]);
    b.querySelector("small")!.textContent = locked
      ? "✦ " + unlock[i]
      : "ϟ " + costs[i];
  });
  const panel = el("aside");
  panel.hidden = !focus;
  if (focus) {
    const p = focus;
    panel.innerText =
      "name" in p
        ? `${p.name} · ${p.job}   ×
Faim ${Math.floor(p.hunger)} % · Fatigue ${Math.floor(p.fatigue)} %
Croyance ${Math.floor(p.faith)} % ${p.bless ? "✦ Béni(e)" : ""}`
        : `${p.kind} · Niveau ${p.tier}   ×
${p.fire ? "En feu · " + Math.ceil(p.fire / 10) + " s" : (p.ruinsUntil ?? 0) > s.t ? "Ruines · reprise dans " + Math.ceil((p.ruinsUntil! - s.t) / 10) + " s" : p.built < 1 ? "Construction " + Math.floor(p.built * 100) + " %" : ["Maison", "Champ", "Sanctuaire"].includes(p.kind) ? "En activité" : "Réserve " + Math.floor(p.stock)}`;
  }
}
setInterval(() => {
  if (!document.hidden) persist();
}, 20000);
window.addEventListener("pagehide", persist);
window.addEventListener("pageshow", () => notifyCampaignConflict());
window.addEventListener("storage", (event) => {
  if (event.key === CAMPAIGN_SAVE_KEY || event.key === null)
    notifyCampaignConflict();
});
dialog.addEventListener("cancel", (event) => {
  if (dialog.hasAttribute("data-campaign-conflict")) event.preventDefault();
});
document.onvisibilitychange = () => {
  if (document.hidden) {
    game.fx.resetTradeReceipt();
    persist();
  } else notifyCampaignConflict();
  if (!title) sound(preferences.audio && !document.hidden);
};
window.addEventListener("keydown", (e) => {
  if (title || dialog.open) return;
  // Un bouton focusé garde son activation clavier native, même après un clic.
  if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
  if (atlas.active()) {
    if (e.key === "Escape") el("#isle").click();
    if (e.code === "Space") {
      e.preventDefault();
      el("#seaPause").click();
    }
    return;
  }
  if (trials.active()) {
    if (e.code === "Space" || e.key === "Escape") {
      e.preventDefault();
      trials.pause();
    }
    return;
  }
  if (el("main").hidden) {
    if (e.key === "Escape") el("main").hidden = false;
    return;
  }
  if (e.key === "Escape") {
    power = -1;
    focus = undefined;
    hud();
  } else if (e.code === "Space") {
    e.preventDefault();
    el("#pause").click();
  } else if (+e.key >= 1 && +e.key <= 7) buttons[+e.key - 1].click();
});
let last = performance.now(),
  acc = 0,
  ui = 0;
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
  last = now;
  measure(now);
  if (trials.active()) {
    trials.frame(dt);
    requestAnimationFrame(frame);
    return;
  }
  const stopped = dialog.open || pause || document.hidden;
  if (!title && !stopped) {
    game.adapt(dt);
    const entries = s.log[0],
      population = s.people.length;
    const atSea = atlas.active(),
      onTrade = atSea
        ? atlas.receiveTrade
        : !el("main").hidden
          ? game.fx.receiveTrade
          : undefined;
    let villageReturned = false;
    acc += dt * speed;
    while (acc >= 0.1) {
      tick(s, atSea ? undefined : burst);
      const arrived = settleVillageReturn(s);
      advance(
        s,
        onTrade,
        atSea ? atlas.receiveBattleOutcome : undefined,
        atSea ? atlas.receiveDiscovery : undefined,
      );
      if (arrived) {
        villageReturned = true;
        say("Quatre arrivants au village");
        persist();
      }
      acc -= 0.1;
    }
    if (population < s.people.length) tone(990);
    else if (entries !== s.log[0]) tone(230, 0.45);
    if (
      entries !== s.log[0] &&
      s.log[0]?.startsWith("Récolte prioritaire terminée")
    )
      say(s.log[0]);
    if (s.level > 1 && s.tutorial === 2) s.tutorial = 3;
    if (villageReturned || now - ui > 200) {
      hud();
      ui = now;
    }
  }
  if (atlas.active()) atlas.render(stopped ? 0 : dt, stopped);
  else game.render(dt, title, stopped, !title && !el("main").hidden);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (practice) {
  start();
  el("#pause").click();
  atlas.open(practice.island);
} else if (saved && location.hash === "#nouvelle") {
  history.replaceState(null, "", location.pathname);
  start();
}
