// The Android build of the web app. It bundles ../web (the app, the logos and the offline pose-AI
// files) as
// assets and shows them in a WebView, so the whole app, pose tests included, runs with no network.
//
// The pose runtime (web/vendor) and models (web/models) are committed with SHA256SUMS; the build
// checks them.
// Debug APK:       ./gradlew :webapp:assembleDebug
// Signed release:  see BUILD.md

import groovy.json.JsonSlurper
import java.security.KeyStore
import java.security.MessageDigest
import java.util.Properties

plugins { id("com.android.application") }

// The version comes from version.json at the repository root: the one source for the Android
// version, the iOS version, the page and the About line.
@Suppress("UNCHECKED_CAST")
val versionInfo = JsonSlurper().parse(rootProject.file("../version.json")) as Map<String, String>
val versionNameValue = versionInfo.getValue("version")
val versionParts = versionNameValue.split(".").map { it.toInt() }
val versionCodeValue = versionParts[0] * 10000 + versionParts[1] * 100 + versionParts[2]

base.archivesName.set("DSeT_BatteryTest_v$versionNameValue")

// The release APK is named DSeT_BatteryTest_vX.Y.apk, with X.Y the first two parts of the version
// name.
val releaseApkName =
    "DSeT_BatteryTest_v" + versionNameValue.split(".").take(2).joinToString(".") + ".apk"

// Release signing. The keystore lives outside the repository. Each value is read from an
// environment variable first, then
// from the gitignored file app/keystore.properties (or the file named by -PkeystoreProps=path). See
// BUILD.md.
val keystoreProps: Properties? =
    rootProject
        .file((findProperty("keystoreProps") as String?) ?: "keystore.properties")
        .takeIf { it.exists() }
        ?.let { f -> Properties().apply { f.inputStream().use { load(it) } } }

fun signingValue(env: String, key: String): String? =
    System.getenv(env)?.takeIf { it.isNotBlank() }
        ?: keystoreProps?.getProperty(key)?.takeIf { it.isNotBlank() }

val signStoreFile = signingValue("BFA_KEYSTORE_FILE", "storeFile")
val signStorePassword = signingValue("BFA_KEYSTORE_PASSWORD", "storePassword")
val signKeyAlias = signingValue("BFA_KEY_ALIAS", "keyAlias")
val signKeyPassword = signingValue("BFA_KEY_PASSWORD", "keyPassword")
val releaseSigningConfigured =
    listOf(signStoreFile, signStorePassword, signKeyAlias, signKeyPassword).all { it != null }

// The official file name goes only to a build signed with the APPROVED release key. The approved
// key is identified by the SHA-256
// fingerprint of its certificate in app/release-cert.sha256 (public, not a secret; print it with
// tools/release/print_cert_fingerprint.sh).
// A build signed with any other key (a test key, a colleague's key) is named
// NOT-FOR-SUBMISSION_..., and a build with no approved
// fingerprint on file is too, so a test-key APK can never carry the DSeT_BatteryTest name.
val approvedFingerprint: String? =
    rootProject
        .file("release-cert.sha256")
        .takeIf { it.isFile }
        ?.readText()
        ?.trim()
        ?.replace(":", "")
        ?.uppercase()
        ?.takeIf { Regex("[0-9A-F]{64}").matches(it) }

fun signingCertFingerprint(): String? {
    if (!releaseSigningConfigured || !File(signStoreFile!!).isFile) return null
    return try {
        val ks = KeyStore.getInstance(File(signStoreFile), signStorePassword!!.toCharArray())
        val cert = ks.getCertificate(signKeyAlias) ?: return null
        MessageDigest.getInstance("SHA-256").digest(cert.encoded).joinToString("") {
            "%02X".format(it)
        }
    } catch (e: Exception) {
        null
    }
}

val approvedKey = approvedFingerprint != null && signingCertFingerprint() == approvedFingerprint
val releaseOutputName = if (approvedKey) releaseApkName else "NOT-FOR-SUBMISSION_$releaseApkName"

android {
    namespace = "com.batteryfitness.webapp"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.batteryfitness.app"
        // Android 10, the device floor in the Concept Note
        minSdk = 29
        targetSdk = 35
        versionCode = versionCodeValue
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
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }

    defaultConfig { testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner" }

    // AGP otherwise adds a block with randomly encrypted dependency metadata, which makes every
    // build of the same source differ.
    // Leaving it out lets an evaluator rebuild a byte-identical APK (ruling C57).
    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }

    // The web app is copied in at build time, so there is one copy of it in the repository.
    sourceSets.getByName("main").assets.directories.add("build/generated/web")
    // debug builds only: the sit-up angle trace
    sourceSets.getByName("debug").assets.directories.add("build/generated/webDebug")
    androidResources { noCompress += listOf("task", "wasm", "mjs") }
}

