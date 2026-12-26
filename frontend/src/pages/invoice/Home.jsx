import React, { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useSelector } from "react-redux";
import { LuCirclePlus } from "react-icons/lu";
import { money, useLoad } from "./api";
import { Table, Loader } from "./ui";

const SERIES = [["sales", "Total Sales", "#166534"], ["receipts", "Total Receipts", "#22c55e"], ["expenses", "Total Expenses", "#ea580c"]];
const monthName = (key, style) => new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", style);
const short = (n) => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);
// The next round number above the tallest bar, so the axis labels stay readable
const ceiling = (n) => {
  if (n <= 0) return 4000;
  const step = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 10].map((m) => m * step).find((v) => v >= n);
};

const SalesChart = ({ months, period, onPeriod }) => {
  const [asTable, setAsTable] = useState(false);
  const max = ceiling(Math.max(...months.flatMap((m) => SERIES.map(([k]) => m[k]))));
  return (
    <section className="inv-panel">
      <header>
        <h2>Sales and Expenses</h2>
        <div className="inv-row">
          <button type="button" className="inv-link" onClick={() => setAsTable((t) => !t)}>{asTable ? "Show chart" : "Show table"}</button>
          <select value={period} onChange={(e) => onPeriod(e.target.value)} aria-label="Fiscal year"><option value="current">This Fiscal Year</option><option value="previous">Previous Fiscal Year</option></select>
        </div>
      </header>
      <div className="inv-sales">
        {asTable ? (
          <div className="pad">
            <Table rows={months.map((m) => ({ ...m, _id: m.key }))} columns={[{ label: "Month", render: (m) => monthName(m.key, { month: "short", year: "numeric" }) }, ...SERIES.map(([k, label]) => ({ label: label.replace("Total ", ""), num: true, render: (m) => money(m[k]) }))]} />
          </div>
        ) : (
          <div className="inv-plot">
            <div className="inv-yaxis">{[1, 0.75, 0.5, 0.25, 0].map((f) => <span key={f}>{short(max * f)}</span>)}</div>
            <div className="inv-bars">
              {months.map((m) => (
                <div key={m.key} title={[monthName(m.key, { month: "long", year: "numeric" }), ...SERIES.map(([k, label]) => `${label.replace("Total ", "")}: ${money(m[k])}`)].join("\n")}>
                  {SERIES.map(([k, , color]) => <i key={k} style={{ height: `${(m[k] / max) * 100}%`, background: color }} />)}
                </div>
              ))}
            </div>
            <div className="inv-xaxis">{months.map((m) => <span key={m.key}>{monthName(m.key, { month: "short" })}<br />{m.key.slice(0, 4)}</span>)}</div>
          </div>
        )}
        <div className="inv-sums">
          {SERIES.map(([k, label, color]) => <div key={k}><span><i style={{ background: color }} />{label}</span><b>{money(months.reduce((s, m) => s + m[k], 0))}</b></div>)}
        </div>
      </div>
      <p className="pad" style={{ margin: 0 }}>* Sales include tax. Draft and void invoices are not counted.</p>
    </section>
  );
};

const Dashboard = ({ data, period, onPeriod }) => {
  const r = data.receivables;
  const overdue = r.overdue.reduce((s, [, v]) => s + v, 0);
  return (
    <>
      <section className="inv-panel">
        <header><h2>Total Receivables</h2><Link className="inv-tool" to="/invoiceuser/invoices/new"><LuCirclePlus size={14} />New</Link></header>
        <div className="pad">
          <span>Total Receivables {money(r.total)}</span>
          <div className="inv-bar">
            <i style={{ width: `${r.total ? (r.current / r.total) * 100 : 0}%` }} title={`Current ${money(r.current)}`} />
            <i className="late" style={{ width: `${r.total ? (overdue / r.total) * 100 : 0}%` }} title={`Overdue ${money(overdue)}`} />
          </div>
        </div>
        <div className="inv-ageing">
          <div><em>Current</em><b>{money(r.current)}</b></div>
          {r.overdue.map(([label, amount], i) => <div key={label}><em className="late">{i === 0 ? "Overdue" : ""}</em><b>{money(amount)}</b><small>{label}</small></div>)}
        </div>
      </section>

      <SalesChart months={data.months} period={period} onPeriod={onPeriod} />

      <div className="inv-duo">
        <section className="inv-panel">
          <header><h2>Projects</h2><Link className="inv-tool" to="/invoiceuser/time"><LuCirclePlus size={14} />Log time</Link></header>
          {data.projects.map((p) => <div key={p.name} className="inv-rank"><span>{p.name} <small>({p.hours} hrs)</small></span><b>{money(p.unbilled)} unbilled</b></div>)}
          {!data.projects.length && <div className="inv-none">Log time against a project to see it here.</div>}
        </section>
        <section className="inv-panel">
          <header><h2>Top Expenses</h2><small>{data.fy}-{String(data.fy + 1).slice(2)}</small></header>
          {data.topExpenses.map((e) => <div key={e.name} className="inv-rank"><span>{e.name}</span><b>{money(e.amount)}</b></div>)}
          {!data.topExpenses.length && <div className="inv-none">No expense recorded for this fiscal year.</div>}
        </section>
      </div>

      <div className="inv-duo">
        <section className="inv-panel">
          <header><h2>Sales, Receipts, and Dues</h2></header>
          <div className="inv-scroll">
            <table className="inv-table">
              <thead><tr><th /><th className="num">Sales</th><th className="num">Receipts</th><th className="num">Due</th></tr></thead>
              <tbody>{data.periods.map((p) => <tr key={p.name}><td>{p.name}</td><td className="num">{money(p.sales)}</td><td className="num">{money(p.receipts)}</td><td className="num">{money(p.due)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
};

const Home = () => {
  const { settings } = useOutletContext();
  const name = useSelector((s) => s.auth.user?.name);
  const [tab, setTab] = useState("Dashboard");
  const [period, setPeriod] = useState("current");
  const { data } = useLoad("/dashboard", { fy: period });
  return (
    <>
      <div className="inv-hello">
        <h1>Hello, {name}</h1>
        <p>{settings.data?.settings.businessName}</p>
        <div className="inv-tabs" role="tablist">{["Dashboard", "Recent Updates"].map((t) => <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
      </div>
      <div className="inv-body inv-dash">
        {!data ? <Loader /> : tab === "Dashboard" ? <Dashboard data={data} period={period} onPeriod={setPeriod} /> : (
          <Table rows={data.updates} empty="No activity yet." columns={[
            { label: "Date", render: (u) => new Date(u.at).toLocaleString("en-IN") },
            { label: "Update", render: (u) => <Link className="inv-blue" to={`/invoiceuser/${u.path}`}>{u.text}</Link> },
            { label: "Amount", num: true, render: (u) => (u.amount === undefined ? "" : money(u.amount)) },
          ]} />
        )}
      </div>
    </>
  );
};

export default Home;
