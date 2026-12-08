/* M.O.N.A.R.C.H. Nexus Table — route-safe navigation into existing modules. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const nodes = {
    worlds:{title:"Universal Portals",tag:"WORLD FORGE // MULTIVERSE",symbol:"✧",description:"Explore known universes, inspect worlds, and prepare the foundations for galaxy and planet creation. The existing Universe Portal remains connected while the full World Forge is developed.",destination:"universes",action:"OPEN UNIVERSE PORTAL"},
    missions:{title:"Mission Operations",tag:"DEPLOYMENT // OPERATIONS",symbol:"⌖",description:"Review mission assignments, objectives, deployment information, and active operations using the existing Mission Control systems.",destination:"missions",action:"OPEN MISSION CONTROL"},
    personnel:{title:"Personnel Division",tag:"OPERATIVES // ALLIES",symbol:"♙",description:"Access operative dossiers, team resources, allies, and character progression. Future personnel facilities will grow from this cluster.",destination:"roster",action:"OPEN PERSONNEL DOSSIERS"},
    arsenal:{title:"Armory & Threat Intelligence",tag:"EQUIPMENT // THREAT INDEX",symbol:"⚔",description:"Inspect registered threats and GM-authored equipment, abilities, armor, weapons, and transformations. Existing inventory and encounter systems stay intact.",destination:"threats",action:"OPEN THREAT DATABASE"},
    citadel:{title:"Citadel Headquarters",tag:"HEADQUARTERS // UNDER CONSTRUCTION",symbol:"⌂",description:"The Citadel will become the central headquarters for quarters, medical care, training, commerce, research, recreation, and command facilities. This destination is reserved for its next build milestone.",destination:"expansion",action:"OPEN CURRENT EXPANSION SYSTEMS"},
    chronicle:{title:"M.O.N.A.R.C.H. Living Chronicle",tag:"STORY NETWORK // UNDER CONSTRUCTION",symbol:"◈",description:"The Chronicle is planned as the campaign's in-app roleplay and story archive, with mission rooms, character conversations, NPC communications, and GM-managed world events.",destination:"dashboard",action:"RETURN TO COMMAND CENTER"}
  };
  function selectNode(key){
    const item=nodes[key]; if(!item)return;
    document.querySelectorAll(".nexus-node").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.node===key)));
    const role=window.calloutsMulti?.getRole?.();
    const slot=window.calloutsMulti?.getPlayerSlot?.();
    const playerDestinations={worlds:"player-home",missions:"adventures",personnel:slot?("player-"+slot):"player-home",arsenal:"threats",citadel:"player-home",chronicle:"player-home"};
    const destination=role==="player"?(playerDestinations[key]||"player-home"):item.destination;
    const symbol=$("nexusDetailSymbol"),tag=$("nexusDetailTag"),title=$("nexusDetailTitle"),copy=$("nexusDetailCopy"),action=$("nexusDetailAction");
    if(!symbol||!tag||!title||!copy||!action)return;
    symbol.textContent=item.symbol;tag.textContent=item.tag;title.textContent=item.title;copy.textContent=item.description;
    action.textContent=role==="player"?(key==="arsenal"?"OPEN THREAT DATABASE":key==="personnel"?"OPEN MY CHARACTER":"OPEN PLAYER HUB"):item.action;
    action.href="#"+destination;
  }
  function init(){
    document.querySelectorAll(".nexus-node").forEach(button=>button.addEventListener("click",()=>selectNode(button.dataset.node)));
    selectNode("worlds");
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
  window.calloutsNexus={selectNode};
})();
