if (new URLSearchParams(location.search).has("studio")) import("./studio");
else import("./health/start");
