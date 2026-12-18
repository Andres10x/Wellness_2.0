import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHashHistory } from "vue-router";
import "@fontsource-variable/inter";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "./theme.css";
import Account from "./Account.vue";
import Tree from "./Tree.vue";
import Records from "./Records.vue";
import { cloud } from "../cloud";
// Let Supabase consume the confirmation fragment before hash routing starts.
async function start() {
  await cloud?.auth.getSession();
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: "/", component: Tree },
      { path: "/profile", component: () => import("./MyProfile.vue") },
      { path: "/family-links", component: () => import("./Connections.vue") },
      { path: "/records", component: Records },
      {
        path: "/record-connections",
        component: () => import("./RecordConnections.vue"),
      },
      { path: "/prevention", component: Records },
      { path: "/:rest(.*)", redirect: "/" },
    ],
  });
  createApp(Account).use(createPinia()).use(router).mount("#app");
}
void start();
