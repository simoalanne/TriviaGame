import { serve } from "./app.ts";
import { loadBuiltFrontend } from "./page/built.ts";

const { page, assets } = await loadBuiltFrontend();

serve(page, assets);
