import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

const INDIA_TIMEZONE = "Asia/Kolkata";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.tz.setDefault(INDIA_TIMEZONE);

export const getIndiaDateString = (date = new Date()) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

export const addDaysToIndiaDate = (date = new Date(), offset = 0) => {
  return dayjs(date).tz(INDIA_TIMEZONE).add(offset, "day").format("YYYY-MM-DD");
};

export const formatAttendanceDate = (value, fallback = "--") => {
    if (!value) return fallback;

    const parsed = dayjs(value);
    if (!parsed.isValid()) return fallback;

    return parsed.tz(INDIA_TIMEZONE).format("DD MMM YYYY");
};

export const formatAttendanceDateTime = (value, fallback = "--") => {
    if (!value) return fallback;

    const parsed = dayjs(value);
    if (!parsed.isValid()) return fallback;

    return parsed.tz(INDIA_TIMEZONE).format("DD MMM YYYY, hh:mm A");
};

export const formatWorkingHours = (value, fallback = "--") => {
    if (value === null || value === undefined || value === "") return fallback;

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue < 0) return fallback;

    const totalMinutes = Math.round(numericValue * 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) {
        return `${minutes}m`;
    }

    if (minutes === 0) {
        return `${hours}h`;
    }

    return `${hours}h ${minutes}m`;
};
