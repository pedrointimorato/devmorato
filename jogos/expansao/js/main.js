import { debugState, mount } from "./ui.js";

const root = document.getElementById("app");
mount(root);

window.__expansao = {
  get state() {
    return debugState();
  },
};
