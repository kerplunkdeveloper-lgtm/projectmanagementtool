import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from "chart.js";
import { Card } from "./ui";
import { formatMonth, formatNumber } from "./format";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

// One series per chart (companies and users differ too much in scale to share an axis)
const SignupsChart = ({ title, months, field }) => {
  const [asTable, setAsTable] = useState(false);
  const values = months.map((month) => month[field]);

  const data = {
    labels: months.map((month) => formatMonth(month.month)),
    datasets: [
      {
        label: title,
        data: values,
        backgroundColor: "#257de0",
        hoverBackgroundColor: "#1b64be",
        borderRadius: 4,
        maxBarThickness: 24,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        displayColors: false,
        callbacks: { title: (items) => formatMonth(months[items[0].dataIndex].month, "long") },
      },
    },
    scales: {
      x: { grid: { display: false }, border: { color: "#c2c2c2" }, ticks: { color: "#666666" } },
      y: {
        beginAtZero: true,
        suggestedMax: 4,
        ticks: { precision: 0, maxTicksLimit: 5, color: "#666666" },
        grid: { color: "#e7e7e7" },
        border: { display: false },
      },
    },
  };

  return (
    <Card
      title={title}
      subtitle="Last 6 months"
      action={
        <button
          type="button"
          onClick={() => setAsTable((value) => !value)}
          className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          {asTable ? "Show chart" : "Show table"}
        </button>
      }
    >
      <div className="px-5 pb-5 h-56">
        {asTable ? (
          <dl className="h-full flex flex-col justify-between text-sm">
            {months.map((month) => (
              <div key={month.month} className="flex justify-between border-b border-slate-100 pb-1">
                <dt className="text-slate-500">{formatMonth(month.month, "long")}</dt>
                <dd className="font-semibold text-slate-900 tabular-nums">{formatNumber(month[field])}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Bar data={data} options={options} aria-label={`${title}: ${values.join(", ")}`} role="img" />
        )}
      </div>
    </Card>
  );
};

export default SignupsChart;
