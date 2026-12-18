import {
  winter,
  winterRules,
  winterAction,
  winterTick,
  winterScore,
  winterRecord,
  nextRefugeArrival,
  refugeConvoy,
  refugeReplayHint,
  refugeRules,
  REFUGE_TARGET,
  REFUGE_WOOD,
  type Winter,
  type WinterScenario,
} from "./winter";
import "./arena.css";
import {
  begin,
  beginMirrors,
  canUseVictoryDawn,
  choose,
  counters,
  meteorCost,
  mirrorAward,
  mirrorLink,
  mirrorRemaining,
  nightReplayAdvice,
  MIRROR_TARGET,
  relics,
  slots,
  step,
  strike,
  threats,
  type Trial,
} from "./trial";
import { effect, powers, tick, type State } from "./sim";
import type { view } from "./view";
import { tone } from "./audio";
import { announceDawnIssue, redeemDawn } from "./dawn";
import { campaignChangedElsewhere, canWriteCampaign, save } from "./save";

const $ = (id: string) => document.getElementById(id)!;
const colors = ["#73e1ff", "#89ffc2", "#f4acff", "#ffbf71"];
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const today = () => Math.floor(Date.now() / 86400000);
const convoyRoad = { x: 2.8, z: 7.6 };
type Profile = {
  record: number;
  hard: number;
  day: number;
  daily: number;
  wins: number;
  dawns: number;
  medals: number;
  winter: number;
  refuge: number;
  mirrors: number;
};
const key = "little-god-trials-v1";
function read(): Profile {
  const p = {
    record: 0,
    hard: 0,
    day: 0,
    daily: 0,
    wins: 0,
    dawns: 0,
    medals: 0,
    winter: 0,
    refuge: 0,
    mirrors: 0,
  };
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const k of Object.keys(p) as (keyof Profile)[])
      if (Number.isSafeInteger(data[k]) && data[k] >= 0) p[k] = data[k];
  } catch {}
  return p;
}
function write(p: Profile) {
  try {
    localStorage.setItem(key, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function arena(
  s: State,
  game: ReturnType<typeof view>,
  paths: string[],
  returnHome: (alreadySaved: boolean) => void,
) {
  let frost: Winter | undefined,
    run: Trial | undefined,
    world: State | undefined,
    spell = -1,
    acc = 0,
    feedback = "",
    until = 0,
    villageControl: HTMLElement | null = null;
  const profile = read(),
    panel = $("curtain"),
    card = $("card"),
    controls = [$("meters"), $("rifts"), $("deck")],
    markers = new Map<number, HTMLButtonElement>();
  function showCurtain(open: boolean) {
    for (const group of controls) group.inert = open;
    panel.hidden = !open;
  }
  function returnToPlay() {
    showCurtain(false);
    $("halt").focus({ preventScroll: true });
  }
  function crown() {
    const unlocked = profile.medals === 7;
    s.crowned = unlocked;
    $("trials").textContent = unlocked ? "♛ Défis" : "☾ Défis";
  }
  crown();
  const icon = (i: number) =>
    '<svg viewBox="0 0 24 24"><path d="' + paths[i] + '"/></svg>';
  function feedbackFor(text: string) {
    feedback = text;
    until = performance.now() + 1450;
  }
  const spells = [...counters, 5].map((i, n) => {
    const b = document.createElement("button");
    b.style.setProperty("--ink", colors[n]);
    b.setAttribute("aria-label", powers[i]);
    b.innerHTML = icon(i) + "<span>" + powers[i] + "</span><small></small>";
    b.onclick = () => {
      if (frost && panel.hidden) {
        stoke(n === 0 ? "feed" : "guard");
        return;
      }
      if (!run || !panel.hidden) return;
      spell = spell === i ? -1 : i;
      until = 0;
      tone(360 + 70 * n);
      sync(run);
    };
    $("spells").append(b);
    return b;
  });
  function menu(
    label: string,
    title: string,
    description: string,
    actions: [string, () => void][],
    row = false,
  ) {
    showCurtain(true);
    card.replaceChildren();
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "arena-menu-title");
    card.setAttribute("aria-describedby", "arena-menu-summary");
    card.classList.toggle("row", row);
    card.classList.toggle("lobby", actions.length >= 5);
    const caption = document.createElement("small"),
      h = document.createElement("h2"),
      body = document.createElement("p"),
      choices = document.createElement("div");
    caption.textContent = label;
    h.id = "arena-menu-title";
    h.tabIndex = -1;
    h.textContent = title;
    body.id = "arena-menu-summary";
    body.textContent = description;
    card.append(caption, h, body, choices);
    for (const [text, fn] of actions) {
      const button = document.createElement("button");
      button.textContent = text;
      button.onclick = fn;
      choices.append(button);
    }
    card.onkeydown = (event) => {
      if (event.key !== "Tab") return;
      const first =
        choices.querySelector<HTMLButtonElement>("button:first-child");
      const last =
        choices.querySelector<HTMLButtonElement>("button:last-child");
      const focused = document.activeElement;
      if (!first || !last) return;
      const wrap = event.shiftKey
        ? focused === first || focused === h
        : focused === last;
      if (wrap) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    card.scrollTop = 0;
    h.focus({ preventScroll: true });
  }
  function clearMarkers() {
    markers.clear();
    $("rifts").replaceChildren();
  }
  function leave(alreadySaved?: true) {
    resetWinter();
    run = undefined;
    world = undefined;
    clearMarkers();
    showCurtain(false);
    $("arena").hidden = true;
    $("main").hidden = false;
    game.fx.clear();
    returnHome(alreadySaved === true);
    (villageControl ?? $("trials")).focus({ preventScroll: true });
    villageControl = null;
  }
  function enter() {
    const active = document.activeElement;
    if (
      $("arena").hidden &&
      active instanceof HTMLElement &&
      $("main").contains(active)
    )
      villageControl = active;
    resetWinter();
    run = undefined;
    world = undefined;
    clearMarkers();
    game.fx.clear();
    $("main").hidden = true;
    $("arena").hidden = false;
  }
  function applyDawn() {
    // A stale village must not reserve an Aube in the shared challenge profile.
    if (!canWriteCampaign() || campaignChangedElsewhere()) return "campaign" as const;
    const issue = redeemDawn(s, profile, write, save);
    if (issue) return issue;
    leave(true);
    game.fx.burst(3, { x: 0, z: 0 });
    tone(990);
  }
  function applyDawnFromArena() {
    const issue = applyDawn();
    if (issue) announceDawnIssue(card, issue);
  }
  function victoryRelief(
    win: boolean,
    stored: boolean,
  ): [string, () => void][] {
    return canUseVictoryDawn(s, win, stored, profile.dawns)
      ? [["Secourir le village · utiliser 1 Aube", applyDawnFromArena]]
      : [];
  }
  function previewWinter(
    back: () => void = leave,
    backLabel = "Retour à l’île",
  ) {
    if (!canWriteCampaign()) return;
    enter();
    menu(
      "SURVIE · 90 SECONDES",
      "Le Grand Hiver",
      winterRules +
        "\n\nTu joues sur une copie de ton village : ses réserves de bois t’aident au départ. En cas de victoire, garde une Aube pour secourir ton vrai village (3 en réserve maximum).",
      [
        ["Entrer dans l’hiver", () => beginWinter(randomSeed())],
        [
          "Refuge du col · " + profile.refuge + " pts",
          () => previewRefuge(() => previewWinter(back, backLabel)),
        ],
        [backLabel, back],
      ],
    );
  }
  function previewRefuge(back: () => void) {
    menu(
      "SURVIE ET RAVITAILLEMENT · 90 SECONDES",
      "Le Refuge du col",
      refugeRules +
        "\n\nL’épreuve utilise une copie de ton village. Les livraisons ne touchent pas ton stock réel. Une victoire rapporte une Aube, dans la limite de 3.",
      [
        ["Entrer au refuge", () => beginWinter(randomSeed(), "refuge")],
        ["Retour au Grand Hiver", back],
      ],
    );
  }
  function lobby() {
    if (!canWriteCampaign()) return;
    enter();
    const daily = profile.day === today() ? profile.daily : 0;
    const actions: [string, () => void][] = [
      ["Défi du jour · " + daily + " pts", () => start(today(), false, true)],
      [
        "Partie aléatoire · " + profile.record + " pts",
        () => start(randomSeed(), false, false),
      ],
      [
        "Tempête · 2 cœurs · " + profile.hard + " pts",
        () => start(randomSeed(), true, false),
      ],
    ];
    actions.push([
      "❄ Grand Hiver · " + profile.winter + " pts",
      () => previewWinter(lobby, "Retour aux défis"),
    ]);
    actions.push([
      "Failles en miroir · " + profile.mirrors + " pts",
      previewMirrors,
    ]);
    if (profile.dawns)
      actions.push([
        "Aube ×" + profile.dawns + " · Restaurer le village",
        applyDawnFromArena,
      ]);
    const marks = [1, 2, 4].map((i) => (profile.medals & i ? "★" : "☆"));
    actions.push(
      [
        marks.join(" ") + " · Couronne solaire",
        () => {
          menu(
            "TROPHÉES",
            "Couronne solaire",
            marks[0] +
              " Gagner le défi du jour.\n" +
              marks[1] +
              " Enchaîner 12 contres dans une victoire.\n" +
              marks[2] +
              " Vaincre le gardien en mode Tempête.\n\nLes trois étoiles ornent ton sanctuaire d’une couronne permanente sur ce navigateur.",
            [["Retour aux défis", lobby]],
          );
        },
      ],
      ["Retour à l’île", leave],
    );
    menu(
      "☾  " + profile.wins + " VICTOIRE" + (profile.wins <= 1 ? "" : "S"),
      "Les épreuves divines",
      "Nuit des failles · Associe les symboles pendant trois vagues et bats le gardien. Grand Hiver · Gère le feu et le bois.\nTon île reste intacte. Chaque épreuve gagnée rapporte une Aube (3 en réserve maximum). La Nuit des failles permet aussi de gagner la couronne du sanctuaire.",
      actions,
    );
  }
  $("trials").onclick = lobby;
  function previewMirrors() {
    menu(
      "NUIT DES FAILLES · CONTRES EN DUO",
      "Failles en miroir",
      "Attends les deux failles qui portent la même lettre : un seul contre brise leurs premiers sceaux et allume une rune du gardien. Réunis 6 des 9 paires pour ouvrir le verrou.\n\nSi le cercle est presque vide, ferme la faille seule pour sauver un cœur. Tu peux perdre trois paires et te rattraper.",
      [
        [
          "Entrer dans les miroirs",
          () => start(randomSeed(), false, false, true),
        ],
        ["Retour aux défis", lobby],
      ],
    );
  }
  function start(seed: number, hard: boolean, daily: boolean, mirrors = false) {
    clearMarkers();
    game.fx.clear();
    run = mirrors ? beginMirrors(seed) : begin(seed, hard, daily);
    // These arenas already offer Foudre and Météorite, unlike the winter modes.
    game.fx.preloadDebris();
    $("arena").setAttribute(
      "aria-label",
      mirrors ? "Failles en miroir" : "La Nuit des failles",
    );
    world = structuredClone(s);
    world.event = Number.MAX_SAFE_INTEGER;
    spell = -1;
    acc = 0;
    until = 0;
    returnToPlay();
    sync(run);
    tone(175);
  }
  function pause() {
    if (frost && frost.phase === "play" && panel.hidden) {
      menu(
        frost.refuge ? "LE REFUGE DU COL" : "LE GRAND HIVER",
        "Temps suspendu",
        frost.refuge
          ? frost.refuge.length +
              "/" +
              REFUGE_TARGET +
              " livraisons. " +
              refugeRules
          : winterRules,
        [
          ["Reprendre", returnToPlay],
          ["Quitter ce défi", lobby],
        ],
      );
      return;
    }
    if (!run || run.phase !== "play" || !panel.hidden) return;
    menu(
      "VAGUE " + run.wave + " / 3",
      "Temps suspendu",
      run.mirrors
        ? run.mirrors.echoes +
            "/" +
            MIRROR_TARGET +
            " échos · " +
            mirrorRemaining(run) +
            " paires encore possibles.\nUn contre sur une paire prête allume une rune. Fermer tôt sauve le village mais perd l’écho. Une météorite dissipe aussi le lien."
        : "Touche les étoiles dorées pour regagner 25 énergie. La météorite ferme les failles ordinaires, mais brise ta série. Un mauvais contre coûte 1,5 s et 5 énergie.",
      [
        ["Reprendre", returnToPlay],
        ["Quitter ce défi", lobby],
      ],
    );
  }
  $("halt").onclick = pause;
  function settleMirrors(t: Trial) {
    const echoes = t.mirrors!;
    const win = t.phase === "won";
    const higher = win && t.score > profile.mirrors;
    const earnedDawn = win && profile.dawns < 3;
    const stored =
      !win || write(Object.assign(profile, mirrorAward(t, profile)));
    const relief = victoryRelief(win, stored);
    tone(win ? 880 : 110, 0.9);
    menu(
      higher
        ? "✦ NOUVEAU RECORD · MIROIRS"
        : profile.mirrors
          ? "RECORD MIROIRS · " + profile.mirrors
          : "RECORD À VALIDER EN GAGNANT",
      win
        ? "Le gardien des miroirs tombe"
        : echoes.locked
          ? "Le verrou tient encore"
          : "La nuit l’emporte",
      t.score +
        " points · " +
        echoes.echoes +
        "/" +
        MIRROR_TARGET +
        " échos.\n" +
        (win
          ? earnedDawn
            ? relief.length
              ? "Aube gagnée. Tu peux secourir ton village maintenant ou la garder."
              : "Aube gagnée. Utilise-la dans les Chroniques."
            : "Réserve d’Aubes pleine."
          : echoes.locked
            ? "Réunis davantage de paires avant le dernier gardien. Tu peux rejouer exactement cette nuit."
            : "Attends les failles jumelles quand tu as le temps ; referme les autres en urgence.") +
        (stored ? "" : "\nStockage local indisponible."),
      [
        ...relief,
        ["Rejouer les mêmes miroirs", () => start(t.seed, false, false, true)],
        ["Autres défis et récompenses", lobby],
        ["Retour à l’île", leave],
      ],
    );
  }
  function settle(t: Trial) {
    if (t.phase === "play") return;
    spell = -1;
    until = 0;
    if (t.phase === "choose") {
      tone(980);
      menu(
        "VAGUE " + t.wave + " SURMONTÉE",
        "Choisis une relique",
        "Bonus pour le reste du défi · +35 énergie",
        t.offers.map((i) => [
          relics[i].join("\n"),
          () => {
            choose(t, i);
            returnToPlay();
            acc = 0;
            sync(t);
          },
        ]),
        true,
      );
      return;
    }
    if (t.mirrors) return settleMirrors(t);
    const win = t.phase === "won";
    if (t.daily && profile.day !== t.seed) {
      profile.day = t.seed;
      profile.daily = 0;
    }
    const category = t.daily ? "daily" : t.hard ? "hard" : "record";
    const previousRecord = profile[category];
    const high = t.score > previousRecord;
    profile[category] = Math.max(previousRecord, t.score);
    const previous = profile.medals;
    if (win) {
      profile.wins++;
      profile.dawns = Math.min(3, profile.dawns + 1);
      profile.medals |=
        (t.daily ? 1 : 0) | (t.best >= 12 ? 2 : 0) | (t.hard ? 4 : 0);
      crown();
    }
    const stored = write(profile);
    tone(win ? 880 : 110, 0.9);
    menu(
      high ? "✦ NOUVEAU RECORD" : "RECORD · " + profile[category],
      win ? "Le jour se lève" : "La nuit l’emporte",
      t.score +
        " points · Série de " +
        t.best +
        " · Vague " +
        t.wave +
        "/3\n" +
        (win
          ? "Aubes en réserve · " +
            profile.dawns +
            "/3 · À utiliser dans les Chroniques du village"
          : t.rifts.some((r) => r.boss)
            ? "Le gardien a frappé. Garde de l’énergie pour ses cinq sceaux ou plus."
            : t.wave < 3
              ? nightReplayAdvice(t.score, previousRecord)
              : "Ton village est intact. Essaie une autre stratégie.") +
        (previous !== profile.medals
          ? profile.medals === 7
            ? "\n♛ Couronne solaire débloquée !"
            : "\n★ Nouveau trophée !"
          : "") +
        (stored ? "" : "\nStockage local indisponible."),
      [
        ["Rejouer la même nuit", () => start(t.seed, t.hard, t.daily)],
        ["Autres défis et récompenses", lobby],
        ["Retour à l’île", leave],
      ],
    );
  }
  function hit(id: number) {
    const t = run;
    if (!t || !panel.hidden || t.phase !== "play") return;
    const r = t.rifts.find((r) => r.id === id);
    const p = spell;
    const source = r?.slot;
    const link = r && mirrorLink(t, r);
    const previousEchoes = t.mirrors?.echoes;
    const focused = !!t.mirrors && markers.get(id) === document.activeElement;
    const result = strike(t, id, p);
    switch (result) {
      case "idle":
        feedbackFor("Choisis le pouvoir indiqué sur la faille");
        break;
      case "empty":
        feedbackFor("Énergie insuffisante");
        break;
      case "orb":
        feedbackFor("+25 énergie · +50 pts");
        tone(1100);
        break;
      case "wrong":
        feedbackFor("Mauvais contre !  −1,5 s");
        tone(130);
        spell = -1;
        break;
      case "hit":
        game.fx.burst(p, slots[source!]);
        tone(370 + Math.min(t.combo, 12) * 52);
        spell = -1;
        until = 0;
        if (link?.twin && t.mirrors?.echoes !== previousEchoes) {
          game.fx.burst(p, slots[link.twin.slot]);
          feedbackFor(
            "Écho réuni · " +
              t.mirrors!.echoes +
              "/" +
              MIRROR_TARGET +
              " runes",
          );
        } else if (p !== 5 && link?.state === "pending") {
          feedbackFor("Sceau brisé seul · Cette paire ne donnera plus d’écho");
        }
        break;
    }
    sync(t);
    if (focused && t.phase === "play" && !markers.has(id)) {
      spells[[...counters, 5].indexOf(p)]?.focus({ preventScroll: true });
    }
    settle(t);
  }
  const linkName = (group: number) => String.fromCharCode(65 + group);
  function mirrorAdvice(t: Trial) {
    if (!t.mirrors || t.rifts.some((r) => r.boss)) return;
    if (spell === 5) return "Météorite · Paires rompues, échos gardés";
    if (t.mirrors.echoes >= MIRROR_TARGET)
      return "Verrou ouvert · Ferme les failles restantes";
    const remaining = mirrorRemaining(t);
    if (t.mirrors.echoes + remaining < MIRROR_TARGET)
      return "Plus assez de paires · Tu pourras rejouer cette nuit";
    const pending = t.rifts.find((r) => mirrorLink(t, r)?.state === "pending");
    if (pending && pending.life <= 24)
      return "Cercle presque vide · Ferme la faille seule";
    const ready = t.rifts.find((r) => mirrorLink(t, r)?.state === "ready");
    if (ready)
      return (
        "Miroir " +
        linkName(ready.mirror!) +
        " · Un contre pour les deux premiers sceaux"
      );
    if (pending)
      return (
        "Miroir " + linkName(pending.mirror!) + " · Attends sa sœur pour 1 écho"
      );
    return (
      remaining +
      " paires encore possibles · " +
      t.mirrors.echoes +
      "/" +
      MIRROR_TARGET +
      " échos"
    );
  }
  function sync(t: Trial) {
    const boss = t.rifts.find((r) => r.boss);
    $("wave").textContent = boss
      ? "Gardien · " + boss.sequence.length
      : "Vague " + t.wave + "/3";
    $("hearts").textContent = "♥".repeat(t.hearts);
    $("score").textContent =
      t.score +
      " pts" +
      (t.mirrors
        ? " · Échos " + t.mirrors.echoes + "/" + MIRROR_TARGET
        : t.combo > 1
          ? " · ×" + t.combo
          : "");
    $("mana").textContent = "ϟ " + Math.floor(t.energy) + " / 100";
    $("mana").style.setProperty("--charge", t.energy + "%");
    $("advice").textContent =
      performance.now() < until
        ? feedback
        : (mirrorAdvice(t) ??
          (spell === 5
            ? "Toutes les failles · 1 sceau du gardien"
            : spell >= 0
              ? "Touche la faille · " + powers[spell]
              : boss
                ? "Brise les sceaux avant le dernier coup !"
                : t.orb >= 0
                  ? "Touche l’étoile pour gagner 25 énergie"
                  : t.wave === 1
                    ? "Choisis le même symbole puis touche la faille"
                    : "Série · " +
                      t.combo +
                      "   ✦   Failles restantes · " +
                      (t.remaining + t.rifts.length)));
    spells.forEach((b, n) => {
      const cost = n === 3 ? meteorCost(t) : 15;
      b.classList.toggle("picked", spell === [0, 6, 4, 5][n]);
      b.classList.toggle("spent", t.energy < cost);
      b.querySelector("small")!.textContent = "ϟ " + cost;
    });
    for (const [id, b] of markers)
      if (id < 0 ? t.orb < 0 : !t.rifts.some((r) => r.id === id)) {
        markers.delete(id);
        b.remove();
      }
    function mark(
      id: number,
      slot: number,
      n: number,
      percent: number,
      boss: boolean,
      remaining: number,
      link?: ReturnType<typeof mirrorLink>,
    ) {
      let b = markers.get(id);
      if (!b) {
        b = document.createElement("button");
        markers.set(id, b);
        $("rifts").append(b);
        b.onclick = () => hit(id);
      }
      b.dataset.slot = String(slot);
      if (b.dataset.kind !== String(n)) {
        b.className = id < 0 ? "orb" : "rift" + (boss ? " guardian" : "");
        b.dataset.kind = String(n);
        b.setAttribute(
          "aria-label",
          id < 0
            ? "Étoile"
            : (boss ? "Gardien" : threats[n]) + " · " + powers[counters[n]],
        );
        b.style.setProperty("--ink", id < 0 ? "#ffd965" : colors[n]);
        b.innerHTML =
          id < 0
            ? "✦"
            : icon(counters[n]) +
              (remaining > 1 ? "<b>" + remaining + "</b>" : "");
      }
      if (t.mirrors && id >= 0) {
        const label =
          (boss ? "Gardien" : threats[n]) +
          " · " +
          powers[counters[n]] +
          (link
            ? " · Miroir " +
              linkName(link.group) +
              " · " +
              (link.state === "ready" ? "écho prêt" : "sœur en approche")
            : "");
        if (b.getAttribute("aria-label") !== label)
          b.setAttribute("aria-label", label);
        let token = b.querySelector(".mirror-token");
        if (link) {
          b.dataset.mirror = link.state;
          if (!token) {
            token = document.createElement("span");
            token.className = "mirror-token";
            token.setAttribute("aria-hidden", "true");
            b.append(token);
          }
          const letter =
            linkName(link.group) + (link.state === "ready" ? " ↔" : " ·");
          if (token.textContent !== letter) token.textContent = letter;
        } else {
          delete b.dataset.mirror;
          token?.remove();
        }
      }
      b.style.setProperty("--life", percent * 360 + "deg");
      b.classList.toggle("urgent", percent < 0.27);
    }
    for (const r of t.rifts)
      mark(
        r.id,
        r.slot,
        r.sequence[0],
        r.life / r.max,
        r.boss,
        r.sequence.length,
        mirrorLink(t, r),
      );
    if (t.orb >= 0) mark(-1, t.orb, 0, t.orbTime / 48, false, 1);
  }
  function resetWinter() {
    frost = undefined;
    $("arena").classList.remove("frost");
    $("arena").setAttribute("aria-label", "La Nuit des failles");
    spells.forEach((b, n) => {
      b.querySelector("span")!.textContent = powers[[...counters, 5][n]];
      b.setAttribute("aria-label", b.querySelector("span")!.textContent!);
    });
  }
  function beginWinter(seed: number, scenario: WinterScenario = "classic") {
    frost = winter(s, seed, scenario);
    clearMarkers();
    game.fx.clear();
    acc = 0;
    until = 0;
    returnToPlay();
    $("arena").classList.add("frost");
    $("arena").setAttribute(
      "aria-label",
      frost.refuge ? "Le Refuge du col" : "Le Grand Hiver",
    );
    ["Attiser", "Pare-feu"].forEach((name, n) => {
      const b = spells[n];
      b.setAttribute("aria-label", name);
      b.querySelector("span")!.textContent = name;
      b.querySelector("small")!.textContent = (n ? 9 : 12) + " bois";
    });
    frostHud(frost);
  }
  function stoke(action: Parameters<typeof winterAction>[1]) {
    if (!frost || !panel.hidden) return;
    const target = frost.fire;
    if (!winterAction(frost, action)) {
      feedbackFor(
        frost.heat <= 14 && action === "snow"
          ? "Attise le feu d’abord"
          : action === "guard" && frost.guard
            ? "Pare-feu déjà prêt"
            : action === "feed" && frost.heat >= 100
              ? "Foyer plein"
              : "Réserves insuffisantes",
      );
    } else {
      tone(action === "feed" ? 235 : 680);
      if (action === "snow" && target) game.fx.burst(0, target);
      if (action === "deliver")
        feedbackFor("Convoi ravitaillé · −" + REFUGE_WOOD + " bois");
      else until = 0;
    }
    frostHud(frost);
  }
  function frostHud(w: Winter) {
    const convoy = refugeConvoy(w);
    const next = w.refuge && nextRefugeArrival(w);
    $("wave").textContent = Math.ceil((900 - w.t) / 10) + " s";
    $("hearts").textContent = "♥".repeat(w.hearts);
    $("score").textContent =
      w.wood +
      " bois" +
      (w.refuge ? " · Refuge " + w.refuge.length + "/" + REFUGE_TARGET : "");
    $("mana").textContent = "Chaleur · " + Math.ceil(w.heat) + " %";
    $("mana").style.setProperty("--charge", w.heat + "%");
    $("advice").textContent = w.fire
      ? "Touche le feu · −14 chaleur"
      : performance.now() < until
        ? feedback
        : w.heat < 30
          ? "Vite, attise le foyer !"
          : convoy
            ? "Convoi · " +
              REFUGE_WOOD +
              " bois · départ dans " +
              Math.ceil((convoy.departure - w.t) / 10) +
              " s"
            : w.refuge && w.refuge.length >= REFUGE_TARGET
              ? "Refuge ravitaillé · Tiens jusqu’au dégel"
              : next !== undefined && next - w.t <= 80
                ? "Prochain convoi dans " + Math.ceil((next - w.t) / 10) + " s"
                : w.guard
                  ? "Pare-feu prêt · Coupe du bois (+9)"
                  : w.t > 600
                    ? "Blizzard · Garde le foyer allumé"
                    : "Touche un arbre marqué · +9 bois, −5 chaleur";
    spells[0].className = w.wood < 12 ? "spent" : "";
    spells[1].className = w.guard ? "picked" : w.wood < 9 ? "spent" : "";
    for (const [id, target] of [w.tree, w.fire, convoy].entries()) {
      let b = markers.get(id);
      if (!target) {
        b?.remove();
        markers.delete(id);
        continue;
      }
      if (!b) {
        b = document.createElement("button");
        b.className = id === 2 ? "refuge-convoy" : id ? "fire urgent" : "wood";
        b.textContent = id === 2 ? "−" + REFUGE_WOOD : id ? "♨" : "+9";
        b.setAttribute(
          "aria-label",
          id === 2
            ? "Livrer " + REFUGE_WOOD + " bois au refuge"
            : id
              ? "Éteindre"
              : "Couper",
        );
        b.style.setProperty(
          "--ink",
          id === 2 ? "#ffd965" : id ? "#ff8853" : "#abe979",
        );
        b.onclick = () => stoke(id === 2 ? "deliver" : id ? "snow" : "chop");
        markers.set(id, b);
        $("rifts").append(b);
      }
      const life =
        id === 2 && convoy
          ? (convoy.departure - w.t) / 130
          : id === 1 && w.fire
            ? w.fire.fire / 94
            : 1;
      b.style.setProperty("--life", life * 360 + "deg");
    }
  }
  function frostFrame(w: Winter, dt: number, stopped: boolean) {
    if (!stopped) {
      acc += dt;
      while (acc >= 0.1 && w.phase === "play") {
        winterTick(w, (q) => {
          game.fx.burst(4, q);
          tone(90);
        });
        acc -= 0.1;
        frostHud(w);
        if (w.phase !== "play") {
          const win = w.phase === "won";
          const earnedDawn = win && profile.dawns < 3;
          if (win) {
            profile.wins++;
            profile.dawns = Math.min(3, profile.dawns + 1);
          }
          const score = winterScore(w);
          const category = w.refuge ? "refuge" : "winter";
          profile[category] = winterRecord(w, profile[category]);
          const stored = write(profile);
          const relief = victoryRelief(win, stored);
          const replayHint = refugeReplayHint(w);
          const returnAction: [string, () => void] = ["Retour à l’île", leave];
          const continueCampaign = win && stored && !!w.refuge;
          menu(
            w.refuge && !profile.refuge
              ? "RECORD À VALIDER EN GAGNANT"
              : "RECORD · " + profile[category],
            win
              ? w.refuge
                ? "Le refuge tiendra"
                : "Le dégel"
              : !w.hearts
                ? "Le feu a gagné"
                : !w.heat
                  ? "Le foyer s’est éteint"
                  : "Ravitaillement incomplet",
            score +
              (w.refuge && !win ? " points · hors record · " : " points · ") +
              w.saved +
              " incendies évités" +
              (w.refuge
                ? " · " + w.refuge.length + "/" + REFUGE_TARGET + " livraisons"
                : "") +
              (replayHint ? "\nLe foyer a tenu. " + replayHint : "") +
              (earnedDawn && stored
                ? relief.length
                  ? " · Aube gagnée : secours immédiat ou mise en réserve"
                  : " · Aube gagnée : à utiliser dans les Chroniques du village"
                : win && stored
                  ? " · Réserve d’Aubes pleine"
                  : "") +
              (stored ? "" : " · Stockage indisponible"),
            [
              ...relief,
              ...(continueCampaign ? [returnAction] : []),
              [
                w.refuge ? "Rejouer le même refuge" : "Rejouer cet hiver",
                () => beginWinter(w.seed, w.refuge ? "refuge" : "classic"),
              ],
              ["Autres défis et récompenses", lobby],
              ...(continueCampaign ? [] : [returnAction]),
            ],
          );
        }
      }
    }
    game.render(dt, false, stopped, false, undefined, w.world, true);
    for (const [id, b] of markers) {
      const site = id === 2 ? convoyRoad : id ? w.fire : w.tree;
      if (!site) continue;
      const [x, y] = game.project(site);
      b.style.left = Math.max(26, Math.min(innerWidth - 26, x)) + "px";
      b.style.top =
        Math.max(75, Math.min(innerHeight - $("deck").offsetHeight - 32, y)) +
        "px";
    }
  }
  function frame(dt: number) {
    const stopped = !panel.hidden || document.hidden;
    if (frost) return frostFrame(frost, dt, stopped);
    if (run && world && !stopped) {
      acc += dt;
      while (acc >= 0.1 && run.phase === "play") {
        const serial = run.serial;
        tick(world);
        step(run, (r) => {
          const q = slots[r.slot];
          effect(world!, r.sequence[0] === 2 ? 5 : 4, q);
          game.fx.burst(r.sequence[0] === 2 ? 5 : 4, q);
          tone(86, 0.65);
          feedbackFor("Faille ouverte · −1 cœur");
        });
        if (run.serial !== serial) tone(230, 0.19);
        acc -= 0.1;
        sync(run);
        settle(run);
      }
    }
    game.render(dt, false, stopped, false, run, world);
    for (const b of markers.values()) {
      const [x, y] = game.project(slots[Number(b.dataset.slot)]);
      b.style.left = x + "px";
      b.style.top =
        y +
        (b.classList.contains("guardian")
          ? Math.min(32, innerHeight * 0.065)
          : 0) +
        "px";
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  return {
    active: () => !$("arena").hidden,
    frame,
    pause,
    previewWinter: () => previewWinter(),
    dawns: () => profile.dawns,
    applyDawn,
  };
}
