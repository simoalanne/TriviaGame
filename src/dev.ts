import page from "./client/index.html";
import { serve } from "./server/http.ts";

serve(page, {}, true);
