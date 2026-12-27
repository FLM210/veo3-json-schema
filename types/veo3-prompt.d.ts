/**
 * TypeScript definitions for the Veo 3.1 Structured Video Prompt JSON Schema (Draft-07).
 * Maintained by rxopy.online (MIT License).
 */

export type PromptCategory =
  | "saas-product-demo"
  | "ecommerce-commercial"
  | "cinematic-broll"
  | "talking-head-ugc"
  | "social-vertical-9x16";

export type AspectRatio = "16:9" | "9:16";

export type DurationSeconds = 4 | 6 | 8;

export type CameraMovement =
  | "static"
  | "slow-push-in"
  | "slow-pull-out"
  | "dolly-in"
  | "dolly-out"
  | "tracking-left"
  | "tracking-right"
  | "orbit-left"
  | "orbit-right"
  | "pan-left"
  | "pan-right"
  | "tilt-up"
  | "tilt-down"
  | "handheld-subtle"
  | "handheld-energetic"
  | "crane-up"
  | "crane-down"
  | "macro-glide"
  | "aerial-glide";

export type ShotSize =
  | "extreme-close-up"
  | "close-up"
  | "medium-close-up"
  | "medium"
  | "medium-wide"
  | "wide"
  | "extreme-wide"
  | "overhead-flatlay"
  | "insert-macro";

export type CameraAngle =
  | "eye-level"
  | "low-angle"
  | "high-angle"
  | "overhead"
  | "dutch-angle"
  | "over-the-shoulder"
  | "three-quarter"
  | "pov";

export type DepthOfField = "shallow" | "medium" | "deep";

export type CameraStabilization =
  | "locked-tripod"
  | "gimbal-smooth"
  | "slider-motorized"
  | "natural-handheld"
  | "drone-stabilized";

export interface CameraSpec {
  /** Camera motion path over the duration of the shot. */
  movement: CameraMovement;
  /** Framing scale relative to the primary subject. */
  shot_size: ShotSize;
  /** Vertical or relational camera vantage point. */
  angle: CameraAngle;
  /** Equivalent 35mm focal length in millimeters (14 to 200). */
  lens_mm: number;
  /** Optional optical depth of field specification. */
  depth_of_field?: DepthOfField;
  /** Optional rig or stabilization feel. */
  stabilization?: CameraStabilization;
}

export interface AudioSpec {
  /** Exact spoken line with delivery cues, or empty string when there is no speech. */
  dialogue: string;
  /** Distinct sound effects and foley cues timed to on-screen motion (1 to 10 items). */
  sfx: string[];
  /** Continuous environmental bed or room tone beneath foreground audio. */
  ambience: string;
  /** Musical score instrumentation and tempo, or 'none' for diegetic-only sound. */
  music: string;
}

export interface Veo3Prompt {
  /** Schema version identifier (e.g. '1.0'). */
  version: string;
  /** Concise human-readable title identifying the shot or preset. */
  title: string;
  /** Primary production category for organizing prompt templates. */
  category: PromptCategory;
  /** Output frame aspect ratio supported by Veo 3.1 workflows. */
  aspect_ratio: AspectRatio;
  /** Clip length in seconds (4, 6, or 8). */
  duration_seconds: DurationSeconds;
  /** Primary subject, physical appearance, materials, clothing, or product details. */
  subject: string;
  /** Chronological motion, gesture, interaction, or physical transition across the clip. */
  action: string;
  /** Physical setting, background architecture, surface textures, props, and atmosphere. */
  environment: string;
  /** Structured cinematography parameters controlling framing, lens optics, and motion. */
  camera: CameraSpec;
  /** Key light direction, color temperature, shadow softness, practical sources, and reflections. */
  lighting: string;
  /** Dominant and accent colors guiding color grading and set design (2 to 8 unique items). */
  color_palette: string[];
  /** Visual treatment, film stock or digital sensor texture, pacing, and editorial aesthetic. */
  style: string;
  /** Synchronized audio direction including spoken dialogue, foley effects, room tone, and score. */
  audio: AudioSpec;
  /** Explicit artifacts, text overlays, visual distortions, or elements to exclude (1 to 15 unique items). */
  negative_constraints: string[];
  /** Optional production guidance, timing beat notes, or prompt adaptation tips. */
  notes?: string;
  /** Optional lowercase hyphenated taxonomy tags (1 to 10 unique items). */
  tags?: string[];
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationFileResult {
  file: string;
  valid: boolean;
  errors: ValidationIssue[];
}

export interface ValidationReport {
  valid: boolean;
  strict: boolean;
  schema: string;
  summary: {
    total: number;
    passed: number;
    failed: number;
  };
  results: ValidationFileResult[];
}
