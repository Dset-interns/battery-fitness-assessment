// The Android build of the web app. It bundles ../ios/iphone-pwa (the app, the logos and the offline pose-AI files) as
// assets and shows them in a WebView, so the whole app, pose tests included, runs with no network.
//
// Before building: python3 ios/iphone-pwa/fetch_vendor.py     (downloads the pose runtime and models, about 34 MB)
// Debug APK:       ./gradlew :webapp:assembleDebug
// Signed release:  see BUILD.md

import java.util.Properties

plugins {
    id("com.android.application")
}

val versionNameValue = "0.2.0"
base.archivesName.set("DSeT_BatteryTest_v$versionNameValue")
// The release APK is named DSeT_BatteryTest_vX.Y.apk, with X.Y the first two parts of the version name.
val releaseApkName = "DSeT_BatteryTest_v" + versionNameValue.split(".").take(2).joinToString(".") + ".apk"

// Release signing. The keystore lives outside the repository. Each value is read from an environment variable first, then
// from the gitignored file app/keystore.properties (or the file named by -PkeystoreProps=path). See BUILD.md.
val keystoreProps: Properties? = rootProject.file((findProperty("keystoreProps") as String?) ?: "keystore.properties")
    .takeIf { it.exists() }?.let { f -> Properties().apply { f.inputStream().use { load(it) } } }
fun signingValue(env: String, key: String): String? =
    System.getenv(env)?.takeIf { it.isNotBlank() } ?: keystoreProps?.getProperty(key)?.takeIf { it.isNotBlank() }
val signStoreFile = signingValue("BFA_KEYSTORE_FILE", "storeFile")
val signStorePassword = signingValue("BFA_KEYSTORE_PASSWORD", "storePassword")
val signKeyAlias = signingValue("BFA_KEY_ALIAS", "keyAlias")
val signKeyPassword = signingValue("BFA_KEY_PASSWORD", "keyPassword")
val releaseSigningConfigured = listOf(signStoreFile, signStorePassword, signKeyAlias, signKeyPassword).all { it != null }

android {
    namespace = "com.batteryfitness.webapp"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.batteryfitness.app"
        minSdk = 29          // Android 10, the device floor in the Concept Note
        targetSdk = 35
        versionCode = 2
        versionName = versionNameValue
    }

    signingConfigs {
        if (releaseSigningConfigured) {
            create("release") {
                storeFile = rootProject.file(signStoreFile!!)
                storePassword = signStorePassword
                keyAlias = signKeyAlias
                keyPassword = signKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }

    // AGP otherwise adds a block with randomly encrypted dependency metadata, which makes every build of the same source differ.
    // Leaving it out lets an evaluator rebuild a byte-identical APK (ruling C57).
    dependenciesInfo { includeInApk = false; includeInBundle = false }

    // The web app is copied in at build time, so there is one copy of it in the repository.
    sourceSets.getByName("main").assets.directories.add("build/generated/web")
    androidResources { noCompress += listOf("task", "wasm", "mjs") }
}

val copyWebApp = tasks.register<Copy>("copyWebApp") {
    val src = rootProject.file("../ios/iphone-pwa")
    from(src) {
        include("index.html", "probe.html", "a4_marker.html", "manifest.json", "sai-logo.png", "dset_logo.png", "vendor/**")
    }
    into(layout.buildDirectory.dir("generated/web/www"))
    doFirst {
        if (!File(src, "vendor/mediapipe/pose_landmarker_full.task").exists()) {
            throw GradleException("The pose-AI files are missing. Run: python3 ios/iphone-pwa/fetch_vendor.py")
        }
    }
}
tasks.matching { it.name.startsWith("merge") && it.name.endsWith("Assets") }.configureEach { dependsOn(copyWebApp) }
// Lint reads the assets directory too, so it must wait for the copy.
tasks.configureEach { if (name.contains("lint", ignoreCase = true)) dependsOn(copyWebApp) }

// A release build must never come out unsigned or debug-signed: stop before any work is done, with the reason.
val checkReleaseSigning = tasks.register("checkReleaseSigning") {
    val configured = releaseSigningConfigured
    val storePath = signStoreFile
    doLast {
        if (!configured) {
            throw GradleException(
                "Release signing is not configured. Give the keystore as the environment variables BFA_KEYSTORE_FILE, " +
                    "BFA_KEYSTORE_PASSWORD, BFA_KEY_ALIAS and BFA_KEY_PASSWORD, or in the gitignored file app/keystore.properties " +
                    "(storeFile, storePassword, keyAlias, keyPassword). See app/BUILD.md. A debug or unsigned APK is not accepted for submission."
            )
        }
        if (!File(storePath!!).isFile) {
            throw GradleException("The release keystore file was not found: $storePath. Check BFA_KEYSTORE_FILE or storeFile in keystore.properties (see app/BUILD.md).")
        }
    }
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach { dependsOn(checkReleaseSigning) }

// Name the release APK DSeT_BatteryTest_vX.Y.apk.
androidComponents {
    onVariants(selector().withBuildType("release")) { variant ->
        variant.outputs.forEach { it.outputFileName.set(releaseApkName) }
    }
}
