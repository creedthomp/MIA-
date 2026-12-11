import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type FunctionResult = { error?: string; [key: string]: unknown };

// Calls an edge function. Our functions answer refusals with a 4xx and
// `{ error }`; supabase-js hides that body behind a generic "non-2xx" error,
// so unwrap it here and hand the server's own message back as data.error.
export async function invokeFunction(
  name: string,
  body: Record<string, unknown>,
): Promise<{ data: FunctionResult | null; error: Error | null }> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as FunctionResult | null;
    return parsed?.error ? { data: parsed, error: null } : { data: null, error };
  }
  return { data: (data as FunctionResult | null) ?? null, error: error ?? null };
}
