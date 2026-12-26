import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

const start = () => createRoot(document.getElementById("root")!).render(<App />);
// Load local fonts before CanvasTexture course signage draws its permanent
// pixels; otherwise first-load labels can differ from the subsequent levels.
if (document.fonts) {
  Promise.allSettled([
    document.fonts.load('700 24px "Fredoka"'),
    document.fonts.load('600 16px "Nunito"'),
  ]).then(start);
} else start();
