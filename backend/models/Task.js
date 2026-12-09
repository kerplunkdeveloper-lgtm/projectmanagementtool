const mongoose = require("mongoose");

const SubtaskSchema = new mongoose.Schema({
  title: {
    type: String,
    default: "",
    trim: true,
  },
  status: {
    type: String,
    enum: ["Pending", "Not Started", "In Progress", "Completed", "On Hold", "In Review", "Rejected", "Correction"],
    default: "Not Started",
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  startDate: {
    type: Date,
  },
  dueDate: {
    type: Date,
  },
  priority: {
    type: String,
    enum: ["Low", "Medium", "High", "Top High"],
    default: "Medium",
  },
  workType: {
    type: String,
    default: "",
  },
  contentType: {
    type: String,
    default: "",
  },
  contentCopy: {
    type: String,
    default: "",
  },
  actualStartTime: {
    type: Date,
  },
  actualEndTime: {
    type: Date,
  },

  pausedAt: {
    type: Date,
    default: null,
  },
  autoPaused: {
    type: Boolean,
    default: false,
  },

  revisions: {
    type: Number,
    default: 0,
  },
  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Client",
  },
  totalPausedMs: {
    type: Number,
    default: 0,
  },
  businessTotalPausedMs: {
    type: Number,
    default: 0,
  },
  reviewStartedAt: {
    type: Date,
    default: null,
  },
  lastReviewStartedAt: {
    type: Date,
    default: null,
  },
  completedAt: {
    type: Date,
    default: null,
  },
  approvalWaitingMs: {
    type: Number,
    default: 0,
  },
  reviewCycles: [
    {
      startedAt: Date,
      completedAt: Date,
      durationMs: Number,
    }
  ],


  totalTrackedTime: {
    type: Number,
    default: 0,
  },
  dailyTrackedTime: {
    type: Number,
    default: 0,
  },
  holdStartedAt: {
    type: Date,
    default: null,
  },
  holdEndedAt: {
    type: Date,
    default: null,
  },
  statusHistory: [
    {
      status: {
        type: String,
        enum: ["Pending", "Not Started", "In Progress", "Completed", "On Hold", "In Review", "Rejected", "Correction"],
        required: true,
      },
      startTime: {
        type: Date,
        required: true,
      },
      endTime: {
        type: Date,
        default: null,
      },
      duration: {
        type: Number,
        default: 0,
      },
      date: {
        type: String,
        default: "",
      },
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      comment: {
        type: String,
        default: "",
      },
      // Hold reason (was missing → subtask hold reasons were silently dropped)
      reason: {
        type: String,
        default: "",
      },
      relatedTaskId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Task",
        default: null,
      },
    },
  ],
  correctionHistory: [
    {
      revision: {
        type: Number,
        default: 1,
      },
      reason: {
        type: String,
        default: "",
      },
      requestedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      requestedAt: {
        type: Date,
        default: Date.now,
      },
      resumedAt: {
        type: Date,
        default: null,
      },
      completedAt: {
        type: Date,
        default: null,
      },
    }
  ],
  rejectionHistory: [
    {
      reason: String,
      rejectedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      rejectedAt: {
        type: Date,
        default: Date.now,
      },
    }
  ],
});

