import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfigSchema } from "./schemas/supabase-config-schema";

let supabaseClient: SupabaseClient | undefined;

export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) return supabaseClient;

  const config = supabaseConfigSchema.parse(import.meta.env);
  supabaseClient = createClient(config.VITE_SUPABASE_URL, config.VITE_SUPABASE_ANON_KEY);
  return supabaseClient;
}
