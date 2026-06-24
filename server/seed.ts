import { prisma, audit } from "./db";
import { loadMarkdownCatalog } from "./markdown";
import { generateAssignments } from "./assignments";

export async function syncMarkdown() {
  const catalog = loadMarkdownCatalog();

  for (const product of catalog.products) {
    await prisma.product.upsert({
      where: { id: product.id },
      update: {
        name: product.name,
        description: product.description,
        owner: product.owner,
        status: product.status,
        platforms: product.platforms,
        defaultTestFrequency: product.defaultTestFrequency
      },
      create: {
        id: product.id,
        name: product.name,
        description: product.description,
        owner: product.owner,
        status: product.status,
        platforms: product.platforms,
        defaultTestFrequency: product.defaultTestFrequency
      }
    });
  }

  for (const feature of catalog.features) {
    await prisma.feature.upsert({
      where: { id: feature.id },
      update: {
        name: feature.name,
        description: feature.description,
        owner: feature.owner,
        status: feature.status,
        risk: feature.risk,
        tags: feature.tags,
        lastReleaseAffected: feature.lastReleaseAffected,
        productId: feature.productId
      },
      create: {
        id: feature.id,
        name: feature.name,
        description: feature.description,
        owner: feature.owner,
        status: feature.status,
        risk: feature.risk,
        tags: feature.tags,
        lastReleaseAffected: feature.lastReleaseAffected,
        productId: feature.productId
      }
    });
    await prisma.requirement.deleteMany({ where: { featureId: feature.id } });
    await prisma.testCategory.deleteMany({ where: { featureId: feature.id } });
    for (const text of feature.requirements) {
      await prisma.requirement.create({ data: { featureId: feature.id, text } });
    }
    for (const category of feature.categories) {
      const created = await prisma.testCategory.create({
        data: {
          featureId: feature.id,
          name: category.name,
          weight: category.weight,
          blocksRelease: category.blocksRelease,
          requiredEvidence: category.requiredEvidence,
          skill: category.skill,
          prompt: category.prompt,
          expectedChecks: category.expectedChecks
        }
      });
      await prisma.testPromptTemplate.create({ data: { categoryId: created.id, prompt: category.prompt } });
    }
  }

  for (const release of catalog.releases) {
    await prisma.release.upsert({
      where: { id: release.id },
      update: {
        name: release.name,
        date: new Date(`${release.date}T00:00:00`),
        environment: release.environment,
        status: release.status,
        minimumTesters: release.rules.minimumTesters,
        criticalTestsRequired: release.rules.criticalTestsRequired,
        edgeTestsRequired: release.rules.edgeTestsRequired,
        dailyAssignmentCount: release.rules.dailyAssignmentCount,
        deadline: new Date(`${release.rules.deadline}T00:00:00`)
      },
      create: {
        id: release.id,
        name: release.name,
        date: new Date(`${release.date}T00:00:00`),
        environment: release.environment,
        status: release.status,
        minimumTesters: release.rules.minimumTesters,
        criticalTestsRequired: release.rules.criticalTestsRequired,
        edgeTestsRequired: release.rules.edgeTestsRequired,
        dailyAssignmentCount: release.rules.dailyAssignmentCount,
        deadline: new Date(`${release.rules.deadline}T00:00:00`)
      }
    });
    await prisma.releaseFeature.deleteMany({ where: { releaseId: release.id } });
    for (const featureId of release.changedFeatures) {
      await prisma.releaseFeature.create({ data: { releaseId: release.id, featureId, kind: "changed" } }).catch(() => undefined);
    }
    for (const featureId of release.focusFeatures) {
      await prisma.releaseFeature.create({ data: { releaseId: release.id, featureId, kind: "focus" } }).catch(() => undefined);
    }
    for (const featureId of release.requiredRegression) {
      await prisma.releaseFeature.create({ data: { releaseId: release.id, featureId, kind: "regression" } }).catch(() => undefined);
    }
  }

  const seedTesters = [
    { name: "Ava Singh", role: "Field tester", skill: "experienced", platforms: ["Android", "iOS"], availability: 3, streak: 8, feedbackQuality: 94 },
    { name: "Milo Chen", role: "QA analyst", skill: "expert", platforms: ["web", "Android"], availability: 4, streak: 4, feedbackQuality: 88 },
    { name: "Nora Patel", role: "Customer champion", skill: "any", platforms: ["web", "iOS"], availability: 2, streak: 12, feedbackQuality: 91 }
  ];
  for (const tester of seedTesters) {
    const { name, role, ...profile } = tester;
    const user = await prisma.user.upsert({
      where: { id: name.toLowerCase().replaceAll(" ", "-") },
      update: { name, role },
      create: { id: name.toLowerCase().replaceAll(" ", "-"), name, role }
    });
    await prisma.testerProfile.upsert({
      where: { userId: user.id },
      update: profile,
      create: { userId: user.id, ...profile }
    });
  }

  await prisma.gamificationSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" }
  });

  const release = await prisma.release.findFirst({ orderBy: { date: "desc" } });
  if (release) {
    await prisma.schedule.upsert({
      where: { id: "daily-default" },
      update: { releaseId: release.id, active: true },
      create: { id: "daily-default", name: "Daily recurring testing", mode: "daily", cron: "0 8 * * 1-5", releaseId: release.id }
    });
  }

  await audit("sync", "markdown", "testing-engine", {
    products: catalog.products.length,
    features: catalog.features.length,
    releases: catalog.releases.length
  });
  await generateAssignments(release?.id);
  return catalog;
}

if (process.argv[1]?.endsWith("seed.ts")) {
  syncMarkdown()
    .then(async () => {
      await prisma.$disconnect();
      console.log("Seeded smrtE testing engine data.");
    })
    .catch(async (error) => {
      console.error(error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
