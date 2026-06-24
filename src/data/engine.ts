import type { Badge, Feature, GamificationSettings, Mission, MissionFilters, Product, Release, Submission, Tester, TesterScore } from "../types";

export const testers: Tester[] = [
  {
    id: "ava",
    name: "Ava Singh",
    role: "Field tester",
    skill: "experienced",
    platforms: ["Android", "iOS"],
    availability: 3,
    streak: 8,
    feedbackQuality: 94
  },
  {
    id: "milo",
    name: "Milo Chen",
    role: "QA analyst",
    skill: "expert",
    platforms: ["web", "Android"],
    availability: 4,
    streak: 4,
    feedbackQuality: 88
  },
  {
    id: "nora",
    name: "Nora Patel",
    role: "Customer champion",
    skill: "any",
    platforms: ["web", "iOS"],
    availability: 2,
    streak: 12,
    feedbackQuality: 91
  }
];

export const submissions: Submission[] = [
  {
    missionId: "ava-report-assignment-critical",
    testerId: "ava",
    result: "pass",
    timeSpent: 18,
    device: "iPhone 15",
    browserVersion: "smrtE iOS beta 2.7.1",
    environment: "beta",
    stepsCompleted: 4,
    actualResult: "Assignment, notification, and history all matched expectations.",
    expectedResult: "Assignment is saved, notification is generated, and history updates.",
    evidenceFiles: ["report-assignment-pass.png"],
    reproductionConfidence: 5,
    difficulty: 2,
    clarity: 5,
    uxConfusion: 1,
    scenarioQuality: 5,
    notes: "Assignment, notification, and history all matched expectations.",
    suggestedImprovement: "No change needed.",
    bugValidated: false,
    highQualityRepro: true,
    reviewStatus: "approved",
    externalIssueUrl: "",
    adminNote: "Strong coverage notes."
  },
  {
    missionId: "milo-form-date-fields-critical",
    testerId: "milo",
    result: "fail",
    timeSpent: 26,
    device: "Chrome on Windows",
    browserVersion: "Chrome 126 / web beta",
    environment: "beta",
    stepsCompleted: 4,
    actualResult: "Past date validation allowed submission after reconnect.",
    expectedResult: "Invalid or past dates should be rejected with a clear message.",
    evidenceFiles: ["form-date-reconnect.mp4"],
    severity: "medium",
    reproductionConfidence: 4,
    difficulty: 4,
    clarity: 4,
    uxConfusion: 3,
    scenarioQuality: 4,
    notes: "Past date validation allowed submission after reconnect during the critical release flow.",
    suggestedImprovement: "Validate date after reconnect before allowing submit.",
    bugValidated: true,
    highQualityRepro: true,
    reviewStatus: "approved",
    externalIssueUrl: "https://linear.app/smrte/issue/SMRTE-217",
    adminNote: "Valid bug, medium severity."
  },
  {
    missionId: "milo-report-filters-edge",
    testerId: "milo",
    result: "pass",
    timeSpent: 11,
    device: "Safari on iPad",
    browserVersion: "Safari 18 / iPadOS beta",
    environment: "beta",
    stepsCompleted: 4,
    actualResult: "Filters combined, empty states appeared, and reset cleared the active selections.",
    expectedResult: "Filters should combine predictably and reset should clear active filters.",
    evidenceFiles: ["report-filters-reset.png"],
    reproductionConfidence: 3,
    difficulty: 2,
    clarity: 4,
    uxConfusion: 1,
    scenarioQuality: 4,
    notes: "Filters combined, empty states appeared, and reset cleared the active selections.",
    suggestedImprovement: "Keep empty-state copy as-is.",
    bugValidated: false,
    highQualityRepro: false,
    reviewStatus: "approved",
    externalIssueUrl: "",
    adminNote: ""
  }
];

export const defaultGamificationSettings: GamificationSettings = {
  enabled: true,
  normalTestPoints: 10,
  criticalTestPoints: 20,
  edgeTestPoints: 25,
  evidencePoints: 10,
  lowBugPoints: 20,
  mediumBugPoints: 40,
  highBugPoints: 75,
  criticalBugPoints: 100,
  dailyCompletionBonus: 30,
  streakBonus: 50
};

const roles = ["Project manager", "Field worker", "QA lead", "Customer reviewer", "Admin"];
const dataSeeds = ["North Tower", "Site Safety", "Concrete Pour", "Electrical Walkdown", "June Closeout"];

