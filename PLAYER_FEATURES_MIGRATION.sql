-- CALLOUTS PLAYER FEATURES: enable live personal character/status updates.
-- Run once in the Supabase SQL Editor after deploying the updated app.
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.characters;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
