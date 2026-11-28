import { createClient } from "@supabase/supabase-js";

// Solo se usa desde las rutas del servidor (/api/...); la llave no llega al navegador.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error("Faltan las variables de Supabase en .env.local");
}

export const supabase = createClient(url, key);