function addDays(date: string, days: number) {
  const parsed = new Date(`${date}T00:00:00`);
  parsed.setDate(parsed.getDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function riskWeight(risk: Feature["risk"]) {
  return { critical: 5, high: 4, medium: 2, low: 1 }[risk];
}

function statusWeight(status: Feature["status"]) {
  return { focus: 6, active: 3, stable: 1, "low-priority": 0, paused: -100, retired: -100 }[status];
}

export function rankFeatures(features: Feature[], release: Release) {
  return [...features]
    .filter((feature) => feature.status !== "paused" && feature.status !== "retired")
    .map((feature) => {
      const releaseBoost =
        (release.focusFeatures.includes(feature.id) ? 6 : 0) +
        (release.changedFeatures.includes(feature.id) ? 5 : 0) +
        (release.requiredRegression.includes(feature.id) ? 4 : 0);
      return {
        feature,
        score: riskWeight(feature.risk) + statusWeight(feature.status) + releaseBoost
      };
    })
    .sort((a, b) => b.score - a.score);
}

function bestCategory(feature: Feature, release: Release, offset: number) {
  const eligible = [...feature.categories].sort((a, b) => b.weight - a.weight);
  const required = eligible.find((category) => {
    return (
      (release.rules.criticalTestsRequired && category.name === "Critical") ||
      (release.rules.edgeTestsRequired && category.name === "Edge")
    );
  });
  return required ?? eligible[offset % Math.max(eligible.length, 1)];
}

export function generateMissions(products: Product[], features: Feature[], release: Release, testerList: Tester[] = testers): Mission[] {
  const ranked = rankFeatures(features, release);
  return testerList.flatMap((tester, testerIndex) => {
    return ranked.slice(0, tester.availability).map(({ feature }, featureIndex) => {
      const product = products.find((item) => item.id === feature.productId);
      const category = bestCategory(feature, release, testerIndex + featureIndex);
      const role = roles[(testerIndex + featureIndex) % roles.length];
      const seed = dataSeeds[(testerIndex * 2 + featureIndex) % dataSeeds.length];

      return {
        id: `${tester.id}-${feature.id}-${category.name.toLowerCase().replaceAll(" ", "-")}`,
        title: `${feature.name}: ${category.name} Mission`,
        productId: feature.productId,
        featureId: feature.id,
        category: category.name,
        testerId: tester.id,
        assignmentDate: addDays(release.date, Math.min(featureIndex, 2)),
        userRole: role,
        background: `You are a ${role.toLowerCase()} validating ${feature.name} in ${product?.name ?? "smrtE"} for ${release.name}.`,
        testData: [`Project: ${seed}`, `Environment: ${release.environment}`, `Tester device: ${tester.platforms.join(" or ")}`],
        steps: [
          category.prompt,
          `Use realistic ${seed} data and stay within the ${release.environment} environment.`,
          "Capture what you expected, what happened, and any confusing UX moments.",
          "Do not perform destructive production actions."
        ],
        expectedBehavior: feature.requirements,
        questions: [
          `Did ${feature.name} behave according to the listed requirements?`,
          "Did anything crash, freeze, or feel confusing?",
          "Were permissions, notifications, validation, or history affected?",
          "Would you trust this behavior in the release?"
        ],
        evidenceRequested: category.requiredEvidence,
        environment: release.environment,
        dueDate: release.rules.deadline,
        points: 10 + category.weight * 3 + (feature.risk === "critical" ? 5 : 0),
        status: "assigned"
      };
    });
  });
}

export function filterMissionsForTester(missions: Mission[], filters: MissionFilters) {
  return missions.filter((mission) => {
    const testerMatches = filters.testerId === "all" || mission.testerId === filters.testerId;
    const dateMatches = !filters.date || mission.assignmentDate === filters.date || mission.dueDate === filters.date;
    return testerMatches && dateMatches;
  });
}

export function calculateReadiness(features: Feature[], release: Release, missions: Mission[], completed: Submission[]) {
  const focusSet = new Set(release.focusFeatures);
  const changedSet = new Set(release.changedFeatures);
  const completedMissionIds = new Set(completed.map((submission) => submission.missionId));
  const failed = completed.filter((submission) => submission.result === "fail");
  const blockers = completed.filter((submission) => submission.result === "blocked" || submission.severity === "critical");
  const criticalMissions = missions.filter((mission) => mission.category === "Critical");
  const criticalCompleted = criticalMissions.filter((mission) => completedMissionIds.has(mission.id));
  const focusCovered = features.filter((feature) => focusSet.has(feature.id)).filter((feature) => missions.some((mission) => mission.featureId === feature.id && completedMissionIds.has(mission.id)));
  const untestedChanged = features.filter((feature) => changedSet.has(feature.id) && !missions.some((mission) => mission.featureId === feature.id && completedMissionIds.has(mission.id)));

  const criticalCompletion = criticalMissions.length ? criticalCompleted.length / criticalMissions.length : 1;
  const criticalPassRate = criticalCompleted.length
    ? criticalCompleted.filter((mission) => completed.find((submission) => submission.missionId === mission.id)?.result === "pass").length / criticalCompleted.length
    : 1;
  const focusCoverage = focusSet.size ? focusCovered.length / focusSet.size : 1;
  const penalty = blockers.length * 12 + failed.length * 5 + untestedChanged.length * 6;
  const score = Math.max(0, Math.min(100, Math.round(criticalCompletion * 35 + criticalPassRate * 25 + focusCoverage * 25 + 15 - penalty)));

  return {
    score,
    status: score >= 85 ? "Ready with caution" : score >= 70 ? "Needs focused testing" : "Not ready",
    criticalCompletion,
    criticalPassRate,
    focusCoverage,
    blockers: blockers.length,
    failed: failed.length,
    untestedChanged
  };
}

const badges: Badge[] = [
  { id: "streak", label: "Perfect Week", description: "Maintained a 5+ day testing streak." },
  { id: "critical", label: "Critical Tester", description: "Completed critical release coverage." },
  { id: "edge", label: "Edge Case Hunter", description: "Completed edge-case testing." },
  { id: "bug", label: "Bug Hunter", description: "Found a validated defect." },
  { id: "repro", label: "Screenshot Pro", description: "Submitted useful evidence or reproduction details." },
  { id: "ten", label: "10 Tests Completed", description: "Completed ten testing missions." }
];

function categoryPoints(mission: Mission | undefined, settings: GamificationSettings) {
  if (!mission) return settings.normalTestPoints;
  if (mission.category === "Critical") return settings.criticalTestPoints;
  if (mission.category === "Edge") return settings.edgeTestPoints;
  return settings.normalTestPoints;
}

function bugPoints(submission: Submission, settings: GamificationSettings) {
  if (submission.reviewStatus !== "approved" || !submission.bugValidated) return 0;
  if (submission.severity === "critical") return settings.criticalBugPoints;
  if (submission.severity === "high") return settings.highBugPoints;
  if (submission.severity === "medium") return settings.mediumBugPoints;
  return settings.lowBugPoints;
}

export function scoreTesters(
  missions: Mission[],
  completed: Submission[],
  settings: GamificationSettings = defaultGamificationSettings,
  testerList: Tester[] = testers
): TesterScore[] {
  const scores = testerList
    .map((tester) => {
      const testerMissions = missions.filter((mission) => mission.testerId === tester.id);
      const testerSubmissions = completed.filter((submission) => submission.testerId === tester.id);
      const completedBase = testerSubmissions.reduce((sum, submission) => {
        const mission = testerMissions.find((item) => item.id === submission.missionId);
        return sum + categoryPoints(mission, settings);
      }, 0);
      const evidenceCount = testerSubmissions.filter((submission) => submission.evidenceFiles.length > 0).length;
      const validBugs = testerSubmissions.filter((submission) => submission.bugValidated && submission.reviewStatus === "approved").length;
      const rejectedBugs = testerSubmissions.filter((submission) => submission.reviewStatus === "rejected").length;
      const pendingReviews = testerSubmissions.filter((submission) => submission.reviewStatus === "pending").length;
      const highQuality = testerSubmissions.filter((submission) => submission.highQualityRepro || submission.notes.length > 90).length;
      const completedToday = testerMissions.length > 0 && testerMissions.every((mission) => testerSubmissions.some((submission) => submission.missionId === mission.id));
      const bugBonus = testerSubmissions.reduce((sum, submission) => sum + bugPoints(submission, settings), 0);
      const earned = [
        tester.streak >= 5 ? badges[0] : undefined,
        testerSubmissions.some((submission) => testerMissions.find((mission) => mission.id === submission.missionId)?.category === "Critical") ? badges[1] : undefined,
        testerSubmissions.some((submission) => testerMissions.find((mission) => mission.id === submission.missionId)?.category === "Edge") ? badges[2] : undefined,
        validBugs ? badges[3] : undefined,
        evidenceCount ? badges[4] : undefined,
        testerSubmissions.length >= 10 ? badges[5] : undefined
      ].filter(Boolean) as Badge[];

      return {
        tester,
        points: settings.enabled
          ? completedBase +
            evidenceCount * settings.evidencePoints +
            bugBonus +
            highQuality * 10 +
            (completedToday ? settings.dailyCompletionBonus : 0) +
            (tester.streak >= 5 ? settings.streakBonus : 0)
          : 0,
        completed: testerSubmissions.length,
        validBugs,
        badges: settings.enabled ? earned : [],
        rank: 0,
        bugsRejected: rejectedBugs,
        pendingReviews,
        nextBadgeProgress: testerSubmissions.length < 10 ? `${testerSubmissions.length}/10 tests completed` : "100 tests completed"
      };
    })
    .sort((a, b) => b.points - a.points);

  return scores.map((score, index) => ({ ...score, rank: index + 1 }));
}

export function exportCsv(missions: Mission[], completed: Submission[]) {
  const rows = [
    ["Mission", "Tester", "Assigned Date", "Due Date", "Feature", "Category", "Result", "Environment", "Points"],
    ...missions.map((mission) => {
      const submission = completed.find((item) => item.missionId === mission.id);
      return [
        mission.title,
        mission.testerId,
        mission.assignmentDate,
        mission.dueDate,
        mission.featureId,
        mission.category,
        submission?.result ?? "assigned",
        mission.environment,
        String(mission.points)
      ];
    })
  ];

  return rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n");
}
