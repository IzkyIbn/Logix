const fs = require("node:fs");
const path = require("node:path");
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
} = require("expo/config-plugins");

const PROVIDER_NAME = ".ApkUpdaterFileProvider";
const PROGUARD_MARKER = "# Keep native APK updater bridge";
const PROGUARD_BLOCK = `
${PROGUARD_MARKER}
-keep class com.logix.kyy.ApkUpdaterModule { *; }
-keep class com.logix.kyy.ApkUpdaterPackage { *; }
-keep class com.logix.kyy.ApkUpdaterFileProvider { *; }
`;
const RELEASE_API_GUARD_MARKER = "resolveReleaseApiUrl";
const RELEASE_API_GUARD_BLOCK = `
afterEvaluate {
    def resolveReleaseApiUrl = {
        def fromEnv = System.getenv("EXPO_PUBLIC_API_URL")?.trim()
        if (fromEnv) return fromEnv
        def candidates = [
            new File(projectRoot, ".env.local"),
            new File(projectRoot, ".env"),
            new File(projectRoot, "../../.env.local"),
            new File(projectRoot, "../../.env")
        ]
        for (File f : candidates) {
            if (f.exists() && f.isFile()) {
                for (String line : f.readLines("UTF-8")) {
                    def trimmed = line.trim()
                    if (trimmed.startsWith("EXPO_PUBLIC_API_URL=")) {
                        def val = trimmed.substring("EXPO_PUBLIC_API_URL=".length()).trim()
                        val = val.replaceAll(/^['"]|['"]$/, "")
                        if (val) return val
                    }
                }
            }
        }
        return ""
    }

    tasks.matching { it.name == "createBundleReleaseJsAndAssets" }.configureEach { task ->
        doFirst {
            def apiUrl = resolveReleaseApiUrl()
            if (!apiUrl || !apiUrl.startsWith("https://")) {
                throw new GradleException("Release build requires an https:// EXPO_PUBLIC_API_URL in environment or .env.local.")
            }
            if (task.hasProperty("environment")) {
                task.environment("EXPO_PUBLIC_API_URL", apiUrl)
            }
        }
    }
}
`;

function withApkUpdater(config) {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;
    app.provider = app.provider ?? [];
    const exists = app.provider.some((item) => item.$?.["android:name"] === PROVIDER_NAME);
    if (!exists) {
      app.provider.push({
        $: {
          "android:name": PROVIDER_NAME,
          "android:authorities": "${applicationId}.apkupdater.fileprovider",
          "android:exported": "false",
          "android:grantUriPermissions": "true",
        },
        "meta-data": [
          {
            $: {
              "android:name": "android.support.FILE_PROVIDER_PATHS",
              "android:resource": "@xml/apk_updater_paths",
            },
          },
        ],
      });
    }
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    const src = cfg.modResults.contents;
    if (!src.includes("ApkUpdaterPackage()")) {
      cfg.modResults.contents = src.replace(
        /(PackageList\(this\)\.packages\.apply\s*\{)/,
        "$1\n          add(ApkUpdaterPackage())",
      );
    }
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(RELEASE_API_GUARD_MARKER)) {
      cfg.modResults.contents = `${cfg.modResults.contents.trimEnd()}\n${RELEASE_API_GUARD_BLOCK}`;
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const androidRoot = cfg.modRequest.platformProjectRoot;
      const pkg = cfg.android?.package || "com.logix.kyy";
      const pkgDir = path.join(androidRoot, "app/src/main/java", ...pkg.split("."));
      const xmlDir = path.join(androidRoot, "app/src/main/res/xml");
      const templatesDir = path.join(projectRoot, "plugins/apk-updater");

      fs.mkdirSync(pkgDir, { recursive: true });
      fs.mkdirSync(xmlDir, { recursive: true });

      for (const fileName of ["ApkUpdaterModule.kt", "ApkUpdaterPackage.kt"]) {
        const raw = fs.readFileSync(path.join(templatesDir, fileName), "utf8");
        const rendered = raw.replace(/^package\s+[\w.]+/m, `package ${pkg}`);
        fs.writeFileSync(path.join(pkgDir, fileName), rendered, "utf8");
      }

      fs.copyFileSync(
        path.join(templatesDir, "apk_updater_paths.xml"),
        path.join(xmlDir, "apk_updater_paths.xml"),
      );

      const proguardPath = path.join(androidRoot, "app/proguard-rules.pro");
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, "utf8");
        if (!current.includes(PROGUARD_MARKER)) {
          const renderedProguard = PROGUARD_BLOCK.replaceAll("com.logix.kyy", pkg);
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${renderedProguard}`, "utf8");
        }
      }

      return cfg;
    },
  ]);

  return config;
}

module.exports = withApkUpdater;
