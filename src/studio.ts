import { createApp } from "vue";
import { createPinia } from "pinia";
import "@fontsource-variable/inter";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "./style.css";
import App from "./Root.vue";
createApp(App).use(createPinia()).mount("#app");
