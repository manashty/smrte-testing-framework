import {
  Activity,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Flag,
  Medal,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserRound,
  Users,
  XCircle
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  defaultGamificationSettings,
  exportCsv,
  filterMissionsForTester,
  generateMissions,
  scoreTesters,
  submissions as seedSubmissions,
  testers,
  calculateReadiness
} from "./data/engine";
import { loadMarkdownCatalog } from "./data/markdown";
import { api, missionFromAssignment, releaseFromDb, submissionFromAssignment, type DbAssignment } from "./api";
import type { Feature, GamificationSettings, Mission, Product, Release, Submission, SubmissionResult, Tester } from "./types";

const resultOptions: SubmissionResult[] = ["pass", "fail", "blocked", "unclear"];
type Portal = "tester" | "admin" | "release";
type Confirmation =
  | { title: string; body: string; confirmLabel: string; tone: "good" | "warn"; onConfirm: () => Promise<void> | void }
  | null;
type Toast = { id: number; message: string; tone: "good" | "warn" | "bad" } | null;

function portalFromHash(): Portal {
  const value = window.location.hash.replace("#", "");
  return value === "admin" || value === "release" ? value : "tester";
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function downloadCsv(csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "smrte-testing-engine-export.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

function Stat({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "neutral" | "good" | "warn" | "bad" }) {
  return (
    <div className={`stat stat-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ToastMessage({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.tone}`} role="status">
      <CheckCircle2 size={18} />
      <span>{toast.message}</span>
      <button type="button" onClick={onDismiss} title="Dismiss notification">
        <XCircle size={16} />
      </button>
    </div>
  );
}

function ConfirmationDialog({
  confirmation,
  busy,
  onCancel,
  onConfirm
}: {
  confirmation: Confirmation;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!confirmation) return null;
  return (
    <div className="confirm-backdrop" role="presentation">
      <section className={`confirm-dialog confirm-${confirmation.tone}`} role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="panel-header">
          {confirmation.tone === "good" ? <CheckCircle2 size={20} /> : <ShieldAlert size={20} />}
          <h2 id="confirm-title">{confirmation.title}</h2>
        </div>
        <p>{confirmation.body}</p>
        <div className="row-actions">
          <button type="button" onClick={onCancel} disabled={busy}>
            <XCircle size={18} />
            Cancel
          </button>
          <button type="button" className="primary-button" onClick={onConfirm} disabled={busy}>
            <CheckCircle2 size={18} />
            {busy ? "Saving..." : confirmation.confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

function MissionDetail({ mission }: { mission: Mission }) {
  return (
    <article className="mission-detail">
      <div>
        <p className="eyebrow">{mission.category} mission</p>
        <h2>{mission.title}</h2>
        <p>{mission.background}</p>
      </div>
      <dl className="mission-meta">
        <div>
          <dt>Assigned</dt>
          <dd>{mission.assignmentDate}</dd>
        </div>
        <div>
          <dt>Due</dt>
          <dd>{mission.dueDate}</dd>
        </div>
        <div>
          <dt>Evidence</dt>
          <dd>{mission.evidenceRequested}</dd>
        </div>
        <div>
          <dt>Points</dt>
          <dd>{mission.points}</dd>
        </div>
      </dl>
      <section>
        <h3>Mission Steps</h3>
        <ol>
          {mission.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <section>
        <h3>Expected Behavior</h3>
        <ul>
          {mission.expectedBehavior.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Tester Questions</h3>
        <ul>
          {mission.questions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </article>
  );
}

function SubmissionForm({ mission, onSubmit }: { mission: Mission; onSubmit: (submission: Submission) => void }) {
  const [result, setResult] = useState<SubmissionResult>("pass");
  const [notes, setNotes] = useState("Followed the mission and compared the app behavior with requirements.");
  const [actualResult, setActualResult] = useState("");
  const [expectedResult, setExpectedResult] = useState(mission.expectedBehavior.join(" "));
  const isFailure = result === "fail" || result === "blocked";

  return (
    <form
      className="submission-panel"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        onSubmit({
          missionId: mission.id,
          testerId: mission.testerId,
          result,
          timeSpent: Number(form.get("timeSpent") ?? 15),
          device: String(form.get("device") ?? "Chrome on Windows"),
          browserVersion: String(form.get("browserVersion") ?? ""),
          environment: mission.environment,
          stepsCompleted: Number(form.get("stepsCompleted") ?? mission.steps.length),
          actualResult,
          expectedResult,
          evidenceFiles: [
            ...String(form.get("evidenceFiles") ?? "")
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
            ...form
              .getAll("fileEvidence")
              .filter((item): item is File => item instanceof File && Boolean(item.name))
              .map((file) => file.name)
          ],
          severity: isFailure ? (String(form.get("severity")) as Submission["severity"]) : undefined,
          reproductionConfidence: Number(form.get("confidence") ?? 4),
          difficulty: Number(form.get("difficulty") ?? 3),
          clarity: Number(form.get("clarity") ?? 4),
          uxConfusion: Number(form.get("confusion") ?? 2),
          scenarioQuality: Number(form.get("quality") ?? 4),
          notes,
          suggestedImprovement: String(form.get("suggestedImprovement") ?? ""),
          bugValidated: false,
          highQualityRepro: notes.length > 90,
          reviewStatus: isFailure ? "pending" : "approved",
          externalIssueUrl: "",
          adminNote: ""
        });
      }}
    >
      <div className="panel-header">
        <ClipboardCheck size={20} />
        <h3>Submit Result</h3>
      </div>
      <div className="segmented" role="group" aria-label="Test result">
        {resultOptions.map((option) => (
          <button type="button" className={result === option ? "active" : ""} key={option} onClick={() => setResult(option)}>
            {option}
          </button>
        ))}
      </div>
      <label>
        Device
        <input name="device" defaultValue="Chrome on Windows" />
      </label>
      <label>
        Browser / app version
        <input name="browserVersion" defaultValue="Chrome 126 / smrtE beta" />
      </label>
      <label>
        Time spent
        <input name="timeSpent" type="number" min="1" defaultValue="15" />
      </label>
      <label>
        Steps completed
        <input name="stepsCompleted" type="number" min="0" max={mission.steps.length} defaultValue={mission.steps.length} />
      </label>
      {isFailure ? (
        <label>
          Severity
          <select name="severity" defaultValue="medium">
            <option>low</option>
            <option>medium</option>
            <option>high</option>
            <option>critical</option>
          </select>
        </label>
      ) : null}
      <div className="range-grid">
        <label>
          Repro confidence
          <input name="confidence" type="range" min="1" max="5" defaultValue="4" />
        </label>
        <label>
          Difficulty
          <input name="difficulty" type="range" min="1" max="5" defaultValue="3" />
        </label>
        <label>
          Clarity
          <input name="clarity" type="range" min="1" max="5" defaultValue="4" />
        </label>
        <label>
          UX confusion
          <input name="confusion" type="range" min="1" max="5" defaultValue="2" />
        </label>
        <label>
          Scenario quality
          <input name="quality" type="range" min="1" max="5" defaultValue="4" />
        </label>
      </div>
      <label>
        Actual result
        <textarea required={isFailure} value={actualResult} onChange={(event) => setActualResult(event.target.value)} />
      </label>
      <label>
        Expected result
        <textarea required={isFailure} value={expectedResult} onChange={(event) => setExpectedResult(event.target.value)} />
      </label>
      <label>
        Evidence files
        <input name="evidenceFiles" placeholder="screenshot.png, recording.mp4, logs.txt" />
      </label>
      <label>
        Upload screenshot/video/log
        <input name="fileEvidence" type="file" multiple />
      </label>
      <label>
        Notes and reproduction steps
        <textarea required={isFailure} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <label>
        Suggested improvement
        <textarea name="suggestedImprovement" defaultValue="No suggested improvement." />
      </label>
      <button className="primary-button" type="submit">
        <BadgeCheck size={18} />
        Submit mission
      </button>
    </form>
  );
}

function MissionWorkspace({
  missions,
  completedIds,
  activeMission,
  activeTesterName,
  testerList,
  onSelectMission,
  onSubmit,
  onAccept,
  onSkip,
  missionStatuses,
  busyMissionId
}: {
  missions: Mission[];
  completedIds: Set<string>;
  activeMission?: Mission;
  activeTesterName?: string;
  testerList: Tester[];
  onSelectMission: (missionId: string) => void;
  onSubmit: (submission: Submission) => void;
  onAccept: (missionId: string) => void | Promise<void>;
  onSkip: (missionId: string) => void | Promise<void>;
  missionStatuses: Record<string, Mission["status"]>;
  busyMissionId?: string;
}) {
  const activeTester = testerList.find((tester) => tester.id === activeMission?.testerId);
  const missionStatus = (mission: Mission) => missionStatuses[mission.id] ?? mission.status;
  const pendingMissions = missions.filter((mission) => !completedIds.has(mission.id) && !["submitted", "skipped"].includes(missionStatus(mission)));
  const completedMissions = missions.filter((mission) => completedIds.has(mission.id) || ["submitted", "skipped"].includes(missionStatus(mission)));

  function MissionButton({ mission }: { mission: Mission }) {
    const tester = testerList.find((item) => item.id === mission.testerId);
    const status = missionStatus(mission);
    return (
      <button
        className={activeMission?.id === mission.id ? "mission-item active" : "mission-item"}
        key={mission.id}
        onClick={() => onSelectMission(mission.id)}
      >
        <span className={completedIds.has(mission.id) ? "mission-state complete" : `mission-state mission-state-${status}`} />
        <strong>{mission.title}</strong>
        <small>
          {tester?.name} - {mission.assignmentDate}
        </small>
        <span className={`status-pill status-${status}`}>{status}</span>
      </button>
    );
  }

  return (
    <section className="mission-workspace">
      <aside className="mission-list">
        <div className="panel-header">
          <Sparkles size={20} />
          <h2>{activeTesterName ? `${activeTesterName}'s Missions` : "AI-Assisted Missions"}</h2>
        </div>
        {pendingMissions.length ? (
          <div className="mission-section">
            <span className="mission-section-title">Pending missions</span>
            {pendingMissions.map((mission) => (
              <MissionButton key={mission.id} mission={mission} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <strong>No pending missions</strong>
            <span>{missions.length ? "Completed or submitted work is below." : "Try a different tester or assigned date."}</span>
          </div>
        )}
        {completedMissions.length ? (
          <details className="mission-history" open={!pendingMissions.length}>
            <summary>
              Completed / submitted
              <span>{completedMissions.length}</span>
            </summary>
            <div className="mission-section">
              {completedMissions.map((mission) => (
                <MissionButton key={mission.id} mission={mission} />
              ))}
            </div>
          </details>
        ) : null}
      </aside>

      {activeMission ? (
        <div className="mission-content">
          <MissionDetail mission={activeMission} />
          <div className="mission-actions">
            <button className="primary-button" onClick={() => onAccept(activeMission.id)} disabled={busyMissionId === activeMission.id}>
              <CheckCircle2 size={18} />
              {busyMissionId === activeMission.id ? "Saving..." : "Accept Mission"}
            </button>
            <button onClick={() => onSkip(activeMission.id)} disabled={busyMissionId === activeMission.id}>
              <XCircle size={18} />
              Skip Mission
            </button>
          </div>
          <SubmissionForm key={activeMission.id} mission={activeMission} onSubmit={onSubmit} />
          <div className="tester-strip">
            <strong>{activeTester?.name}</strong>
            <span>{activeTester?.role}</span>
            <span>{activeTester?.platforms.join(", ")}</span>
          </div>
        </div>
      ) : (
        <div className="dashboard-panel empty-state">
          <strong>{missions.length && !pendingMissions.length ? "No pending missions" : "Select a tester and date"}</strong>
          <span>{missions.length && !pendingMissions.length ? "Open completed / submitted to review finished work." : "Matching missions will appear here for completion."}</span>
        </div>
      )}
    </section>
  );
}

export function App() {
  const catalog = useMemo(() => loadMarkdownCatalog(), []);
  const [products, setProducts] = useState<Product[]>(catalog.products);
  const [features, setFeatures] = useState<Feature[]>(catalog.features);
  const [testerList, setTesterList] = useState<Tester[]>(testers);
  const [release, setRelease] = useState<Release>(catalog.releases[0]);
  const [gamificationSettings, setGamificationSettings] = useState<GamificationSettings>(defaultGamificationSettings);
  const [apiAssignments, setApiAssignments] = useState<DbAssignment[]>([]);
  const [apiOnline, setApiOnline] = useState(false);
  const generatedMissions = useMemo(() => {
    return apiAssignments.length ? apiAssignments.map(missionFromAssignment) : generateMissions(products, features, release, testerList);
  }, [apiAssignments, products, features, release, testerList]);
  const [submissions, setSubmissions] = useState<Submission[]>(seedSubmissions);
  const [missionStatuses, setMissionStatuses] = useState<Record<string, Mission["status"]>>({});
  const [manualBonuses, setManualBonuses] = useState<Record<string, number>>({});
  const [newTesterName, setNewTesterName] = useState("");
  const [newProductName, setNewProductName] = useState("");
  const [newFeatureName, setNewFeatureName] = useState("");
  const [newFeatureProductId, setNewFeatureProductId] = useState(catalog.products[0]?.id ?? "");
  const [campaigns, setCampaigns] = useState<string[]>(["Test all report filters before customer demo"]);
  const [newCampaignName, setNewCampaignName] = useState("");
  const [adminMessage, setAdminMessage] = useState("");
  const [testerMessage, setTesterMessage] = useState("");
  const [toast, setToast] = useState<Toast>(null);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [busyMissionId, setBusyMissionId] = useState("");
  const [manualTesterId, setManualTesterId] = useState(testerList[0]?.id ?? "");
  const [manualFeatureId, setManualFeatureId] = useState(catalog.features[0]?.id ?? "");
  const [manualCategoryId, setManualCategoryId] = useState<string>(catalog.features[0]?.categories[0]?.name ?? "");
  const [manualAssignmentDate, setManualAssignmentDate] = useState(release.date);
  const [portal, setPortalState] = useState<Portal>(portalFromHash());
  const [testerFilter, setTesterFilter] = useState(testerList[0]?.id ?? "all");
  const [dateFilter, setDateFilter] = useState(release.date);
  const [activeMissionId, setActiveMissionId] = useState(generatedMissions[0]?.id ?? "");
  const filteredMissions = filterMissionsForTester(generatedMissions, { testerId: testerFilter, date: dateFilter });
  const isPendingMission = (mission: Mission) => {
    const status = missionStatuses[mission.id] ?? mission.status;
    return !["submitted", "skipped"].includes(status);
  };
  const activeMissionCandidate = filteredMissions.find((mission) => mission.id === activeMissionId);
  const activeMission = activeMissionCandidate && isPendingMission(activeMissionCandidate) ? activeMissionCandidate : filteredMissions.find(isPendingMission);
  const readiness = calculateReadiness(features, release, generatedMissions, submissions);
  const scores = scoreTesters(generatedMissions, submissions, gamificationSettings, testerList)
    .map((score) => ({
      ...score,
      points: score.points + (manualBonuses[score.tester.id] ?? 0)
    }))
    .sort((a, b) => b.points - a.points)
    .map((score, index) => ({ ...score, rank: index + 1 }));
  const completedIds = new Set(submissions.map((submission) => submission.missionId));
  const selectedTester = testerList.find((tester) => tester.id === testerFilter);
  const selectedScore = scores.find((score) => score.tester.id === testerFilter);
  const manualFeature = features.find((feature) => feature.id === manualFeatureId);

  function showToast(message: string, tone: "good" | "warn" | "bad" = "good") {
    setToast({ id: Date.now(), message, tone });
  }

  async function runConfirmedAction() {
    if (!confirmation) return;
    setIsConfirming(true);
    try {
      await confirmation.onConfirm();
      setConfirmation(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Action failed. Please try again.", "bad");
    } finally {
      setIsConfirming(false);
      setBusyMissionId("");
    }
  }

  async function refreshFromApi() {
    const data = await api.bootstrap();
    setApiOnline(true);
    setProducts(data.products);
    setFeatures(data.features as Feature[]);
    setTesterList(data.testers);
    setRelease(releaseFromDb(data.releases[0]));
    setGamificationSettings(data.settings);
    setApiAssignments(data.assignments);
    const apiSubmissions = data.assignments.map(submissionFromAssignment).filter(Boolean) as Submission[];
    setSubmissions(apiSubmissions);
    setMissionStatuses(Object.fromEntries(data.assignments.map((assignment) => [assignment.id, assignment.status])));
    setTesterFilter((current) => (data.testers.some((tester) => tester.id === current) ? current : data.testers[0]?.id ?? "all"));
    setDateFilter((current) => current || data.releases[0]?.date.slice(0, 10) || release.date);
    setManualTesterId((current) => (data.testers.some((tester) => tester.id === current) ? current : data.testers[0]?.id ?? ""));
    setManualFeatureId((current) => (data.features.some((feature) => feature.id === current) ? current : data.features[0]?.id ?? ""));
  }

  useEffect(() => {
    refreshFromApi().catch(() => setApiOnline(false));
  }, []);

  function setPortal(portalName: Portal) {
    window.location.hash = portalName;
    setPortalState(portalName);
  }

  const coverage = {
    products: new Set(generatedMissions.map((mission) => mission.productId)).size,
    features: new Set(generatedMissions.map((mission) => mission.featureId)).size,
    completed: submissions.length,
    total: generatedMissions.length
  };

  async function submitMission(submission: Submission) {
    if (apiOnline) {
      setBusyMissionId(submission.missionId);
      try {
        await api.submitMission(submission);
        await refreshFromApi();
        setTesterMessage("Mission result saved to the database.");
        showToast("Mission result saved to the database.");
      } finally {
        setBusyMissionId("");
      }
      return;
    }
    setSubmissions((current) => [...current.filter((item) => item.missionId !== submission.missionId), submission]);
    setMissionStatuses((current) => ({ ...current, [submission.missionId]: "submitted" }));
    setTesterMessage("Mission result saved locally.");
    showToast("Mission result saved locally.", "warn");
  }

  function confirmSubmitMission(submission: Submission) {
    const mission = generatedMissions.find((item) => item.id === submission.missionId);
    setConfirmation({
      title: "Submit mission result?",
      body: `Save a ${submission.result} result for ${mission?.title ?? "this mission"}${apiOnline ? " to the database" : " locally"}?`,
      confirmLabel: "Submit Result",
      tone: submission.result === "fail" || submission.result === "blocked" ? "warn" : "good",
      onConfirm: () => submitMission(submission)
    });
  }

  async function acceptMission(missionId: string) {
    setBusyMissionId(missionId);
    if (apiOnline) {
      try {
        await api.acceptAssignment(missionId);
        await refreshFromApi();
        setTesterMessage("Mission accepted and saved to the database.");
        showToast("Mission accepted and saved to the database.");
      } finally {
        setBusyMissionId("");
      }
      return;
    }
    setMissionStatuses((current) => ({ ...current, [missionId]: "accepted" }));
    setTesterMessage("Mission accepted locally.");
    showToast("Mission accepted locally.", "warn");
    setBusyMissionId("");
  }

  function confirmAcceptMission(missionId: string) {
    const mission = generatedMissions.find((item) => item.id === missionId);
    setConfirmation({
      title: "Accept this mission?",
      body: `Mark ${mission?.title ?? "this mission"} as accepted${apiOnline ? " in the database" : " locally"}?`,
      confirmLabel: "Accept Mission",
      tone: "good",
      onConfirm: () => acceptMission(missionId)
    });
  }

  async function skipMission(missionId: string) {
    setBusyMissionId(missionId);
    if (apiOnline) {
      try {
        await api.skipAssignment(missionId);
        await refreshFromApi();
        setTesterMessage("Mission skipped and saved to the database.");
        showToast("Mission skipped and saved to the database.", "warn");
      } finally {
        setBusyMissionId("");
      }
      return;
    }
    setMissionStatuses((current) => ({ ...current, [missionId]: "skipped" }));
    setTesterMessage("Mission skipped locally.");
    showToast("Mission skipped locally.", "warn");
    setBusyMissionId("");
  }

  function confirmSkipMission(missionId: string) {
    const mission = generatedMissions.find((item) => item.id === missionId);
    setConfirmation({
      title: "Skip this mission?",
      body: `Mark ${mission?.title ?? "this mission"} as skipped${apiOnline ? " in the database" : " locally"}?`,
      confirmLabel: "Skip Mission",
      tone: "warn",
      onConfirm: () => skipMission(missionId)
    });
  }

  async function updateFeature(featureId: string, updates: Partial<Feature>) {
    if (apiOnline) {
      await api.updateFeature(featureId, updates);
      await refreshFromApi();
      return;
    }
    setFeatures((current) => current.map((feature) => (feature.id === featureId ? { ...feature, ...updates } : feature)));
  }

  async function updateTester(testerId: string, updates: Partial<Tester>) {
    if (apiOnline) {
      await api.updateTester(testerId, updates);
      await refreshFromApi();
      return;
    }
    setTesterList((current) => current.map((tester) => (tester.id === testerId ? { ...tester, ...updates } : tester)));
  }

  async function updateSubmission(missionId: string, updates: Partial<Submission>) {
    if (apiOnline) {
      const assignment = apiAssignments.find((item) => item.id === missionId);
      const defectId = assignment?.submission?.defect?.id;
      if (defectId && updates.reviewStatus) {
        const existing = submissions.find((submission) => submission.missionId === missionId);
        await api.reviewDefect(defectId, {
          status: updates.reviewStatus === "approved" ? "approved" : "rejected",
          externalUrl: updates.externalIssueUrl ?? existing?.externalIssueUrl,
          adminNote: updates.adminNote ?? existing?.adminNote
        });
        await refreshFromApi();
        return;
      }
    }
    setSubmissions((current) => current.map((submission) => (submission.missionId === missionId ? { ...submission, ...updates } : submission)));
  }

  async function updateRule<K extends keyof Release["rules"]>(key: K, value: Release["rules"][K]) {
    if (apiOnline) {
      const map: Record<string, string> = {
        minimumTesters: "minimumTesters",
        criticalTestsRequired: "criticalTestsRequired",
        edgeTestsRequired: "edgeTestsRequired",
        dailyAssignmentCount: "dailyAssignmentCount",
        deadline: "deadline"
      };
      await api.updateRelease(release.id, { [map[key]]: value });
      await refreshFromApi();
      return;
    }
    setRelease((current) => ({ ...current, rules: { ...current.rules, [key]: value } }));
  }

  async function addTester() {
    const trimmed = newTesterName.trim();
    if (!trimmed) return;
    if (apiOnline) {
      await api.createTester({
        name: trimmed,
        role: "Manual tester",
        skill: "any",
        platforms: ["web"],
        availability: release.rules.dailyAssignmentCount,
        streak: 0,
        feedbackQuality: 80
      });
      setNewTesterName("");
      await refreshFromApi();
      return;
    }
    const id = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    setTesterList((current) => [
      ...current,
      {
        id,
        name: trimmed,
        role: "Manual tester",
        skill: "any",
        platforms: ["web"],
        availability: release.rules.dailyAssignmentCount,
        streak: 0,
        feedbackQuality: 80
      }
    ]);
    setNewTesterName("");
  }

  async function addProduct() {
    const trimmed = newProductName.trim();
    if (!trimmed) return;
    const id = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    if (apiOnline) {
      const created = await api.createProduct({
        id,
        name: trimmed,
        status: "active",
        owner: "QA Lead",
        platforms: ["web"],
        defaultTestFrequency: "daily",
        description: `${trimmed} testing surface.`
      });
      setNewFeatureProductId(created.id);
      setNewProductName("");
      await refreshFromApi();
      return;
    }
    setProducts((current) => [
      ...current,
      {
        id,
        name: trimmed,
        status: "active",
        owner: "QA Lead",
        platforms: ["web"],
        defaultTestFrequency: "daily",
        description: `${trimmed} testing surface.`,
        featureIds: []
      }
    ]);
    setNewFeatureProductId(id);
    setNewProductName("");
  }

  async function updateProduct(productId: string, updates: Partial<Product>) {
    if (apiOnline) {
      await api.updateProduct(productId, updates);
      await refreshFromApi();
      return;
    }
    setProducts((current) => current.map((product) => (product.id === productId ? { ...product, ...updates } : product)));
  }

  async function addFeature() {
    const trimmed = newFeatureName.trim();
    if (!trimmed || !newFeatureProductId) return;
    const id = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const featurePayload: Partial<Feature> = {
      id,
      name: trimmed,
      productId: newFeatureProductId,
      status: "active",
      risk: "medium",
      owner: "QA Lead",
      tags: ["manual"],
      description: `${trimmed} feature added from the admin portal.`,
      requirements: ["Tester should verify the documented expected behavior."],
      categories: [
        {
          name: "Normal",
          weight: 3,
          blocksRelease: false,
          requiredEvidence: "notes",
          skill: "any",
          prompt: `Create a happy-path scenario for ${trimmed}.`,
          expectedChecks: ["Expected behavior is verified."]
        }
      ],
      lastTestedDate: "",
      knownIssues: 0
    };
    if (apiOnline) {
      await api.createFeature(featurePayload);
      setNewFeatureName("");
      await refreshFromApi();
      return;
    }
    setFeatures((current) => [
      ...current,
      featurePayload as Feature
    ]);
    setProducts((current) =>
      current.map((product) => (product.id === newFeatureProductId ? { ...product, featureIds: [...product.featureIds, id] } : product))
    );
    setNewFeatureName("");
  }

  async function syncMarkdownBaseline() {
    if (apiOnline) {
      await api.syncMarkdown();
      await refreshFromApi();
      setAdminMessage("Markdown definitions synced and assignments refreshed.");
      showToast("Markdown definitions synced and assignments refreshed.");
      return;
    }
    setProducts(catalog.products);
    setFeatures(catalog.features);
    setTesterList(testers);
    setRelease(catalog.releases[0]);
    setGamificationSettings(defaultGamificationSettings);
    setSubmissions(seedSubmissions);
    setMissionStatuses({});
    setManualBonuses({});
    setAdminMessage("Local Markdown baseline restored.");
    showToast("Local Markdown baseline restored.", "warn");
  }

  async function createCampaignFromName() {
    const trimmed = newCampaignName.trim();
    if (!trimmed) return;
    if (apiOnline) {
      const result = await api.createCampaign({ name: trimmed, releaseId: release.id, deadline: release.rules.deadline });
      const assignmentCount = (result as { assignments?: unknown[] }).assignments?.length ?? 0;
      setCampaigns((current) => [trimmed, ...current.filter((campaign) => campaign !== trimmed)]);
      setNewCampaignName("");
      await refreshFromApi();
      setAdminMessage(`Campaign created with ${assignmentCount} persisted assignments.`);
      showToast(`Campaign created with ${assignmentCount} persisted assignments.`);
      return;
    }
    setCampaigns((current) => [...current, trimmed]);
    setNewCampaignName("");
    setAdminMessage("Campaign added locally.");
    showToast("Campaign added locally.", "warn");
  }

  async function generateTestsForRelease() {
    if (apiOnline) {
      const assignments = await api.generateAssignments({ releaseId: release.id });
      await refreshFromApi();
      setAdminMessage(`${assignments.length} persisted tests are ready for testers.`);
      showToast(`${assignments.length} persisted tests are ready for testers.`);
      return;
    }
    setAdminMessage(`${generatedMissions.length} local tests are ready for testers.`);
    showToast(`${generatedMissions.length} local tests are ready for testers.`, "warn");
  }

  async function assignManualTest() {
    if (!manualTesterId || !manualFeatureId) return;
    const category = manualFeature?.categories.find((item) => item.id === manualCategoryId || item.name === manualCategoryId) ?? manualFeature?.categories[0];
    if (apiOnline) {
      const assignment = await api.createManualAssignment({
        testerId: manualTesterId,
        featureId: manualFeatureId,
        categoryId: category?.id ?? category?.name,
        assignmentDate: manualAssignmentDate,
        dueDate: release.rules.deadline,
        releaseId: release.id
      });
      await refreshFromApi();
      const tester = testerList.find((item) => item.id === assignment.testerId);
      setAdminMessage(`Assigned ${assignment.mission.title} to ${tester?.name ?? "tester"} for ${assignment.assignmentDate.slice(0, 10)}.`);
      showToast(`Assigned ${assignment.mission.title} to ${tester?.name ?? "tester"}.`);
      return;
    }
    setAdminMessage("Manual assignment requires the API/database connection.");
    showToast("Manual assignment requires the API/database connection.", "bad");
  }

  return (
    <main>
      <ToastMessage toast={toast} onDismiss={() => setToast(null)} />
      <ConfirmationDialog
        confirmation={confirmation}
        busy={isConfirming}
        onCancel={() => setConfirmation(null)}
        onConfirm={runConfirmedAction}
      />
      <header className="app-header">
        <div>
          <p className="eyebrow">smrtE Managed Recurring Testing Engine</p>
          <h1>QA mission control for frequent smrtE releases</h1>
          <p>
            Markdown-defined products and features flow into release-focused missions, tester submissions, readiness reporting, and engagement scoring.
          </p>
        </div>
        <div className="header-actions">
          <button className={portal === "tester" ? "active-nav" : ""} onClick={() => setPortal("tester")} title="Tester Portal">
            <UserRound size={18} />
            Tester Portal
          </button>
          <button className={portal === "admin" ? "active-nav" : ""} onClick={() => setPortal("admin")} title="Admin Portal">
            <Settings size={18} />
            Admin Portal
          </button>
          <button className={portal === "release" ? "active-nav" : ""} onClick={() => setPortal("release")} title="Release Dashboard">
            <Activity size={18} />
            Release
          </button>
          <button title="Export CSV" onClick={() => downloadCsv(exportCsv(generatedMissions, submissions))}>
            <Download size={18} />
            Export CSV
          </button>
          <button title="Reset to Markdown baseline" onClick={syncMarkdownBaseline}>
            <RotateCcw size={18} />
            Reset
          </button>
        </div>
      </header>

      <section className="readiness-band">
        <div>
          <p className="eyebrow">{release.name} release readiness</p>
          <strong>{readiness.score}/100</strong>
          <span>{readiness.status}</span>
        </div>
        <Stat label="Critical completion" value={percent(readiness.criticalCompletion)} tone="good" />
        <Stat label="Critical pass rate" value={percent(readiness.criticalPassRate)} tone={readiness.criticalPassRate >= 0.9 ? "good" : "warn"} />
        <Stat label="Focus coverage" value={percent(readiness.focusCoverage)} tone={readiness.focusCoverage >= 0.8 ? "good" : "warn"} />
        <Stat label="Open blockers" value={String(readiness.blockers)} tone={readiness.blockers ? "bad" : "good"} />
      </section>

      {portal === "tester" ? (
        <>
          <section className="portal-toolbar" aria-label="Tester mission filters">
            <div className="panel-header">
              <Search size={20} />
              <h2>Find My Tests</h2>
            </div>
            <label>
              Tester
              <select
                value={testerFilter}
                onChange={(event) => {
                  const nextTester = event.target.value;
                  const nextMissions = filterMissionsForTester(generatedMissions, { testerId: nextTester, date: dateFilter });
                  setTesterFilter(nextTester);
                  setActiveMissionId(nextMissions.find(isPendingMission)?.id ?? "");
                }}
              >
                <option value="all">All testers</option>
                {testerList.map((tester) => (
                  <option key={tester.id} value={tester.id}>
                    {tester.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assigned date
              <input
                type="date"
                value={dateFilter}
                onChange={(event) => {
                  const nextDate = event.target.value;
                  const nextMissions = filterMissionsForTester(generatedMissions, { testerId: testerFilter, date: nextDate });
                  setDateFilter(nextDate);
                  setActiveMissionId(nextMissions.find(isPendingMission)?.id ?? "");
                }}
              />
            </label>
            <div className="filter-result">
              <CalendarDays size={18} />
              <strong>{filteredMissions.length}</strong>
              <span>matching missions</span>
            </div>
          </section>
          {testerMessage ? <p className="workflow-message">{testerMessage}</p> : null}

          {selectedScore ? (
            <section className="tester-score-strip">
              <Stat label="Current points" value={String(selectedScore.points)} />
              <Stat label="Current rank" value={`#${selectedScore.rank}`} />
              <Stat label="Streak" value={`${selectedScore.tester.streak} days`} />
              <Stat label="Pending reviews" value={String(selectedScore.pendingReviews)} tone={selectedScore.pendingReviews ? "warn" : "good"} />
              <Stat label="Quality score" value={`${selectedScore.tester.feedbackQuality}%`} />
              <div className="dashboard-panel mini-badges">
                <strong>Badges</strong>
                <div className="badges">
                  {selectedScore.badges.map((badge) => (
                    <span key={badge.id} title={badge.description}>
                      <Medal size={14} />
                      {badge.label}
                    </span>
                  ))}
                </div>
                <small>{selectedScore.nextBadgeProgress}</small>
              </div>
            </section>
          ) : null}

          <MissionWorkspace
            missions={filteredMissions}
            completedIds={completedIds}
            activeMission={activeMission}
            activeTesterName={selectedTester?.name}
            testerList={testerList}
            onSelectMission={setActiveMissionId}
            onSubmit={confirmSubmitMission}
            onAccept={confirmAcceptMission}
            onSkip={confirmSkipMission}
            missionStatuses={missionStatuses}
            busyMissionId={busyMissionId}
          />
        </>
      ) : null}

      {portal === "admin" ? (
        <section className="admin-portal">
          <div className="dashboard-panel admin-overview">
            <div className="panel-header">
              <Settings size={20} />
              <h2>Admin Portal</h2>
            </div>
            <div className="admin-actions">
              <button title="Sync Markdown definitions" onClick={syncMarkdownBaseline}>
                <RotateCcw size={18} />
                Sync Markdown
              </button>
              <button
                title="Create a manual test campaign"
                onClick={createCampaignFromName}
              >
                <Flag size={18} />
                New Campaign
              </button>
              <button title="Generate tester assignments" onClick={generateTestsForRelease}>
                <Sparkles size={18} />
                Generate Tests
              </button>
              <button title="Manage testers">
                <Users size={18} />
                Manage Testers
              </button>
              <button title="Export CSV" onClick={() => downloadCsv(exportCsv(generatedMissions, submissions))}>
                <Download size={18} />
                Export Results
              </button>
            </div>
          </div>

          <div className="admin-grid">
            <div className="dashboard-panel">
              <div className="panel-header">
                <Flag size={20} />
                <h2>Products</h2>
              </div>
              <div className="add-row">
                <input value={newProductName} onChange={(event) => setNewProductName(event.target.value)} placeholder="New product name" />
                <button onClick={addProduct}>
                  <Plus size={18} />
                  Add Product
                </button>
              </div>
              <div className="admin-table">
                <div className="product-row product-row-head">
                  <span>Product</span>
                  <span>Status</span>
                  <span>Owner</span>
                  <span>Platforms</span>
                </div>
                {products.map((product) => (
                  <div className="product-row" key={product.id}>
                    <strong>{product.name}</strong>
                    <select value={product.status} onChange={(event) => updateProduct(product.id, { status: event.target.value as Product["status"] })}>
                      <option>active</option>
                      <option>paused</option>
                      <option>retired</option>
                    </select>
                    <input value={product.owner} onChange={(event) => updateProduct(product.id, { owner: event.target.value })} />
                    <input value={product.platforms.join(", ")} onChange={(event) => updateProduct(product.id, { platforms: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
                  </div>
                ))}
              </div>
            </div>

            <div className="dashboard-panel">
              <div className="panel-header">
                <Activity size={20} />
                <h2>Products and Features</h2>
              </div>
              <div className="add-row add-feature-row">
                <input value={newFeatureName} onChange={(event) => setNewFeatureName(event.target.value)} placeholder="New feature name" />
                <select value={newFeatureProductId} onChange={(event) => setNewFeatureProductId(event.target.value)}>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
                <button onClick={addFeature}>
                  <Plus size={18} />
                  Add Feature
                </button>
              </div>
              <div className="admin-table">
                <div className="admin-row admin-row-head">
                  <span>Feature</span>
                  <span>Product</span>
                  <span>Status</span>
                  <span>Risk</span>
                  <span>Owner</span>
                </div>
                {features.map((feature) => (
                  <div className="admin-row" key={feature.id}>
                    <strong>{feature.name}</strong>
                    <span>{products.find((product) => product.id === feature.productId)?.name ?? feature.productId}</span>
                    <select value={feature.status} onChange={(event) => updateFeature(feature.id, { status: event.target.value as Feature["status"] })}>
                      <option>active</option>
                      <option>focus</option>
                      <option>stable</option>
                      <option>low-priority</option>
                      <option>paused</option>
                      <option>retired</option>
                    </select>
                    <select value={feature.risk} onChange={(event) => updateFeature(feature.id, { risk: event.target.value as Feature["risk"] })}>
                      <option>critical</option>
                      <option>high</option>
                      <option>medium</option>
                      <option>low</option>
                    </select>
                    <span>{feature.owner}</span>
                  </div>
                ))}
              </div>
              <div className="prompt-library">
                {features.map((feature) => (
                  <details key={`${feature.id}-prompts`}>
                    <summary>{feature.name} categories and prompts</summary>
                    {feature.categories.map((category) => (
                      <div key={category.name} className="prompt-row">
                        <strong>{category.name}</strong>
                        <span>
                          Weight {category.weight} - blocks release {category.blocksRelease ? "yes" : "no"} - evidence {category.requiredEvidence}
                        </span>
                        <p>{category.prompt}</p>
                      </div>
                    ))}
                  </details>
                ))}
              </div>
            </div>

            <div className="dashboard-panel">
              <div className="panel-header">
                <SlidersHorizontal size={20} />
                <h2>Assignment Rules</h2>
              </div>
              <div className="manual-assignment">
                <label>
                  Assign tester
                  <select value={manualTesterId} onChange={(event) => setManualTesterId(event.target.value)}>
                    {testerList.map((tester) => (
                      <option key={tester.id} value={tester.id}>
                        {tester.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assign feature
                  <select
                    value={manualFeatureId}
                    onChange={(event) => {
                      const nextFeature = features.find((feature) => feature.id === event.target.value);
                      setManualFeatureId(event.target.value);
                      setManualCategoryId(nextFeature?.categories[0]?.id ?? nextFeature?.categories[0]?.name ?? "");
                    }}
                  >
                    {features.map((feature) => (
                      <option key={feature.id} value={feature.id}>
                        {feature.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Test category
                  <select value={manualCategoryId} onChange={(event) => setManualCategoryId(event.target.value)}>
                    {(manualFeature?.categories ?? []).map((category) => (
                      <option key={category.id ?? category.name} value={category.id ?? category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assigned date
                  <input type="date" value={manualAssignmentDate} onChange={(event) => setManualAssignmentDate(event.target.value)} />
                </label>
                <button className="primary-button" onClick={assignManualTest}>
                  <UserRound size={18} />
                  Assign Test
                </button>
              </div>
              <label>
                Manual campaign name
                <input value={newCampaignName} onChange={(event) => setNewCampaignName(event.target.value)} placeholder="Test all report filters before demo" />
              </label>
              <div className="row-actions">
                <button onClick={createCampaignFromName}>
                  <Flag size={18} />
                  Create Campaign
                </button>
                <button onClick={generateTestsForRelease}>
                  <Sparkles size={18} />
                  Generate Tests
                </button>
              </div>
              {adminMessage ? <p className="admin-message">{adminMessage}</p> : null}
              <div className="campaign-list">
                {campaigns.map((campaign) => (
                  <span key={campaign}>{campaign}</span>
                ))}
              </div>
              <div className="settings-grid">
                <label>
                  Daily missions per tester
                  <input type="number" min="1" value={release.rules.dailyAssignmentCount} onChange={(event) => updateRule("dailyAssignmentCount", Number(event.target.value))} />
                </label>
                <label>
                  Minimum testers
                  <input type="number" min="1" value={release.rules.minimumTesters} onChange={(event) => updateRule("minimumTesters", Number(event.target.value))} />
                </label>
                <label>
                  Deadline
                  <input type="date" value={release.rules.deadline} onChange={(event) => updateRule("deadline", event.target.value)} />
                </label>
                <label className="check-row">
                  <input type="checkbox" checked={release.rules.criticalTestsRequired} onChange={(event) => updateRule("criticalTestsRequired", event.target.checked)} />
                  Critical tests required
                </label>
                <label className="check-row">
                  <input type="checkbox" checked={release.rules.edgeTestsRequired} onChange={(event) => updateRule("edgeTestsRequired", event.target.checked)} />
                  Edge tests required
                </label>
              </div>
            </div>

            <div className="dashboard-panel">
              <div className="panel-header">
                <Users size={20} />
                <h2>Tester Management</h2>
              </div>
              <div className="add-row">
                <input value={newTesterName} onChange={(event) => setNewTesterName(event.target.value)} placeholder="New tester name" />
                <button onClick={addTester}>
                  <Plus size={18} />
                  Add Tester
                </button>
              </div>
              <div className="tester-admin-list">
                {testerList.map((tester) => (
                  <div key={tester.id} className="tester-admin-row">
                    <strong>{tester.name}</strong>
                    <select value={tester.skill} onChange={(event) => updateTester(tester.id, { skill: event.target.value as Tester["skill"] })}>
                      <option>any</option>
                      <option>experienced</option>
                      <option>expert</option>
                    </select>
                    <input type="number" min="0" value={tester.availability} onChange={(event) => updateTester(tester.id, { availability: Number(event.target.value) })} />
                    <input value={tester.platforms.join(", ")} onChange={(event) => updateTester(tester.id, { platforms: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
                  </div>
                ))}
              </div>
            </div>

            <div className="dashboard-panel">
              <div className="panel-header">
                <ShieldAlert size={20} />
                <h2>Defect Review Queue</h2>
              </div>
              {submissions.filter((submission) => submission.result === "fail" || submission.result === "blocked").map((submission) => {
                const mission = generatedMissions.find((item) => item.id === submission.missionId);
                return (
                  <div className="defect-row" key={submission.missionId}>
                    <div>
                      <strong>{mission?.title ?? submission.missionId}</strong>
                      <span>{submission.severity ?? "untriaged"} - {submission.reviewStatus}</span>
                      <small>{submission.actualResult || submission.notes}</small>
                    </div>
                    <input value={submission.externalIssueUrl} onChange={(event) => updateSubmission(submission.missionId, { externalIssueUrl: event.target.value })} placeholder="Jira/Linear/GitHub URL" />
                    <input value={submission.adminNote} onChange={(event) => updateSubmission(submission.missionId, { adminNote: event.target.value })} placeholder="Admin quality note" />
                    <div className="row-actions">
                      <button onClick={() => updateSubmission(submission.missionId, { reviewStatus: "approved", bugValidated: true })}>
                        <CheckCircle2 size={18} />
                        Approve
                      </button>
                      <button onClick={() => updateSubmission(submission.missionId, { reviewStatus: "rejected", bugValidated: false })}>
                        <XCircle size={18} />
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="dashboard-panel">
              <div className="panel-header">
                <Trophy size={20} />
                <h2>Gamification Controls</h2>
              </div>
              <div className="settings-grid">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={gamificationSettings.enabled}
                    onChange={async (event) => {
                      const next = { ...gamificationSettings, enabled: event.target.checked };
                      setGamificationSettings(next);
                      if (apiOnline) {
                        await api.updateGamification({ enabled: event.target.checked });
                        await refreshFromApi();
                      }
                    }}
                  />
                  Enable gamification
                </label>
                {([
                  ["normalTestPoints", "Normal test"],
                  ["criticalTestPoints", "Critical test"],
                  ["edgeTestPoints", "Edge test"],
                  ["evidencePoints", "Useful evidence"],
                  ["mediumBugPoints", "Valid medium bug"],
                  ["criticalBugPoints", "Valid critical bug"],
                  ["dailyCompletionBonus", "Daily completion bonus"],
                  ["streakBonus", "5-day streak bonus"]
                ] as const).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      min="0"
                      value={gamificationSettings[key]}
                      onChange={async (event) => {
                        const value = Number(event.target.value);
                        setGamificationSettings((current) => ({ ...current, [key]: value }));
                        if (apiOnline) {
                          await api.updateGamification({ [key]: value });
                          await refreshFromApi();
                        }
                      }}
                    />
                  </label>
                ))}
              </div>
              <div className="manual-bonus-list">
                {testerList.map((tester) => (
                  <label key={`${tester.id}-bonus`}>
                    Manual bonus for {tester.name}
                    <input
                      type="number"
                      value={manualBonuses[tester.id] ?? 0}
                      onChange={(event) => setManualBonuses((current) => ({ ...current, [tester.id]: Number(event.target.value) }))}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="dashboard-panel">
              <div className="panel-header">
                <Trophy size={20} />
                <h2>Tester Engagement</h2>
              </div>
              <div className="leaderboard">
                {scores.map((score, index) => (
                  <div className="leader-row" key={score.tester.id}>
                    <span className="rank">{index + 1}</span>
                    <div>
                      <strong>{score.tester.name}</strong>
                      <small>
                        {score.completed} completed - {score.tester.streak} day streak - quality {score.tester.feedbackQuality}%
                      </small>
                    </div>
                    <b>{score.points}</b>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {portal === "release" ? (
        <section className="dashboard-grid">
          <div className="dashboard-panel">
            <div className="panel-header">
              <Activity size={20} />
              <h2>Coverage</h2>
            </div>
            <div className="stat-grid">
              <Stat label="Products in rotation" value={String(coverage.products)} />
              <Stat label="Features assigned" value={String(coverage.features)} />
              <Stat label="Missions completed" value={`${coverage.completed}/${coverage.total}`} />
              <Stat label="Failed tests" value={String(readiness.failed)} tone={readiness.failed ? "warn" : "good"} />
            </div>
            <div className="feature-list">
              {features.map((feature) => (
                <div key={feature.id} className="feature-row">
                  <span className={`risk risk-${feature.risk}`}>{feature.risk}</span>
                  <div>
                    <strong>{feature.name}</strong>
                    <small>{feature.status} - {feature.owner}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="dashboard-panel">
            <div className="panel-header">
              <Trophy size={20} />
              <h2>Gamification</h2>
            </div>
            <div className="leaderboard">
              {scores.map((score, index) => (
                <div className="leader-row" key={score.tester.id}>
                  <span className="rank">{index + 1}</span>
                  <div>
                    <strong>{score.tester.name}</strong>
                    <small>
                      {score.completed} completed - {score.tester.streak} day streak - quality {score.tester.feedbackQuality}%
                    </small>
                    <div className="badges">
                      {score.badges.map((badge) => (
                        <span key={badge.id} title={badge.description}>
                          <Medal size={14} />
                          {badge.label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <b>{score.points}</b>
                </div>
              ))}
            </div>
          </div>

          <div className="dashboard-panel">
            <div className="panel-header">
              <Flag size={20} />
              <h2>Release Focus</h2>
            </div>
            <div className="release-columns">
              <div>
                <h3>Changed</h3>
                {release.changedFeatures.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
              <div>
                <h3>Focus</h3>
                {release.focusFeatures.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
              <div>
                <h3>Regression</h3>
                {release.requiredRegression.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="dashboard-panel">
            <div className="panel-header">
              <ShieldAlert size={20} />
              <h2>Risk Watch</h2>
            </div>
            {readiness.untestedChanged.length ? (
              readiness.untestedChanged.map((feature) => (
                <div className="alert-row" key={feature.id}>
                  <strong>{feature.name}</strong>
                  <span>Changed feature still needs submitted evidence.</span>
                </div>
              ))
            ) : (
              <div className="alert-row calm">
                <strong>Changed features covered</strong>
                <span>No untested changed feature remains in this release plan.</span>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </main>
  );
}
