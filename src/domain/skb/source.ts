import { z } from "zod";

// Register sumber SKB (Brief Upgrade SKB §Penelusuran web dan register
// sumber). Berkas registry data/skb/manifests/sources.jsonl adalah sumber
// kebenaran yang disinkronkan ke tabel skb_sources; validasi impor membaca
// tabel itu. Status hak pakai menentukan tindakan: reference_only (tautkan &
// pahami konsep), private_import (instance berizin, di luar repo),
// redistributable (impor sesuai lisensi + atribusi), unknown/rejected
// (jangan dipakai; catat alasan).
export const SkbLicenseStatusSchema = z.enum([
  "reference_only",
  "private_import",
  "redistributable",
  "unknown",
  "rejected",
]);

export const SkbValidityStatusSchema = z.enum(["current", "historical", "superseded", "unknown"]);

export const SkbSourceSchema = z
  .object({
    id: z.string().min(1).max(120),
    title: z.string().min(1).max(500),
    publisher: z.string().max(300).optional(),
    docNumber: z.string().max(200).optional(),
    url: z.string().max(2000).optional(),
    kind: z.string().min(1).max(60).default("reference"),
    accessedAt: z.string().max(40).optional(),
    version: z.string().max(200).optional(),
    locator: z.string().max(500).optional(),
    claimScope: z.string().max(2000).optional(),
    scope: z
      .object({
        year: z.number().int().optional(),
        agency: z.string().max(300).optional(),
        position: z.string().max(300).optional(),
        level: z.string().max(200).optional(),
      })
      .strict()
      .optional(),
    validityStatus: SkbValidityStatusSchema.default("unknown"),
    licenseStatus: SkbLicenseStatusSchema,
    licenseEvidence: z.string().max(2000).optional(),
    attribution: z.string().max(500).optional(),
    reviewer: z.string().max(200).optional(),
    status: z.enum(["active", "inactive"]).default("active"),
  })
  .strict();

export type SkbSource = z.infer<typeof SkbSourceSchema>;
export type SkbLicenseStatus = z.infer<typeof SkbLicenseStatusSchema>;
