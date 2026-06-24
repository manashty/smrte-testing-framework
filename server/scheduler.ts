import { generateAssignments } from "./assignments";
import { audit, prisma } from "./db";

export async function runDueSchedules() {
  const schedules = await prisma.schedule.findMany({ where: { active: true } });
  const results = [];
  for (const schedule of schedules) {
    const assignments = await generateAssignments(schedule.releaseId ?? undefined);
    await prisma.schedule.update({ where: { id: schedule.id }, data: { lastRunAt: new Date() } });
    await audit("run", "schedule", schedule.id, { assignments: assignments.length });
    results.push({ schedule: schedule.name, assignments: assignments.length });
  }
  return results;
}

if (process.argv[1]?.endsWith("scheduler.ts")) {
  runDueSchedules()
    .then(async (results) => {
      await prisma.$disconnect();
      console.log(JSON.stringify(results, null, 2));
    })
    .catch(async (error) => {
      console.error(error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
