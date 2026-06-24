import type { Prisma } from "@prisma/client";

type AssignmentWithSubmission = Prisma.TestAssignmentGetPayload<{
  include: {
    mission: true;
    submission: { include: { attachments: true; defect: true } };
  };
}>;

type TesterWithUser = Prisma.TesterProfileGetPayload<{ include: { user: true } }>;

type Settings = {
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
};

function categoryPoints(category: string, settings: Settings) {
  if (category === "Critical") return settings.criticalTestPoints;
  if (category === "Edge") return settings.edgeTestPoints;
  return settings.normalTestPoints;
}

function bugPoints(severity: string | null | undefined, settings: Settings) {
  if (severity === "critical") return settings.criticalBugPoints;
  if (severity === "high") return settings.highBugPoints;
  if (severity === "medium") return settings.mediumBugPoints;
  return settings.lowBugPoints;
}

export function scoreTesters(testers: TesterWithUser[], assignments: AssignmentWithSubmission[], settings: Settings) {
  const rows = testers
    .filter((tester) => !tester.excluded)
    .map((tester) => {
      const testerAssignments = assignments.filter((assignment) => assignment.testerId === tester.id);
      const submissions = testerAssignments.map((assignment) => assignment.submission).filter(Boolean);
      const validBugs = submissions.filter((submission) => submission?.bugValidated && submission.reviewStatus === "approved").length;
      const rejected = submissions.filter((submission) => submission?.reviewStatus === "rejected").length;
      const pending = submissions.filter((submission) => submission?.reviewStatus === "pending").length;
      const evidenceCount = submissions.filter((submission) => (submission?.attachments.length ?? 0) > 0).length;
      const highQuality = submissions.filter((submission) => submission?.highQualityRepro || (submission?.notes.length ?? 0) > 90).length;
      const bugBonus = submissions.reduce((sum, submission) => {
        if (!submission?.bugValidated || submission.reviewStatus !== "approved") return sum;
        return sum + bugPoints(submission.severity, settings);
      }, 0);
      const completedBase = testerAssignments.reduce((sum, assignment) => {
        return assignment.submission ? sum + categoryPoints(assignment.mission.category, settings) : sum;
      }, 0);
      const completedAll = testerAssignments.length > 0 && testerAssignments.every((assignment) => assignment.submission);
      const points = settings.enabled
        ? completedBase +
          evidenceCount * settings.evidencePoints +
          bugBonus +
          highQuality * 10 +
          (completedAll ? settings.dailyCompletionBonus : 0) +
          (tester.streak >= 5 ? settings.streakBonus : 0)
        : 0;
      const badges = [
        tester.streak >= 5 ? "Perfect Week" : undefined,
        testerAssignments.some((assignment) => assignment.submission && assignment.mission.category === "Critical") ? "Critical Tester" : undefined,
        testerAssignments.some((assignment) => assignment.submission && assignment.mission.category === "Edge") ? "Edge Case Hunter" : undefined,
        validBugs ? "Bug Hunter" : undefined,
        evidenceCount ? "Screenshot Pro" : undefined
      ].filter(Boolean);

      return {
        tester: {
          id: tester.id,
          name: tester.user.name,
          role: tester.user.role,
          skill: tester.skill,
          platforms: tester.platforms,
          availability: tester.availability,
          streak: tester.streak,
          feedbackQuality: tester.feedbackQuality,
          excluded: tester.excluded
        },
        points,
        completed: submissions.length,
        validBugs,
        bugsRejected: rejected,
        pendingReviews: pending,
        badges,
        nextBadgeProgress: submissions.length < 10 ? `${submissions.length}/10 tests completed` : "100 tests completed"
      };
    })
    .sort((a, b) => b.points - a.points);

  return rows.map((row, index) => ({ ...row, rank: index + 1 }));
}
