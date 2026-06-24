import cors from "cors";
import express from "express";
import multer from "multer";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { createManualAssignment, generateAssignments } from "./assignments";
import { audit, prisma } from "./db";
import { runDueSchedules } from "./scheduler";
import { scoreTesters } from "./scoring";
import { syncMarkdown } from "./seed";

const uploadDir = process.env.UPLOAD_DIR ?? "./uploads";
mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: uploadDir });

const productSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().default(""),
  owner: z.string().default("QA Lead"),
  status: z.string().default("active"),
  platforms: z.array(z.string()).default(["web"]),
  defaultTestFrequency: z.string().default("daily")
});

const featureSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  productId: z.string().min(1),
  description: z.string().default(""),
  owner: z.string().default("QA Lead"),
  status: z.string().default("active"),
  risk: z.string().default("medium"),
  tags: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default(["Tester should verify the documented expected behavior."]),
  categories: z
    .array(
      z.object({
        name: z.string().default("Normal"),
        weight: z.number().default(3),
        blocksRelease: z.boolean().default(false),
        requiredEvidence: z.string().default("notes"),
        skill: z.string().default("any"),
        prompt: z.string().default("Create a happy-path scenario."),
        expectedChecks: z.array(z.string()).default([])
      })
    )
    .default([])
});

const testerSchema = z.object({
  name: z.string().min(1),
  role: z.string().default("Manual tester"),
  skill: z.string().default("any"),
  platforms: z.array(z.string()).default(["web"]),
  availability: z.number().default(3),
  streak: z.number().default(0),
  feedbackQuality: z.number().default(80),
  excluded: z.boolean().default(false)
});

const submissionSchema = z.object({
  assignmentId: z.string(),
  result: z.string(),
  timeSpent: z.number(),
  device: z.string(),
  browserVersion: z.string(),
  environment: z.string(),
  stepsCompleted: z.number(),
  actualResult: z.string(),
  expectedResult: z.string(),
  severity: z.string().optional(),
  reproductionConfidence: z.number(),
  difficulty: z.number(),
  clarity: z.number(),
  uxConfusion: z.number(),
  scenarioQuality: z.number(),
  notes: z.string(),
  suggestedImprovement: z.string().default(""),
  evidenceFiles: z.array(z.string()).default([])
});

const manualAssignmentSchema = z.object({
  featureId: z.string().min(1),
  testerId: z.string().min(1),
  categoryId: z.string().optional(),
  assignmentDate: z.string().min(10),
  dueDate: z.string().min(10).optional(),
  releaseId: z.string().optional()
});

