if (import.meta.env.MODE !== "pages" && new URLSearchParams(location.search).has("studio")) import("./studio");
else import("./health/start");