// Test-only libraries: JUnit for the JVM tests of the bridge logic (src/test), AndroidX test for
// the Keystore tests that must run on a phone (src/androidTest).
dependencies {
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
}

// The pose models and the runtime are committed with a SHA256SUMS file each. A build with a missing
// or changed file stops here, so an
// APK can never ship model bytes other than the ones documented in models/README.md.
val verifyModelChecksums =
    tasks.register("verifyModelChecksums") {
        val dirs =
            listOf(rootProject.file("../web/models"), rootProject.file("../web/vendor/mediapipe"))
        inputs.files(dirs.map { fileTree(it) })
        doLast {
            for (dir in dirs) {
                val sums = File(dir, "SHA256SUMS")
                if (!sums.isFile) throw GradleException("$sums is missing")
                sums
                    .readLines()
                    .filter { it.isNotBlank() }
                    .forEach { line ->
                        val (hash, name) = line.trim().split(Regex("\\s+"), limit = 2)
                        val f = File(dir, name.removePrefix("*"))
                        if (!f.isFile) throw GradleException("Listed in $sums but missing: $f")
                        val actual =
                            MessageDigest.getInstance("SHA-256").digest(f.readBytes()).joinToString(
                                ""
                            ) {
                                "%02x".format(it)
                            }
                        if (actual != hash)
                            throw GradleException(
                                "SHA-256 of $f is $actual, but $sums says $hash. The file was changed: restore it with git."
                            )
                    }
            }
        }
    }

val copyWebApp =
    tasks.register<Copy>("copyWebApp") {
        dependsOn(verifyModelChecksums)
        val src = rootProject.file("../web")
        from(src) {
            include(
                "index.html",
                "probe.html",
                "a4_marker.html",
                "manifest.json",
                "sai-logo.png",
                "sai-logo-white.svg",
                "home-light.png",
                "vertical-jump.webp",
                "phone-stand.webp",
                "phone-stand-back.webp",
                "height-film.webp",
                "reach-film.webp",
                "phone-stand-reach.webp",
                "broad-film.webp",
                "phone-stand-flat.webp",
                "throw-film.webp",
                "throw-ball.webp",
                "phone-stand-throw.webp",
                "dset_logo.png",
                "src/**",
                "styles/**",
                "models/**",
                "vendor/**",
            )
        }
        into(layout.buildDirectory.dir("generated/web/www"))
        doFirst {
            if (!File(src, "models/pose_landmarker_full.task").exists()) {
                throw GradleException(
                    "The pose-AI model files are missing from web/models. They are committed: restore them with git."
                )
            }
        }
    }

tasks
    .matching { it.name.startsWith("merge") && it.name.endsWith("Assets") }
    .configureEach { dependsOn(copyWebApp) }

// DEBUG BUILDS ONLY: the sit-up angle trace (web/debug) is copied into its own folder that only the
// debug source set reads. The release assets
// come from copyWebApp above, whose include list must never name the debug folder;
// tools/release/hygiene.mjs checks that, and checks the APK itself.
val copyDebugWebApp =
    tasks.register<Copy>("copyDebugWebApp") {
        from(rootProject.file("../web")) { include("debug/**") }
        into(layout.buildDirectory.dir("generated/webDebug/www"))
    }

tasks
    .matching { it.name.startsWith("merge") && it.name.endsWith("DebugAssets") }
    .configureEach { dependsOn(copyDebugWebApp) }

// Lint reads the assets directory too, so it must wait for the copy.
tasks.configureEach { if (name.contains("lint", ignoreCase = true)) dependsOn(copyWebApp) }

// A release build must never come out unsigned or debug-signed: stop before any work is done, with
// the reason.
val checkReleaseSigning =
    tasks.register("checkReleaseSigning") {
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
                throw GradleException(
                    "The release keystore file was not found: $storePath. Check BFA_KEYSTORE_FILE or storeFile in keystore.properties (see app/BUILD.md)."
                )
            }
        }
    }

tasks.matching { it.name == "preReleaseBuild" }.configureEach { dependsOn(checkReleaseSigning) }

// Name the release APK DSeT_BatteryTest_vX.Y.apk.
androidComponents {
    onVariants(selector().withBuildType("release")) { variant ->
        variant.outputs.forEach { it.outputFileName.set(releaseOutputName) }
    }
}

// Say plainly, at the end of every release build, whether the APK may be submitted.
tasks
    .matching { it.name == "assembleRelease" }
    .configureEach {
        val ok = approvedKey
        val file = releaseOutputName
        doLast {
            if (ok) logger.lifecycle("Release APK signed with the approved key: $file")
            else
                logger.warn(
                    "NOT FOR SUBMISSION: $file is signed with a key that is not the approved release key " +
                        "(app/release-cert.sha256 is missing or does not match this keystore). See app/BUILD.md."
                )
        }
    }