function slug(input: string) {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function toDateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

async function readAssignments(where: Record<string, unknown> = {}) {
  return prisma.testAssignment.findMany({
    where,
    include: {
      mission: true,
      tester: { include: { user: true } },
      submission: { include: { attachments: true, defect: true } }
    },
    orderBy: [{ assignmentDate: "asc" }, { createdAt: "asc" }]
  });
}

async function bootstrap() {
  const [products, features, releases, testers, settings, assignments] = await Promise.all([
    prisma.product.findMany({ orderBy: { name: "asc" } }),
    prisma.feature.findMany({ include: { requirements: true, categories: true }, orderBy: { name: "asc" } }),
    prisma.release.findMany({ include: { features: true }, orderBy: { date: "desc" } }),
    prisma.testerProfile.findMany({ include: { user: true }, orderBy: { user: { name: "asc" } } }),
    prisma.gamificationSettings.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } }),
    readAssignments()
  ]);
  const scores = scoreTesters(testers, assignments, settings);
  return {
    products,
    features: features.map((feature) => ({
      ...feature,
      requirements: feature.requirements.map((requirement) => requirement.text)
    })),
    releases,
    testers: testers.map((tester) => ({
      id: tester.id,
      name: tester.user.name,
      role: tester.user.role,
      skill: tester.skill,
      platforms: tester.platforms,
      availability: tester.availability,
      streak: tester.streak,
      feedbackQuality: tester.feedbackQuality,
      excluded: tester.excluded
    })),
    assignments,
    settings,
    scores
  };
}

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "5mb" }));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.get("/api/bootstrap", async (_req, res, next) => bootstrap().then((data) => res.json(data)).catch(next));

  app.get("/api/products", async (_req, res, next) => prisma.product.findMany().then((data) => res.json(data)).catch(next));
  app.post("/api/products", async (req, res, next) => {
    try {
      const input = productSchema.parse(req.body);
      const product = await prisma.product.create({ data: { ...input, id: input.id ?? slug(input.name) } });
      await audit("create", "product", product.id, product);
      res.status(201).json(product);
    } catch (error) {
      next(error);
    }
  });
  app.patch("/api/products/:id", async (req, res, next) => {
    prisma.product.update({ where: { id: req.params.id }, data: req.body }).then((data) => res.json(data)).catch(next);
  });

  app.get("/api/features", async (_req, res, next) =>
    prisma.feature.findMany({ include: { requirements: true, categories: true } }).then((data) => res.json(data)).catch(next)
  );
  app.post("/api/features", async (req, res, next) => {
    try {
      const input = featureSchema.parse(req.body);
      const feature = await prisma.feature.create({
        data: {
          id: input.id ?? slug(input.name),
          name: input.name,
          description: input.description,
          owner: input.owner,
          status: input.status,
          risk: input.risk,
          tags: input.tags,
          productId: input.productId,
          requirements: { create: input.requirements.map((text) => ({ text })) },
          categories: {
            create: (input.categories.length ? input.categories : [{ name: "Normal", weight: 3, blocksRelease: false, requiredEvidence: "notes", skill: "any", prompt: `Create a happy-path scenario for ${input.name}.`, expectedChecks: [] }]).map((category) => ({
              ...category,
              promptTemplates: { create: { prompt: category.prompt } }
            }))
          }
        },
        include: { requirements: true, categories: true }
      });
      await audit("create", "feature", feature.id, { name: feature.name });
      res.status(201).json(feature);
    } catch (error) {
      next(error);
    }
  });
  app.patch("/api/features/:id", async (req, res, next) => {
    prisma.feature.update({ where: { id: req.params.id }, data: req.body }).then((data) => res.json(data)).catch(next);
  });

  app.get("/api/releases", async (_req, res, next) => prisma.release.findMany({ include: { features: true } }).then((data) => res.json(data)).catch(next));
  app.post("/api/releases", async (req, res, next) => {
    try {
      const data = req.body;
      const release = await prisma.release.create({
        data: {
          id: data.id ?? slug(data.name),
          name: data.name,
          date: new Date(data.date),
          environment: data.environment ?? "beta",
          status: data.status ?? "testing",
          minimumTesters: Number(data.minimumTesters ?? 1),
          criticalTestsRequired: Boolean(data.criticalTestsRequired ?? true),
          edgeTestsRequired: Boolean(data.edgeTestsRequired ?? true),
          dailyAssignmentCount: Number(data.dailyAssignmentCount ?? 3),
          deadline: new Date(data.deadline ?? data.date)
        }
      });
      res.status(201).json(release);
    } catch (error) {
      next(error);
    }
  });
  app.patch("/api/releases/:id", async (req, res, next) => {
    const data = { ...req.body };
    if (data.date) data.date = new Date(data.date);
    if (data.deadline) data.deadline = new Date(data.deadline);
    prisma.release.update({ where: { id: req.params.id }, data }).then((result) => res.json(result)).catch(next);
  });

  app.get("/api/campaigns", async (_req, res, next) => prisma.campaign.findMany().then((data) => res.json(data)).catch(next));
  app.post("/api/campaigns", async (req, res, next) => {
    try {
      const campaign = await prisma.campaign.create({
        data: {
          name: req.body.name,
          releaseId: req.body.releaseId,
          deadline: req.body.deadline ? new Date(req.body.deadline) : undefined
        }
      });
      const assignments = await generateAssignments(req.body.releaseId, campaign.id);
      res.status(201).json({ campaign, assignments });
    } catch (error) {
      next(error);
    }
  });
  app.patch("/api/campaigns/:id", async (req, res, next) => {
    prisma.campaign.update({ where: { id: req.params.id }, data: req.body }).then((data) => res.json(data)).catch(next);
  });

  app.get("/api/testers", async (_req, res, next) =>
    prisma.testerProfile.findMany({ include: { user: true } }).then((data) => res.json(data)).catch(next)
  );
  app.post("/api/testers", async (req, res, next) => {
    try {
      const input = testerSchema.parse(req.body);
      const user = await prisma.user.create({ data: { id: slug(input.name), name: input.name, role: input.role } });
      const { name: _name, role: _role, ...profile } = input;
      const tester = await prisma.testerProfile.create({ data: { userId: user.id, ...profile }, include: { user: true } });
      res.status(201).json(tester);
    } catch (error) {
      next(error);
    }
  });
  app.patch("/api/testers/:id", async (req, res, next) => {
    const { name, role, ...testerData } = req.body;
    try {
      const tester = await prisma.testerProfile.update({ where: { id: req.params.id }, data: testerData, include: { user: true } });
      if (name || role) await prisma.user.update({ where: { id: tester.userId }, data: { name, role } });
      res.json(await prisma.testerProfile.findUnique({ where: { id: req.params.id }, include: { user: true } }));
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/markdown/sync", async (_req, res, next) =>
    syncMarkdown()
      .then(() => bootstrap())
      .then((data) => res.json(data))
      .catch(next)
  );
  app.post("/api/assignments/generate", async (req, res, next) => {
    generateAssignments(req.body.releaseId, req.body.campaignId).then((data) => res.json(data)).catch(next);
  });
  app.post("/api/assignments/manual", async (req, res, next) => {
    try {
      const input = manualAssignmentSchema.parse(req.body);
      const assignment = await createManualAssignment({
        featureId: input.featureId,
        testerId: input.testerId,
        categoryId: input.categoryId,
        releaseId: input.releaseId,
        assignmentDate: new Date(`${input.assignmentDate}T00:00:00`),
        dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00`) : undefined
      });
      await audit("assign", "test-assignment", assignment.id, {
        featureId: input.featureId,
        testerId: input.testerId,
        assignmentDate: input.assignmentDate
      });
      res.status(201).json(assignment);
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/assignments", async (req, res, next) => {
    const where: Record<string, unknown> = {};
    if (req.query.testerId) where.testerId = String(req.query.testerId);
    if (req.query.date) {
      const start = new Date(`${req.query.date}T00:00:00`);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      where.assignmentDate = { gte: start, lt: end };
    }
    readAssignments(where).then((data) => res.json(data)).catch(next);
  });
  app.patch("/api/assignments/:id/accept", async (req, res, next) => {
    prisma.testAssignment.update({ where: { id: req.params.id }, data: { status: "accepted" }, include: { mission: true } }).then((data) => res.json(data)).catch(next);
  });
  app.patch("/api/assignments/:id/skip", async (req, res, next) => {
    prisma.testAssignment.update({ where: { id: req.params.id }, data: { status: "skipped" }, include: { mission: true } }).then((data) => res.json(data)).catch(next);
  });

  app.post("/api/submissions", async (req, res, next) => {
    try {
      const input = submissionSchema.parse(req.body);
      const assignment = await prisma.testAssignment.findUniqueOrThrow({ where: { id: input.assignmentId }, include: { mission: true } });
      const { evidenceFiles, ...submissionData } = input;
      const submission = await prisma.testSubmission.upsert({
        where: { assignmentId: input.assignmentId },
        update: {
          ...submissionData,
          testerId: assignment.testerId,
          reviewStatus: input.result === "fail" || input.result === "blocked" ? "pending" : "approved",
          highQualityRepro: input.notes.length > 90
        },
        create: {
          ...submissionData,
          testerId: assignment.testerId,
          reviewStatus: input.result === "fail" || input.result === "blocked" ? "pending" : "approved",
          highQualityRepro: input.notes.length > 90,
          attachments: {
            create: evidenceFiles.map((fileName) => ({ fileName, storagePath: join(uploadDir, fileName), mimeType: "text/plain", size: 0 }))
          }
        },
        include: { attachments: true, defect: true }
      });
      await prisma.testAssignment.update({ where: { id: input.assignmentId }, data: { status: "submitted" } });
      if (input.result === "fail" || input.result === "blocked") {
        await prisma.defect.upsert({
          where: { submissionId: submission.id },
          update: { severity: input.severity ?? "medium", status: "pending" },
          create: { submissionId: submission.id, featureId: assignment.mission.featureId, severity: input.severity ?? "medium" }
        });
      }
      res.status(201).json(submission);
    } catch (error) {
      next(error);
    }
  });
  app.post("/api/submissions/:id/evidence", upload.array("files"), async (req, res, next) => {
    try {
      const files = (req.files as Express.Multer.File[]) ?? [];
      const attachments = await Promise.all(
        files.map((file) =>
          prisma.attachment.create({
            data: { submissionId: String(req.params.id), fileName: file.originalname, storagePath: file.path, mimeType: file.mimetype, size: file.size }
          })
        )
      );
      res.status(201).json(attachments);
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/defects/:id/review", async (req, res, next) => {
    try {
      const defect = await prisma.defect.update({
        where: { id: req.params.id },
        data: { status: req.body.status, externalUrl: req.body.externalUrl ?? "", adminNote: req.body.adminNote ?? "" },
        include: { submission: true }
      });
      await prisma.testSubmission.update({
        where: { id: defect.submissionId },
        data: {
          reviewStatus: req.body.status === "approved" ? "approved" : "rejected",
          bugValidated: req.body.status === "approved",
          externalIssueUrl: req.body.externalUrl ?? "",
          adminNote: req.body.adminNote ?? ""
        }
      });
      res.json(defect);
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/dashboard/admin", async (_req, res, next) => bootstrap().then((data) => res.json(data)).catch(next));
  app.get("/api/dashboard/tester/:testerId", async (req, res, next) => {
    try {
      const [assignments, settings, testers] = await Promise.all([
        readAssignments({ testerId: req.params.testerId }),
        prisma.gamificationSettings.findUniqueOrThrow({ where: { id: "default" } }),
        prisma.testerProfile.findMany({ include: { user: true } })
      ]);
      res.json({ assignments, score: scoreTesters(testers, assignments, settings).find((score) => score.tester.id === req.params.testerId) });
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/gamification/settings", async (_req, res, next) =>
    prisma.gamificationSettings.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } }).then((data) => res.json(data)).catch(next)
  );
  app.patch("/api/gamification/settings", async (req, res, next) =>
    prisma.gamificationSettings.update({ where: { id: "default" }, data: req.body }).then((data) => res.json(data)).catch(next)
  );
  app.post("/api/scheduler/run", async (_req, res, next) => runDueSchedules().then((data) => res.json(data)).catch(next));

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(error);
    res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
  });

  return app;
}
