import { mount } from "svelte";
import "./app.css";
import App from "./App.svelte";
import { applyTheme, loadTheme } from "./theme";

// Before anything is drawn, so that the other theme is never seen.
applyTheme(loadTheme());
mount(App, { target: document.body });
