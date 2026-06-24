export type ProductStatus = "active" | "paused" | "retired";
export type FeatureStatus = "active" | "focus" | "stable" | "low-priority" | "paused" | "retired";
export type RiskLevel = "critical" | "high" | "medium" | "low";
export type CategoryName = "Critical" | "Normal" | "Edge" | "Low Priority";
export type SubmissionResult = "pass" | "fail" | "blocked" | "unclear";
export type ReviewStatus = "pending" | "approved" | "rejected";

export interface Product {
  id: string;
  name: string;
  status: ProductStatus;
  owner: string;
  platforms: string[];
  defaultTestFrequency: string;
  description: string;
  featureIds: string[];
}

export interface TestCategory {
  id?: string;
  name: CategoryName;
  weight: number;
  blocksRelease: boolean;
  requiredEvidence: string;
  skill: string;
  prompt: string;
  expectedChecks: string[];
}

export interface Feature {
  id: string;
  name: string;
  productId: string;
  status: FeatureStatus;
  risk: RiskLevel;
  owner: string;
  tags: string[];
  lastReleaseAffected?: string;
  description: string;
  requirements: string[];
  categories: TestCategory[];
  lastTestedDate: string;
  knownIssues: number;
}

export interface Release {
  id: string;
  name: string;
  date: string;
  environment: string;
  status: string;
  changedFeatures: string[];
  focusFeatures: string[];
  requiredRegression: string[];
  rules: {
    minimumTesters: number;
    criticalTestsRequired: boolean;
    edgeTestsRequired: boolean;
    dailyAssignmentCount: number;
    deadline: string;
  };
}

export interface Tester {
  id: string;
  name: string;
  role: string;
  skill: "any" | "experienced" | "expert";
  platforms: string[];
  availability: number;
  streak: number;
  feedbackQuality: number;
}

export interface Mission {
  id: string;
  title: string;
  productId: string;
  featureId: string;
  category: CategoryName;
  testerId: string;
  assignmentDate: string;
  userRole: string;
  background: string;
  testData: string[];
  steps: string[];
  expectedBehavior: string[];
  questions: string[];
  evidenceRequested: string;
  environment: string;
  dueDate: string;
  points: number;
  status: "assigned" | "accepted" | "submitted" | "skipped";
}

export interface MissionFilters {
  testerId: string;
  date: string;
}

export interface Submission {
  missionId: string;
  testerId: string;
  result: SubmissionResult;
  timeSpent: number;
  device: string;
  browserVersion: string;
  environment: string;
  stepsCompleted: number;
  actualResult: string;
  expectedResult: string;
  evidenceFiles: string[];
  severity?: "low" | "medium" | "high" | "critical";
  reproductionConfidence: number;
  difficulty: number;
  clarity: number;
  uxConfusion: number;
  scenarioQuality: number;
  notes: string;
  suggestedImprovement: string;
  bugValidated: boolean;
  highQualityRepro: boolean;
  reviewStatus: ReviewStatus;
  externalIssueUrl: string;
  adminNote: string;
}

export interface Badge {
  id: string;
  label: string;
  description: string;
}

export interface TesterScore {
  tester: Tester;
  points: number;
  completed: number;
  validBugs: number;
  badges: Badge[];
  rank: number;
  bugsRejected: number;
  pendingReviews: number;
  nextBadgeProgress: string;
}

export interface GamificationSettings {
  enabled: boolean;
  normalTestPoints: number;
  criticalTestPoints: number;
  edgeTestPoints: number;
  evidencePoints: number;
  lowBugPoints: number;
  mediumBugPoints: number;
  highBugPoints: number;
  criticalBugPoints: number;
  dailyCompletionBonus: number;
  streakBonus: number;
}
