import { isSupabaseConfigured } from "@/lib/supabase/server";
import type { DevverseStore } from "./interface";
import { LocalEncryptedStore } from "./local-store";
import { SupabaseStore } from "./supabase-store";

let singletonLocalStore: LocalEncryptedStore | null = null;
let singletonSupabaseStore: SupabaseStore | null = null;

export function resolveStorageMode(): "supabase" | "local" {
  const configuredMode = process.env.DEVVERSE_STORAGE_MODE;
  if (configuredMode === "supabase" && isSupabaseConfigured()) {
    return "supabase";
  }
  if (!configuredMode && isSupabaseConfigured()) {
    return "supabase";
  }
  return "local";
}

export function getStore(): DevverseStore {
  if (resolveStorageMode() === "supabase") {
    if (!singletonSupabaseStore) {
      singletonSupabaseStore = new SupabaseStore();
    }
    return singletonSupabaseStore;
  }
  if (!singletonLocalStore) {
    singletonLocalStore = new LocalEncryptedStore();
  }
  return singletonLocalStore;
}
