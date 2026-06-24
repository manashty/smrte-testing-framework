import { describe, expect, it } from "vitest";
import { filterMissionsForTester, generateMissions, scoreTesters, submissions, calculateReadiness } from "./engine";
import { loadMarkdownCatalog } from "./markdown";

describe("smrtE testing engine", () => {
  it("loads products, features, and releases from Markdown definitions", () => {
    const catalog = loadMarkdownCatalog();

    expect(catalog.products.map((product) => product.id)).toContain("smrte-mobile");
    expect(catalog.features.find((feature) => feature.id === "report-assignment")?.categories).toHaveLength(4);
    expect(catalog.releases[0].focusFeatures).toContain("form-date-fields");
  });

  it("generates release-focused missions with requirement-bound expected behavior", () => {
    const catalog = loadMarkdownCatalog();
    const missions = generateMissions(catalog.products, catalog.features, catalog.releases[0]);
    const reportMission = missions.find((mission) => mission.featureId === "report-assignment");

    expect(missions.length).toBeGreaterThan(3);
    expect(reportMission?.environment).toBe("beta");
    expect(reportMission?.assignmentDate).toBe("2026-06-16");
    expect(reportMission?.expectedBehavior).toContain("Assigned users should receive notification.");
    expect(reportMission?.steps.join(" ")).toContain("Do not perform destructive production actions.");
  });

  it("filters tester missions by person and assigned date", () => {
    const catalog = loadMarkdownCatalog();
    const missions = generateMissions(catalog.products, catalog.features, catalog.releases[0]);
    const filtered = filterMissionsForTester(missions, { testerId: "ava", date: "2026-06-16" });

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((mission) => mission.testerId === "ava")).toBe(true);
    expect(filtered.every((mission) => mission.assignmentDate === "2026-06-16")).toBe(true);
  });

  it("calculates readiness and gamified tester scores", () => {
    const catalog = loadMarkdownCatalog();
    const missions = generateMissions(catalog.products, catalog.features, catalog.releases[0]);
    const readiness = calculateReadiness(catalog.features, catalog.releases[0], missions, submissions);
    const scores = scoreTesters(missions, submissions);

    expect(readiness.score).toBeGreaterThanOrEqual(0);
    expect(readiness.score).toBeLessThanOrEqual(100);
    expect(scores[0].points).toBeGreaterThan(scores.at(-1)?.points ?? 0);
    expect(scores.flatMap((score) => score.badges.map((badge) => badge.id))).toContain("streak");
  });
});
