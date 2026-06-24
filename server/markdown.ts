import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

type ProductDoc = {
  id: string;
  name: string;
  status: string;
  owner: string;
  platforms: string[];
  defaultTestFrequency: string;
  description: string;
  featureIds: string[];
};

type CategoryDoc = {
  name: string;
  weight: number;
  blocksRelease: boolean;
  requiredEvidence: string;
  skill: string;
  prompt: string;
  expectedChecks: string[];
};

type FeatureDoc = {
  id: string;
  name: string;
  productId: string;
  status: string;
  risk: string;
  owner: string;
  tags: string[];
  lastReleaseAffected?: string;
  description: string;
  requirements: string[];
  categories: CategoryDoc[];
};

type ReleaseDoc = {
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
};

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? markdownFiles(full) : full.endsWith(".md") ? [full] : [];
  });
}

function parseFields(text: string) {
  const fields = new Map<string, string>();
  for (const line of text.split("\n")) {
    const match = line.match(/^([a-zA-Z_]+):\s*(.+)$/);
    if (match) fields.set(match[1].trim(), match[2].trim());
  }
  return fields;
}

function title(text: string, prefix: string) {
  return text.split("\n").find((line) => line.startsWith(`# ${prefix}`))?.replace(`# ${prefix}`, "").trim() ?? "Untitled";
}

function section(text: string, heading: string) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.match(new RegExp(`## ${escaped}\\n([\\s\\S]*?)(?=\\n## |$)`))?.[1].trim() ?? "";
}

function listItems(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim());
}

function parseCategory(raw: string): CategoryDoc {
  const fields = parseFields(raw);
  return {
    name: raw.match(/^### (.+)$/m)?.[1].trim() ?? "Normal",
    weight: Number(fields.get("weight") ?? 1),
    blocksRelease: fields.get("blocks_release") === "true",
    requiredEvidence: fields.get("required_evidence") ?? "notes",
    skill: fields.get("skill") ?? "any",
    prompt: raw.match(/Prompt:\n\n([\s\S]*?)(?=\n\nExpected checks:|$)/)?.[1].trim() ?? "",
    expectedChecks: listItems(raw.match(/Expected checks:\n\n([\s\S]*?)$/)?.[1] ?? "")
  };
}

function parseProduct(text: string): ProductDoc {
  const fields = parseFields(text);
  return {
    id: fields.get("id") ?? title(text, "Product:").toLowerCase().replaceAll(" ", "-"),
    name: title(text, "Product:"),
    status: fields.get("status") ?? "active",
    owner: fields.get("owner") ?? "QA Lead",
    platforms: (fields.get("platforms") ?? "web").split(",").map((item) => item.trim()),
    defaultTestFrequency: fields.get("default_test_frequency") ?? "daily",
    description: section(text, "Description"),
    featureIds: listItems(section(text, "Features"))
  };
}

function parseFeature(text: string): FeatureDoc {
  const fields = parseFields(text);
  const categoryBlocks = section(text, "Test Categories")
    .split(/\n(?=### )/)
    .filter((block) => block.trim().startsWith("###"));
  return {
    id: fields.get("id") ?? title(text, "Feature:").toLowerCase().replaceAll(" ", "-"),
    name: title(text, "Feature:"),
    productId: fields.get("product") ?? "",
    status: fields.get("status") ?? "active",
    risk: fields.get("risk") ?? "medium",
    owner: fields.get("owner") ?? "QA Lead",
    tags: (fields.get("tags") ?? "").split(",").map((item) => item.trim()).filter(Boolean),
    lastReleaseAffected: fields.get("last_release_affected"),
    description: section(text, "Description"),
    requirements: listItems(section(text, "Requirements")),
    categories: categoryBlocks.map(parseCategory)
  };
}

function parseRelease(text: string): ReleaseDoc {
  const fields = parseFields(text);
  const rules = parseFields(section(text, "Testing Rules"));
  return {
    id: fields.get("id") ?? title(text, "Release:").toLowerCase().replaceAll(" ", "-"),
    name: title(text, "Release:"),
    date: fields.get("date") ?? new Date().toISOString().slice(0, 10),
    environment: fields.get("environment") ?? "beta",
    status: fields.get("status") ?? "testing",
    changedFeatures: listItems(section(text, "Changed Features")),
    focusFeatures: listItems(section(text, "Focus Features")),
    requiredRegression: listItems(section(text, "Required Regression")),
    rules: {
      minimumTesters: Number(rules.get("minimum_testers") ?? 1),
      criticalTestsRequired: rules.get("critical_tests_required") === "true",
      edgeTestsRequired: rules.get("edge_tests_required") === "true",
      dailyAssignmentCount: Number(rules.get("daily_assignment_count") ?? 1),
      deadline: rules.get("deadline") ?? new Date().toISOString().slice(0, 10)
    }
  };
}

export function loadMarkdownCatalog(root = "testing-engine") {
  const products = markdownFiles(join(root, "products")).map((file) => parseProduct(readFileSync(file, "utf8")));
  const features = markdownFiles(join(root, "features")).map((file) => parseFeature(readFileSync(file, "utf8")));
  const releases = markdownFiles(join(root, "releases")).map((file) => parseRelease(readFileSync(file, "utf8")));
  return { products, features, releases };
}
