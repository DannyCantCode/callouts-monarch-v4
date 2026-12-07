CALLOUTS | M.O.N.A.R.C.H. COMMAND CENTER — V4 MULTIPLAYER BETA

WHAT IS INCLUDED
- Preserves the V3 M.O.N.A.R.C.H. dashboard, GM Command Center, Mission Control, Universe Selection Portal, Threat Database, four Player Portals and original combat calculator.
- Supabase email/password authentication.
- GM campaign creation and one-time, seven-day player invitation codes for four player slots.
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

REQUIRED SUPABASE SETUP
1. Your original V3 database setup should already have created: campaigns, campaign_members, characters, campaign_state, player_actions, plus the is_campaign_member/is_campaign_gm functions and campaign creator trigger.
2. In Supabase > SQL Editor, run V4_MULTIPLAYER_MIGRATION.sql. This adds campaign_shared_state, secure invitation-code functions, player invite records, and the GM-only policy for the full private campaign snapshot. It does not delete campaign or character rows.
3. In Authentication > Providers, ensure Email is enabled and email signups are allowed. Decide whether to require email confirmation. If enabled, each user must confirm their email before signing in.
4. In Authentication > URL Configuration, add your Netlify production URL and any Netlify preview URL you will use to the allowed redirect URLs. For this site, add: https://magical-brioche-287acb.netlify.app/**

FIRST LOGIN / PLAYER ONBOARDING
1. Deploy this V4 folder to a Netlify preview or a separate test site first.
2. Open the preview and create your GM account with your email and a strong unique password. If email confirmation is enabled, confirm the email and sign in.
3. Choose CREATE A NEW GM CAMPAIGN. The account that creates the campaign becomes its GM.
4. In GM Command Center > Player Access / Invitations, generate one invite for each of the four player slots.
5. Give each player their own invite code privately. Each player creates their own account on their own device, confirms email if required, signs in, and redeems their assigned code.
6. The GM screen updates when player accounts join. Test with one player before inviting all four.

SECURITY NOTES
- supabase-config.js contains the Supabase project URL and publishable key. A publishable/anon key is intended for browser use; it is not a secret. Database Row Level Security is essential.
- NEVER put a Supabase service_role or secret key in this project, Netlify frontend environment, or a browser file.
- Do not share invitation codes publicly. They are one-time and expire after seven days.
- The migration removes the prior broad policy allowing every campaign member to read campaign_state. Players instead read the sanitized campaign_shared_state table. This protects private GM threat notes.

DEPLOYMENT
- Keep the original V3 ZIP as a rollback backup.
- Extract this ZIP and upload the extracted folder to a Netlify preview/deploy first. Do not overwrite production until the migration has run and login + invite tests pass.
- The service worker cache is versioned V4. After publishing an approved V4 deploy, close the old installed PWA and reopen the site online so it fetches the updated shell.

TROUBLESHOOTING
- "Could not find the function create_player_invite/redeem_player_invite": run V4_MULTIPLAYER_MIGRATION.sql in the correct Supabase project.
- "Invalid API key" or configuration error: check supabase-config.js and ensure only the project's publishable key is used.
- Email signup says to check inbox: confirm the message, then return and sign in.
- Player cannot see a campaign: confirm the GM generated a slot-specific code and that the player redeemed it while signed in.
- If any permission error occurs, do not disable Row Level Security. Send the exact error for review.
