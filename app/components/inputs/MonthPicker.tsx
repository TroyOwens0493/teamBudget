import { useEffect, useId, useMemo, useRef, useState } from "react";

interface MonthPickerProps {
  id?: string;
  label: string;
  value: string;
  onChange: (month: string) => void;
  disabled?: boolean;
}

const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function padMonth(value: number): string {
  return String(value).padStart(2, "0");
}

export function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${padMonth(monthIndex + 1)}`;
}

export function parseMonthKey(monthKey: string): { year: number; monthIndex: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) {
    return null;
  }

  return {
    year,
    monthIndex: monthNumber - 1,
  };
}

export function monthKeyFromDate(date: Date): string {
  return toMonthKey(date.getFullYear(), date.getMonth());
}

export function shiftMonthByYears(monthKey: string, deltaYears: number): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) {
    return monthKeyFromDate(new Date());
  }

  return toMonthKey(parsed.year + deltaYears, parsed.monthIndex);
}

export function formatMonthLabel(monthKey: string): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) {
    return "";
  }

  return new Date(parsed.year, parsed.monthIndex, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function getCurrentMonthKey(): string {
  return monthKeyFromDate(new Date());
}

function getYearForDisplay(value: string): number {
  return parseMonthKey(value)?.year ?? new Date().getFullYear();
}

export function MonthPicker({ id, label, value, onChange, disabled = false }: MonthPickerProps) {
  const generatedId = useId();
  const controlId = id ?? `month-picker-${generatedId}`;
  const panelId = `${controlId}-panel`;

  const [isOpen, setIsOpen] = useState(false);
  const [displayYear, setDisplayYear] = useState(() => getYearForDisplay(value));
  const [focusedMonthIndex, setFocusedMonthIndex] = useState(() => parseMonthKey(value)?.monthIndex ?? 0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const monthButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selected = useMemo(() => parseMonthKey(value), [value]);
  const selectedMonthKey = selected ? toMonthKey(selected.year, selected.monthIndex) : getCurrentMonthKey();

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const parsed = parseMonthKey(value);
    if (parsed) {
      setDisplayYear(parsed.year);
      setFocusedMonthIndex(parsed.monthIndex);
    }
  }, [isOpen, value]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const button = monthButtonRefs.current[focusedMonthIndex];
    button?.focus();
  }, [focusedMonthIndex, isOpen, displayYear]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleDocumentMouseDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleDocumentMouseDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleDocumentMouseDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [isOpen]);

  function openDropdown() {
    if (disabled) {
      return;
    }

    const parsed = parseMonthKey(value);
    if (parsed) {
      setDisplayYear(parsed.year);
      setFocusedMonthIndex(parsed.monthIndex);
    }
    setIsOpen(true);
  }

  function selectMonth(monthIndex: number) {
    const nextKey = toMonthKey(displayYear, monthIndex);
    onChange(nextKey);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleMonthKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, monthIndex: number) {
    const previousIndex = focusedMonthIndex;

    switch (event.key) {
      case "ArrowRight":
        event.preventDefault();
        setFocusedMonthIndex(Math.min(11, previousIndex + 1));
        break;
      case "ArrowLeft":
        event.preventDefault();
        setFocusedMonthIndex(Math.max(0, previousIndex - 1));
        break;
      case "ArrowDown":
        event.preventDefault();
        setFocusedMonthIndex(Math.min(11, previousIndex + 3));
        break;
      case "ArrowUp":
        event.preventDefault();
        setFocusedMonthIndex(Math.max(0, previousIndex - 3));
        break;
      case "Home":
        event.preventDefault();
        setFocusedMonthIndex(0);
        break;
      case "End":
        event.preventDefault();
        setFocusedMonthIndex(11);
        break;
      case "PageUp":
        event.preventDefault();
        setDisplayYear((current) => current - 1);
        setFocusedMonthIndex(monthIndex);
        break;
      case "PageDown":
        event.preventDefault();
        setDisplayYear((current) => current + 1);
        setFocusedMonthIndex(monthIndex);
        break;
      default:
        break;
    }
  }

  const currentMonthKey = getCurrentMonthKey();

  return (
    <div className="month-picker" ref={rootRef}>
      <label htmlFor={controlId}>{label}</label>
      <button
        id={controlId}
        ref={triggerRef}
        type="button"
        className="month-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => {
          if (isOpen) {
            setIsOpen(false);
            return;
          }
          openDropdown();
        }}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") && !isOpen) {
            event.preventDefault();
            openDropdown();
          }
        }}
        disabled={disabled}
      >
        <span className="month-picker-trigger-value">{formatMonthLabel(selectedMonthKey)}</span>
        <span className="month-picker-trigger-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1.5A2.5 2.5 0 0 1 22 6.5v13A2.5 2.5 0 0 1 19.5 22h-15A2.5 2.5 0 0 1 2 19.5v-13A2.5 2.5 0 0 1 4.5 4H6V3a1 1 0 0 1 1-1Zm12.5 8h-15v9.5c0 .276.224.5.5.5h15a.5.5 0 0 0 .5-.5V10Zm-15-2h15V6.5a.5.5 0 0 0-.5-.5H18v1a1 1 0 1 1-2 0V6H8v1a1 1 0 1 1-2 0V6H4.5a.5.5 0 0 0-.5.5V8Z" />
          </svg>
        </span>
      </button>

      {isOpen ? (
        <div className="month-picker-panel" id={panelId} role="dialog" aria-label="Select budget month">
          <div className="month-picker-header">
            <button
              type="button"
              className="month-picker-year-button"
              onClick={() => setDisplayYear((year) => year - 1)}
              aria-label="Previous year"
            >
              Prev
            </button>
            <strong className="month-picker-year" aria-live="polite">
              {displayYear}
            </strong>
            <button
              type="button"
              className="month-picker-year-button"
              onClick={() => setDisplayYear((year) => year + 1)}
              aria-label="Next year"
            >
              Next
            </button>
          </div>

          <div className="month-picker-grid" role="grid" aria-label={`Months in ${displayYear}`}>
            {MONTH_NAMES_SHORT.map((monthName, monthIndex) => {
              const monthKey = toMonthKey(displayYear, monthIndex);
              const isSelected = monthKey === selectedMonthKey;

              return (
                <button
                  key={monthName}
                  type="button"
                  className={`month-picker-month-button ${isSelected ? "is-selected" : ""}`}
                  onClick={() => selectMonth(monthIndex)}
                  onKeyDown={(event) => handleMonthKeyDown(event, monthIndex)}
                  ref={(element) => {
                    monthButtonRefs.current[monthIndex] = element;
                  }}
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`${monthName} ${displayYear}`}
                  tabIndex={focusedMonthIndex === monthIndex ? 0 : -1}
                >
                  {monthName}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="month-picker-shortcut"
            onClick={() => {
              onChange(currentMonthKey);
              setDisplayYear(getYearForDisplay(currentMonthKey));
              setFocusedMonthIndex(parseMonthKey(currentMonthKey)?.monthIndex ?? 0);
              setIsOpen(false);
              triggerRef.current?.focus();
            }}
          >
            This month
          </button>
        </div>
      ) : null}
    </div>
  );
}
