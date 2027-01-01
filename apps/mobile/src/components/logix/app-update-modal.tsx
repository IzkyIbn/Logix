import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ArrowRight, CheckCircle2, Download, ExternalLink, ShieldAlert, X } from "lucide-react-native";
import { SheetEnterView } from "@/components/logix/design-widgets";
import { Button, Callout } from "@/components/stoky/ui";
import { useAccessibility, useThemeColors } from "@/lib/accessibility-context";
import { formatDownloadBytes, formatFileSize } from "@/lib/app-update";
import { useAppUpdate } from "@/lib/app-update-context";
import { fonts, radius, space } from "@/theme/tokens";

export function AppUpdateModal() {
  const palette = useThemeColors();
  const { highContrast } = useAccessibility();
  const {
    currentVersion,
    latest,
    updateAvailable,
    downloadState,
    downloadProgress,
    downloadError,
    modalVisible,
    startDownloadAndInstall,
    cancelDownload,
    openPermissionSettings,
    openInBrowser,
    dismissModal,
  } = useAppUpdate();

  if (!modalVisible || !updateAvailable || !latest) return null;

  const isDownloading = downloadState === "downloading";
  const isReady = downloadState === "ready";
  const needsPermission = downloadState === "needs_permission";
  const hasError = downloadState === "error";

  const pct =
    downloadProgress && downloadProgress.progress >= 0
      ? Math.round(downloadProgress.progress * 100)
      : null;
  const totalBytes = downloadProgress?.totalBytes || latest.apkSizeBytes;
  const sizeLabel = formatFileSize(latest.apkSizeBytes);
  const progressBarPct = pct !== null ? Math.max(4, Math.min(100, pct)) : 35;

  return (
    <Modal
      visible={modalVisible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={dismissModal}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropHit} onPress={dismissModal} accessibilityLabel="Tutup jendela pembaruan" />
        <SheetEnterView style={styles.sheetWrap}>
          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.surface,
                borderColor: highContrast ? palette.borderStrong : palette.border,
              },
            ]}
          >
            <View style={styles.header}>
              <View style={[styles.iconTile, { backgroundColor: palette.copperSoft }]}>
                <Download size={20} color={palette.copperText} strokeWidth={2.2} />
              </View>
              <View style={styles.headerCopy}>
                <Text style={[styles.title, { color: palette.text }]}>Pembaruan Logix tersedia</Text>
                <View style={styles.versionRow}>
                  <Text style={[styles.versionMono, { color: palette.caption }]}>v{currentVersion}</Text>
                  <ArrowRight size={13} color={palette.caption} strokeWidth={2.2} />
                  <Text style={[styles.versionMono, { color: palette.copperText }]}>v{latest.version}</Text>
                  {sizeLabel ? (
                    <Text style={[styles.sizeText, { color: palette.caption }]}>· {sizeLabel}</Text>
                  ) : null}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                hitSlop={4}
                onPress={dismissModal}
                style={({ pressed }) => [
                  styles.closeHit,
                  { backgroundColor: palette.raised },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <X size={16} color={palette.textSecondary} strokeWidth={2.2} />
              </Pressable>
            </View>

            {latest.highlights.length > 0 ? (
              <ScrollView
                style={[styles.notesBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}
                contentContainerStyle={styles.notesContent}
                showsVerticalScrollIndicator={false}
              >
                <Text style={[styles.notesHeading, { color: palette.textSecondary }]}>Yang diperbarui</Text>
                {latest.highlights.map((item, idx) => (
                  <View key={`${idx}-${item.slice(0, 16)}`} style={styles.bulletRow}>
                    <View style={[styles.bulletDot, { backgroundColor: palette.copper }]} />
                    <Text style={[styles.bulletText, { color: palette.text }]}>{item}</Text>
                  </View>
                ))}
              </ScrollView>
            ) : null}

            {isDownloading ? (
              <View style={[styles.progressCard, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                <View style={styles.progressHead}>
                  <Text style={[styles.progressLabel, { color: palette.text }]}>
                    {pct !== null ? `Mengunduh APK · ${pct}%` : "Mengunduh APK..."}
                  </Text>
                  {downloadProgress ? (
                    <Text style={[styles.progressBytes, { color: palette.caption }]}>
                      {formatDownloadBytes(downloadProgress.bytesWritten, totalBytes)}
                    </Text>
                  ) : null}
                </View>
                <View style={[styles.progressTrack, { backgroundColor: palette.segmentTrack }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${progressBarPct}%`,
                        backgroundColor: palette.copper,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : null}

            {needsPermission ? (
              <Callout
                tone="warning"
                title="Perlu izin pasang aplikasi"
                message="Aktifkan izin sumber pemasangan untuk Logix di pengaturan Android. Pemasangan akan lanjut otomatis saat kembali."
              />
            ) : null}

            {isReady ? (
              <View style={[styles.readyRow, { backgroundColor: palette.successSoft }]}>
                <CheckCircle2 size={16} color={palette.success} strokeWidth={2.2} />
                <Text style={[styles.readyText, { color: palette.success }]}>
                  File APK terunduh dan siap dipasang.
                </Text>
              </View>
            ) : null}

            {hasError && downloadError ? (
              <Callout tone="danger" title="Unduhan gagal" message={downloadError} />
            ) : null}

            <View style={styles.actions}>
              {isDownloading ? (
                <>
                  <Button label="Batalkan" variant="ghost" compact onPress={cancelDownload} />
                  <Button label="Sembunyikan" variant="secondary" compact pill onPress={dismissModal} />
                </>
              ) : needsPermission ? (
                <>
                  <Button label="Nanti" variant="ghost" compact onPress={dismissModal} />
                  <Button
                    label="Buka pengaturan izin"
                    icon={ShieldAlert}
                    compact
                    pill
                    onPress={() => void openPermissionSettings()}
                  />
                </>
              ) : isReady ? (
                <>
                  <Button label="Nanti" variant="ghost" compact onPress={dismissModal} />
                  <Button
                    label="Pasang sekarang"
                    icon={Download}
                    compact
                    pill
                    onPress={() => void startDownloadAndInstall()}
                  />
                </>
              ) : (
                <>
                  <Button label="Nanti" variant="ghost" compact onPress={dismissModal} />
                  <Button
                    label={hasError ? "Coba unduh lagi" : "Unduh & pasang"}
                    icon={Download}
                    compact
                    pill
                    onPress={() => void startDownloadAndInstall()}
                  />
                </>
              )}
            </View>

            {hasError ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => void openInBrowser()}
                style={styles.browserFallback}
              >
                <ExternalLink size={14} color={palette.textSecondary} strokeWidth={2} />
                <Text style={[styles.browserFallbackText, { color: palette.textSecondary }]}>
                  Atau unduh langsung lewat browser
                </Text>
              </Pressable>
            ) : null}
          </View>
        </SheetEnterView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(11, 17, 18, 0.58)",
    justifyContent: "center",
    paddingHorizontal: space[4],
  },
  backdropHit: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheetWrap: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space[5],
    gap: space[4],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  versionRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  versionMono: {
    fontFamily: fonts.mono,
    fontSize: 12.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  sizeText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    fontVariant: ["tabular-nums"],
  },
  closeHit: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  notesBox: {
    maxHeight: 168,
    borderWidth: 1,
    borderRadius: radius.field,
  },
  notesContent: {
    padding: 12,
    gap: 7,
  },
  notesHeading: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 2,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 7,
  },
  bulletText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  progressCard: {
    borderWidth: 1,
    borderRadius: radius.field,
    padding: 12,
    gap: 8,
  },
  progressHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  progressLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  progressBytes: {
    fontFamily: fonts.mono,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  progressTrack: {
    height: 8,
    borderRadius: 99,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
  },
  readyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.field,
  },
  readyText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  browserFallback: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 4,
  },
  browserFallbackText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
  },
});
