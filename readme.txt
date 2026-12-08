CALLOUTS | M.O.N.A.R.C.H. COMMAND CENTER — V4 MULTIPLAYER BETA

WHAT IS INCLUDED
- Preserves the V3 M.O.N.A.R.C.H. dashboard, GM Command Center, Mission Control, Universe Selection Portal, Threat Database, four Player Portals and original combat calculator.
- Supabase email/password authentication.
- GM campaign creation is protected by a private server-side GM master password.
- One-time, seven-day player invitation codes for four player slots; players cannot create campaigns or self-assign the GM role.
- Separate GM-only campaign snapshot and player-safe shared snapshot.
- Player accounts can read only their own character row and submit action requests to the GM.
- GM can view/review player action requests and control campaign state.
- Realtime subscriptions for shared state, player action requests and player joins.
- Browser local storage remains as a local cache/backup. The GM's cloud snapshot is authoritative for this beta.

IMPORTANT: THIS IS A MULTIPLAYER BETA, NOT A FINISHED VIRTUAL TABLETOP
- Players submit declared actions to the GM. A submitted or approved action does not automatically roll dice, apply damage, change HP, or resolve the combat rules.
- The GM continues to control the encounter and edit the shared character/combat state.
- The database uses Row Level Security. GM-only Threat Database content is stored in the GM-only campaign_state row and is deliberately excluded from campaign_shared_state.
- Only one active campaign membership per account is supported in this release.
- The project has not been deployed to your Netlify site by this ZIP. Test it as a separate deploy/preview first.

REQUIRED SUPABASE SETUP — IMPORTANT ORDER
1. Your original V3 database setup should already have created: campaigns, campaign_members, characters, campaign_state, player_actions, plus the is_campaign_member/is_campaign_gm functions and campaign creator trigger.
2. Run V4_MULTIPLAYER_MIGRATION.sql in Supabase > SQL Editor first. It adds shared state and invitation functions.
3. Deploy the Edge Function in supabase/functions/create-gm-campaign/index.ts. In Supabase Dashboard > Edge Functions, create a function named exactly create-gm-campaign and deploy the supplied index.ts code. Keep JWT verification enabled.
4. In Supabase > Edge Functions > Secrets, add GM_MASTER_PASSWORD with the GM password you chose in your private setup. Do not put this password in any website file, GitHub repository, Netlify frontend variable, or message to players. Supabase supplies the standard SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY function environment values. Never expose the service-role key.
5. ONLY AFTER the function is deployed and its GM_MASTER_PASSWORD secret is set, run GM_PASSWORD_MIGRATION.sql in Supabase > SQL Editor. This removes browser-side campaign INSERT access, so direct campaign creation is blocked and the password-checked server function is the only intended creation path. Existing campaigns and memberships are not deleted.
6. In Authentication > Providers, ensure Email is enabled and email signups are allowed. Email confirmation may remain enabled.
7. In Authentication > URL Configuration, add your Netlify production URL and any preview URL to allowed redirects, for example: https://callouts-monarch-v4-fbik.netlify.app/**

GM / PLAYER ACCESS
1. Every person creates or signs into their own email account. Signup alone never grants GM access.
2. The GM signs in, enters the private GM master password in the GM campaign creation box, and creates the campaign. The server verifies the password and creates the campaign for that signed-in user.
3. The GM generates one invitation for each of the four player slots.
4. Players sign in with their own accounts and redeem only the invitation supplied to them. They cannot become GM by being first to sign up or by entering the player invitation flow.
5. If the GM password is wrong or the Edge Function is not configured, campaign creation is rejected; do not restore direct INSERT permissions as a workaround.

FIRST LOGIN / PLAYER ONBOARDING
1. Deploy this V4 folder to a Netlify preview or a separate test site first.
2. Open the preview and create your own account with your email. Signup does not grant GM privileges.
3. Sign in, enter the private GM master password, and create the campaign.
4. In GM Command Center > Player Access / Invitations, generate one invite for each of the four player slots.
5. Give each player their own invite code privately. Each player creates their own account on their own device, confirms email if required, signs in, and redeems their assigned code.
6. Test with one player before inviting all four.

SECURITY NOTES
- supabase-config.js contains the Supabase project URL and publishable key. A publishable/anon key is intended for browser use; it is not a secret. Database Row Level Security is essential.
- NEVER put a Supabase service_role or secret key in this project, Netlify frontend environment, or a browser file. The GM master password is stored only as the Edge Function secret GM_MASTER_PASSWORD; it is not included in this ZIP or frontend code.
- Do not share invitation codes publicly. They are one-time and expire after seven days.
- The V4 migration removes the prior broad policy allowing every campaign member to read campaign_state. Players instead read the sanitized campaign_shared_state table. This protects private GM threat notes.

DEPLOYMENT
- Keep the original V3 ZIP as a rollback backup.
- Extract this ZIP and upload the extracted folder to a Netlify preview/deploy first. Do not overwrite production until the migration has run and login + invite tests pass.
- The service worker cache is versioned V4. After publishing an approved V4 deploy, close the old installed PWA and reopen the site online so it fetches the updated shell.

