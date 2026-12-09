import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import type { Route } from "./+types/home";

type Category = {
  id: string;
  name: string;
  budget: number;
  spent: number;
  color: string;
  icon: string;
};

type MonthlyBudget = {
  income: number;
  categories: Category[];
};

type BudgetCollection = Record<string, MonthlyBudget>;

const STORAGE_KEY = "team-budget-months-v1";
const CURRENT_MONTH = "2026-12";
const categoryColors = ["#397e66", "#dfaa55", "#7893a8", "#c87961", "#8275a8", "#7d9c64", "#d4809b", "#9d8b72"];

const initialBudgets: BudgetCollection = {
  "2026-11": {
    income: 6800,
    categories: [
      { id: "housing", name: "Housing", budget: 1850, spent: 1850, color: categoryColors[0], icon: "home" },
      { id: "groceries", name: "Groceries", budget: 650, spent: 592, color: categoryColors[1], icon: "basket" },
      { id: "transport", name: "Transport", budget: 420, spent: 388, color: categoryColors[2], icon: "car" },
      { id: "utilities", name: "Utilities", budget: 310, spent: 297, color: categoryColors[3], icon: "bolt" },
      { id: "savings", name: "Savings", budget: 900, spent: 900, color: categoryColors[4], icon: "sparkle" },
      { id: "dining", name: "Dining out", budget: 320, spent: 284, color: categoryColors[5], icon: "coffee" },
      { id: "health", name: "Health", budget: 250, spent: 160, color: categoryColors[6], icon: "heart" },
      { id: "other", name: "Other", budget: 500, spent: 315, color: categoryColors[7], icon: "dots" },
    ],
  },
  "2026-12": {
    income: 6800,
    categories: [
      { id: "housing", name: "Housing", budget: 1850, spent: 1850, color: categoryColors[0], icon: "home" },
      { id: "groceries", name: "Groceries", budget: 700, spent: 486, color: categoryColors[1], icon: "basket" },
      { id: "transport", name: "Transport", budget: 450, spent: 316, color: categoryColors[2], icon: "car" },
      { id: "utilities", name: "Utilities", budget: 320, spent: 264, color: categoryColors[3], icon: "bolt" },
      { id: "savings", name: "Savings", budget: 1000, spent: 1000, color: categoryColors[4], icon: "sparkle" },
      { id: "dining", name: "Dining out", budget: 350, spent: 227, color: categoryColors[5], icon: "coffee" },
      { id: "health", name: "Health", budget: 250, spent: 112, color: categoryColors[6], icon: "heart" },
      { id: "other", name: "Other", budget: 500, spent: 208, color: categoryColors[7], icon: "dots" },
    ],
  },
};

const demoBudgets: BudgetCollection = {
  ...initialBudgets,
  ...Object.fromEntries(
    [
      ["2026-07", 4700, 0.74],
      ["2026-08", 4840, 0.78],
      ["2026-09", 4930, 0.82],
      ["2026-10", 5060, 0.87],
    ].map(([month, planned, pace]) => {
      const scale = Number(planned) / 5200;
      const categories = initialBudgets["2026-11"].categories.map((category) => {
        const categoryBudget = Math.round(category.budget * scale);
        const categoryPace = (category.spent / category.budget) * Number(pace) / 0.92;
        return {
          ...category,
          budget: categoryBudget,
          spent: Math.min(categoryBudget, Math.round(categoryBudget * categoryPace)),
        };
      });
      return [String(month), { income: 6800, categories }];
    }),
  ),
};

