// Step-by-step help for every SEO page. Plain language on purpose: short sentences, one idea per step.
// Shape: { title, icon, summary, who: [[role, what they can do]], steps: [{ title, text, points?, where?, tip? }],
//          tips: [..], terms: [[word, meaning]], faq: [[question, answer]] }
// `where` is the exact button / tab name on screen, so people can find it quickly.

export const GUIDES = {
  overview: {
    title: "SEO Overview",
    icon: "grid",
    summary: "One screen that shows how the whole SEO team is doing right now: projects, tasks, technical issues, client delivery and workload. Every number is real, nothing is guessed.",
    who: [
      ["SEO Lead / Manager", "Sees every SEO project and the whole team."],
      ["SEO Specialist", "Sees only the projects they are a member of."],
    ],
    steps: [
      { title: "Read the Delivery snapshot", text: "The coloured cards at the top give the quick picture: active projects, open tasks, overdue work and work waiting for review.", tip: "A red card means something needs action. Green and blue cards are just information." },
      { title: "Click a card to jump to the work", text: "Cards that open a page are clickable. For example, the Overdue card opens the task list already filtered to overdue tasks, so you do not have to search.", where: "Click any card" },
      { title: "Check Needs attention", text: "This list shows the most important problems, such as overdue or blocked work, critical issues, commitments at risk and reports that are due. A coloured bar on the left shows how serious each one is.", points: ["Red bar: act today", "Amber bar: act soon", "Grey bar: for your information"] },
      { title: "Look at Commitments & technical health", text: "Commitments are the work promised to each client every cycle. The bar shows how much of it is verified. Only verified work counts as delivered." },
      { title: "Read Organic performance", text: "Search and traffic figures appear here only after someone records them. If you see “Not connected”, open Integrations and enter the monthly figures.", where: "Integrations → Enter figures" },
      { title: "Compare clients and team workload", text: "The Client performance table shows each client’s health in one row. The Team workload table shows who has how much open work, so a lead can balance it before people are overloaded." },
    ],
    tips: [
      "Leads can set who gets automatic reminders with Notification settings (top right).",
      "Numbers update every time you open the page. Refresh to see the latest.",
      "A dash or “No data” means nothing was recorded. It never means zero.",
    ],
    terms: [["Verified", "Work that a lead or QC reviewer has checked and accepted."], ["Awaiting review", "Tasks the specialist finished and sent for checking."], ["Health", "How the project is performing: On Track, Needs Attention or At Risk."]],
    faq: [
      ["Why do I see fewer projects than my colleague?", "Specialists only see projects they belong to. Leads, Operation Managers and Admins see all projects."],
      ["Why is Organic performance empty?", "No Search Console or Analytics figures have been recorded yet. Add them under Integrations."],
    ],
  },

  projects: {
    title: "SEO Projects",
    icon: "folder",
    summary: "One project for each client’s SEO work. Open a project to get its goals, commitments, tasks, keywords, issues and reports together in one workspace.",
    who: [
      ["SEO Lead / Manager", "Creates and edits projects, assigns the team."],
      ["SEO Specialist", "Opens projects they belong to and works inside them."],
    ],
    steps: [
      { title: "Find a project", text: "Use the search box and the filters (status, health, month, and more) to narrow the list. You can save a filter combination as a view so you can open it again with one click.", where: "Saved views" },
      { title: "Choose how you want to see projects", text: "Switch the layout to Table, Cards or Board. Cards are best for a quick look, Board puts projects in columns by status (Draft, Onboarding, Active, On Hold, Completed, Cancelled), and Table is best when you want to compare many projects.", where: "Layout switcher" },
      { title: "Create a new project (leads)", text: "Press New SEO project. Pick an existing client first, so the client is never registered twice. Then fill in the name, website, services, template, team and dates.", where: "New SEO project", points: ["Required: client, project name, project type, start date", "Pick a template to get an onboarding checklist and suggested work", "Start as Draft if the project is not ready. A Draft does not create the onboarding checklist until it is activated"] },
      { title: "Read a project card", text: "Each card shows the client, status, health, progress, the main specialist and how much of onboarding is complete. The coloured bar on top shows health at a glance.", tip: "Status and Health are different. Status says where the project is in its life. Health says how well the work is going." },
      { title: "Open the workspace", text: "Click a project to open its workspace, where all the real work happens.", where: "Click the project name" },
      { title: "Manage templates", text: "Templates save time on every new project. Leads can open them from the Templates link at the top.", where: "Templates" },
    ],
    tips: [
      "The four summary cards at the top count only the projects that match your filters.",
      "Recurring tasks never go past the project’s end date.",
    ],
    terms: [["Execution cycle", "How often the work repeats, for example every month."], ["Onboarding", "The first-setup checklist for a new client."], ["Draft", "A project saved but not yet started."]],
    faq: [
      ["The client I need is missing.", "Clients come from the Client Master. Add the client there first, with the SEO service ticked."],
      ["Can I delete a project?", "Projects are kept for history. Change the status to Cancelled or Completed instead."],
    ],
  },

  workspace: {
    title: "Project Workspace",
    icon: "briefcase",
    summary: "Everything about one client’s SEO project in one place. Use the tabs under the project name to move between goals, commitments, tasks, keywords, issues, reports and updates.",
    who: [
      ["SEO Lead / Manager", "Manages milestones, approves commitments, goals and reports."],
      ["SEO Specialist", "Does the tasks, tracks keywords and posts updates."],
    ],
    steps: [
      { title: "Start on the Overview tab", text: "It shows the project’s key numbers, anything that needs attention, commitment progress, keyword summary and upcoming dates.", where: "Overview" },
      { title: "Set the direction in Goals & Targets", text: "Goals say what success means for this client, with a starting value and a target. Add them before you plan the work.", where: "Goals & Targets" },
      { title: "Plan the delivery in Commitments", text: "Commitments are the regular work promised to the client, such as 4 blogs a month. Approve them, then generate the tasks.", where: "Commitments" },
      { title: "Do the work in Tasks", text: "Every task for this project lives here. Update the status as you go, attach proof, and send finished work for review.", where: "Tasks" },
      { title: "Track Keywords and Audits & Issues", text: "Record rank checks for keywords, and register technical problems so they can be fixed and verified.", where: "Keywords / Audits & Issues" },
      { title: "Prepare the monthly Reports", text: "Create the client’s monthly report from the recorded figures, then send it for approval.", where: "Reports" },
      { title: "Share progress in Updates", text: "Write a short note about progress, a client call or a decision. The whole team on this project can read it.", where: "Updates → Post update" },
    ],
    tips: [
      "Milestones are the dated checkpoints of the project. Leads can add them on the Overview tab.",
      "Each tab has its own Guide button with detailed steps.",
    ],
    terms: [["Milestone", "An important date in the project, such as a launch."], ["Phase", "The current stage of the SEO work: Foundation, Optimisation, Growth, Expansion or Maintenance."]],
    faq: [["I get “not found”.", "The project does not exist, or you are not a member of it. Ask a lead to add you."]],
  },

  tasks: {
    title: "SEO Tasks",
    icon: "check",
    summary: "All SEO work in one list. Create tasks, do them, send them for review and get them verified. Only verified tasks count as delivered work.",
    who: [
      ["SEO Specialist", "Creates tasks for themselves, updates status, attaches proof, sends work for review."],
      ["SEO Lead / QC reviewer", "Creates tasks for anyone, reviews and verifies, approves carry-forward."],
    ],
    steps: [
      { title: "Pick the right view", text: "Use the view buttons to show only what you need.", points: ["My Tasks: work assigned to you", "Today / Upcoming / Overdue: by due date", "Awaiting Review: finished work waiting for a check", "Completed: verified work"] },
      { title: "Create a task", text: "Press New task. Choose a project, give the task a clear name, pick the category, the person and the due date.", where: "New task", points: ["One task: a single piece of work", "Several URLs: paste one URL per line to create one task for each (up to 100)", "Several projects (leads): the same task in many projects at once"] },
      { title: "Make the task clear", text: "Fill in the description and completion criteria so the reviewer knows exactly what “done” means. Add estimated time, planned quantity and the target keyword if they apply.", tip: "A task linked to a commitment counts toward client delivery once it is verified." },
      { title: "Repeat work automatically", text: "For regular work, choose Repeat (weekly, every two weeks or monthly) and the number of tasks. All of them are created at once with the right due dates.", where: "New task → Repeat" },
      { title: "Work on it", text: "Open a task to see details. Move it to In Progress when you start. If you are stuck, set it to Blocked and write why.", points: ["Attach screenshots or files as proof (up to 20 files, 15 MB each)", "Keep the status up to date so the team can follow the work"] },
      { title: "Send it for review", text: "When you finish, move the task to In Review. A lead or the chosen QC reviewer checks it. The person who did the work can never verify their own task.", where: "Task → Status → In Review" },
      { title: "Review (leads and QC reviewers)", text: "Open a task that is awaiting review. Verify it if it is good, and confirm the quantity that counts. If it needs changes, request changes. A comment is required, so the specialist knows what to fix." },
      { title: "Handle late work", text: "If a task will miss its date, ask for a carry-forward with a new date and a reason. A lead approves it so the delay stays on record.", where: "Carry forward" },
      { title: "Use Commitments and Daily Work Schedule", text: "The tabs above the list open Commitments (the regular work promised to clients) and the Daily Work Schedule (the daily checklist). Each has its own Guide.", where: "Commitments / Daily Work Schedule" },
    ],
    tips: [
      "Use Table for details and Board for a status-by-status view.",
      "The Columns button lets you choose which columns you see.",
      "Save your favourite filters as a view so you can reuse them.",
      "Leads can change the task categories from the Templates page.",
    ],
    terms: [["QC reviewer", "The person who checks and verifies a task."], ["Carry forward", "Moving a task to a later date with a recorded reason."], ["Blocked", "The task cannot continue until something else is solved."]],
    faq: [
      ["Why can’t I verify my own task?", "Work is always checked by someone else. This keeps the quality honest."],
      ["Why is the Create button missing?", "Only people in the SEO team and leads can create tasks."],
      ["My file will not upload.", "Allowed types are images, PDF, Word, Excel, CSV, text and PowerPoint, up to 15 MB each."],
    ],
  },

  commitments: {
    title: "Commitments",
    icon: "clipboard",
    summary: "Commitments are the regular work promised to a client each cycle, for example 8 backlinks a month. Approved commitments create the tasks, and verified tasks show how much was delivered.",
    who: [
      ["SEO Lead / Manager", "Creates, approves and plans commitments."],
      ["SEO Specialist", "Sees what is promised and does the generated tasks."],
    ],
    steps: [
      { title: "Choose the project and cycle", text: "Pick the project, then the month or cycle you want to look at. The bar shows how much of the promised work is verified so far." },
      { title: "Add a commitment", text: "Press New commitment. Give it a name, choose the SEO category, and set the target quantity for one cycle with its unit (pages, blogs, audits).", where: "New commitment", points: ["Frequency decides how the work is spread over the cycle", "Leave the specialist empty to use the project’s main specialist", "Write the completion requirements so the reviewer knows what to check"] },
      { title: "Or import the suggested set", text: "If the project used a template, import the suggested commitments. They come in as drafts, so nothing is created before you check them.", where: "Import suggested" },
      { title: "Approve the commitment", text: "Only approved commitments create tasks and count toward delivery. A lead checks the details and approves.", tip: "Editing a commitment later changes only new tasks. Old tasks stay as they are." },
      { title: "Plan the cycle", text: "Press Plan to see exactly which tasks will be created. Check the list, then generate. Running it again never creates duplicates.", where: "Plan cycle" },
      { title: "Follow the delivery", text: "Open the tasks of a commitment to see what is done. The percentage uses verified tasks only." },
    ],
    tips: ["Draft commitments do nothing until approved.", "Overdue commitment work is counted and shown on the Overview."],
    terms: [["Cycle", "The period the promise covers, usually a month."], ["Frequency", "How the work is spread: weekly, monthly, once, and so on."], ["Verified", "Checked and accepted by a reviewer."]],
    faq: [["Why did no tasks appear?", "The commitment may still be a draft, or the plan was not generated for that cycle yet."]],
  },

  schedule: {
    title: "Daily Work Schedule",
    icon: "calendar",
    summary: "A simple checklist of the routine work every SEO person does each day, such as checking Search Console or replying to the client. Tick items as you finish them.",
    who: [
      ["SEO Specialist", "Ticks off their own daily checklist."],
      ["SEO Lead / Manager", "Sets up the checklist and looks at each specialist’s day."],
    ],
    steps: [
      { title: "Open today’s list", text: "The page opens on today. Each section has items to tick as you complete them." },
      { title: "Tick items as you go", text: "Click the box next to an item when it is done. Your lead can see your progress.", tip: "Finish the list before the day ends, so the day gives a complete picture." },
      { title: "Look at other days", text: "Use the arrows to go to earlier days. You cannot open days in the future.", where: "← and → buttons" },
      { title: "Leads: pick a specialist", text: "Leads do not have a checklist of their own. Choose a specialist to see their checklist and the team panel for the day." },
      { title: "Change the checklist (leads)", text: "Leads can add sections and items for the team. Past days keep the checklist they had, so history never changes.", where: "Configure" },
    ],
    tips: ["Finish the schedule before the end of the day so your lead sees a complete picture."],
    terms: [["Section", "A group of related daily items."]],
    faq: [["Why can’t I tick an item?", "Only the specialist’s own checklist can be ticked. A lead only views it."]],
  },

  issues: {
    title: "Audits & Issues",
    icon: "alert",
    summary: "A register of technical SEO problems found on a client’s site. Each issue is tracked from the day it is found until a lead has verified the fix.",
    who: [
      ["SEO Specialist", "Registers issues and creates correction tasks."],
      ["SEO team (lead or specialist)", "Checks the fix on the live website and marks the issue Verified."],
    ],
    steps: [
      { title: "Register an issue", text: "Press Register issue. Choose the project and write a clear title, for example “14 product pages return 404”.", where: "Register issue", points: ["Pick the category and the severity", "Say how it was found (audit, Search Console, client report…)", "Paste the affected URLs, one on each line"] },
      { title: "Explain the impact and the fix", text: "Fill in the business impact and the recommended solution. A developer should be able to understand it without asking you.", tip: "The same open problem cannot be registered twice. The page will warn you." },
      { title: "Filter the list", text: "Use the search and filters to see only what you need, for example critical issues or issues owned by you." },
      { title: "Open an issue", text: "Click a row. You see the full details, the history and the actions you are allowed to take.", where: "Click the issue" },
      { title: "Send the fix to a developer", text: "Create a correction task and assign it to a developer or a specialist with a due date. The task is linked to the issue.", where: "Issue → Create correction task" },
      { title: "Move the status forward", text: "Each issue moves one step at a time: Detected → Assigned → In Progress → Fixed → Verified.", points: ["Choose an owner before you assign it or start work", "If a correction task is linked, it must be finished before the issue can be verified", "Add a short note with each change so the history is clear", "Use the back button if something was moved by mistake"] },
    ],
    tips: ["Critical issues also appear on the Overview and in Needs attention.", "Always add the URLs, since it saves a lot of back and forth."],
    terms: [["Severity", "How serious the issue is: Low, Medium, High or Critical."], ["Verified", "A lead confirmed the fix works on the live site."], ["Correction task", "A task created to fix an issue."]],
    faq: [["Who can verify an issue?", "Someone from the SEO team, after checking the fix on the live website (Verify fix on website). Developers cannot verify."]],
  },

  keywords: {
    title: "Keyword Tracking",
    icon: "key",
    summary: "Keep the keywords you are working on and record their exact ranking positions over time, for a given location, device and search engine.",
    who: [
      ["SEO Specialist", "Adds keywords and records rank checks."],
      ["SEO Lead / Manager", "Also changes baselines and reviews progress."],
    ],
    steps: [
      { title: "Add a keyword", text: "Press Add keyword. Write the keyword and choose the project. Add the target page, location, device and search engine.", where: "Add keyword", tip: "The same keyword can be tracked again for a different city, device or search engine." },
      { title: "Set the starting point", text: "If you know the position when work started, enter it as the baseline. It is the base that all later progress is compared with.", tip: "Only leads can change a baseline after it is saved." },
      { title: "Add many at once", text: "Have a list? Press Import CSV, paste it and use Preview first. You see what will be created or updated before anything is saved.", where: "Import CSV" },
      { title: "Record a rank check", text: "Open a keyword and add the position you see today, with the date. If the page is not in the results, tick “not ranking” instead of typing a number.", points: ["The date cannot be in the future", "Search volume and a short note are optional"] },
      { title: "See the movement", text: "The list shows the current position and whether it went up or down. Open a keyword to see its whole history." },
      { title: "Tidy up", text: "Use Edit details to correct a keyword. Archive keywords you no longer work on, and bring them back later if needed.", where: "Edit details / Archive" },
    ],
    tips: [
      "Search Console average position is a different measure. Record it under Integrations → Enter figures, not here.",
      "Keywords that were never checked show as “Not checked”, never as a fake position.",
    ],
    terms: [["Baseline", "The position when the work started."], ["Search intent", "Why people search: to learn, to buy, to find a place."], ["Not ranking", "The page is not found in the results that were checked."]],
    faq: [["What does a dash mean?", "No rank check has been recorded yet."], ["Can I import positions?", "Yes. A position in the CSV file is saved as a new rank check."]],
  },

  goals: {
    title: "Goals & Targets",
    icon: "target",
    summary: "The results you want for a client, written as a number: where they started, where you want them to reach, and what is measured today. Progress comes only from recorded measurements.",
    who: [
      ["SEO Lead / Manager", "Creates, approves and closes goals."],
      ["SEO Specialist", "Records measured values."],
    ],
    steps: [
      { title: "Create a goal (leads)", text: "Press New goal. Give it a clear title, choose the category and the metric you will measure, and where the data comes from.", where: "New goal" },
      { title: "Set baseline and target", text: "Baseline is where the client is now. Target is where you want to reach. For metrics like ranking position, a target lower than the baseline is correct, because lower is better.", tip: "No target is filled in for you. Every client is different." },
      { title: "Choose the period and the owner", text: "Decide the measurement period and who is responsible, and set a deadline so the goal is not open-ended." },
      { title: "Approve and activate", text: "A goal starts as a Draft. When it is ready, a lead approves it and it becomes Active.", where: "Approve & activate" },
      { title: "Record the measured value", text: "Each month, press Update on a goal and enter the number you measured, where it came from and a short note.", where: "Update measured value" },
      { title: "Watch the progress", text: "The progress bar moves only when a real value is recorded. When the deadline is reached, mark the goal Achieved or Missed." },
    ],
    tips: ["A goal without a measurement shows no progress. That is honest, not an error.", "Keep one clear metric per goal."],
    terms: [["Baseline", "The starting value."], ["Target", "The value you want to reach."], ["Measured value", "What was actually recorded."]],
    faq: [["Why is my progress at 0%?", "Nothing has been measured yet, or the measured value equals the baseline."]],
  },

  integrations: {
    title: "Integrations",
    icon: "link",
    summary: "Connect each project to the client’s own Search Console, Analytics and Business Profile properties, and keep the monthly performance figures. Nothing is shown as connected unless data really syncs.",
    who: [
      ["SEO Lead / Manager", "Maps properties and enters figures."],
      ["SEO Specialist", "Enters figures for projects they belong to."],
    ],
    steps: [
      { title: "Choose the project", text: "Pick the client project at the top. Every project has its own list of properties." },
      { title: "Map the properties", text: "For each tool, press Map property and paste the property name or ID. This only records which property belongs to the project.", where: "Map property", tip: "No passwords or access tokens are stored on this page." },
      { title: "Check the status", text: "Each card shows if a property is mapped and what is still missing. “Reconnect” stays off until live connections are available." },
      { title: "Enter the monthly figures", text: "Open the client’s Search Console or Analytics, copy the numbers for the month, then press Enter figures and fill them in.", where: "Enter figures", points: ["Leave a box empty if you do not have that number", "Add a note about the date range and filters you used"] },
      { title: "See them everywhere", text: "The figures appear in the Overview, the project workspace and the monthly report." },
    ],
    tips: ["Empty boxes show as “No data”, never as zero.", "Enter figures for the same period each month to keep comparisons fair."],
    terms: [["Property", "A site or account inside a tool, for example one Search Console site."], ["Performance figures", "Clicks, impressions, sessions and similar monthly numbers."]],
    faq: [["Is the data pulled automatically?", "Not yet. For now you copy the numbers in. Live connections will need access from the client."]],
  },

  reports: {
    title: "Monthly Reports",
    icon: "file",
    summary: "Build each client’s monthly SEO report from the figures already recorded in the system, send it for approval, and export it for the client.",
    who: [
      ["SEO Specialist", "Prepares the report and submits it."],
      ["SEO Lead / Manager", "Approves it or asks for changes."],
    ],
    steps: [
      { title: "Choose project and month", text: "Select the client project and the month, then press Open / prepare report.", where: "Open / prepare report" },
      { title: "Check the automatic sections", text: "Organic performance, goals, keyword movement and technical issues are filled in from the system. Check that they look right.", tip: "If a section is empty, record the figures first in Integrations, Goals or Keyword Tracking." },
      { title: "Write your own notes", text: "Add the work done, key wins, problems and the plan for next month in simple words the client understands." },
      { title: "Save a draft", text: "Save the draft whenever you want. You can come back and keep editing.", where: "Save draft" },
      { title: "Submit for approval", text: "When the report is ready, press Submit for approval. It goes to a lead.", where: "Submit for approval" },
      { title: "Approve or request changes (leads)", text: "A lead reads the report and approves it, or sends it back with a comment. The specialist fixes it and submits again.", where: "Approve report / Request changes" },
      { title: "Export for the client", text: "After approval, export a CSV or print the report to PDF.", where: "Export CSV / Print / PDF" },
    ],
    tips: ["A month’s report is due by a set day of the next month. Late reports are shown on the Overview.", "The History section shows who did what and when."],
    terms: [["Draft", "Saved but not yet sent for approval."], ["Changes requested", "The lead sent it back for corrections."]],
    faq: [["Who approves the report?", "A lead or manager. Specialists prepare it and submit it."], ["The report shows “No data” in a section.", "That figure was not recorded. Add it in Integrations, Goals or Keyword Tracking, then open the report again."]],
  },

  kpi: {
    title: "Team KPI",
    icon: "trend",
    summary: "A fair performance score for each SEO employee, calculated only from verified work records. The score is made of several parts, each with a target.",
    who: [
      ["SEO Lead / Manager", "Sees the whole team and can set weights and targets."],
      ["SEO Specialist", "Sees their own score."],
    ],
    steps: [
      { title: "Pick the period", text: "Choose the month you want to look at." },
      { title: "Read the score", text: "Each row is one person. The big number is the overall score out of 100. A part scores 100 when the person reaches its target." },
      { title: "Open the details", text: "Expand a row to see every part with its real value and target: monthly commitment completion, on-time task delivery, implementation quality, technical issue resolution, client-specific SEO outcomes, and reporting and process discipline." },
      { title: "Find the reason behind a number", text: "If there was nothing to measure for a part that month, it shows n/a and its weight is shared among the other parts, so nobody is marked down for work that did not exist." },
      { title: "Set weights and targets (leads)", text: "Press Weights & targets to decide how much each part counts and what the targets are. The weights for each role must add up to 100.", where: "Weights & targets" },
    ],
    tips: ["Only verified work is counted. Unverified tasks add nothing.", "Quality points can be reduced for logged errors, and a cap limits the deduction."],
    terms: [["Weight", "How much a part counts toward the total, out of 100."], ["Target", "The value that earns the full 100 for that part."]],
    faq: [["Why is my score low?", "Open your row. The part with the lowest percentage is the one to improve."]],
  },

  templates: {
    title: "Project Templates",
    icon: "layers",
    summary: "Ready-made blueprints so every new SEO project starts the same good way: onboarding checklist, suggested work, milestones and goal ideas. Editing a template never changes work that already exists.",
    who: [
      ["SEO Lead / Manager", "Creates and edits templates and task categories."],
      ["SEO Specialist", "Can see the list. Only leads edit."],
    ],
    steps: [
      { title: "See the templates", text: "Each row is one template. You see the services it suits, the number of checklist steps, tasks and milestones, its version, how many projects use it, and its status." },
      { title: "Create a template", text: "Press New template and give it a name, a description and the services it is meant for.", where: "New template" },
      { title: "Add the onboarding checklist", text: "List the first-setup steps every new client needs, such as getting access to Search Console.", where: "Onboarding checklist → Add step" },
      { title: "Add suggested commitments and tasks", text: "Describe the regular work for this kind of client: category, frequency, minutes per task, target quantity and what “done” means. A lead reviews them before any task is created.", where: "Add task" },
      { title: "Add milestones and goal ideas", text: "Milestones are created on the project from its start date plus the number of days you set. Goal ideas are only suggestions, with no targets filled in.", where: "Add milestone / Add goal idea" },
      { title: "Use it in a project", text: "When you create a new SEO project, pick the template. The checklist and suggestions are added to the project." },
      { title: "Manage task categories", text: "Leads can change the list of task categories and subcategories used across tasks.", where: "Task categories" },
    ],
    tips: ["The version history keeps earlier versions of a template.", "Keep templates short and simple. Specialists can still add more later."],
    terms: [["Onboarding checklist", "First-setup steps for a new client."], ["Suggested commitments", "Regular work proposed for approval."]],
    faq: [["Will editing a template change my running projects?", "No. Only projects created afterwards use the new version."]],
  },
};

export const hasGuide = (key) => !!GUIDES[key];
