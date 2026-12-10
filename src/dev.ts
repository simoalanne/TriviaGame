import { serve } from "./http.ts";
import page from "./page/index.html";

serve(page, {}, true);
