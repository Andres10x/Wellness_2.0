// Capacitor platform folders are generated. Restrict the plugin's merged
// permissions on every sync without changing the plugin or signing settings.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const manifest = "android/app/src/main/AndroidManifest.xml";
if (existsSync(manifest)) {
  const plugin = readFileSync(
    "node_modules/@capgo/capacitor-health/android/src/main/AndroidManifest.xml",
    "utf8",
  );
  const permissions = Array.from(
    plugin.matchAll(
      /android:name="(android\.permission\.health\.[A-Z0-9_]+)"/g,
    ),
    (m) => m[1],
  );
  const allowed = ["READ_STEPS", "READ_SLEEP", "READ_EXERCISE"].map(
    (name) => "android.permission.health." + name,
  );
  if (allowed.some((name) => !permissions.includes(name)))
    throw Error("Review health plugin permissions");
  let xml = readFileSync(manifest, "utf8");
  if (!xml.includes("xmlns:tools="))
    xml = xml.replace(
      "<manifest ",
      '<manifest xmlns:tools="http://schemas.android.com/tools" ',
    );
  const removals = permissions
    .filter((name) => !allowed.includes(name))
    .map(
      (name) =>
        '    <uses-permission android:name="' +
        name +
        '" tools:node="remove" />',
    )
    .join("\n");
  const block =
    "<!-- Kinwell health -->\n" +
    removals +
    "\n    <!-- End Kinwell health -->";
  xml = xml.includes("<!-- Kinwell health -->")
    ? xml.replace(
        /<!-- Kinwell health -->[\s\S]*?<!-- End Kinwell health -->/,
        block,
      )
    : xml.replace("</manifest>", "    " + block + "\n</manifest>");
  writeFileSync(manifest, xml);
}
const plist = "ios/App/App/Info.plist";
if (existsSync(plist)) {
  const xml = readFileSync(plist, "utf8");
  const previous =
    "Read steps and sleep to review your weekly activity and rest.";
  const purpose =
    "Read workouts, steps and sleep to show training progress, suggest workouts and review rest.";
  if (!xml.includes("NSHealthShareUsageDescription"))
    writeFileSync(
      plist,
      xml.replace(
        "<dict>",
        `<dict>\n\t<key>NSHealthShareUsageDescription</key>\n\t<string>${purpose}</string>`,
      ),
    );
  else if (xml.includes(previous))
    writeFileSync(plist, xml.replace(previous, purpose));
}
// Only configure fresh Capacitor targets. Preserve custom entitlement files.
const project = "ios/App/App.xcodeproj/project.pbxproj";
if (existsSync(project)) {
  const config = readFileSync(project, "utf8");
  const file = "ios/App/App/Kinwell.entitlements";
  if (
    !config.includes("CODE_SIGN_ENTITLEMENTS") &&
    config.includes("INFOPLIST_FILE = App/Info.plist;")
  ) {
    if (!existsSync(file))
      writeFileSync(
        file,
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>com.apple.developer.healthkit</key><true/></dict></plist>
`,
      );
    writeFileSync(
      project,
      config.replaceAll(
        "INFOPLIST_FILE = App/Info.plist;",
        "CODE_SIGN_ENTITLEMENTS = App/Kinwell.entitlements;\n\t\t\t\tINFOPLIST_FILE = App/Info.plist;",
      ),
    );
  }
}
