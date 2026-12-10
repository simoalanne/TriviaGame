import { serve } from "./http.ts";
import { loadBuiltFrontend } from "./page/built.ts";

const { page, assets } = await loadBuiltFrontend();

serve(page, assets);
