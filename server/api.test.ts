process.env.DATABASE_URL ||= "postgresql://smrte:smrte@localhost:5432/smrte_testing?schema=public";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

let baseUrl = "";
let server: { close: (callback?: () => void) => void };
let prisma: PrismaClient;
let createApp: () => Express;
let syncMarkdown: () => Promise<unknown>;
let dbAvailable = true;

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  const body = text ? JSON.parse(text) : undefined;
  if (!response.ok) throw new Error(text);
  return body;
}

beforeAll(async () => {
  ({ createApp } = await import("./app"));
  ({ prisma } = await import("./db"));
  ({ syncMarkdown } = await import("./seed"));
  try {
    await syncMarkdown();
  } catch (error) {
    dbAvailable = false;
    console.warn("Skipping API integration tests because Postgres is unavailable.", error);
    return;
  }
  const app = createApp();
  await new Promise<void>((resolve) => {
    const listener = app.listen(0, () => {
      const address = listener.address();
      if (typeof address === "object" && address) baseUrl = `http://127.0.0.1:${address.port}`;
      server = listener;
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(resolve));
  if (prisma) await prisma.$disconnect();
});

describe("operational API", () => {
  it("serves persisted bootstrap data", async () => {
    if (!dbAvailable) return;
    const data = await request("/api/bootstrap");
    expect(data.products.length).toBeGreaterThan(0);
    expect(data.features.length).toBeGreaterThan(0);
    expect(data.testers.length).toBeGreaterThan(0);
    expect(data.assignments.length).toBeGreaterThan(0);
  });

  it("creates admin-managed products, features, and campaign assignments", async () => {
    if (!dbAvailable) return;
    const suffix = Date.now();
    const product = await request("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: `api-product-${suffix}`, name: `API Product ${suffix}`, description: "API test product" })
    });
    const feature = await request("/api/features", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: `api-feature-${suffix}`,
        name: `API Feature ${suffix}`,
        productId: product.id,
        requirements: ["The API feature can be tested."],
        categories: [{ name: "Normal", weight: 3, blocksRelease: false, requiredEvidence: "notes", skill: "any", prompt: "Test the API feature.", expectedChecks: [] }]
      })
    });
    const campaign = await request("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `API Campaign ${suffix}` })
    });

    expect(feature.productId).toBe(product.id);
    expect(campaign.assignments.length).toBeGreaterThan(0);
  });

  it("lets a tester accept, submit, and receive admin defect review", async () => {
    if (!dbAvailable) return;
    const bootstrap = await request("/api/bootstrap");
    const assignment = bootstrap.assignments[0];
    await request(`/api/assignments/${assignment.id}/accept`, { method: "PATCH" });
    const submission = await request("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assignmentId: assignment.id,
        result: "fail",
        timeSpent: 12,
        device: "Chrome on Windows",
        browserVersion: "Chrome test",
        environment: assignment.mission.environment,
        stepsCompleted: 3,
        actualResult: "Observed a validation issue.",
        expectedResult: "Validation should block bad input.",
        severity: "medium",
        reproductionConfidence: 4,
        difficulty: 3,
        clarity: 4,
        uxConfusion: 2,
        scenarioQuality: 4,
        notes: "Clear reproduction steps with enough detail to validate the defect.",
        suggestedImprovement: "Improve validation feedback.",
        evidenceFiles: ["api-evidence.png"]
      })
    });
    const defect = await prisma.defect.findUniqueOrThrow({ where: { submissionId: submission.id } });
    const reviewed = await request(`/api/defects/${defect.id}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved", externalUrl: "https://linear.app/smrte/issue/API-1", adminNote: "Valid defect" })
    });

    expect(reviewed.status).toBe("approved");
    const updated = await prisma.testSubmission.findUniqueOrThrow({ where: { id: submission.id } });
    expect(updated.bugValidated).toBe(true);
  });

  it("lets an admin manually assign a feature test to a tester", async () => {
    if (!dbAvailable) return;
    const bootstrap = await request("/api/bootstrap");
    const feature = bootstrap.features.find((item: { categories: unknown[] }) => item.categories.length > 0);
    const tester = bootstrap.testers[0];
    const release = bootstrap.releases[0];
    const assignment = await request("/api/assignments/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        featureId: feature.id,
        testerId: tester.id,
        categoryId: feature.categories[0].id,
        assignmentDate: release.date.slice(0, 10),
        releaseId: release.id
      })
    });

    expect(assignment.testerId).toBe(tester.id);
    expect(assignment.mission.featureId).toBe(feature.id);
    expect(assignment.status).toBe("assigned");

    const persisted = await prisma.testAssignment.findUniqueOrThrow({ where: { id: assignment.id }, include: { mission: true } });
    expect(persisted.mission.featureId).toBe(feature.id);
  });
});
