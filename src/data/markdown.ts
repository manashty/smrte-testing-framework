import type { Feature, Product, Release, TestCategory } from "../types";

const productModules = import.meta.glob("../../testing-engine/products/*.md", {
  query: "?raw",
  import: "default",
  eager: true
});

const featureModules = import.meta.glob("../../testing-engine/features/**/*.md", {
  query: "?raw",
  import: "default",
  eager: true
});

const releaseModules = import.meta.glob("../../testing-engine/releases/*.md", {
  query: "?raw",
  import: "default",
  eager: true
});

function parseFields(text: string) {
  const fields = new Map<string, string>();
  for (const line of text.split("\n")) {
    const match = line.match(/^([a-zA-Z_]+):\s*(.+)$/);
    if (match) fields.set(match[1].trim(), match[2].trim());
  }
  return fields;
}

function headingTitle(text: string, prefix: string) {
  const line = text.split("\n").find((item) => item.startsWith(`# ${prefix}`));
  return line?.replace(`# ${prefix}`, "").trim() ?? "Untitled";
}

function section(text: string, heading: string) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = text.match(new RegExp(`## ${escaped}\\n([\\s\\S]*?)(?=\\n## |$)`));
  return match?.[1].trim() ?? "";
}

function listItems(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim());
}

function normalizeKey(key: string) {
  return key.trim().toLowerCase().replaceAll(" ", "-");
}

function categoryName(name: string): TestCategory["name"] {
  if (name === "Critical" || name === "Normal" || name === "Edge") return name;
  return "Low Priority";
}

function parseCategory(raw: string): TestCategory {
  const name = categoryName(raw.match(/^### (.+)$/m)?.[1].trim() ?? "Normal");
  const fields = parseFields(raw);
  const prompt = raw.match(/Prompt:\n\n([\s\S]*?)(?=\n\nExpected checks:|$)/)?.[1].trim() ?? "";
  const checks = raw.match(/Expected checks:\n\n([\s\S]*?)$/)?.[1] ?? "";

  return {
    name,
    weight: Number(fields.get("weight") ?? 1),
    blocksRelease: fields.get("blocks_release") === "true",
    requiredEvidence: fields.get("required_evidence") ?? "notes",
    skill: fields.get("skill") ?? "any",
    prompt,
    expectedChecks: listItems(checks)
  };
}

function parseProduct(markdown: string): Product {
  const fields = parseFields(markdown);
  return {
    id: fields.get("id") ?? normalizeKey(headingTitle(markdown, "Product:")),
    name: headingTitle(markdown, "Product:"),
    status: (fields.get("status") ?? "active") as Product["status"],
    owner: fields.get("owner") ?? "Unassigned",
    platforms: (fields.get("platforms") ?? "web").split(",").map((item) => item.trim()),
    defaultTestFrequency: fields.get("default_test_frequency") ?? "weekly",
    description: section(markdown, "Description"),
    featureIds: listItems(section(markdown, "Features"))
  };
}

function parseFeature(markdown: string): Feature {
  const fields = parseFields(markdown);
  const categoryBlocks = section(markdown, "Test Categories")
    .split(/\n(?=### )/)
    .filter((block) => block.trim().startsWith("###"));

  return {
    id: fields.get("id") ?? normalizeKey(headingTitle(markdown, "Feature:")),
    name: headingTitle(markdown, "Feature:"),
    productId: fields.get("product") ?? "",
    status: (fields.get("status") ?? "active") as Feature["status"],
    risk: (fields.get("risk") ?? "medium") as Feature["risk"],
    owner: fields.get("owner") ?? "Unassigned",
    tags: (fields.get("tags") ?? "").split(",").map((item) => item.trim()).filter(Boolean),
    lastReleaseAffected: fields.get("last_release_affected"),
    description: section(markdown, "Description"),
    requirements: listItems(section(markdown, "Requirements")),
    categories: categoryBlocks.map(parseCategory),
    lastTestedDate: "",
    knownIssues: 0
  };
}

function parseRelease(markdown: string): Release {
  const fields = parseFields(markdown);
  const rules = parseFields(section(markdown, "Testing Rules"));

  return {
    id: fields.get("id") ?? normalizeKey(headingTitle(markdown, "Release:")),
    name: headingTitle(markdown, "Release:"),
    date: fields.get("date") ?? "",
    environment: fields.get("environment") ?? "staging",
    status: fields.get("status") ?? "planning",
    changedFeatures: listItems(section(markdown, "Changed Features")),
    focusFeatures: listItems(section(markdown, "Focus Features")),
    requiredRegression: listItems(section(markdown, "Required Regression")),
    rules: {
      minimumTesters: Number(rules.get("minimum_testers") ?? 1),
      criticalTestsRequired: rules.get("critical_tests_required") === "true",
      edgeTestsRequired: rules.get("edge_tests_required") === "true",
      dailyAssignmentCount: Number(rules.get("daily_assignment_count") ?? 1),
      deadline: rules.get("deadline") ?? ""
    }
  };
}

export function loadMarkdownCatalog() {
  const products = Object.values(productModules).map((raw) => parseProduct(String(raw)));
  const features = Object.values(featureModules).map((raw) => parseFeature(String(raw)));
  const releases = Object.values(releaseModules).map((raw) => parseRelease(String(raw)));

  return { products, features, releases };
}
