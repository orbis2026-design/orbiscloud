plugins {
    java
}

group = "net.orbis"
version = "1.2.1"

repositories {
    mavenCentral()
    maven("https://repo.papermc.io/repository/maven-public/")
}

dependencies {
    compileOnly("io.papermc.paper:paper-api:1.21.11-R0.1-SNAPSHOT")
    compileOnly("net.luckperms:api:5.5")
    implementation("com.google.code.gson:gson:2.10.1")
}

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(21))
    }
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
}

tasks.jar {
    archiveBaseName.set("orbis-paper-agent")
}

val forbidLegacySchedulers by tasks.registering {
    group = "verification"
    description = "Fails build when legacy Bukkit scheduler APIs are used in source."

    doLast {
        val forbiddenTokens = listOf(
            "Bukkit.getScheduler(",
            ".runTask(",
            ".runTaskAsynchronously(",
            ".runTaskLater(",
            ".runTaskTimer(",
            "org.bukkit.scheduler.BukkitScheduler",
            "org.bukkit.scheduler.BukkitRunnable"
        )

        val offenders = mutableListOf<String>()
        fileTree("src/main").matching {
            include("**/*.java", "**/*.kt")
        }.files.forEach { file ->
            val lines = file.readLines(Charsets.UTF_8)
            lines.forEachIndexed { index, line ->
                forbiddenTokens.forEach { token ->
                    if (line.contains(token)) {
                        offenders += "${file.relativeTo(projectDir)}:${index + 1}: $token"
                    }
                }
            }
        }

        if (offenders.isNotEmpty()) {
            throw GradleException(
                "Legacy scheduler API usage detected:\n" + offenders.joinToString("\n")
            )
        }
    }
}

tasks.check {
    dependsOn(forbidLegacySchedulers)
}