const navigation = [
  { label: "Overview", icon: "grid", href: "#overview" },
  { label: "My budgets", icon: "wallet", href: "#budget-details" },
  { label: "Insights", icon: "chart", href: "#analytics" },
];

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    wallet: <><path d="M4 6.5h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13" /><path d="M21 11h-5a2 2 0 0 0 0 4h5" /><path d="M16 13h.01" /></>,
    receipt: <><path d="M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3Z" /><path d="M8 8h8M8 12h8M8 16h3" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m8 14 4-4 4 3 5-7" /></>,
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-7h6v7" /></>,
    basket: <><path d="m3 10 2 10h14l2-10H3Z" /><path d="m8 10 4-7 4 7M8 14v3m4-3v3m4-3v3" /></>,
    car: <><path d="m5 11 2-5h10l2 5M3 11h18v7H3z" /><path d="M5 18v2m14-2v2M6 14h2m8 0h2" /></>,
    bolt: <path d="m13 2-3 8h7l-6 12 1-9H6l7-11Z" />,
    sparkle: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" /></>,
    coffee: <><path d="M5 8h13v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8Zm13 2h2a2 2 0 0 1 0 4h-2M8 3v2m4-2v2m4-2v2" /></>,
    heart: <path d="M20.8 8.6c0 5.4-8.8 11-8.8 11S3.2 14 3.2 8.6a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z" />,
    dots: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    left: <path d="m15 18-6-6 6-6" />,
    right: <path d="m9 18 6-6-6-6" />,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrowUp: <><path d="M12 19V5m-7 7 7-7 7 7" /></>,
    arrowDown: <><path d="M12 5v14m7-7-7 7-7-7" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
  };

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] ?? paths.dots}
    </svg>
  );
}

function monthLabel(month: string, format: "long" | "short" = "long") {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: format, year: "numeric" }).format(new Date(year, value - 1, 1));
}

