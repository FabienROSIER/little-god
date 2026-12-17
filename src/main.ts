import { navigation } from "./atlas";
import { advance } from "./realm";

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
  levels,
  populate,
  type Site,
  type Person,
} from "./sim";
import { dist, type Point } from "./world";
import { view } from "./view";
import { sound, tone } from "./audio";
import { load, save } from "./save";
const el = (id: string) => document.querySelector<HTMLElement>(id)!;
const dialog = document.querySelector("dialog")!;
const fresh = () => create(crypto.getRandomValues(new Uint32Array(1))[0]);
const saved = load(),
  s = saved ?? fresh();
let title = true,
  pause = false,
  speed = 1,
  power = -1,
  audio = true,
  quality = 0,
  focus: Person | Site | undefined;
let message = "",
  until = 0;
function say(text: string) {
  message = text;
  until = performance.now() + 3200;
}
function persist() {
  if (!title && !save(s)) say("Sauvegarde locale indisponible");
}
function tap(q: Point, pick?: Person | Site) {
  if (!title && el("main").hidden) {
    el("main").hidden = false;
    return;
  }
  if (title || pause || dialog.open) return;
  if (power !== -1) {
    if (!cast(s, power, pick ?? q)) {
      say(
        power === 3
          ? "Visez un groupe d’habitants"
          : power === 2 && s.food >= 70 + 70 * s.level
            ? "Grenier plein"
            : "Visez la terre ferme",
      );
      hud();
      return;
    }
    burst(power, pick ?? q);
    say(s.log[0]);
    power = -1;
    if (s.tutorial === 0) s.tutorial = 1;
  } else {
    focus =
      pick ??
      [...s.people, ...s.sites.filter((v) => v.stock >= 0)]
        .filter((v) => dist(q, v) < ("name" in v ? 0.94 : 1.55))
        .sort((a, b) => dist(a, q) - dist(b, q))[0];
    if (focus && s.tutorial === 1) s.tutorial = 2;
  }
  hud();
}
const game = view(s, document.querySelector("canvas")!, tap);
game.fx.ready.then(() => (document.body.dataset.physics = "ready"));
function burst(i: number, q: Point) {
  game.fx.burst(i, q);
  tone([690, 550, 830, 1046, 118, 65, 215][i], i >= 4 ? 1.4 : 0.6, 0.23);
}
function start() {
  title = false;
  el("#title").hidden = true;
  el("main").hidden = false;
  sound(audio);
  tone(390);
  game.home();
  persist();
  hud();
}
el("#resume").hidden = !saved;
el("#resume").onclick = start;
el("#new").onclick = () => {
  if (!saved) return start();
  modal("Nouvelle île", "Votre sauvegarde actuelle sera remplacée.", [
    [
      "Créer une île",
      () => {
        if (save(fresh())) {
          location.hash = "nouvelle";
          location.reload();
        } else say("Stockage indisponible");
      },
    ],
  ]);
};
function modal(
  name: string,
  body: string,
  actions: [string, () => void][] = [],
) {
  el("dialog h2").textContent = name;
  el("article").innerText = body;
  for (const [text, fn] of actions) {
    const b = document.createElement("button");
    b.textContent = text;
    b.onclick = fn;
    el("article").append(b);
  }
  dialog.showModal();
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
      [
        "Son · " + (audio ? "Actif" : "Coupé"),
        () => {
          audio = !audio;
          sound(audio);
          settings();
        },
      ],
      [
        "Qualité · " + ["Auto", "Éco", "Haute"][quality],
        () => {
          quality = (quality + 1) % 3;
          game.quality(quality);
          settings();
        },
      ],
      [
        "Compteur de fluidité · " + (fps.hidden ? "Masqué" : "Visible"),
        () => {
          fps.hidden = !fps.hidden;
          fps.textContent = "Mesure…";
          sampleStart = 0;
          settings();
        },
      ],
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
        "Sauvegarder et quitter",
        () => {
          if (save(s)) location.reload();
          else el("article").innerText = "Stockage indisponible";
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
      dialog.close();
      trials.previewWinter();
    },
  ];
}
el("#journal").onclick = () => {
  const wish = request(s);
  const relief = wish?.i === 0;
  const dawns = trials.dawns();
  const actions: [string, () => void][] = [];
  if (wish)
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
        dialog.close();
        trials.applyDawn();
      },
    ]);
  if (relief) actions.push(winterAction());
  modal(
    "Chroniques",
    [
      wish &&
        "Prière · " +
          wish.message +
          " · " +
          powers[wish.i] +
          ((s.answeredAt ?? -150) + 150 <= s.t ? " (+8 ferveur)" : ""),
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
const completedHomes = () =>
  s.sites.filter((b) => b.kind === "Maison" && b.built === 1).length;
function openVillage() {
  const builder = s.sites.find(
    (b) => ["Maison", "Champ", "Sanctuaire"].includes(b.kind) && b.built < 1,
  );
  const missing = [
    s.wood < 9 ? 9 - s.wood + " bois" : "",
    s.stone < 4 ? 4 - s.stone + " pierres" : "",
  ].filter(Boolean);
  const wait = missing.length
    ? "Manque pour un chantier : " +
      missing.join(" et ") +
      ". La végétation fait pousser des arbres ; les habitants récoltent les pierres."
    : "Un chantier démarre quand les ressources et les besoins du village le permettent.";
  const wish = request(s);
  const actions: [string, () => void][] = [];
  if (wish)
    actions.push([
      "Choisir · " + powers[wish.i],
      () => {
        dialog.close();
        power = -1;
        buttons[wish.i].click();
      },
    ]);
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
  actions.push(winterAction());
  modal(
    levels[s.level - 1],
    [
      s.level < 5
        ? "Objectif · " +
          levels[s.level] +
          " — Maisons achevées : " +
          completedHomes() +
          " / " +
          (2 + s.level)
        : "Objectif · Cité sacrée atteinte. Ouvre l’archipel pour développer ton royaume.",
      s.level < 3 ? "Le port s’ouvre avec quatre maisons." : "",
      "Les habitants construisent seuls. Aide-les avec tes pouvoirs.",
      builder
        ? builder.kind +
          " en chantier · " +
          Math.floor(builder.built * 100) +
          " %"
        : wait,
      wish ? "Prière · " + wish.message : "",
      "Jour " +
        (1 + Math.floor(s.t / 3600)) +
        " · Île " +
        s.seed +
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
  );
}
el("#village").onclick = openVillage;
el("#pause").onclick = () => {
  pause = !pause;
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
const trials = arena(s, game, paths, () => {
  power = -1;
  focus = undefined;
  until = 0;
  persist();
  hud();
});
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
    populate(s, 8);
    s.food += 25;
  } else if (power >= 0) power = -1;
  else if (performance.now() >= until) return openVillage();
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
function resources(symbols: string[], labels: string[]) {
  return symbols
    .map(
      (d, i) =>
        '<i title="' +
        labels[i] +
        '"><svg viewBox="0 0 24 24"><path d="' +
        d +
        '"/></svg><b></b></i>',
    )
    .join("");
}
const labels = ["Habitants", "Vivres", "Bois", "Pierres", "Ferveur"];
el("#stats").innerHTML = resources(symbols, labels);
el("#balance").innerHTML = resources(
  [
    ...symbols.slice(0, 4),
    "M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M12 6l4 6-4 6-4-6Z",
    "M14 1L4 14H11L9 23L20 9H13Z",
    symbols[4],
  ],
  [...labels.slice(0, 4), "Or", "Énergie", "Ferveur"],
);
function hud() {
  atlas.update();
  const close = game.wide();
  el("#home").textContent = close ? "⊕" : "⌖";
  el("#home").setAttribute(
    "aria-label",
    close ? "Voir le village" : "Recentrer",
  );

  const village = el("#village");
  village.textContent =
    s.level < 5
      ? completedHomes() + "/" + (s.level + 2) + " maisons"
      : "✦ " + levels[s.level - 1] + " " + s.level;
  village.setAttribute(
    "aria-label",
    "Village · niveau " + s.level + " · " + village.textContent,
  );
  const values = [
    s.people.length,
    s.food,
    s.wood,
    s.stone,
    Math.floor(s.glory),
  ];
  values.forEach((v, i) => {
    const label = el("#stats").children[i].lastElementChild!;
    if (label.textContent !== String(v)) label.textContent = String(v);
  });
  const wish = request(s);
  const journal = el("#journal");
  journal.classList.toggle("wish", !!wish);
  const countdown = wish?.target?.fire ?? s.dry;
  journal.textContent = wish
    ? "✦ " +
      wish.message +
      " · " +
      powers[wish.i] +
      (countdown ? " · " + Math.ceil(countdown / 10) + " s" : "")
    : "Chroniques";
  journal.title = wish ? "Prière en cours" : "Chroniques · " + s.log[0];
  if (focus && ("name" in focus ? !s.people.includes(focus) : focus.stock < 0))
    focus = undefined;
  game.highlight(focus ?? wish?.target);

  el("#energy span").style.width = s.energy + "%";
  el("#energy b").textContent = "ϟ " + Math.floor(s.energy) + " / 100";
  hint.textContent = !s.people.length
    ? "Repeupler l’île"
    : pause
      ? "Temps suspendu"
      : performance.now() < until
        ? message
        : power >= 0
          ? powers[power] + " · " + guide[power] + "  ×"
          : ([
              "Pouvoir : choisis une icône, puis touche l’île · Aide",
              "Touche un habitant ou une maison · Aide",
            ][s.tutorial] ??
            (s.level < 5
              ? completedHomes() +
                "/" +
                (s.level + 2) +
                " maisons · " +
                levels[s.level] +
                " ›"
              : "Cité sacrée · Suite dans l’archipel ›"));
  buttons.forEach((b, i) => {
    const locked = s.glory < unlock[i];
    b.className = locked ? "locked" : power === i ? "active" : "";
    b.setAttribute("aria-pressed", String(power === i));
    b.classList.toggle("wanted", wish?.i === i && power < 0);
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
setInterval(persist, 20000);
window.addEventListener("pagehide", persist);
document.onvisibilitychange = () => {
  if (document.hidden) persist();
  if (!title) sound(audio && !document.hidden);
};
window.addEventListener("keydown", (e) => {
  if (title || dialog.open) return;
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
    acc += dt * speed;
    while (acc >= 0.1) {
      tick(s, atlas.active() ? undefined : burst);
      advance(s);
      acc -= 0.1;
    }
    if (population < s.people.length) tone(990);
    else if (entries !== s.log[0]) tone(230, 0.45);
    if (s.level > 1 && s.tutorial === 2) s.tutorial = 3;
    if (now - ui > 200) {
      hud();
      ui = now;
    }
  }
  if (atlas.active()) atlas.render(stopped ? 0 : dt);
  else game.render(dt, title, stopped, !title && !el("main").hidden);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (saved && location.hash === "#nouvelle") {
  history.replaceState(null, "", location.pathname);
  start();
}
