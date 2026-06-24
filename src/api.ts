import type { Feature, GamificationSettings, Mission, Product, Release, Submission, Tester } from "./types";

const jsonHeaders = { "Content-Type": "application/json" };

export type BootstrapData = {
  products: Product[];
  features: Array<Omit<Feature, "requirements"> & { requirements: string[] }>;
  releases: Array<{
    id: string;
    name: string;
    date: string;
    environment: string;
    status: string;
    minimumTesters: number;
    criticalTestsRequired: boolean;
    edgeTestsRequired: boolean;
    dailyAssignmentCount: number;
    deadline: string;
    features: Array<{ featureId: string; kind: string }>;
  }>;
  testers: Tester[];
  assignments: DbAssignment[];
  settings: GamificationSettings;
};

export type DbAssignment = {
  id: string;
  assignmentDate: string;
  dueDate: string;
  status: Mission["status"];
  testerId: string;
  mission: {
    id: string;
    title: string;
    productId: string;
    featureId: string;
    category: Mission["category"];
    userRole: string;
    background: string;
    testData: string[];
    steps: string[];
    expectedBehavior: string[];
    questions: string[];
    evidenceRequested: string;
    environment: string;
    points: number;
  };
  submission?: {
    id: string;
    result: Submission["result"];
    timeSpent: number;
    device: string;
    browserVersion: string;
    environment: string;
    stepsCompleted: number;
    actualResult: string;
    expectedResult: string;
    severity?: Submission["severity"];
    reproductionConfidence: number;
    difficulty: number;
    clarity: number;
    uxConfusion: number;
    scenarioQuality: number;
    notes: string;
    suggestedImprovement: string;
    reviewStatus: Submission["reviewStatus"];
    bugValidated: boolean;
    highQualityRepro: boolean;
    externalIssueUrl: string;
    adminNote: string;
    attachments: Array<{ fileName: string }>;
    defect?: { id: string; status: string };
  } | null;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

export const api = {
  bootstrap: () => request<BootstrapData>("/api/bootstrap"),
  syncMarkdown: () => request<BootstrapData>("/api/markdown/sync", { method: "POST" }),
  createProduct: (body: Partial<Product>) => request<Product>("/api/products", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  updateProduct: (id: string, body: Partial<Product>) => request<Product>(`/api/products/${id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) }),
  createFeature: (body: Partial<Feature>) => request<Feature>("/api/features", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  updateFeature: (id: string, body: Partial<Feature>) => request<Feature>(`/api/features/${id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) }),
  updateRelease: (id: string, body: Record<string, unknown>) => request(`/api/releases/${id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) }),
  createCampaign: (body: { name: string; releaseId?: string; deadline?: string }) => request("/api/campaigns", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  generateAssignments: (body: { releaseId?: string; campaignId?: string }) =>
    request<DbAssignment[]>("/api/assignments/generate", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  createManualAssignment: (body: { featureId: string; testerId: string; categoryId?: string; assignmentDate: string; dueDate?: string; releaseId?: string }) =>
    request<DbAssignment>("/api/assignments/manual", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  createTester: (body: Partial<Tester>) => request("/api/testers", { method: "POST", headers: jsonHeaders, body: JSON.stringify(body) }),
  updateTester: (id: string, body: Partial<Tester>) => request(`/api/testers/${id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) }),
  acceptAssignment: (id: string) => request(`/api/assignments/${id}/accept`, { method: "PATCH" }),
  skipAssignment: (id: string) => request(`/api/assignments/${id}/skip`, { method: "PATCH" }),
  submitMission: (submission: Submission) =>
    request("/api/submissions", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ ...submission, assignmentId: submission.missionId })
    }),
  reviewDefect: (id: string, body: { status: string; externalUrl?: string; adminNote?: string }) =>
    request(`/api/defects/${id}/review`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) }),
  updateGamification: (body: Partial<GamificationSettings>) =>
    request<GamificationSettings>("/api/gamification/settings", { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(body) }),
  runScheduler: () => request<Array<{ schedule: string; assignments: number }>>("/api/scheduler/run", { method: "POST" })
};

export function releaseFromDb(input: BootstrapData["releases"][number]): Release {
  return {
    id: input.id,
    name: input.name,
    date: input.date.slice(0, 10),
    environment: input.environment,
    status: input.status,
    changedFeatures: input.features.filter((feature) => feature.kind === "changed").map((feature) => feature.featureId),
    focusFeatures: input.features.filter((feature) => feature.kind === "focus").map((feature) => feature.featureId),
    requiredRegression: input.features.filter((feature) => feature.kind === "regression").map((feature) => feature.featureId),
    rules: {
      minimumTesters: input.minimumTesters,
      criticalTestsRequired: input.criticalTestsRequired,
      edgeTestsRequired: input.edgeTestsRequired,
      dailyAssignmentCount: input.dailyAssignmentCount,
      deadline: input.deadline.slice(0, 10)
    }
  };
}

export function missionFromAssignment(assignment: DbAssignment): Mission {
  return {
    id: assignment.id,
    title: assignment.mission.title,
    productId: assignment.mission.productId,
    featureId: assignment.mission.featureId,
    category: assignment.mission.category,
    testerId: assignment.testerId,
    assignmentDate: assignment.assignmentDate.slice(0, 10),
    userRole: assignment.mission.userRole,
    background: assignment.mission.background,
    testData: assignment.mission.testData,
    steps: assignment.mission.steps,
    expectedBehavior: assignment.mission.expectedBehavior,
    questions: assignment.mission.questions,
    evidenceRequested: assignment.mission.evidenceRequested,
    environment: assignment.mission.environment,
    dueDate: assignment.dueDate.slice(0, 10),
    points: assignment.mission.points,
    status: assignment.status
  };
}

export function submissionFromAssignment(assignment: DbAssignment): Submission | undefined {
  if (!assignment.submission) return undefined;
  return {
    missionId: assignment.id,
    testerId: assignment.testerId,
    result: assignment.submission.result,
    timeSpent: assignment.submission.timeSpent,
    device: assignment.submission.device,
    browserVersion: assignment.submission.browserVersion,
    environment: assignment.submission.environment,
    stepsCompleted: assignment.submission.stepsCompleted,
    actualResult: assignment.submission.actualResult,
    expectedResult: assignment.submission.expectedResult,
    evidenceFiles: assignment.submission.attachments.map((attachment) => attachment.fileName),
    severity: assignment.submission.severity,
    reproductionConfidence: assignment.submission.reproductionConfidence,
    difficulty: assignment.submission.difficulty,
    clarity: assignment.submission.clarity,
    uxConfusion: assignment.submission.uxConfusion,
    scenarioQuality: assignment.submission.scenarioQuality,
    notes: assignment.submission.notes,
    suggestedImprovement: assignment.submission.suggestedImprovement,
    bugValidated: assignment.submission.bugValidated,
    highQualityRepro: assignment.submission.highQualityRepro,
    reviewStatus: assignment.submission.reviewStatus,
    externalIssueUrl: assignment.submission.externalIssueUrl,
    adminNote: assignment.submission.adminNote
  };
}
