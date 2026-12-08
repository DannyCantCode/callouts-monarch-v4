/* CALLOUTS V4 — authentication, campaign membership, safe state sync and player actions. */
(() => {
  "use strict";

  const CONFIG = window.CALLOUTS_SUPABASE_CONFIG || {};
  const SLOT_NAMES = ["PLAYER 1", "PLAYER 2", "PLAYER 3", "PLAYER 4"];
  const DEFAULT_STATS = { STR: 10, AGI: 10, INT: 10, WIL: 10, CTL: 10 };

  let client = null;
  let session = null;
  let member = null;
  let campaign = null;
  let role = null;
  let realtimeChannel = null;
  let actionChannel = null;
  let membershipChannel = null;
  let saveTimer = null;
  let saveBusy = false;
  let savePending = false;
  let applyingRemote = false;
  let authMode = "signin";
  let latestActions = [];
  let characterChannel = null;
  let previousOwnStatus = null;
  let playerAlertText = "";

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function message(targetId, text, kind = "info") {
    const target = $(targetId);
    if (!target) return;
    target.textContent = text;
    target.className = `auth-message ${kind}`;
    target.hidden = !text;
  }

  function showGate(which) {
    const gate = $("authGate");
    const authPanel = $("authPanel");
    const membershipPanel = $("membershipPanel");
    gate.hidden = false;
    authPanel.hidden = which !== "auth";
    membershipPanel.hidden = which !== "membership";
  }

  function hideGate() {
    $("authGate").hidden = true;
  }

  function setConnection(text, good = false) {
    const node = $("connectionStatus");
    if (node) {
      node.innerHTML = `<i></i>${esc(text)}`;
      node.classList.toggle("connection-offline", !good);
    }
  }

  function setAuthMode(mode) {
    authMode = mode;
    $("authModeTitle").textContent = mode === "signup" ? "CREATE OPERATIVE ACCOUNT" : "SECURE ACCESS LOGIN";
    $("authSubmit").textContent = mode === "signup" ? "CREATE ACCOUNT" : "SIGN IN";
    $("authModeToggle").textContent = mode === "signup" ? "Already registered? Sign in" : "New to M.O.N.A.R.C.H.? Create an account";
    message("authMessage", "");
  }

  function showSignedInControls() {
    const button = $("signOutButton");
    if (button) button.hidden = !session;
    const email = $("accountIdentity");
    if (email) email.textContent = session?.user?.email || "Not signed in";
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) alert(`Sign out failed: ${error.message}`);
    location.hash = "#dashboard";
    location.reload();
  }

  async function submitAuth(event) {
    event.preventDefault();
    const email = $("authEmail").value.trim().toLowerCase();
    const password = $("authPassword").value;
    if (!email || !password) return message("authMessage", "Enter your email and password.", "error");
    const button = $("authSubmit");
    button.disabled = true;
    button.textContent = "CONNECTING…";
    try {
      if (authMode === "signup") {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${location.origin}${location.pathname}` }
        });
        if (error) throw error;
        if (!data.session) {
          message("authMessage", "Account created. Check your email for the Supabase confirmation link, then return here and sign in.", "success");
        } else {
          message("authMessage", "Account created. Opening campaign access…", "success");
          session = data.session;
          await resolveMembership();
        }
      } else {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        session = data.session;
        await resolveMembership();
      }
    } catch (error) {
      message("authMessage", error.message || "Authentication failed.", "error");
    } finally {
      button.disabled = false;
      button.textContent = authMode === "signup" ? "CREATE ACCOUNT" : "SIGN IN";
    }
  }

  async function createCampaign() {
    const name = $("newCampaignName").value.trim() || "Callouts Campaign";
    const gmPassword = $("gmMasterPassword").value;
    if (!gmPassword) return message("membershipMessage", "Enter the GM master password.", "error");
    const button = $("createCampaignButton");
    button.disabled = true;
    button.textContent = "VERIFYING GM ACCESS…";
    try {
      const { data, error } = await client.functions.invoke("create-gm-campaign", {
        body: { name, gmPassword }
      });
      if (error) {
        let detail = error.message || "GM authorization failed.";
        try {
          const payload = await error.context?.json?.();
          if (payload?.error) detail = payload.error;
        } catch (_) {}
        throw new Error(detail);
      }
      if (!data?.campaign?.id) throw new Error("The server did not return a campaign. Please try again.");
      campaign = data.campaign;
      $("gmMasterPassword").value = "";
      await resolveMembership();
    } catch (error) {
      message("membershipMessage", error.message || "Could not create campaign.", "error");
    } finally {
      button.disabled = false;
      button.textContent = "CREATE CAMPAIGN AS GM";
    }
  }

  async function joinCampaign() {
    const code = $("inviteCode").value.trim();
    if (!code) return message("membershipMessage", "Enter the invitation code from your GM.", "error");
    const button = $("joinCampaignButton");
    button.disabled = true;
    try {
      const { data, error } = await client.rpc("redeem_player_invite", { p_code: code });
      if (error) throw error;
      if (!data || !data.length) throw new Error("The invitation was not accepted. Ask your GM for a new code.");
      message("membershipMessage", "Invitation accepted. Joining campaign…", "success");
      await resolveMembership();
    } catch (error) {
      message("membershipMessage", error.message || "Could not redeem invitation.", "error");
    } finally {
      button.disabled = false;
    }
  }

  async function resolveMembership() {
    if (!session?.user) return showGate("auth");
    showSignedInControls();
    const { data: memberships, error } = await client.from("campaign_members")
      .select("campaign_id,user_id,role,player_slot")
      .eq("user_id", session.user.id)
      .order("joined_at", { ascending: true });
    if (error) throw error;
    if (!memberships?.length) {
      showGate("membership");
      setConnection("ACCOUNT READY · JOIN A CAMPAIGN", true);
      return;
    }
    // One active campaign per browser session for this lightweight V4 release.
    member = memberships[0];
    role = member.role;
    const { data: campaignRow, error: campaignError } = await client.from("campaigns")
      .select("id,name")
      .eq("id", member.campaign_id)
      .single();
    if (campaignError) throw campaignError;
    campaign = campaignRow;
    await loadInitialState();
    applyRoleUI();
    showGate("none");
    hideGate();
    setConnection(role === "gm" ? "GM SECURE LINK ACTIVE" : `OPERATIVE ${String(member.player_slot).padStart(2, "0")} LINK ACTIVE`, true);
    showSignedInControls();
    if (role === "gm") {
      location.hash = location.hash.startsWith("#player-") ? "#dashboard" : (location.hash || "#dashboard");
      await loadActionQueue();
      await renderInviteSlots();
    } else {
      location.hash = "#player-home";
      await loadOwnCharacter();
    }
    subscribeRealtime();
    window.dispatchEvent(new CustomEvent("callouts:ready"));
  }

  function safeSharedSnapshot(source) {
    const base = window.calloutsStateDefaults ? window.calloutsStateDefaults() : null;
    const players = (source.players || []).map((player, index) => ({
      name: String(player.name || SLOT_NAMES[index]),
      stats: { ...DEFAULT_STATS }, hp: 100, maxHp: 100, focus: 5, status: []
    }));
    while (players.length < 4) players.push({ name: SLOT_NAMES[players.length], stats: { ...DEFAULT_STATS }, hp: 100, maxHp: 100, focus: 5, status: [] });
    return {
      ...(base || {}),
      players: players.slice(0, 4),
      momentum: Number(source.momentum) || 0,
      paradox: Number(source.paradox) || 0,
      log: Array.isArray(source.log) ? source.log.slice(0, 30) : [],
      turn: { action: !!source.turn?.action, movement: !!source.turn?.movement, reaction: !!source.turn?.reaction },
      missions: {
        name: String(source.missions?.name || ""),
        brief: String(source.missions?.brief || ""),
        status: String(source.missions?.status || "Standby"),
        objectives: Array.isArray(source.missions?.objectives) ? source.missions.objectives : [],
        archive: []
      },
      universes: Array.isArray(source.universes) ? source.universes : [],
      threats: (Array.isArray(source.threats) ? source.threats : []).filter(t => t && t.public === true).map(t => ({ name:String(t.name||"Unknown threat"), type:String(t.type||"Unknown"), level:String(t.level||"Unassessed"), notes:String(t.notes||""), public:true }))
    };
  }

  function sharedSnapshotFromState(source) {
    const safe = safeSharedSnapshot(source);
    // Only callsigns and campaign-wide public telemetry are shared here.
    // Player attribute/HP records are delivered from the row protected by owner_id.
    safe.threats = (Array.isArray(source.threats) ? source.threats : []).filter(t => t && t.public === true).map(t => ({ name:String(t.name||"Unknown threat"), type:String(t.type||"Unknown"), level:String(t.level||"Unassessed"), notes:String(t.notes||""), public:true }));
    safe.players = source.players.map((player, index) => ({
      name: String(player.name || SLOT_NAMES[index]),
      stats: { ...DEFAULT_STATS }, hp: 100, maxHp: 100, focus: 5, status: []
    }));
    return safe;
  }

  async function loadInitialState() {
    if (role === "gm") {
      const { data, error } = await client.from("campaign_state")
        .select("state,updated_at")
        .eq("campaign_id", campaign.id)
        .maybeSingle();
      if (error) throw error;
      if (data?.state) {
        window.state = window.calloutsWithDefaults ? window.calloutsWithDefaults(data.state) : data.state;
        localStorage.setItem("calloutsCombatV1", JSON.stringify(window.state));
        if (typeof window.renderMissionEditor === "function") window.renderMissionEditor();
        window.render?.();
      } else {
        await writeCloudState();
      }
    } else {
      const { data, error } = await client.from("campaign_shared_state")
        .select("state,updated_at")
        .eq("campaign_id", campaign.id)
        .maybeSingle();
      if (error) throw error;
      if (!data?.state) throw new Error("Your GM has not initialized the campaign yet. Ask them to open the GM Command Center and save the campaign once.");
      window.state = window.calloutsWithDefaults ? window.calloutsWithDefaults(data.state) : data.state;
      localStorage.setItem("calloutsCombatV1", JSON.stringify(window.state));
      if (typeof window.renderMissionEditor === "function") window.renderMissionEditor();
      window.render?.();
    }
  }

  async function loadOwnCharacter() {
    if (role !== "player") return;
    const { data, error } = await client.from("characters")
      .select("display_name,stats,hp,max_hp,focus,status")
      .eq("campaign_id", campaign.id)
      .eq("owner_id", session.user.id)
      .maybeSingle();
    if (error) throw error;
    if (data && window.state?.players?.[member.player_slot - 1]) {
      const p = window.state.players[member.player_slot - 1];
      const nextStatus = Array.isArray(data.status) ? data.status : [];
      if (previousOwnStatus !== null) {
        const added = nextStatus.filter(effect => !previousOwnStatus.includes(effect));
        const removed = previousOwnStatus.filter(effect => !nextStatus.includes(effect));
        if (added.length) { playerAlertText = `STATUS ALERT · ${added.join(", ")}${added.length===1?" has":" have"} been applied to your operative.`; try { if ("Notification" in window && Notification.permission === "granted") new Notification("M.O.N.A.R.C.H. Status Alert", { body: playerAlertText }); } catch (_) {} }
        else if (removed.length) playerAlertText = `STATUS UPDATE · ${removed.join(", ")} ${removed.length===1?"has":"have"} expired or been removed.`;
      }
      previousOwnStatus = [...nextStatus];
      p.name = data.display_name || p.name;
      p.stats = { ...DEFAULT_STATS, ...(data.stats || {}) };
      p.hp = Number(data.hp);
      p.maxHp = Number(data.max_hp);
      p.focus = Number(data.focus);
      p.status = nextStatus;
      localStorage.setItem("calloutsCombatV1", JSON.stringify(window.state));
      window.render?.();
      if (window.calloutsMulti?.getRole?.() === "player") window.calloutsMulti.refreshPlayerViews?.();
    }
  }

  async function syncCharacterRows() {
    const { data: members, error } = await client.from("campaign_members")
      .select("user_id,player_slot,role")
      .eq("campaign_id", campaign.id)
      .eq("role", "player");
    if (error) throw error;
    const rows = (members || []).filter(m => Number.isInteger(m.player_slot) && m.player_slot >= 1 && m.player_slot <= 4).map(m => {
      const p = window.state.players[m.player_slot - 1];
      return {
        campaign_id: campaign.id,
        owner_id: m.user_id,
        player_slot: m.player_slot,
        display_name: p.name,
        stats: p.stats,
        hp: p.hp,
        max_hp: p.maxHp,
        focus: p.focus,
        status: p.status,
        updated_at: new Date().toISOString()
      };
    });
    if (rows.length) {
      const { error: upsertError } = await client.from("characters").upsert(rows, { onConflict: "campaign_id,player_slot" });
      if (upsertError) throw upsertError;
    }
  }

  async function writeCloudState() {
    if (role !== "gm" || !campaign?.id || !window.state || applyingRemote) return;
    if (saveBusy) { savePending = true; return; }
    saveBusy = true;
    try {
      const fullState = JSON.parse(JSON.stringify(window.state));
      const now = new Date().toISOString();
      const { error: fullError } = await client.from("campaign_state").upsert({
        campaign_id: campaign.id, state: fullState, updated_at: now
      }, { onConflict: "campaign_id" });
      if (fullError) throw fullError;
      // Write character rows before broadcasting the shared snapshot so players
      // never process the campaign update before their character row is current.
      await syncCharacterRows();
      const { error: sharedError } = await client.from("campaign_shared_state").upsert({
        campaign_id: campaign.id, state: sharedSnapshotFromState(fullState), updated_at: now
      }, { onConflict: "campaign_id" });
      if (sharedError) throw sharedError;
      setConnection("GM SECURE LINK · SYNCED", true);
    } catch (error) {
      setConnection("SYNC ERROR · LOCAL BACKUP ACTIVE", false);
      console.error("Callouts cloud save failed:", error);
      message("syncStatus", `Cloud sync error: ${error.message}. Your local backup is still saved on this device.`, "error");
    } finally {
      saveBusy = false;
      if (savePending) {
        savePending = false;
        writeCloudState();
      }
    }
  }

  function queueCloudSave() {
    if (role !== "gm" || applyingRemote) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeCloudState, 550);
  }

  function applyRoleUI() {
    document.body.dataset.role = role;
    document.body.dataset.playerSlot = member.player_slot || "";
    const title = $("gmAccessIdentity");
    if (title) title.textContent = `${campaign.name} · ${session.user.email}`;
    const playerActionCard = $("playerActionCard");
    if (playerActionCard) playerActionCard.hidden = role !== "player";
    if (role === "player") {
      window.restrictPlayerCalculator?.();
      const ownLink = $("playerOwnCharacterLink");
      if (ownLink) ownLink.href = `#player-${member.player_slot}`;
      $("portalCombat").hidden = true;
      $("portalEdit").hidden = true;
      $("portalPlayers").innerHTML = `<span class="portal-self">YOUR SECURE PORTAL · OPERATIVE ${String(member.player_slot).padStart(2, "0")}</span>`;
    } else {
      $("portalCombat").hidden = false;
      $("portalEdit").hidden = false;
    }
  }

  async function createInvite(slot) {
    const button = document.querySelector(`[data-create-invite="${slot}"]`);
    if (button) button.disabled = true;
    try {
      const { data, error } = await client.rpc("create_player_invite", {
        p_campaign_id: campaign.id,
        p_player_slot: slot,
        p_expires_hours: 168
      });
      if (error) throw error;
      const code = typeof data === "string" ? data : data?.code || data?.[0]?.code;
      if (!code) throw new Error("The database did not return an invitation code.");
      const host = $(`inviteSlot${slot}`);
      host.innerHTML = `<div class="invite-code"><code>${esc(code)}</code><button class="btn secondary" type="button" data-copy-invite="${esc(code)}">COPY</button></div><p class="muted">Share this one-time code with Player ${slot}. It expires in 7 days.</p>`;
      host.querySelector("[data-copy-invite]").onclick = async () => {
        try { await navigator.clipboard.writeText(code); message("inviteStatus", `Player ${slot} invitation copied.`, "success"); }
        catch { message("inviteStatus", `Copy this code manually: ${code}`, "info"); }
      };
      message("inviteStatus", `Invitation created for Player ${slot}.`, "success");
    } catch (error) {
      message("inviteStatus", error.message || "Could not create invitation.", "error");
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function removePlayer(slot) {
    if (!confirm(`Remove the account assigned to Player ${slot}? This revokes access to this campaign and clears that player's private character data. Their login account and other campaigns are not deleted.`)) return;
    const button = document.querySelector(`[data-remove-player="${slot}"]`);
    if (button) button.disabled = true;
    try {
      const { error } = await client.rpc("remove_campaign_player", {
        p_campaign_id: campaign.id,
        p_player_slot: slot
      });
      if (error) throw error;
      message("inviteStatus", `Player ${slot} was removed. Generate a new invitation for the replacement account.`, "success");
      await renderInviteSlots();
    } catch (error) {
      message("inviteStatus", error.message || "Could not remove that player.", "error");
      if (button) button.disabled = false;
    }
  }

  async function renderInviteSlots() {
    const host = $("inviteSlots");
    if (!host) return;
    const { data: members, error } = await client.from("campaign_members")
      .select("player_slot,user_id")
      .eq("campaign_id", campaign.id)
      .eq("role", "player");
    if (error) throw error;
    const bySlot = new Map((members || []).map(m => [m.player_slot, m]));
    host.innerHTML = [1, 2, 3, 4].map(slot => {
      const joined = bySlot.has(slot);
      return `<div class="invite-slot"><div><b>PLAYER ${slot}</b><span class="pill ${joined ? "joined" : "pending"}">${joined ? "JOINED" : "EMPTY SLOT"}</span></div><div id="inviteSlot${slot}" class="invite-slot-result">${joined ? "Account connected." : "No account connected yet."}</div>${joined ? `<button class="btn danger" type="button" data-remove-player="${slot}">REMOVE PLAYER / FREE SLOT</button>` : `<button class="btn secondary" type="button" data-create-invite="${slot}">GENERATE INVITE</button>`}</div>`;
    }).join("");
    host.querySelectorAll("[data-create-invite]").forEach(button => button.addEventListener("click", () => createInvite(Number(button.dataset.createInvite))));
    host.querySelectorAll("[data-remove-player]").forEach(button => button.addEventListener("click", () => removePlayer(Number(button.dataset.removePlayer))));
  }

  async function submitPlayerAction() {
    if (role !== "player") return;
    const actionType = $("playerActionType").value;
    const text = $("playerActionText").value.trim();
    if (!text) return message("playerActionMessage", "Write a short description before submitting.", "error");
    const button = $("submitPlayerAction");
    button.disabled = true;
    try {
      const { error } = await client.from("player_actions").insert({
        campaign_id: campaign.id,
        player_id: session.user.id,
        action_type: actionType,
        payload: { message: text, player_slot: member.player_slot }
      });
      if (error) throw error;
      $("playerActionText").value = "";
      message("playerActionMessage", "Action submitted to the GM. It has not been applied to the encounter yet.", "success");
    } catch (error) {
      message("playerActionMessage", error.message || "Could not submit action.", "error");
    } finally {
      button.disabled = false;
    }
  }

  async function submitAdventureRequest(kind, partySize, description) {
    if (role !== "player") return { error: "Only player accounts can submit adventure requests." };
    try {
      const count = Math.max(1, Math.min(kind === "Solo Adventure" ? 1 : 4, Number(partySize) || 1));
      const { error } = await client.from("player_actions").insert({
        campaign_id: campaign.id,
        player_id: session.user.id,
        action_type: kind,
        payload: { message: description, player_slot: member.player_slot, party_size: count }
      });
      if (error) throw error;
      return { ok: true };
    } catch (error) { return { error: error.message || "Could not submit the adventure request." }; }
  }

  async function loadActionQueue() {
    if (role !== "gm") return;
    const { data, error } = await client.from("player_actions")
      .select("id,player_id,action_type,payload,status,created_at")
      .eq("campaign_id", campaign.id)
      .order("created_at", { ascending: false })
      .limit(40);
    if (error) throw error;
    latestActions = data || [];
    renderActionQueue();
  }

  function renderActionQueue() {
    const host = $("playerActionQueue");
    if (!host) return;
    const pending = latestActions.filter(action => action.status === "pending");
    host.innerHTML = pending.length ? pending.map(action => {
      const slot = action.payload?.player_slot ? ` · Operative ${action.payload.player_slot}` : "";
      const party = action.payload?.party_size ? ` · ${action.payload.party_size} operative${action.payload.party_size===1?"":"s"}` : "";
      return `<article class="action-request"><div class="row"><b>${esc(action.action_type)}${slot}${party}</b><span class="pill pending">PENDING</span></div><p>${esc(action.payload?.message || "No message attached.")}</p><div class="muted">${new Date(action.created_at).toLocaleString()}</div><div class="actions"><button class="btn green" data-action-status="approved" data-action-id="${esc(action.id)}">MARK APPROVED</button><button class="btn danger" data-action-status="rejected" data-action-id="${esc(action.id)}">REJECT</button></div></article>`;
    }).join("") : `<p class="muted">No pending player actions.</p>`;
    host.querySelectorAll("[data-action-status]").forEach(button => button.addEventListener("click", async () => {
      button.disabled = true;
      const { error } = await client.from("player_actions")
        .update({ status: button.dataset.actionStatus })
        .eq("id", button.dataset.actionId)
        .eq("campaign_id", campaign.id);
      if (error) { alert(`Could not update action: ${error.message}`); button.disabled = false; return; }
      await loadActionQueue();
    }));
  }

  async function applySharedState(remote) {
    if (role !== "player" || !remote?.state) return;
    applyingRemote = true;
    try {
      const safe = remote.state;
      window.state = window.calloutsWithDefaults ? window.calloutsWithDefaults(safe) : safe;
      await loadOwnCharacter();
      localStorage.setItem("calloutsCombatV1", JSON.stringify(window.state));
      window.renderMissionEditor?.();
      window.render?.();
      setConnection("OPERATIVE LINK · LIVE", true);
    } catch (error) {
      console.error("Could not apply live campaign update:", error);
      setConnection("LIVE UPDATE ERROR", false);
    } finally {
      applyingRemote = false;
    }
  }

  function subscribeRealtime() {
    if (realtimeChannel) client.removeChannel(realtimeChannel);
    if (actionChannel) client.removeChannel(actionChannel);
    if (membershipChannel) client.removeChannel(membershipChannel);
    if (characterChannel) client.removeChannel(characterChannel);
    realtimeChannel = client.channel(`callouts-shared-${campaign.id}`)
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: role === "gm" ? "campaign_state" : "campaign_shared_state",
        filter: `campaign_id=eq.${campaign.id}`
      }, payload => {
        if (role === "player") applySharedState(payload.new);
        else setConnection("GM LINK · REMOTE STATE CHANGED", true);
      })
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "campaign_shared_state",
        filter: `campaign_id=eq.${campaign.id}`
      }, payload => { if (role === "player") applySharedState(payload.new); })
      .subscribe(status => {
        if (status === "SUBSCRIBED") setConnection(role === "gm" ? "GM SECURE LINK · LIVE" : "OPERATIVE LINK · LIVE", true);
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setConnection("LIVE LINK INTERRUPTED", false);
      });
    if (role === "player") {
      characterChannel = client.channel(`callouts-character-${session.user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "characters", filter: `owner_id=eq.${session.user.id}` }, () => loadOwnCharacter().catch(error => console.error("Character status update failed:", error)))
        .subscribe();
    }
    if (role === "gm") {
      actionChannel = client.channel(`callouts-actions-${campaign.id}`)
        .on("postgres_changes", {
          event: "*", schema: "public", table: "player_actions",
          filter: `campaign_id=eq.${campaign.id}`
        }, () => loadActionQueue().catch(error => console.error(error)))
        .subscribe();
      membershipChannel = client.channel(`callouts-members-${campaign.id}`)
        .on("postgres_changes", {
          event: "INSERT", schema: "public", table: "campaign_members",
          filter: `campaign_id=eq.${campaign.id}`
        }, () => renderInviteSlots().catch(error => console.error(error)))
        .subscribe();
    }
  }

  async function init() {
    if (!CONFIG.url || !CONFIG.publishableKey || !window.supabase?.createClient) {
      setConnection("SUPABASE CONFIGURATION ERROR", false);
      showGate("auth");
      return;
    }
    client = window.supabase.createClient(CONFIG.url, CONFIG.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    $("authForm").addEventListener("submit", submitAuth);
    $("authModeToggle").addEventListener("click", () => setAuthMode(authMode === "signin" ? "signup" : "signin"));
    $("createCampaignButton").addEventListener("click", createCampaign);
    $("joinCampaignButton").addEventListener("click", joinCampaign);
    $("signOutButton").addEventListener("click", signOut);
    $("signOutButtonMembership").addEventListener("click", signOut);
    $("submitPlayerAction").addEventListener("click", submitPlayerAction);
    setAuthMode("signin");

    const { data: { session: currentSession }, error } = await client.auth.getSession();
    if (error) throw error;
    session = currentSession;
    client.auth.onAuthStateChange((_event, newSession) => {
      session = newSession;
      showSignedInControls();
      if (!newSession) {
        role = null; member = null; campaign = null;
        document.body.removeAttribute("data-role");
        showGate("auth");
        setConnection("SIGN IN REQUIRED", false);
        window.dispatchEvent(new CustomEvent("callouts:signedout"));
      }
    });
    if (session) await resolveMembership();
    else {
      showGate("auth");
      setConnection("SIGN IN REQUIRED", false);
    }
  }

  window.calloutsMulti = {
    init,
    onLocalSave() {
      if (applyingRemote) return;
      if (role === "gm") queueCloudSave();
    },
    getRole: () => role,
    getPlayerSlot: () => member?.player_slot || null,
    isReady: () => !!(client && session && member && campaign),
    getCampaign: () => campaign,
    getContext: () => ({ client, session, member, campaign, role }),
    submitAdventureRequest,
    getPlayerAlert: () => playerAlertText,
    refreshPlayerViews: () => { window.render?.(); }
  };
})();
