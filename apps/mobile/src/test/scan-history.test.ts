import { describe, expect, it } from "@jest/globals";
import { buildScanResultFromHistory } from "@/features/logix/cashier-draft";
import type { ScanHistoryItemDto } from "@/features/logix/types";

const BASE_HISTORY_ITEM: ScanHistoryItemDto = {
  id: "scan-123",
  image_key: "scan_u1_scan-123.jpg",
  imageUrl: "/api/files/scan_u1_scan-123.jpg?sig=abc",
  detected_code: "CPH2387",
  code_match: "exact",
  match_method: "camera",
  confidence: 0.76,
  predicted_model_id: "m-a57",
  confirmed_model_id: null,
  is_corrected: 0,
  created_at: "2026-12-31T10:00:00.000Z",
  brand: "OPPO",
  model_name: "A57",
  candidates: [
    { id: "m-a57", brand: "OPPO", modelName: "A57", code: "CPH2387", score: 0.76 },
    { id: "m-a17", brand: "OPPO", modelName: "A17", code: "CPH2477", score: 0.61 },
  ],
  clarifications: [
    {
      id: "q-1",
      question_key: "port_type",
      question_text: "Port cas di bawah HP berbentuk apa?",
      options: ["usb_c", "micro_usb"],
      answer: null,
      decided: 0,
    },
    {
      id: "q-done",
      question_key: "camera_count",
      question_text: "Jumlah lensa belakang?",
      options: ["2", "3"],
      answer: "2",
      decided: 1,
    },
  ],
};

describe("buildScanResultFromHistory", () => {
  it("preserves scanLogId, photo, candidates, and pending questions for confirmation from history", () => {
    const res = buildScanResultFromHistory(BASE_HISTORY_ITEM);
    expect(res.scanLogId).toBe("scan-123");
    expect(res.imageUrl).toBe(BASE_HISTORY_ITEM.imageUrl);
    expect(res.alreadyConfirmed).toBe(false);
    expect(res.candidates[0]?.id).toBe("m-a57");
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0]?.id).toBe("q-1");
  });

  it("marks confirmed/corrected scans and places confirmed model first", () => {
    const res = buildScanResultFromHistory({
      ...BASE_HISTORY_ITEM,
      confirmed_model_id: "m-a17",
      is_corrected: 1,
      brand: "OPPO",
      model_name: "A17",
    });
    expect(res.scanLogId).toBe("scan-123");
    expect(res.alreadyConfirmed).toBe(true);
    expect(res.isCorrected).toBe(true);
    expect(res.candidates[0]?.id).toBe("m-a17");
  });

  it("supports opening unrecognized scans so users can manually correct them", () => {
    const res = buildScanResultFromHistory({
      ...BASE_HISTORY_ITEM,
      detected_code: null,
      code_match: "none",
      predicted_model_id: null,
      brand: null,
      model_name: null,
      candidates: [],
      clarifications: [],
    });
    expect(res.scanLogId).toBe("scan-123");
    expect(res.candidates).toHaveLength(0);
    expect(res.manualRequired).toBe(true);
    expect(res.alreadyConfirmed).toBe(false);
  });
});