function shiftMonth(month: string, offset: number) {
  const [year, value] = month.split("-").map(Number);
  const next = new Date(year, value - 1 + offset, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function currency(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

function SummaryCard({ label, value, note, icon, variant, valueClassName = "" }: { label: string; value: string; note: string; icon: string; variant: string; valueClassName?: string }) {
  return (
    <article className="summary-card">
      <div className="summary-top"><span className={`summary-icon ${variant}`}><Icon name={icon} size={19} /></span><span className="summary-label">{label}</span></div>
      <p className={`summary-value ${valueClassName}`}>{value}</p>
      <p className="summary-note">{note}</p>
    </article>
  );
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Overview · TeamBudget" },
    { name: "description", content: "Plan your monthly budget, track category spending, and see how this month compares." },
    { name: "theme-color", content: "#f7f8f5" },
  ];
}

export default function Home() {
  const [budgets, setBudgets] = useState<BudgetCollection>(demoBudgets);
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<3 | 6>(6);
  const [hoveredAnalyticsMonth, setHoveredAnalyticsMonth] = useState<string | null>(null);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [storageMessage, setStorageMessage] = useState("");
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryBudget, setNewCategoryBudget] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!parsed || typeof parsed !== "object" || Object.values(parsed).some((entry) => {
          if (!entry || typeof entry !== "object") return true;
          const budget = entry as MonthlyBudget;
          return typeof budget.income !== "number" || !Array.isArray(budget.categories);
        })) {
          throw new Error("Saved budgets have an unexpected format.");
        }
        setBudgets({ ...demoBudgets, ...(parsed as BudgetCollection) });
      }
    } catch (error) {
      console.error("Could not load saved budgets.", error);
      setStorageMessage("Saved budgets could not be loaded. Your demo budget is still available.");
    } finally {
      setStorageLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!storageLoaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(budgets));
    } catch (error) {
      console.error("Could not save budgets.", error);
      setStorageMessage("Changes could not be saved in this browser.");
    }
  }, [budgets, storageLoaded]);

  const budget = budgets[month] ?? {
    income: budgets[shiftMonth(month, -1)]?.income ?? 0,
    categories: (budgets[shiftMonth(month, -1)]?.categories ?? []).map((category) => ({ ...category, spent: 0 })),
  };
  const previousBudget = budgets[shiftMonth(month, -1)];
  const planned = budget.categories.reduce((total, category) => total + category.budget, 0);
  const spent = budget.categories.reduce((total, category) => total + category.spent, 0);
  const available = budget.income - planned;
  const previousPlanned = previousBudget?.categories.reduce((total, category) => total + category.budget, 0) ?? 0;
  const monthDifference = planned - previousPlanned;
  const totalPercentage = budget.income ? Math.round((planned / budget.income) * 100) : 0;
  const activeCategory = budget.categories.find((category) => category.id === selectedCategory);

  const analyticsSeries = useMemo(() => {
    const months = Object.keys(budgets)
      .filter((budgetMonth) => budgetMonth <= month)
      .sort();
    if (!budgets[month]) months.push(month);
    return months.slice(-analyticsRange).map((budgetMonth) => {
      const monthBudget = budgets[budgetMonth] ?? budget;
      const categories = selectedCategory
        ? monthBudget.categories.filter((category) => category.id === selectedCategory)
        : monthBudget.categories;
      return {
        month: budgetMonth,
        planned: categories.reduce((total, category) => total + category.budget, 0),
        spent: categories.reduce((total, category) => total + category.spent, 0),
      };
    });
  }, [analyticsRange, budget, budgets, month, selectedCategory]);

  const analyticsMax = Math.max(...analyticsSeries.flatMap((entry) => [entry.planned, entry.spent]), 1);
  const chartBounds = { left: 48, right: 620, top: 24, bottom: 177 };
  const pointFor = (index: number, value: number) => ({
    x: analyticsSeries.length === 1
      ? (chartBounds.left + chartBounds.right) / 2
      : chartBounds.left + (index * (chartBounds.right - chartBounds.left)) / (analyticsSeries.length - 1),
    y: chartBounds.bottom - (value / (analyticsMax * 1.12)) * (chartBounds.bottom - chartBounds.top),
  });
  const plannedPoints = analyticsSeries.map((entry, index) => pointFor(index, entry.planned));
  const spentPoints = analyticsSeries.map((entry, index) => pointFor(index, entry.spent));
  const hoveredAnalyticsEntry = analyticsSeries.find((entry) => entry.month === hoveredAnalyticsMonth);

  const chartBackground = useMemo(() => {
    let start = 0;
    const segments = budget.categories.filter((category) => category.budget > 0).map((category) => {
      const end = start + (planned ? category.budget / planned : 0) * 100;
      const segment = `${category.color} ${start}% ${end}%`;
      start = end;
      return segment;
    });
    return `conic-gradient(${segments.join(", ") || "#e8ebe6 0% 100%"})`;
  }, [budget.categories, planned]);

  function updateBudget(updater: (current: MonthlyBudget) => MonthlyBudget) {
    setBudgets((current) => ({ ...current, [month]: updater(current[month] ?? budget) }));
  }

  function changeMonth(offset: number) {
    const nextMonth = shiftMonth(month, offset);
    if (!budgets[nextMonth]) {
      const startingCategories = (budgets[month]?.categories ?? budget.categories).map((category) => ({ ...category, spent: 0 }));
      setBudgets((current) => ({
        ...current,
        [nextMonth]: { income: budget.income, categories: startingCategories },
      }));
    }
    setMonth(nextMonth);
    setSelectedCategory(null);
  }

  function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newCategoryName.trim();
    const amount = Number(newCategoryBudget);
    if (!name || !Number.isFinite(amount) || amount < 0) return;
    updateBudget((current) => ({
      ...current,
      categories: [...current.categories, {
        id: `category-${Date.now()}`,
        name,
        budget: amount,
        spent: 0,
        color: categoryColors[current.categories.length % categoryColors.length],
        icon: "dots",
      }],
    }));
    setNewCategoryName("");
    setNewCategoryBudget("");
    setShowAddCategory(false);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <a className="brand" href="#overview" aria-label="TeamBudget home">
          <span className="brand-mark"><Icon name="chart" size={21} /></span>
          <span>team<span className="brand-accent">budget</span></span>
        </a>
        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main">
          {navigation.map((item, index) => (
            <a key={item.label} className={`nav-link${index === 0 ? " is-active" : ""}`} href={item.href} aria-current={index === 0 ? "page" : undefined}>
              <Icon name={item.icon} size={19} /><span>{item.label}</span>
              {item.label === "My budgets" && <span className="nav-count">1</span>}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-icon"><Icon name="sparkle" size={18} /></span>
            <p className="tip-title">A little goes a long way</p>
            <p className="tip-copy">Small steps today make a big difference tomorrow.</p>
          </div>
          <div className="profile-button">
            <span className="avatar">AM</span>
            <span className="profile-copy"><strong>Alex Morgan</strong><small>Personal workspace</small></span>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <div className="main-area" id="overview">
        <header className="topbar">
          <span className="mobile-brand"><span className="brand-mark"><Icon name="chart" size={19} /></span>team<span className="brand-accent">budget</span></span>
          <div className="breadcrumb"><span>Workspace</span><Icon name="chevron" size={15} /><strong>Overview</strong></div>
          <span className="topbar-date"><Icon name="calendar" size={16} /> {monthLabel(CURRENT_MONTH)}</span>
        </header>

        <main className="dashboard">
          <section className="page-heading" aria-labelledby="page-title">
            <div>
              <p className="eyebrow">YOUR MONEY, WITH A PLAN</p>
              <h1 id="page-title">Good morning, Alex <span aria-hidden="true">✳</span></h1>
              <p className="page-subtitle">Here’s how your money is looking this month.</p>
            </div>
            <div className="month-picker" aria-label="Choose a budget month">
              <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month"><Icon name="left" size={18} /></button>
              <span aria-live="polite">{monthLabel(month)}</span>
              <button type="button" onClick={() => changeMonth(1)} aria-label="Next month"><Icon name="right" size={18} /></button>
            </div>
          </section>

          {storageMessage && <p className="storage-message" role="status">{storageMessage}</p>}

          <section className="summary-grid" aria-label="Monthly budget summary">
            <article className="summary-card income-card">
              <div className="summary-top"><span className="summary-icon income-icon"><Icon name="arrowDown" size={19} /></span><span className="summary-label">Monthly income</span></div>
              <label className="summary-value summary-income-value"><span>$</span><input aria-label="Monthly income" type="number" min="0" step="1" value={budget.income} onChange={(event) => updateBudget((current) => ({ ...current, income: Number(event.target.value) || 0 }))} /></label>
              <p className="summary-note">Your take-home income</p>
            </article>
            <SummaryCard label="Planned spending" value={currency(planned)} note={`${totalPercentage}% of your income assigned`} icon="wallet" variant="planned-icon" />
            <SummaryCard label="Left to assign" value={currency(available)} note={available < 0 ? "A little over your income" : "Give every dollar a job"} icon={available < 0 ? "arrowUp" : "sparkle"} variant={available < 0 ? "over-icon" : "left-icon"} valueClassName={available < 0 ? "negative-value" : ""} />
            <SummaryCard label="Spent so far" value={currency(spent)} note={`${budget.income ? Math.round((spent / budget.income) * 100) : 0}% of monthly income`} icon="receipt" variant="spent-icon" />
          </section>

          <div className="content-grid">
            <section className="panel allocation-panel" aria-labelledby="allocation-title">
              <div className="panel-heading">
                <div><h2 id="allocation-title">Your budget</h2><p className="panel-subtitle">A snapshot of where your money is going</p></div>
                <span className="icon-button" aria-hidden="true"><Icon name="dots" size={21} /></span>
              </div>
              <div className="allocation-content">
                <div className="donut-wrap">
                  <div className="donut-chart" role="img" aria-label={activeCategory ? `${activeCategory.name}: ${currency(activeCategory.budget)} budgeted, ${planned ? Math.round((activeCategory.budget / planned) * 100) : 0}% of planned spending` : `${currency(planned)} planned across ${budget.categories.length} categories; ${totalPercentage}% of monthly income assigned`} style={{ "--chart": chartBackground } as CSSProperties}>
                    <div className="donut-center"><span>{activeCategory?.name ?? "ASSIGNED"}</span><strong>{currency(activeCategory?.budget ?? planned)}</strong><small>{activeCategory ? `${planned ? Math.round((activeCategory.budget / planned) * 100) : 0}% of plan` : `of ${currency(budget.income)}`}</small></div>
                  </div>
                  <p className="chart-caption"><span className="chart-caption-dot" />{activeCategory ? `${currency(activeCategory.spent)} spent this month` : `${totalPercentage}% of income assigned`}</p>
                </div>
                <div className="allocation-legend" aria-label="Budget category allocation">
                  {budget.categories.slice(0, 6).map((category) => (
                    <button className={`legend-row${selectedCategory === category.id ? " legend-selected" : ""}`} key={category.id} type="button" onClick={() => setSelectedCategory(selectedCategory === category.id ? null : category.id)} aria-pressed={selectedCategory === category.id}>
                      <span className="legend-dot" style={{ backgroundColor: category.color }} />
                      <span className="legend-name">{category.name}</span>
                      <span className="legend-percent">{planned ? Math.round((category.budget / planned) * 100) : 0}%</span>
                    </button>
                  ))}
                  {budget.categories.length > 6 && <p className="more-categories">+ {budget.categories.length - 6} more categories</p>}
                </div>
              </div>
              <div className="panel-footer allocation-footer"><span><span className="footer-dot" />Monthly plan</span><strong>{monthLabel(month, "short")}</strong></div>
            </section>

            <section className="panel comparison-panel" aria-labelledby="comparison-title">
              <div className="panel-heading">
                <div><h2 id="comparison-title">Month at a glance</h2><p className="panel-subtitle">Your plan, compared to last month</p></div>
                <span className="comparison-icon"><Icon name="chart" size={19} /></span>
              </div>
              <div className="comparison-highlight">
                <span className="comparison-caption">Planned this month</span>
                <strong>{currency(planned)}</strong>
                <span className={`comparison-change ${monthDifference > 0 ? "change-up" : "change-down"}`}>
                  <Icon name={monthDifference > 0 ? "arrowUp" : "arrowDown"} size={14} />
                  {currency(Math.abs(monthDifference))} {monthDifference > 0 ? "more" : "less"} than last month
                </span>
              </div>
              <div className="comparison-bars" aria-label={`Budget comparison: ${monthLabel(shiftMonth(month, -1), "short")} ${currency(previousPlanned)}, ${monthLabel(month, "short")} ${currency(planned)}`}>
                <div className="comparison-bar-row">
                  <span>{monthLabel(shiftMonth(month, -1), "short")}</span>
                  <div className="comparison-track"><span className="comparison-bar previous-bar" style={{ width: `${Math.min(100, previousPlanned && planned ? Math.max(12, (previousPlanned / Math.max(previousPlanned, planned)) * 100) : 12)}%` }} /></div>
                  <strong>{currency(previousPlanned)}</strong>
                </div>
                <div className="comparison-bar-row">
                  <span>{monthLabel(month, "short")}</span>
                  <div className="comparison-track"><span className="comparison-bar current-bar" style={{ width: `${Math.min(100, planned && previousPlanned ? Math.max(12, (planned / Math.max(previousPlanned, planned)) * 100) : 12)}%` }} /></div>
                  <strong>{currency(planned)}</strong>
                </div>
              </div>
              <div className="panel-footer comparison-footer"><span><span className="footer-dot muted-dot" />Previous month</span><span><span className="footer-dot" />This month</span></div>
            </section>
          </div>

          <section className="panel analytics-panel" id="analytics" aria-labelledby="analytics-title">
            <div className="panel-heading analytics-heading">
              <div><h2 id="analytics-title">Budget vs. spending</h2><p className="panel-subtitle">Track your plan over time, and select a month to explore it</p></div>
              <div className="range-toggle" role="group" aria-label="Analytics time range">
                <button type="button" aria-pressed={analyticsRange === 3} onClick={() => setAnalyticsRange(3)}>3 months</button>
                <button type="button" aria-pressed={analyticsRange === 6} onClick={() => setAnalyticsRange(6)}>6 months</button>
              </div>
            </div>
            <div className="analytics-filters" role="group" aria-label="Filter analytics by category">
              <button className={`analytics-filter${selectedCategory === null ? " filter-active" : ""}`} type="button" aria-pressed={selectedCategory === null} onClick={() => setSelectedCategory(null)}>All categories</button>
              {budget.categories.map((category) => (
                <button className={`analytics-filter${selectedCategory === category.id ? " filter-active" : ""}`} key={category.id} type="button" aria-pressed={selectedCategory === category.id} onClick={() => setSelectedCategory(selectedCategory === category.id ? null : category.id)}>
                  <span className="legend-dot" style={{ backgroundColor: category.color }} />{category.name}
                </button>
              ))}
            </div>
            <p className="analytics-scroll-hint">Scroll the chart horizontally to see every month.</p>
            <div className="analytics-chart-wrap" tabIndex={0} aria-label="Scrollable monthly budget trend chart">
              <svg className="analytics-chart" viewBox="0 0 660 220" role="img" aria-labelledby="trends-chart-title trends-chart-description">
                <title id="trends-chart-title">{activeCategory ? `${activeCategory.name} budget and spending trend` : "Monthly budget and spending trend"}</title>
                <desc id="trends-chart-description">Budgeted and spent amounts for {analyticsSeries.length} months. Use the month controls in the chart to open a month's budget.</desc>
                <defs>
                  <linearGradient id="planned-area-gradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#397e66" stopOpacity=".17" />
                    <stop offset="100%" stopColor="#397e66" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[0, 1, 2, 3].map((tick) => {
                  const y = chartBounds.bottom - (tick / 3) * (chartBounds.bottom - chartBounds.top);
                  return (
                    <g key={tick} aria-hidden="true">
                      <line x1={chartBounds.left} x2={chartBounds.right} y1={y} y2={y} className="chart-grid-line" />
                      <text x={chartBounds.left - 9} y={y + 3} className="chart-axis-label" textAnchor="end">{currency((analyticsMax * tick) / 3)}</text>
                    </g>
                  );
                })}
                {analyticsSeries.length > 1 && <polygon points={`${plannedPoints.map((point) => `${point.x},${point.y}`).join(" ")} ${chartBounds.right},${chartBounds.bottom} ${chartBounds.left},${chartBounds.bottom}`} fill="url(#planned-area-gradient)" />}
                {analyticsSeries.length > 1 && <polyline points={plannedPoints.map((point) => `${point.x},${point.y}`).join(" ")} className="trend-line planned-line" />}
                {analyticsSeries.length > 1 && <polyline points={spentPoints.map((point) => `${point.x},${point.y}`).join(" ")} className="trend-line spent-line" />}
                {analyticsSeries.map((entry, index) => {
                  const plannedPoint = pointFor(index, entry.planned);
                  const spentPoint = pointFor(index, entry.spent);
                  return (
                    <g
                      className="analytics-month-hit"
                      key={entry.month}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open ${monthLabel(entry.month)} budget. Planned ${currency(entry.planned)}; spent ${currency(entry.spent)}.`}
                      onClick={() => setMonth(entry.month)}
                      onFocus={() => setHoveredAnalyticsMonth(entry.month)}
                      onBlur={() => setHoveredAnalyticsMonth(null)}
                      onMouseEnter={() => setHoveredAnalyticsMonth(entry.month)}
                      onMouseLeave={() => setHoveredAnalyticsMonth(null)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setMonth(entry.month);
                        }
                      }}
                    >
                      <circle cx={plannedPoint.x} cy={plannedPoint.y} r="4" className="planned-point" />
                      <circle cx={spentPoint.x} cy={spentPoint.y} r="4" className="spent-point" />
                      <text x={plannedPoint.x} y={chartBounds.bottom + 22} className="chart-month-label" textAnchor="middle">{monthLabel(entry.month, "short")}</text>
                      <rect x={plannedPoint.x - 19} y={chartBounds.top - 8} width="38" height={chartBounds.bottom - chartBounds.top + 34} className="analytics-month-hitbox" />
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="analytics-chart-footer">
              <div className="analytics-legend" aria-label="Chart series">
                <span><i className="legend-line planned-swatch" />Budgeted</span>
                <span><i className="legend-line spent-swatch" />Spent</span>
              </div>
              <p className="analytics-detail" role="status" aria-live="polite">
                {hoveredAnalyticsEntry
                  ? `${monthLabel(hoveredAnalyticsEntry.month)} · ${currency(hoveredAnalyticsEntry.planned)} budgeted · ${currency(hoveredAnalyticsEntry.spent)} spent`
                  : `Showing ${analyticsRange} months through ${monthLabel(month, "short")}`}
              </p>
            </div>
          </section>

          <section className="panel categories-panel" id="budget-details" aria-labelledby="categories-title">
            <div className="panel-heading categories-heading">
              <div><h2 id="categories-title">Category breakdown</h2><p className="panel-subtitle">Keep an eye on how you’re tracking</p></div>
              <button className="primary-button" type="button" onClick={() => setShowAddCategory((open) => !open)} aria-expanded={showAddCategory}>
                <Icon name="plus" size={17} /> Add category
              </button>
            </div>
            {showAddCategory && (
              <form className="add-category-form" onSubmit={addCategory}>
                <label>Category name<input required autoFocus maxLength={40} value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} placeholder="e.g. Weekend trips" /></label>
                <label>Monthly budget<input required type="number" min="0" step="1" value={newCategoryBudget} onChange={(event) => setNewCategoryBudget(event.target.value)} placeholder="0" /></label>
                <button className="primary-button" type="submit"><Icon name="plus" size={16} /> Save category</button>
                <button className="cancel-button" type="button" onClick={() => setShowAddCategory(false)}>Cancel</button>
              </form>
            )}
            <div className="category-table" role="table" aria-label="Monthly category budgets">
              <div className="category-row category-table-header" role="row">
                <span role="columnheader">CATEGORY</span><span role="columnheader">BUDGETED</span><span role="columnheader">SPENT</span><span role="columnheader">PROGRESS</span><span role="columnheader">LEFT</span>
              </div>
              {budget.categories.map((category) => {
                const progress = category.budget ? Math.round((category.spent / category.budget) * 100) : 0;
                const remaining = category.budget - category.spent;
                return (
                  <div className={`category-row${selectedCategory === category.id ? " category-selected" : ""}`} role="row" key={category.id}>
                    <div className="category-name-cell" role="cell">
                      <span className="category-icon" style={{ color: category.color, backgroundColor: `${category.color}16` }}><Icon name={category.icon} size={18} /></span>
                      <span className="category-name">{category.name}</span>
                    </div>
                    <label className="amount-cell" role="cell"><span className="sr-only">{category.name} budgeted amount</span><span className="currency-prefix">$</span><input aria-label={`${category.name} budgeted amount`} type="number" min="0" step="1" value={category.budget} onChange={(event) => updateBudget((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? { ...item, budget: Number(event.target.value) || 0 } : item) }))} /></label>
                    <label className="amount-cell spent-cell" role="cell"><span className="sr-only">{category.name} spent amount</span><span className="currency-prefix">$</span><input aria-label={`${category.name} spent amount`} type="number" min="0" step="1" value={category.spent} onChange={(event) => updateBudget((current) => ({ ...current, categories: current.categories.map((item) => item.id === category.id ? { ...item, spent: Number(event.target.value) || 0 } : item) }))} /></label>
                    <div className="progress-cell" role="cell" aria-label={`${progress}% of ${category.name} budget spent`}>
                      <div className="progress-track"><span className={`progress-fill${progress > 100 ? " progress-over" : ""}`} style={{ width: `${Math.min(100, progress)}%`, backgroundColor: category.color }} /></div>
                      <span className="progress-percent">{progress}%</span>
                    </div>
                    <span className={`remaining-cell${remaining < 0 ? " remaining-over" : ""}`} role="cell">{currency(remaining)}</span>
                  </div>
                );
              })}
              {budget.categories.length === 0 && <p className="empty-categories">No categories yet. Add one to start planning your month.</p>}
            </div>
            <div className="category-total"><span>{budget.categories.length} categories</span><span>Total planned <strong>{currency(planned)}</strong></span></div>
          </section>
          <footer className="dashboard-footer"><span>Make a plan. Make it happen.</span><span>Changes save automatically in this browser.</span></footer>
        </main>
      </div>
    </div>
  );
}
