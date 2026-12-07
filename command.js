const turnControls = ["action", "movement", "reaction"];
const resultSounds = {
  hit: [349, 523], miss: [247, 185], critical: [392, 523, 659, 784],
  failure: [294, 196, 147], damage: [220, 330], initiative: [330, 440],
  convergence: [262, 392, 523, 659, 784]
};
let portalSlot = null;
let audioContext;
let soundEnabled = false;

function operativeNumber(slot) {
  return String(slot + 1).padStart(2, "0");
}

function healthBar(player) {
  return `<span style="width:${Math.max(0, Math.min(100, player.hp / Math.max(1, player.maxHp) * 100))}%"></span>`;
}

function operativeCards() {
  return state.players.map((player, slot) => `<a class="operative stat" href="#player-${slot + 1}">
    <span class="operative-number">OPERATIVE ${operativeNumber(slot)} <span aria-hidden="true">↗</span></span>
    <b>${esc(player.name)}</b><span class="muted">${player.hp}/${player.maxHp} HP · ${player.focus} Focus</span>
    <span class="bar" aria-hidden="true">${healthBar(player)}</span></a>`).join("");
}

function markActiveLinks(route) {
  document.querySelectorAll("#nav [data-tab], #portalPlayers a").forEach(link => {
    if (link.hash === `#${route}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const nav = $("nav");
  const active = nav.querySelector('[aria-current="page"]');
  if (active && nav.scrollWidth > nav.clientWidth) {
    const viewport = nav.getBoundingClientRect();
    const target = active.getBoundingClientRect();
    if (target.left < viewport.left) nav.scrollLeft += target.left - viewport.left - 12;
    else if (target.right > viewport.right) nav.scrollLeft += target.right - viewport.right + 12;
  }
}

function openCommandScreen(focusHeading = false) {
  let requested = location.hash.slice(1);
  const currentRole = window.calloutsMulti?.getRole?.();
  const ownSlot = window.calloutsMulti?.getPlayerSlot?.();
  if (currentRole === "player" && ownSlot) {
    const ownRoute = `player-${ownSlot}`;
    if (requested !== ownRoute) {
      requested = ownRoute;
      history.replaceState(null, "", `${location.pathname}${location.search}#${ownRoute}`);
    }
  }
  const player = /^player-([1-4])$/.exec(requested);
  portalSlot = player ? Number(player[1]) - 1 : null;
  const panels = Array.from(document.querySelectorAll(".tabscreen"));
  const active = player ? $("playerPortal") : panels.find(panel => panel.id === requested && panel.id !== "playerPortal") || $("dashboard");
  panels.forEach(panel => panel.classList.toggle("active", panel === active));
  if (player) renderPlayerPortal();
  markActiveLinks(player ? requested : active.id);
  if (focusHeading) {
    const heading = active.querySelector("h1, h2");
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
    window.scrollTo(0, 0);
  }
}

function renderPlayerPortal() {
  if (portalSlot === null) return;
  const player = state.players[portalSlot];
  const mission = state.missions;
  const assignment = state.universes.find(entry => Number.isInteger(entry.playerSlot) ? entry.playerSlot === portalSlot : entry.player === player.name);
  $("portalCallsign").textContent = `PERSONNEL / OPERATIVE ${operativeNumber(portalSlot)}`;
  $("portalName").textContent = player.name;
  $("portalVitals").innerHTML = `<div class="stat"><span class="eyebrow">HP</span><b>${player.hp}/${player.maxHp}</b></div><div class="stat"><span class="eyebrow">FOCUS</span><b>${player.focus}</b></div>`;
  $("portalHealth").innerHTML = healthBar(player);
  $("portalStatus").textContent = [player.hp === 0 && "Incapacitated", ...player.status].filter(Boolean).join(" · ") || "No status effects.";
  $("portalAttributes").innerHTML = Object.entries(player.stats).map(([attribute, score]) => {
    const bonus = mod(score);
    return `<div class="stat"><span class="eyebrow">${esc(attribute)}</span><b>${esc(score)}</b><span class="muted">${bonus === null ? "GM scaling" : `+${bonus} mod`}</span></div>`;
  }).join("");
  $("portalMission").innerHTML = mission.name ? `<b>${esc(mission.name)}</b><div class="muted">${esc(mission.status)}</div><p class="brief-copy">${esc(mission.brief)}</p>` : "No active mission assigned.";
  $("portalUniverse").innerHTML = assignment ? `<b>${esc(assignment.universe)}</b><div class="muted">${esc(assignment.scenario)}</div>` : "No universe deployment assigned to this operative.";
}

function renderMissionEditor() {
  $("missionName").value = state.missions.name;
  $("missionBrief").value = state.missions.brief;
  $("missionStatus").value = state.missions.status;
}

function renderThreats() {
  const query = $("threatSearch").value.trim().toLowerCase();
  const matches = state.threats.filter(threat => [threat.name, threat.type, threat.level, threat.notes].join(" ").toLowerCase().includes(query));
  $("threatList").innerHTML = matches.map(threat => `<div class="result"><div class="row"><b>${esc(threat.name)}</b><span class="pill">${esc(threat.level)}</span></div><div class="muted">${esc(threat.type)}</div><p class="brief-copy">${esc(threat.notes)}</p></div>`).join("") || `<p>${state.threats.length ? "No threats match this search." : "No threats registered."}</p>`;
}

function syncEncounterControls() {
  $("gmVariant").value = $("variant").value;
  $("gmBossPhase").value = $("bossPhase").value;
  $("gmPhaseReadout").textContent = $("bossDesc").textContent;
  $("gmVariantReadout").textContent = $("variantDesc").textContent;
}

function renderCommandViews() {
  const cards = operativeCards();
  ["dashParty", "partySummary", "gmParty"].forEach(id => $(id).innerHTML = cards);
  const navLinks = state.players.map((player, slot) => `<a href="#player-${slot + 1}" data-tab="player-${slot + 1}" title="${esc(player.name)}">${operativeNumber(slot)} <span>${esc(player.name)}</span></a>`).join("");
  if ($("navPlayers").dataset.rendered !== navLinks) {
    $("navPlayers").innerHTML = navLinks;
    $("navPlayers").dataset.rendered = navLinks;
  }
  if (!$("portalPlayers").childElementCount) $("portalPlayers").innerHTML = state.players.map((player, slot) => `<a href="#player-${slot + 1}">Operative ${operativeNumber(slot)}</a>`).join("");
  $("dashMomentum").textContent = `${state.momentum}/5`;
  $("dashParadox").textContent = `${state.paradox}/6`;
  $("dashLog").innerHTML = state.log.slice(0, 5).map(entry => `<div class="log">${esc(entry)}</div>`).join("");
  const mission = state.missions;
  $("dashMission").textContent = mission.name ? `${mission.name} · ${mission.status}` : "No active mission assigned.";
  $("missionCurrent").innerHTML = mission.name ? `<b>${esc(mission.name)}</b><div class="muted">${esc(mission.status)}</div><div class="brief-copy">${esc(mission.brief)}</div>` : "No active mission assigned.";
  $("objectiveList").innerHTML = mission.objectives.map((objective, index) => `<label class="checkrow"><input type="checkbox" data-objective="${index}" ${objective.done ? "checked" : ""}><span>${esc(objective.text)}</span></label>`).join("") || '<p class="muted">No objectives added.</p>';
  $("missionArchive").innerHTML = mission.archive.map(entry => `<div class="log">${esc(entry.name)} · ${esc(entry.status)}</div>`).join("") || "No archived operations.";
  $("universeAssignments").innerHTML = state.universes.map(entry => {
    const player = Number.isInteger(entry.playerSlot) ? state.players[entry.playerSlot]?.name ?? entry.player : entry.player;
    return `<div class="result"><b>${esc(entry.universe)}</b> · ${esc(player)}<div class="muted">${esc(entry.scenario)}</div></div>`;
  }).join("") || '<p class="muted">No test environments authorized.</p>';
  $("gmTurn").innerHTML = turnControls.map(control => `<div class="stat"><span class="eyebrow">${control.toUpperCase()}</span><div class="turn-state ${state.turn[control] ? "spent" : ""}">${state.turn[control] ? "USED" : "READY"}</div></div>`).join("");
  $("gmResources").innerHTML = `<div class="stat"><span class="eyebrow">MOMENTUM</span><b>${state.momentum}/5</b></div><div class="stat"><span class="eyebrow">PARADOX</span><b>${state.paradox}/6</b></div>`;
  syncEncounterControls();
  renderThreats();
  renderPlayerPortal();
}

function presentResult(element, outcome) {
  element.querySelector(".combat-cue")?.remove();
  const cue = document.createElement("span");
  cue.className = `combat-cue cue-${outcome}`;
  cue.setAttribute("aria-hidden", "true");
  element.dataset.outcome = outcome;
  element.append(cue);
  if (!soundEnabled || audioContext?.state !== "running") return;
  const start = audioContext.currentTime;
  resultSounds[outcome].forEach((pitch, index) => {
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const time = start + index * 0.075;
    oscillator.type = "sine";
    oscillator.frequency.value = pitch;
    volume.gain.setValueAtTime(0.001, time);
    volume.gain.exponentialRampToValueAtTime(0.065, time + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
    oscillator.connect(volume).connect(audioContext.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.21);
  });
}

function setupCommand() {
  renderMissionEditor();
  $("saveMission").onclick = () => {
    const mission = state.missions;
    const name = $("missionName").value.trim();
    const status = $("missionStatus").value;
    if (name && ["Completed", "Failed"].includes(status) && (mission.status !== status || mission.name !== name)) mission.archive.unshift({name, status});
    Object.assign(mission, {name, status, brief: $("missionBrief").value.trim()});
    renderMissionEditor();
    log(`Mission control updated: ${name || "Untitled operation"}`);
  };
  $("addObjective").onclick = () => {
    const text = $("objectiveInput").value.trim();
    if (!text) return;
    state.missions.objectives.push({text, done: false});
    $("objectiveInput").value = "";
    log("Mission objective added.");
  };
  $("objectiveInput").onkeydown = event => { if (event.key === "Enter") $("addObjective").click(); };
  $("objectiveList").onchange = event => {
    if (!event.target.matches("[data-objective]")) return;
    const index = event.target.dataset.objective;
    state.missions.objectives[index].done = event.target.checked;
    save();
    $("objectiveList").querySelector(`[data-objective="${index}"]`).focus();
  };
  $("assignUniverse").onclick = () => {
    const universe = $("universeSelect").value;
    const playerSlot = Number($("universePlayer").value);
    const player = state.players[playerSlot].name;
    state.universes.unshift({universe, player, playerSlot, scenario: $("universeScenario").value.trim() || "Unspecified test environment"});
    log(`${player} assigned to ${universe} test environment.`);
  };
  $("addThreat").onclick = () => {
    const name = $("threatName").value.trim();
    if (!name) return alert("Enter a threat designation.");
    state.threats.unshift({name, type: $("threatType").value, level: $("threatLevel").value, notes: $("threatNotes").value.trim()});
    $("threatName").value = "";
    $("threatNotes").value = "";
    $("threatSearch").value = "";
    log(`Threat database updated: ${name}`);
  };
  $("threatSearch").oninput = renderThreats;
  [["gmVariant", "variant"], ["gmBossPhase", "bossPhase"]].forEach(([mirror, original]) => {
    $(mirror).innerHTML = $(original).innerHTML;
    $(mirror).onchange = () => {
      $(original).value = $(mirror).value;
      $(original).dispatchEvent(new Event("change"));
    };
    $(original).addEventListener("change", syncEncounterControls);
  });
  document.querySelectorAll("[data-control]").forEach(button => button.onclick = () => $(button.dataset.control).click());
  $("portalCombat").addEventListener("click", () => {
    ["attacker", "damagePlayer", "initPlayer", "hpPlayer"].forEach(id => $(id).value = portalSlot);
  });
  $("portalEdit").addEventListener("click", () => {
    selected = portalSlot;
    render();
  });
  ["attackResult", "damageResult", "initResult", "convergenceResult"].forEach(id => $(id).setAttribute("role", "status"));
  $("rollAttack").addEventListener("click", () => {
    const result = $("attackResult");
    const outcome = lastCritical ? "critical" : result.classList.contains("success") ? "hit" : result.textContent.includes("CRITICAL FAILURE") ? "failure" : "miss";
    presentResult(result, outcome);
  });
  $("rollDamage").addEventListener("click", () => presentResult($("damageResult"), $("critDamage").value === "yes" ? "critical" : "damage"));
  $("rollInit").addEventListener("click", () => presentResult($("initResult"), "initiative"));
  $("audioToggle").onclick = async () => {
    const button = $("audioToggle");
    if (!soundEnabled) {
      try {
        audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
        await audioContext.resume();
      } catch (error) {
        button.textContent = "Sound unavailable";
        return;
      }
    }
    soundEnabled = !soundEnabled;
    button.setAttribute("aria-pressed", String(soundEnabled));
    button.textContent = `Sound: ${soundEnabled ? "On" : "Off"}`;
  };
  window.addEventListener("hashchange", () => openCommandScreen(true));
  render();
  openCommandScreen();
}
