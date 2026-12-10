import { loadBuiltFrontend } from "./server/assets.ts";
import { serve } from "./server/http.ts";

const { page, assets } = await loadBuiltFrontend();

serve(page, assets);
