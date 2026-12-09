import React, { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { seoApi, apiError } from "./seoApi";
import SeoOverview from "./SeoOverview";
import SeoProjects from "./SeoProjects";
import SeoTasks from "./SeoTasks";
import SeoIssues from "./SeoIssues";
import SeoKeywords from "./SeoKeywords";
import SeoGoals from "./SeoGoals";
import SeoIntegrations from "./SeoIntegrations";
import SeoReports from "./SeoReports";
import SeoKpi from "./SeoKpi";
import SeoWorkspace from "./SeoWorkspace";
import SeoTemplates from "./SeoTemplates";

const PAGES = { overview: SeoOverview, projects: SeoProjects, tasks: SeoTasks, issues: SeoIssues, keywords: SeoKeywords, goals: SeoGoals, integrations: SeoIntegrations, reports: SeoReports, kpi: SeoKpi, workspace: SeoWorkspace, templates: SeoTemplates };

// Single entry for every /<role>/seo/* route. Loads shared metadata once per mount.
const SeoModule = ({ page = "overview" }) => {
  const { pathname } = useLocation();
  const basePath = pathname.replace(/\/seo\/.*$/, "/seo");
  const [meta, setMeta] = useState(null);
  const [denied, setDenied] = useState(false);

  // Also used after template edits so pickers (new project, new task) see the latest templates
  const loadMeta = useCallback(() => seoApi
    .meta()
    .then((r) => setMeta(r.data))
    .catch((e) => {
      if (e?.response?.status === 403) setDenied(true);
      else toast.error(apiError(e));
    }), []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  if (denied) return <div className="p-8 text-sm text-slate-500">The SEO workspace is available to the SEO team, Operation Managers and Admins.</div>;
  if (!meta) return <div className="p-8 text-sm text-slate-400">Loading SEO workspace…</div>;
  const Page = PAGES[page] || SeoOverview;
  return <Page meta={meta} basePath={basePath} reloadMeta={loadMeta} />;
};

export default SeoModule;
