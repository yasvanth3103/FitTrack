import { describe, expect, it } from "vitest";
import { FormValidator, validatePhotoFile } from "../utils/validation";
import { setError } from "../components/workouts/WorkoutEditor";
import { parseHash } from "../hooks/useRoute";

describe("FormValidator", () => {
  it("validates required text, numbers, ranges and integers", () => {
    const v = new FormValidator({ name: "  Chest Day ", reps: "8.5", weight: "-1", empty: "" });
    expect(v.text("name", { label: "Name", max: 80, required: true })).toBe("Chest Day");
    v.number("reps", { label: "Reps", integer: true });
    v.number("weight", { label: "Weight", min: 0 });
    expect(v.number("empty", { label: "Optional" })).toBeNull();
    v.text("missing", { label: "Food", max: 10, required: true });
    expect(v.errors).toEqual({ reps: "Reps must be a whole number.", weight: "Weight must be at least 0.", missing: "Food is required." });
    expect(v.ok).toBe(false);
  });
  it("rejects future and malformed dates", () => {
    const v = new FormValidator({ a: "2999-01-01", b: "not-a-date", c: "2024-02-10" });
    v.date("a", "Date", { notFuture: true }); v.date("b", "Date"); v.date("c", "Date", { notFuture: true });
    expect(Object.keys(v.errors)).toEqual(["a", "b"]);
  });
});

describe("photo validation", () => {
  it("accepts jpg/png/webp up to 5 MB", () => {
    expect(validatePhotoFile({ name: "a.JPG", type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validatePhotoFile({ name: "a.webp", type: "image/webp", size: 5 * 1024 * 1024 })).toBeNull();
  });
  it("rejects other types, spoofed extensions, empty and oversize files", () => {
    expect(validatePhotoFile({ name: "a.gif", type: "image/gif", size: 10 })).toMatch(/Only JPG/);
    expect(validatePhotoFile({ name: "a.exe", type: "image/png", size: 10 })).toMatch(/Only JPG/);
    expect(validatePhotoFile({ name: "a.png", type: "image/png", size: 0 })).toMatch(/empty/);
    expect(validatePhotoFile({ name: "a.png", type: "image/png", size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
  });
});

describe("workout set validation", () => {
  it("requires weight 0–1000 and whole reps 0–1000", () => {
    expect(setError({ weight: "60", reps: "8" })).toBeNull();
    expect(setError({ weight: "0", reps: "15" })).toBeNull();
    expect(setError({ weight: "", reps: "8" })).toMatch(/Weight/);
    expect(setError({ weight: "1001", reps: "8" })).toMatch(/Weight/);
    expect(setError({ weight: "50", reps: "7.5" })).toMatch(/Reps/);
  });
});

describe("routing", () => {
  it("parses hash routes and falls back to dashboard", () => {
    expect(parseHash("#/workouts/abc")).toEqual({ page: "workouts", id: "abc" });
    expect(parseHash("#/habits")).toEqual({ page: "habits", id: undefined });
    expect(parseHash("#/nope")).toEqual({ page: "dashboard" });
    expect(parseHash("")).toEqual({ page: "dashboard" });
  });
});
