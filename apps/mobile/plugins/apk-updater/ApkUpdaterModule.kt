package com.logix.kyy

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class ApkUpdaterModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val executor = Executors.newSingleThreadExecutor()
  private val cancelFlag = AtomicBoolean(false)
  private val downloadingFlag = AtomicBoolean(false)

  override fun getName(): String = "LogixApkUpdater"

  @ReactMethod
  fun addListener(eventName: String) {
    // Required by NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required by NativeEventEmitter
  }

  @ReactMethod
  fun getInstalledVersion(promise: Promise) {
    try {
      val pm = reactContext.packageManager
      val pkgName = reactContext.packageName
      val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getPackageInfo(pkgName, PackageManager.PackageInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getPackageInfo(pkgName, 0)
      }
      val result = Arguments.createMap().apply {
        putString("versionName", info.versionName ?: "")
        putDouble("versionCode", PackageInfoCompat.getLongVersionCode(info).toDouble())
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("VERSION_READ_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getCachedApkPath(fileName: String, expectedSha256: String?, promise: Promise) {
    executor.execute {
      try {
        val safeName = sanitizeApkFileName(fileName)
        if (safeName == null) {
          promise.resolve(null)
          return@execute
        }
        val dir = File(reactContext.cacheDir, UPDATES_DIR)
        val file = File(dir, safeName)
        if (!file.exists() || file.length() <= 0L) {
          promise.resolve(null)
          return@execute
        }
        val expected = normalizeSha256(expectedSha256)
        if (expected != null) {
          val actual = computeFileSha256(file)
          if (!actual.equals(expected, ignoreCase = true)) {
            file.delete()
            promise.resolve(null)
            return@execute
          }
        }
        promise.resolve(file.absolutePath)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  @ReactMethod
  fun cancelDownload() {
    cancelFlag.set(true)
  }

  @ReactMethod
  fun downloadApk(url: String, fileName: String, expectedSha256: String?, promise: Promise) {
    if (!isAllowedInitialApkUrl(url)) {
      promise.reject("INVALID_URL", "Sumber unduhan APK tidak diizinkan.")
      return
    }
    val safeName = sanitizeApkFileName(fileName)
    if (safeName == null) {
      promise.reject("INVALID_FILENAME", "Nama file APK tidak valid.")
      return
    }
    if (!downloadingFlag.compareAndSet(false, true)) {
      promise.reject("DOWNLOAD_IN_PROGRESS", "Unduhan pembaruan sedang berjalan.")
      return
    }

    cancelFlag.set(false)
    executor.execute {
      val updatesDir = File(reactContext.cacheDir, UPDATES_DIR)
      if (!updatesDir.exists()) updatesDir.mkdirs()

      val targetFile = File(updatesDir, safeName)
      val partFile = File(updatesDir, "$safeName.part")

      // Remove stale APK/part files to keep app cache clean
      updatesDir.listFiles()?.forEach { child ->
        if (child.name != safeName && child.name != "$safeName.part") {
          child.delete()
        }
      }

      var connection: HttpURLConnection? = null
      try {
        connection = openAllowedHttpsConnection(url)
        val totalBytes = connection.contentLengthLong
        val digest = MessageDigest.getInstance("SHA-256")
        var bytesWritten = 0L
        var lastEmitAt = 0L

        connection.inputStream.use { input ->
          FileOutputStream(partFile).use { output ->
            val buffer = ByteArray(16 * 1024)
            while (true) {
              if (cancelFlag.get()) {
                throw CancelledException()
              }
              val read = input.read(buffer)
              if (read == -1) break
              output.write(buffer, 0, read)
              digest.update(buffer, 0, read)
              bytesWritten += read

              val now = System.currentTimeMillis()
              if (now - lastEmitAt >= 120L || (totalBytes > 0 && bytesWritten >= totalBytes)) {
                lastEmitAt = now
                emitProgress(bytesWritten, totalBytes)
              }
            }
            output.flush()
          }
        }

        if (cancelFlag.get()) {
          throw CancelledException()
        }

        val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
        val expected = normalizeSha256(expectedSha256)
        if (expected != null && !actualSha.equals(expected, ignoreCase = true)) {
          partFile.delete()
          promise.reject(
            "CHECKSUM_MISMATCH",
            "Verifikasi keamanan file APK gagal. Coba unduh ulang."
          )
          return@execute
        }

        if (targetFile.exists()) targetFile.delete()
        if (!partFile.renameTo(targetFile)) {
          partFile.copyTo(targetFile, overwrite = true)
          partFile.delete()
        }

        emitProgress(bytesWritten, if (totalBytes > 0) totalBytes else bytesWritten)

        val result = Arguments.createMap().apply {
          putString("filePath", targetFile.absolutePath)
          putString("sha256", actualSha)
          putDouble("bytes", bytesWritten.toDouble())
        }
        promise.resolve(result)
      } catch (_: CancelledException) {
        partFile.delete()
        promise.reject("CANCELLED", "Unduhan dibatalkan.")
      } catch (e: Exception) {
        partFile.delete()
        promise.reject("DOWNLOAD_FAILED", e.message ?: "Gagal mengunduh file APK.", e)
      } finally {
        connection?.disconnect()
        downloadingFlag.set(false)
      }
    }
  }

  @ReactMethod
  fun canInstallPackages(promise: Promise) {
    try {
      val allowed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactContext.packageManager.canRequestPackageInstalls()
      } else {
        true
      }
      promise.resolve(allowed)
    } catch (e: Exception) {
      promise.reject("PERMISSION_CHECK_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun openInstallPermissionSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val intent = Intent(
          Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          Uri.parse("package:${reactContext.packageName}")
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SETTINGS_OPEN_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun installApk(filePath: String, promise: Promise) {
    try {
      val updatesDir = File(reactContext.cacheDir, UPDATES_DIR).canonicalFile
      val apkFile = File(filePath).canonicalFile
      if (!apkFile.path.startsWith(updatesDir.path + File.separator)) {
        promise.reject("INVALID_PATH", "Lokasi file APK tidak valid.")
        return
      }
      if (!apkFile.exists() || apkFile.length() <= 0L) {
        promise.reject("FILE_MISSING", "File APK belum tersedia. Silakan unduh ulang.")
        return
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        !reactContext.packageManager.canRequestPackageInstalls()
      ) {
        val res = Arguments.createMap().apply {
          putString("status", "needs_permission")
        }
        promise.resolve(res)
        return
      }

      val authority = "${reactContext.packageName}.apkupdater.fileprovider"
      val contentUri = FileProvider.getUriForFile(reactContext, authority, apkFile)
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)

      val res = Arguments.createMap().apply {
        putString("status", "launched")
      }
      promise.resolve(res)
    } catch (e: Exception) {
      promise.reject("INSTALL_LAUNCH_ERROR", e.message ?: "Gagal membuka pemasang APK.", e)
    }
  }

  private fun emitProgress(bytesWritten: Long, totalBytes: Long) {
    val progress = if (totalBytes > 0L) {
      (bytesWritten.toDouble() / totalBytes.toDouble()).coerceIn(0.0, 1.0)
    } else {
      -1.0
    }
    val payload = Arguments.createMap().apply {
      putDouble("bytesWritten", bytesWritten.toDouble())
      putDouble("totalBytes", totalBytes.toDouble())
      putDouble("progress", progress)
    }
    if (reactContext.hasActiveReactInstance()) {
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT_PROGRESS, payload)
    }
  }

  private fun openAllowedHttpsConnection(initialUrl: String): HttpURLConnection {
    var currentUrl = initialUrl
    var redirects = 0
    while (redirects <= MAX_REDIRECTS) {
      val parsed = URL(currentUrl)
      if (!parsed.protocol.equals("https", ignoreCase = true) || !isAllowedHost(parsed.host)) {
        throw SecurityException("Host unduhan tidak diizinkan.")
      }
      val conn = (parsed.openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        connectTimeout = 20_000
        readTimeout = 30_000
        requestMethod = "GET"
        setRequestProperty("User-Agent", "Logix-Android")
        setRequestProperty("Accept", "application/octet-stream, application/vnd.android.package-archive")
      }
      val code = conn.responseCode
      if (code == HttpURLConnection.HTTP_MOVED_PERM ||
        code == HttpURLConnection.HTTP_MOVED_TEMP ||
        code == HttpURLConnection.HTTP_SEE_OTHER ||
        code == 307 || code == 308
      ) {
        val next = conn.getHeaderField("Location")
        conn.disconnect()
        if (next.isNullOrBlank()) {
          throw IllegalStateException("Redirect unduhan tidak valid.")
        }
        currentUrl = URL(parsed, next).toString()
        redirects += 1
        continue
      }
      if (code !in 200..299) {
        conn.disconnect()
        throw IllegalStateException("Server mengembalikan status HTTP $code.")
      }
      return conn
    }
    throw IllegalStateException("Terlalu banyak pengalihan saat mengunduh APK.")
  }

  private fun isAllowedInitialApkUrl(url: String): Boolean {
    return url.startsWith("https://github.com/IzkyIbn/Logix/releases/download/") &&
      url.lowercase(Locale.US).endsWith(".apk")
  }

  private fun isAllowedHost(host: String?): Boolean {
    val clean = host?.lowercase(Locale.US) ?: return false
    return clean == "github.com" ||
      clean.endsWith(".github.com") ||
      clean == "githubusercontent.com" ||
      clean.endsWith(".githubusercontent.com")
  }

  private fun sanitizeApkFileName(raw: String): String? {
    val trimmed = raw.trim()
    if (trimmed.isEmpty() || trimmed.length > 80) return null
    val valid = Regex("^[A-Za-z0-9._-]+\\.apk$").matches(trimmed)
    return if (valid) trimmed else null
  }

  private fun normalizeSha256(raw: String?): String? {
    val cleaned = raw?.trim()?.removePrefix("sha256:")?.removePrefix("SHA256:")?.trim() ?: return null
    return if (Regex("^[A-Fa-f0-9]{64}$").matches(cleaned)) cleaned.lowercase(Locale.US) else null
  }

  private fun computeFileSha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buffer = ByteArray(16 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read == -1) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private class CancelledException : Exception()

  companion object {
    private const val UPDATES_DIR = "updates"
    private const val EVENT_PROGRESS = "LogixApkUpdateProgress"
    private const val MAX_REDIRECTS = 5
  }
}
