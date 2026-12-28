import { mount } from "svelte";
import "./app.css";
import App from "./App.svelte";
import { busy } from "./idle";
import { applyAccent, applyTheme, loadAccent, loadTheme } from "./theme";

// Before anything is drawn, so that the other theme is never seen.
applyTheme(loadTheme());
applyAccent(loadAccent());
mount(App, { target: document.body });

// Scrolling, typing and the pointer put a collection off; so does what a terminal receives.
for (const type of ["keydown", "pointerdown", "pointermove", "wheel", "scroll", "input", "resize"]) {
  addEventListener(type, busy, { capture: true, passive: true });
}