TROUBLESHOOTING
- "Could not find the function create_player_invite/redeem_player_invite": run V4_MULTIPLAYER_MIGRATION.sql in the correct Supabase project.
- "Invalid API key" or configuration error: check supabase-config.js and ensure only the project's publishable key is used.
- Email signup says to check inbox: confirm the message, then return and sign in.
- Player cannot see a campaign: confirm the GM generated a slot-specific code and that the player redeemed it while signed in.
- If any permission error occurs, do not disable Row Level Security or re-grant campaign INSERT to browser users. Check the Edge Function deployment, its GM_MASTER_PASSWORD secret, and the order of SQL migrations.


PLAYER HUB EXPANSION (V4 PLAYER FEATURES)
----------------------------------------
Player navigation now includes Command Center, Home Hub, Threat Database, Team Resources, Combat Calculator, Solo, and Team. Player accounts can only open their own operative portal; the GM Command Center and GM editing areas remain unavailable to player accounts.

Threat intelligence is shared only when the GM marks an entry as “Visible to players (discovered information)”. Unreleased entries and notes stay in the GM snapshot.

Solo and Team pages submit adventure requests to the existing GM action queue. Team requests support 2, 3, or 4 operatives. Requests do not automatically create or launch adventures; the GM reviews and authorizes them.

Personal status alerts update in-app when the GM changes the player’s status effects. Live character status alerts require the additional PLAYER_FEATURES_MIGRATION.sql migration so Supabase Realtime can publish character-row updates.

SUPABASE STEP FOR PLAYER STATUS ALERTS
--------------------------------------
After deploying these files, run PLAYER_FEATURES_MIGRATION.sql once in the Supabase SQL Editor. It only adds the existing characters table to the Supabase Realtime publication; it does not change table data or row-level security. Do not rerun the older multiplayer or GM password migrations.

M.O.N.A.R.C.H. EXPANSION — ALLIES, TRANSFORMATIONS, MUSIC & ADVENTURES
---------------------------------------------------------------------
This expansion builds on the working V4 Player Hub. It adds:
- Private Personal Allies Index rows per operative. Only the assigned player and GM can read them. GM assigns allies from the initial roster (David Martinez, Rebecca, Sophia, John, Hinata) or types additional names. Relationship scores are 1–100 with descriptive relationship tiers.
- A separate campaign-wide Team Allies index visible to all members.
- GM-assigned transformations per operative, with STR/AGI/INT/WIL/CTL bonuses, temporary HP/Focus bonuses, title color, font, glow, and GM-recorded requirements. Base stats remain unchanged; active attribute bonuses are applied to the existing attack/initiative modifier calculations.
- Private MP3 campaign library in Supabase Storage (25 MB per track). GM assigns main-menu music, individual tab music, and event music. Tab music is local to each player's own navigation; event music (battle, boss phases, transformation, ultimate, convergence, victory, defeat) is synchronized campaign-wide.
- Per-device Audio On/Off and volume controls. Each player must enable audio once in their browser. This is required by iOS/Safari autoplay restrictions; muted/disabled players do not affect other players.
- A first playable adventure loop: GM launches an adventure with exploration/combat/boss scenes, appends scenes, advances the story, reviews player decisions, and records rewards/injuries/persistent consequences. Players assigned to the adventure see scenes and shared team decisions and can submit choices. Existing combat calculator, turn controls, status effects, and boss phase tools remain the GM's resolution tools; this is not yet a fully automated virtual tabletop.

REQUIRED EXPANSION DATABASE MIGRATION
-------------------------------------
1. Keep the existing V4 database and all existing migrations. Do not drop tables, reset the project, disable RLS, or rerun old setup migrations.
2. In Supabase Dashboard > SQL Editor, run MONARCH_EXPANSION_MIGRATION.sql once, after V4_MULTIPLAYER_MIGRATION.sql, GM_PASSWORD_MIGRATION.sql, and PLAYER_FEATURES_MIGRATION.sql have already been applied.
3. The expansion migration creates campaign-scoped tables and a private Storage bucket named monarch-campaign-music. It adds RLS policies and realtime publication entries. It does not delete or rewrite existing campaigns, memberships, characters, or campaign snapshots.
4. Only after the SQL migration succeeds, upload the updated website files from this ZIP to the existing GitHub repository root and let Netlify redeploy.
5. Test with the GM account first. Open M.O.N.A.R.C.H. Expansion, assign one test ally and one transformation, upload a short MP3, assign it to Home Hub and the Transformation event, and save. Then test with one player account before inviting everyone.
6. On each player device, tap Audio: Off once to enable playback. Each player's volume setting is independent. The GM's event music then synchronizes to connected players who have enabled audio.

IMPORTANT LIMITS / SAFE OPERATION
---------------------------------
- MP3s are stored in a private campaign-scoped Supabase Storage bucket, not in the website ZIP. Uploading music does not require a Netlify redeploy.
- Main-menu and tab music follow each individual player's current page. GM-triggered event music overrides tab music for the campaign until the GM stops it; then each player returns to the music assigned to their current page.
- iOS/Safari may block autoplay until the player taps the Audio control. This is a browser restriction, not a campaign permission issue.
- The adventure engine currently supports scenes, choices, GM scene advancement, shared decisions, and recorded outcomes. The GM still resolves dice, combat, damage, status effects, and character changes with the existing campaign tools.
- Personal ally relationship data is not written into campaign_shared_state. Players cannot directly edit their ally scores or transformation definitions.
- Keep a copy of the previous working V4 deployment and the current ZIP as rollback backups. If the SQL migration reports an error, stop before deploying and share the exact error; do not disable Row Level Security as a workaround.