// Optional SEO metadata. Only present on tasks created through the SEO module,
// so every existing task keeps behaving exactly as before.
const SeoMetaSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "SeoProject", required: true },
    category: { type: String, default: "" },
    subcategory: { type: String, default: "" },
    targetKeyword: { type: String, default: "" },
    targetUrl: { type: String, default: "" },
    origin: { type: String, default: "Manual Task" },
    plannedQty: { type: Number, default: 1 },
    estimatedMinutes: { type: Number, default: 0 },
    referenceLink: { type: String, default: "" },
    completionCriteria: { type: String, default: "" },
    evidenceRequired: { type: Boolean, default: false },
    // "self" = specialist took it themselves, "manager" = assigned by lead/manager, "pool" = claimed from open pool
    assignMode: { type: String, enum: ["self", "manager", "pool", ""], default: "" },
    // ── Commitments & recurring generation ──
    commitment: { type: mongoose.Schema.Types.ObjectId, ref: "SeoCommitment", default: null },
    cycle: { type: String, default: "" }, // SeoCycle.key the task belongs to
    template: { type: String, default: "" },
    // commitmentId:cycleKey:YYYY-MM-DD — unique, makes generation idempotent
    generationKey: { type: String, default: undefined },
    // Verified quantity contributed to the commitment (defaults to plannedQty when verified)
    actualQty: { type: Number, default: null },
    carryForwards: [
      {
        _id: false,
        fromDue: Date,
        toDue: Date,
        reason: { type: String, default: "" },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
      },
    ],
    // ── Completion report & QC ──
    completion: {
      type: new mongoose.Schema(
        {
          workCompleted: { type: String, default: "" },
          actualQty: { type: Number, default: 0 },
          affectedUrls: { type: [String], default: [] },
          implementationDate: { type: Date, default: null },
          timeSpentMinutes: { type: Number, default: 0 },
          evidenceKind: { type: String, default: "note" },
          evidenceLabels: { type: [String], default: [] },
          evidenceRows: [{ _id: false, values: { type: [String], default: [] } }],
          notes: { type: String, default: "" },
          remainingIssues: { type: String, default: "" },
          furtherAction: { type: String, default: "" },
          // null while a report is being revised after "changes requested"
          submittedAt: { type: Date, default: null },
          submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        },
        { _id: false }
      ),
      default: undefined,
    },
    review: [
      {
        _id: false,
        action: { type: String, enum: ["submitted", "verified", "changes_requested"], required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
        comment: { type: String, default: "" },
        qty: { type: Number, default: null },
      },
    ],
    // Technical issue this task fixes (developer tasks are completed by the developer, verified by SEO)
    issue: { type: mongoose.Schema.Types.ObjectId, ref: "SeoIssue", default: null },
    taskKind: { type: String, enum: ["seo", "developer"], default: "seo" },
    // ── Blockers & dependencies (Slice 6) ──
    // Current blocker while status is "Blocked"; moved to blockerHistory when work resumes.
    blocker: {
      type: new mongoose.Schema(
        {
          kind: { type: String, default: "Other" }, // one of config BLOCKER_TYPES
          blockedBy: { type: String, default: "" }, // person or department holding the work up
          reason: { type: String, default: "" },
          blockedAt: { type: Date, default: Date.now },
          expectedResolution: { type: Date, default: null },
          nextAction: { type: String, default: "" },
          by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        },
        { _id: false }
      ),
      default: undefined,
    },
    blockerHistory: [
      {
        _id: false,
        kind: { type: String, default: "Other" },
        blockedBy: { type: String, default: "" },
        reason: { type: String, default: "" },
        blockedAt: { type: Date },
        expectedResolution: { type: Date, default: null },
        nextAction: { type: String, default: "" },
        resolvedAt: { type: Date, default: Date.now },
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      },
    ],
    // Other tasks of the same SEO project that must finish first (specialist, developer, writer, designer…)
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],
    // ── Slice 8 ──
    // Person who verifies this task instead of "any SEO lead" (chosen by a lead, never the assignee)
    qcReviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Set when the task was created as part of a repeating series (every occurrence is a normal task)
    series: {
      type: new mongoose.Schema(
        {
          id: { type: String, default: "" },
          index: { type: Number, default: 1 },
          total: { type: Number, default: 1 },
          every: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: undefined,
    },
    // Approved by an SEO lead: client delay / blocker outside the employee's control.
    // Exempt tasks are left out of KPI denominators (commitment, on-time) so nobody is penalised for them.
    exemption: {
      type: new mongoose.Schema(
        {
          type: { type: String, enum: require("../config/seo").EXEMPTION_TYPES, required: true },
          reason: { type: String, default: "" },
          by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
          at: { type: Date, default: Date.now },
        },
        { _id: false }
      ),
      default: undefined,
    },
  },
  { _id: false }
);

const TaskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      default: "",
      trim: true,
    },
    feedbacks: [
      {
        type: {
          type: String,
          enum: ["Review", "Correction", "Rejected"],
          default: "Review",
        },
        text: String,
        addedAt: {
          type: Date,
          default: Date.now,
        },
        addedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      }
    ],
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    startDate: {
      type: Date,
    },
    dueDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ["Pending", "Not Started", "In Progress", "Completed", "On Hold", "Blocked", "In Review", "Rejected", "Correction"],
      default: "Not Started",
    },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High", "Top High"],
      default: "Medium",
    },
    workType: {
      type: String,
      default: "",
    },
    section: {
      type: String,
      default: "Recently assigned",
    },
    department: {
      type: String,
      default: "",
    },
    contentType: {
      type: String,
      default: "",
    },
    contentCopy: {
      type: String,
      default: "",
    },
    actualStartTime: {
      type: Date,
    },
    actualEndTime: {
      type: Date,
    },

    pausedAt: {
      type: Date,
      default: null,
    },
    autoPaused: {
      type: Boolean,
      default: false,
    },
    totalPausedMs: {
      type: Number,
      default: 0,
    },
    businessTotalPausedMs: {
      type: Number,
      default: 0,
    },
    reviewStartedAt: {
      type: Date,
      default: null,
    },
    lastReviewStartedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    approvalWaitingMs: {
      type: Number,
      default: 0,
    },
    reviewCycles: [
      {
        startedAt: Date,
        completedAt: Date,
        durationMs: Number,
      }
    ],


    revisions: {
      type: Number,
      default: 0,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
    },
    totalTrackedTime: {
      type: Number,
      default: 0,
    },
    dailyTrackedTime: {
      type: Number,
      default: 0,
    },
    holdStartedAt: {
      type: Date,
      default: null,
    },
    holdEndedAt: {
      type: Date,
      default: null,
    },
    blockedStartedAt: {
      type: Date,
      default: null,
    },
    statusHistory: [
      {
        status: {
          type: String,
          enum: ["Pending", "Not Started", "In Progress", "Completed", "On Hold", "Blocked", "In Review", "Rejected", "Correction"],
          required: true,
        },
        startTime: {
          type: Date,
          required: true,
        },
        endTime: {
          type: Date,
          default: null,
        },
        duration: {
          type: Number,
          default: 0,
        },
        date: {
          type: String,
          default: "",
        },
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        comment: {
          type: String,
          default: "",
        },
        reason: {
          type: String,
          default: "",
        },
        relatedTaskId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Task",
          default: null,
        },
        blockerType: {
          type: String,
          default: "",
        },
        blockedBy: {
          type: String,
          default: "",
        },
      },
    ],
    correctionHistory: [
      {
        revision: {
          type: Number,
          default: 1,
        },
        reason: {
          type: String,
          default: "",
        },
        requestedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        requestedAt: {
          type: Date,
          default: Date.now,
        },
        resumedAt: {
          type: Date,
          default: null,
        },
        completedAt: {
          type: Date,
          default: null,
        },
      }
    ],
    rejectionHistory: [
      {
        reason: String,
        rejectedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        rejectedAt: {
          type: Date,
          default: Date.now,
        },
      }
    ],
    comments: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        text: {
          type: String,
          required: true,
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    attachments: [
      {
        url: {
          type: String,
          required: true,
        },
        filename: {
          type: String,
          required: true,
        },
        fileType: String,
        uploadedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    subtasks: [SubtaskSchema],
    // Production deliverable created from a Shoot Calendar shoot (optional).
    shoot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shoot",
      default: undefined,
    },
    seo: {
      type: SeoMetaSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes to optimize task queries by project, assigned team member, status, and creator
TaskSchema.index({ project: 1 });
TaskSchema.index({ assignedTo: 1 });
TaskSchema.index({ status: 1 });
TaskSchema.index({ createdBy: 1 });
TaskSchema.index({ assignedTo: 1, status: 1 });
TaskSchema.index({ project: 1, status: 1 });
TaskSchema.index({ "subtasks.assignedTo": 1 });
TaskSchema.index({ updatedAt: -1 });
TaskSchema.index({ createdAt: -1 }); // Status Overview: created-date filter + sort
TaskSchema.index({ completedAt: -1 });
TaskSchema.index({ rejectedAt: -1 });
TaskSchema.index({ startDate: 1 });
TaskSchema.index({ dueDate: 1 });
TaskSchema.index({ department: 1 }); // department filter + distinct() on dashboards
TaskSchema.index({ assignedTo: 1, updatedAt: -1 });
TaskSchema.index({ status: 1, updatedAt: -1 });
TaskSchema.index({ createdBy: 1, updatedAt: -1 });
TaskSchema.index({ project: 1, updatedAt: -1 });
TaskSchema.index({ "subtasks.assignedTo": 1, updatedAt: -1 });
// Shoot deliverables lookup (only tasks linked to a shoot are indexed)
TaskSchema.index(
  { shoot: 1 },
  { name: "shoot_deliverables", partialFilterExpression: { shoot: { $type: "objectId" } } }
);

// SEO tasks lookup (only SEO tasks are indexed)
TaskSchema.index(
  { "seo.project": 1, status: 1 },
  { name: "seo_tasks", partialFilterExpression: { "seo.project": { $type: "objectId" } } }
);

TaskSchema.index(
  { "seo.generationKey": 1 },
  { name: "seo_generation_key", unique: true, partialFilterExpression: { "seo.generationKey": { $type: "string" } } }
);
TaskSchema.index(
  { "seo.commitment": 1, "seo.cycle": 1 },
  { name: "seo_commitment_cycle", partialFilterExpression: { "seo.commitment": { $type: "objectId" } } }
);

// ── Workload page query optimization ─────────────────────────────────────────
// The workload getTasks uses active_only=true which builds an $or condition:
//   { status: { $nin: completed/rejected/approved } } OR { updatedAt >= cutoff }
// A partial index covering only "active" tasks (non-complete) dramatically
// speeds up this pattern because most workload tasks are In Progress / On Hold.
TaskSchema.index(
  { status: 1, assignedTo: 1, updatedAt: -1 },
  {
    name: "workload_active_tasks",
    partialFilterExpression: {
      status: { $nin: ["Completed", "Rejected", "Approved", "Cancelled"] },
    },
  }
);
// Also index subtasks.assignedTo compound with status for subtask workload queries
TaskSchema.index(
  { "subtasks.assignedTo": 1, status: 1, updatedAt: -1 },
  { name: "workload_subtask_active" }
);


const isSameDay = (d1, d2) => {
  if (!d1 || !d2) return false;
  try {
    const s1 = d1 instanceof Date ? d1.toISOString().split("T")[0] : new Date(d1).toISOString().split("T")[0];
    const s2 = d2 instanceof Date ? d2.toISOString().split("T")[0] : new Date(d2).toISOString().split("T")[0];
    return s1 === s2 && s1 !== "1970-01-01";
  } catch (e) {
    return false;
  }
};

TaskSchema.pre("save", function () {
  if (isSameDay(this.startDate, this.dueDate)) {
    this.priority = "Top High";
  }
  if (this.subtasks && Array.isArray(this.subtasks)) {
    this.subtasks.forEach((sub) => {
      if (isSameDay(sub.startDate, sub.dueDate)) {
        sub.priority = "Top High";
      }
    });
  }
});

module.exports = mongoose.model("Task", TaskSchema);
