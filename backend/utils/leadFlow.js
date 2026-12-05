// Single source of truth for how a lead moves through the CRM.
//
// One Lead document powers every CRM screen:
//   Leads (status)  ->  Sales Pipeline / Deals (pipelineStage)  ->  Contacts (lifecycle)
// The lead "status" and the pipeline "stage" must always agree, so every write
// (Leads page, pipeline drag, deal form, contact form, CSV import, follow-up outcome)
// goes through resolveTransition() below.
//
//   Status          | Pipeline stage
//   ----------------+---------------------------------------------------
//   New lead        | New Lead
//   Under followup  | Contacted / Qualified / Proposal Sent / Negotiation
//   Won             | Won           (closedAt = date won)
//   Not required    | Lost          (closedAt = date lost)
//   No Response     | Lost          (closedAt = date lost)

const OPEN_STAGES = ["Contacted", "Qualified", "Proposal Sent", "Negotiation"];
const LOST_STATUSES = ["Not required", "No Response"];

const STAGE_DEFAULT_PROB = {
  "New Lead": 10,
  Contacted: 20,
  Qualified: 40,
  "Proposal Sent": 60,
  Negotiation: 75,
  Won: 100,
  Lost: 0,
};

// Stage a status maps to; keeps the current open stage when the status is "Under followup".
const stageForStatus = (status, currentStage) => {
  if (status === "Won") return "Won";
  if (LOST_STATUSES.includes(status)) return "Lost";
  if (status === "Under followup") return OPEN_STAGES.includes(currentStage) ? currentStage : "Contacted";
  return "New Lead";
};

// Status a stage maps to; keeps "No Response" when a lost lead stays lost.
const statusForStage = (stage, currentStatus) => {
  if (stage === "Won") return "Won";
  if (stage === "Lost") return LOST_STATUSES.includes(currentStatus) ? currentStatus : "Not required";
  if (OPEN_STAGES.includes(stage)) return "Under followup";
  return "New lead";
};

// Stage shown on screens for a stored lead (repairs older records whose fields disagree).
const derivePipelineStage = (lead) => stageForStatus(lead?.status, lead?.pipelineStage);

/**
 * Work out the status / stage / closedAt / probability fields for a change.
 * @param {object} existing  current lead ({ status, pipelineStage, closedAt }) or null when creating
 * @param {object} change    { status?, stage?, closedAt?, probabilityGiven: boolean }
 * @returns {object} fields to $set (only those that change)
 */
const resolveTransition = (existing, { status, stage, closedAt, probabilityGiven = false }) => {
  const prevStatus = existing?.status || null;
  const prevStage = existing ? derivePipelineStage(existing) : null;

  let nextStatus;
  let nextStage;
  if (stage) {
    // An explicit stage (pipeline drag, deal form) wins; status follows it.
    nextStage = stage;
    nextStatus = status && stageForStatus(status, stage) === stage ? status : statusForStage(stage, prevStatus);
  } else if (status) {
    nextStatus = status;
    nextStage = stageForStatus(status, prevStage);
  } else {
    return {};
  }

  const out = { status: nextStatus, pipelineStage: nextStage };
  const stageChanged = nextStage !== prevStage;
  const isClosed = nextStage === "Won" || nextStage === "Lost";

  if (isClosed) {
    // Keep the original close date when the lead was already in this closed stage (e.g. re-saving a won deal).
    out.closedAt = closedAt || (!stageChanged && existing?.closedAt) || new Date();
  } else {
    out.closedAt = null;
  }

  // On a real stage move, fall back to the stage's default probability unless the caller set one.
  if (stageChanged && !probabilityGiven) {
    out.probability = nextStage === "Won" ? 100 : nextStage === "Lost" ? 0 : null;
  }

  return out;
};

module.exports = {
  OPEN_STAGES,
  LOST_STATUSES,
  STAGE_DEFAULT_PROB,
  stageForStatus,
  statusForStage,
  derivePipelineStage,
  resolveTransition,
};
