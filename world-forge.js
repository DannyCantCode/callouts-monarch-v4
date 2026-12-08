(() => {
"use strict";
const $=id=>document.getElementById(id),esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const TYPES=[["universe","Universe"],["galaxy","Galaxy"],["solar_system","Solar System"],["planet","Planet"]],SYMBOL={universe:"✧",galaxy:"✺",solar_system:"☼",planet:"◉"};
let ctx=null,worlds=[],selected=null,channel=null,busy=false;
const gm=()=>ctx?.role==="gm",label=t=>TYPES.find(x=>x[0]===t)?.[1]||t;
function note(msg,kind){const e=$("worldForgeMessage");if(e){e.textContent=msg;e.className="auth-message "+(kind||"info");e.hidden=!msg;}}
function parentType(t){return {universe:null,galaxy:"universe",solar_system:"galaxy",planet:"solar_system"}[t];}
function children(id){return worlds.filter(w=>w.parent_id===id).flatMap(w=>[w.id,...children(w.id)]);}
function rows(parent,depth){return worlds.filter(w=>w.parent_id===parent).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(w=>[{w,depth},...rows(w.id,depth+1)]);}
function render(){
 const host=$("worldForgeTree");if(!host)return;const list=rows(null,0);
 host.innerHTML=list.length?list.map(x=>'<button class="worldforge-entry" data-world-id="'+esc(x.w.id)+'" aria-pressed="'+(x.w.id===selected)+'"><span style="width:'+(x.depth*14)+'px"></span><span>'+SYMBOL[x.w.world_type]+'</span><span class="entry-main"><span class="entry-name">'+esc(x.w.name)+'</span><span class="entry-meta">'+label(x.w.world_type)+' · '+(x.w.visibility==="public"?"PLAYER ATLAS":"GM CLASSIFIED")+'</span></span></button>').join(""):'<div class="worldforge-empty">No worlds charted yet. Create your first universe.</div>';
 host.querySelectorAll("[data-world-id]").forEach(b=>b.onclick=()=>{selected=b.dataset.worldId;render();});
 const type=$("worldForgeType")?.value||"universe",pt=parentType(type),parent=$("worldForgeParent");
 if(parent){const options=pt?worlds.filter(w=>w.world_type===pt):[];parent.innerHTML=pt?options.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join(""):'<option value="">Top-level universe</option>';if(pt&&!options.length)parent.innerHTML='<option value="">Create a '+label(pt)+' first</option>';parent.disabled=!pt;}
 const create=$("worldForgeCreate");if(create)create.disabled=!gm()||!!(pt&&!worlds.some(w=>w.world_type===pt));
 const w=worlds.find(x=>x.id===selected),detail=$("worldForgeDetails");
 if(detail)detail.innerHTML=!w?'<div class="worldforge-empty">Select a world to inspect its intelligence.</div>':'<h4>'+SYMBOL[w.world_type]+' '+esc(w.name)+'</h4><span class="worldforge-pill">'+label(w.world_type)+'</span><span class="worldforge-pill">'+(w.visibility==="public"?"PLAYER VISIBLE":"GM CLASSIFIED")+'</span><p>'+esc(w.summary)+'</p><p>'+esc(w.lore)+'</p><div>'+Object.entries(w.properties||{}).map(([k,v])=>'<span class="worldforge-pill">'+esc(k.replaceAll("_"," "))+': '+esc(v)+'</span>').join("")+'</div>'+(gm()?'<div class="worldforge-actions"><button class="btn secondary" id="worldForgeVisibility">'+(w.visibility==="public"?"MAKE CLASSIFIED":"RELEASE TO PLAYER ATLAS")+'</button><button class="btn danger" id="worldForgeDelete">DELETE WORLD & DESCENDANTS</button></div>':"");
 $("worldForgeVisibility")?.addEventListener("click",()=>changeVisibility(w));$("worldForgeDelete")?.addEventListener("click",()=>deleteWorld(w));
}
function seed(){return "MONARCH-"+Array.from(crypto.getRandomValues(new Uint32Array(2))).join("-");}
function choose(s,a,n){let h=0;for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return a[Math.abs((h+n*7919)%a.length)];}
function generate(){
 const s=seed(),name=$("worldForgeName").value.trim()||choose(s,["Aurelia","Vesper","Nymora","Kharon","Eidolon","Velis","Orthea","Caelum"],3),biome=$("worldForgeBiome").value,atmo=$("worldForgeAtmosphere").value,gravity=$("worldForgeGravity").value,civ=$("worldForgeCivilization").value,threat=$("worldForgeThreat").value,res=choose(s,["Rare minerals","Aether crystals","Organic compounds","Ancient technology","Energy-rich deposits","Dimensional matter"],1),moons=choose(s,["No moons","One moon","Two moons","Three moons","Captured asteroid moon"],2);
 $("worldForgeName").value=name;$("worldForgeSummary").value=name+" is a "+biome.toLowerCase()+" world with "+atmo.toLowerCase()+" and "+gravity.toLowerCase()+" gravity.";
 $("worldForgeLore").value="WORLD INTELLIGENCE // "+name.toUpperCase()+"\n\nEnvironment: "+biome+". Atmosphere: "+atmo+". Gravity: "+gravity+".\nCivilization: "+civ+". Threat assessment: "+threat+".\nResources: "+res+". Orbital feature: "+moons+".\n\nSurvey signature generated from seed "+s+". Inhabitants, landmarks, hazards, and mission opportunities require GM review before becoming campaign canon.";
 $("worldForgeSeed").value=s;$("worldForgeResources").value=res;$("worldForgeMoons").value=moons;note("Planet profile generated. Review and edit before saving.","success");
}
async function load(){
 ctx=window.calloutsMulti?.getContext?.();if(!ctx?.client||!ctx?.campaign?.id)return;
 try{const r=await ctx.client.from("campaign_worlds").select("*").eq("campaign_id",ctx.campaign.id).order("created_at");if(r.error)throw r.error;worlds=r.data||[];render();if(channel)ctx.client.removeChannel(channel);channel=ctx.client.channel("world-forge-"+ctx.campaign.id).on("postgres_changes",{event:"*",schema:"public",table:"campaign_worlds",filter:"campaign_id=eq."+ctx.campaign.id},async()=>{const q=await ctx.client.from("campaign_worlds").select("*").eq("campaign_id",ctx.campaign.id).order("created_at");if(!q.error){worlds=q.data||[];render();}}).subscribe();
 }catch(e){note(e.message+" — Apply WORLD_FORGE_MIGRATION.sql in Supabase, then reload.","error");}
 $("worldForgeType")?.addEventListener("change",()=>{$("worldForgePlanetOptions").hidden=$("worldForgeType").value!=="planet";render();});
 $("worldForgeGenerate")?.addEventListener("click",generate);$("worldForgeCreate")?.addEventListener("click",createWorld);
}
async function createWorld(){
 if(!gm()||busy)return;const type=$("worldForgeType").value,name=$("worldForgeName").value.trim(),parent=$("worldForgeParent").value||null;
 if(!name)return note("Enter a designation first.","error");if(parentType(type)&&!parent)return note("Create or select its parent location first.","error");
 const props=type==="planet"?{biome:$("worldForgeBiome").value,atmosphere:$("worldForgeAtmosphere").value,gravity:$("worldForgeGravity").value,civilization:$("worldForgeCivilization").value,threat:$("worldForgeThreat").value,resources:$("worldForgeResources").value,moons:$("worldForgeMoons").value}:{};
 busy=true;render();
 try{const row={campaign_id:ctx.campaign.id,parent_id:parent,world_type:type,name,summary:$("worldForgeSummary").value.trim(),lore:$("worldForgeLore").value.trim(),properties:props,generation_seed:$("worldForgeSeed").value||"",visibility:$("worldForgeVisibilitySelect").value,created_by:ctx.session.user.id};const r=await ctx.client.from("campaign_worlds").insert(row).select("*").single();if(r.error)throw r.error;worlds.push(r.data);selected=r.data.id;note(label(type)+" charted successfully.","success");$("worldForgeName").value="";$("worldForgeSummary").value="";$("worldForgeLore").value="";$("worldForgeSeed").value="";
 }catch(e){note(e.message,"error");}finally{busy=false;render();}
}
async function changeVisibility(w){if(!gm())return;const visibility=w.visibility==="public"?"gm_only":"public",r=await ctx.client.from("campaign_worlds").update({visibility,updated_at:new Date().toISOString()}).eq("id",w.id).select("*").single();if(r.error)return note(r.error.message,"error");worlds=worlds.map(x=>x.id===w.id?r.data:x);render();note("World visibility updated.","success");}
async function deleteWorld(w){if(!gm()||!confirm("Delete "+w.name+" and every galaxy, system, and planet beneath it? This cannot be undone."))return;const ids=[w.id,...children(w.id)],r=await ctx.client.from("campaign_worlds").delete().in("id",ids);if(r.error)return note(r.error.message,"error");worlds=worlds.filter(x=>!ids.includes(x.id));selected=null;render();note("World branch deleted.","success");}
window.addEventListener("callouts:ready",load);window.addEventListener("callouts:signedout",()=>{if(channel&&ctx?.client)ctx.client.removeChannel(channel);ctx=null;worlds=[];selected=null;channel=null;});if(window.calloutsMulti?.getContext?.()?.campaign)setTimeout(load,0);
})();