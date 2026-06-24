import { prisma } from "./db";

const roles = ["Project manager", "Field worker", "QA lead", "Customer reviewer", "Admin"];
const seeds = ["North Tower", "Site Safety", "Concrete Pour", "Electrical Walkdown", "June Closeout"];

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function riskWeight(risk: string) {
  return { critical: 5, high: 4, medium: 2, low: 1 }[risk as "critical"] ?? 1;
}

function statusWeight(status: string) {
  return { focus: 6, active: 3, stable: 1, "low-priority": 0, paused: -100, retired: -100 }[status as "focus"] ?? 1;
}

function categoryPoints(category: string, risk: string, weight: number) {
  return 10 + weight * 3 + (risk === "critical" ? 5 : 0);
}

function slug(input: string) {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export async function createManualAssignment(input: {
  featureId: string;
  testerId: string;
  categoryId?: string;
  assignmentDate: Date;
  dueDate?: Date;
  releaseId?: string;
}) {
  const [release, feature, tester] = await Promise.all([
    input.releaseId
      ? prisma.release.findUnique({ where: { id: input.releaseId } })
      : prisma.release.findFirst({ orderBy: { date: "desc" } }),
    prisma.feature.findUniqueOrThrow({
      where: { id: input.featureId },
      include: { product: true, requirements: true, categories: true }
    }),
    prisma.testerProfile.findUniqueOrThrow({ where: { id: input.testerId }, include: { user: true } })
  ]);
  if (!release) throw new Error("No release exists. Run Markdown sync or seed first.");

  const category =
    (input.categoryId && feature.categories.find((candidate) => candidate.id === input.categoryId)) ??
    feature.categories.find((candidate) => candidate.name === "Normal") ??
    feature.categories[0];
  if (!category) throw new Error(`Feature ${feature.name} does not have any test categories.`);

  const assignmentDate = input.assignmentDate;
  const dueDate = input.dueDate ?? release.deadline;
  const role = tester.user.role || "Tester";
  const missionId = `manual-${release.id}-${tester.id}-${feature.id}-${slug(category.name)}-${assignmentDate.toISOString().slice(0, 10)}-${Date.now()}`;

  const mission = await prisma.generatedTestMission.create({
    data: {
      id: missionId,
      title: `${feature.name}: ${category.name} Mission`,
      productId: feature.productId,
      featureId: feature.id,
      category: category.name,
      userRole: role,
      background: `You are ${tester.user.name}, validating ${feature.name} in ${feature.product.name} for ${release.name}.`,
      testData: [`Environment: ${release.environment}`, `Tester device: ${tester.platforms.join(" or ")}`],
      steps: [
        category.prompt,
        `Use realistic test data and stay within the ${release.environment} environment.`,
        "Capture what you expected, what happened, and any confusing UX moments.",
        "Do not perform destructive production actions."
      ],
      expectedBehavior: feature.requirements.map((requirement) => requirement.text),
      questions: [
        `Did ${feature.name} behave according to the listed requirements?`,
        "Did anything crash, freeze, or feel confusing?",
        "Were permissions, notifications, validation, or history affected?",
        "Would you trust this behavior in the release?"
      ],
      evidenceRequested: category.requiredEvidence,
      environment: release.environment,
      points: categoryPoints(category.name, feature.risk, category.weight)
    }
  });

  return prisma.testAssignment.create({
    data: {
      missionId: mission.id,
      testerId: tester.id,
      assignmentDate,
      dueDate,
      status: "assigned"
    },
    include: { mission: true, tester: { include: { user: true } }, submission: { include: { attachments: true, defect: true } } }
  });
}

export async function generateAssignments(releaseId?: string, campaignId?: string) {
  const release =
    (releaseId && (await prisma.release.findUnique({ where: { id: releaseId }, include: { features: true } }))) ??
    (await prisma.release.findFirst({ include: { features: true }, orderBy: { date: "desc" } }));
  if (!release) throw new Error("No release exists. Run Markdown sync or seed first.");

  const features = await prisma.feature.findMany({ include: { requirements: true, categories: true } });
  const products = await prisma.product.findMany();
  const testers = await prisma.testerProfile.findMany({ include: { user: true }, where: { excluded: false } });
  const focus = new Set(release.features.filter((item) => item.kind === "focus").map((item) => item.featureId));
  const changed = new Set(release.features.filter((item) => item.kind === "changed").map((item) => item.featureId));
  const regression = new Set(release.features.filter((item) => item.kind === "regression").map((item) => item.featureId));

  const ranked = features
    .filter((feature) => feature.status !== "paused" && feature.status !== "retired")
    .map((feature) => ({
      feature,
      score:
        riskWeight(feature.risk) +
        statusWeight(feature.status) +
        (focus.has(feature.id) ? 6 : 0) +
        (changed.has(feature.id) ? 5 : 0) +
        (regression.has(feature.id) ? 4 : 0)
    }))
    .sort((a, b) => b.score - a.score);

  const assignments = [];
  for (const [testerIndex, tester] of testers.entries()) {
    const selected = ranked.slice(0, Math.min(tester.availability, release.dailyAssignmentCount || tester.availability));
    for (const [featureIndex, item] of selected.entries()) {
      const feature = item.feature;
      const categories = [...feature.categories].sort((a, b) => b.weight - a.weight);
      const category =
        categories.find((candidate) => (release.criticalTestsRequired && candidate.name === "Critical") || (release.edgeTestsRequired && candidate.name === "Edge")) ??
        categories[featureIndex % Math.max(categories.length, 1)];
      if (!category) continue;

      const product = products.find((candidate) => candidate.id === feature.productId);
      const role = roles[(testerIndex + featureIndex) % roles.length];
      const seed = seeds[(testerIndex * 2 + featureIndex) % seeds.length];
      const missionId = `${release.id}-${tester.id}-${feature.id}-${category.name.toLowerCase().replaceAll(" ", "-")}`;
      const assignmentDate = addDays(release.date, Math.min(featureIndex, 2));

      const mission = await prisma.generatedTestMission.upsert({
        where: { id: missionId },
        update: {
          title: `${feature.name}: ${category.name} Mission`,
          points: categoryPoints(category.name, feature.risk, category.weight)
        },
        create: {
          id: missionId,
          title: `${feature.name}: ${category.name} Mission`,
          productId: feature.productId,
          featureId: feature.id,
          category: category.name,
          userRole: role,
          background: `You are a ${role.toLowerCase()} validating ${feature.name} in ${product?.name ?? "smrtE"} for ${release.name}.`,
          testData: [`Project: ${seed}`, `Environment: ${release.environment}`, `Tester device: ${tester.platforms.join(" or ")}`],
          steps: [
            category.prompt,
            `Use realistic ${seed} data and stay within the ${release.environment} environment.`,
            "Capture what you expected, what happened, and any confusing UX moments.",
            "Do not perform destructive production actions."
          ],
          expectedBehavior: feature.requirements.map((requirement) => requirement.text),
          questions: [
            `Did ${feature.name} behave according to the listed requirements?`,
            "Did anything crash, freeze, or feel confusing?",
            "Were permissions, notifications, validation, or history affected?",
            "Would you trust this behavior in the release?"
          ],
          evidenceRequested: category.requiredEvidence,
          environment: release.environment,
          points: categoryPoints(category.name, feature.risk, category.weight)
        }
      });

      const assignment = await prisma.testAssignment.upsert({
        where: {
          id: `${mission.id}-${assignmentDate.toISOString().slice(0, 10)}`
        },
        update: { dueDate: release.deadline, campaignId },
        create: {
          id: `${mission.id}-${assignmentDate.toISOString().slice(0, 10)}`,
          missionId: mission.id,
          testerId: tester.id,
          campaignId,
          assignmentDate,
          dueDate: release.deadline
        },
        include: { mission: true, tester: { include: { user: true } }, submission: true }
      });
      assignments.push(assignment);
    }
  }

  return assignments;
}
