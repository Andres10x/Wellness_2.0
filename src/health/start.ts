import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHistory } from "vue-router";
import "@fontsource-variable/inter";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "./theme.css";
import Account from "./Account.vue";
import Tree from "./Tree.vue";
import Records from "./Records.vue";
import { cloud } from "../cloud";
import { paths } from "./paths";

async function start() {
  // Let Supabase process confirmation links before migrating old bookmarks.
  await cloud?.auth.getSession();
  const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
      { path: paths.tree, component: Tree },
      { path: paths.profile, component: () => import("./MyProfile.vue") },
      { path: paths.familyLinks, component: () => import("./Connections.vue") },
      { path: paths.records, component: Records },
      {
        path: paths.recordConnections,
        component: () => import("./RecordConnections.vue"),
      },
      { path: paths.prevention, component: Records },
      { path: paths.meals, component: () => import("./MealPlans.vue") },
      { path: paths.fitness, component: () => import("./Fitness.vue") },
      { path: "/:rest(.*)", redirect: paths.tree },
    ],
  });
  router.beforeEach(({ hash, path, query, matched }) => {
    if (hash.startsWith("#/")) {
      // Only known routes can move from an old bookmark into the public path.
      const oldPath = hash.slice(1).split(/[?#]/, 1)[0];
      const target = Object.values(paths).find(
        (p) => p === oldPath || p === oldPath + "/",
      );
      return { path: target ?? paths.tree, query, replace: true };
    }
    // Keep directory URLs consistent even on hosts that accept a missing slash.
    const canonical = matched[0]?.path;
    if (canonical && canonical !== path)
      return { path: canonical, query, hash, replace: true };
  });
  createApp(Account).use(createPinia()).use(router).mount("#app");
}
void start();
