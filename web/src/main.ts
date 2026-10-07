import { mount } from "svelte";
import "@alllexey/ui/css";
import "./lib/icons";
import "./lib/theme";
import App from "./App.svelte";

mount(App, { target: document.getElementById("app")! });
