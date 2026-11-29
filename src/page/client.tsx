import { hydrateRoot } from "react-dom/client";

import { GameRoot, type GameProps } from "./game.tsx";

const app = document.getElementById("app");
const props = document.getElementById("props")?.textContent;
if (app && props) hydrateRoot(app, <GameRoot {...(JSON.parse(props) as GameProps)} />);
