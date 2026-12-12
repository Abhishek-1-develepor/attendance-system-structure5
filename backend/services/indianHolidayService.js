const { getPublicHolidays } = require("indian-festivals");

const GENERATED_MARKER = "[Auto India]";
const NATIONAL_NAMES = new Set(["Republic Day", "Independence Day", "Gandhi Jayanti"]);
const REQUIRED_SLUGS = new Set([
    "republic-day",
    "independence-day",
    "gandhi-jayanti",
    "holi",
    "rama-navami",
    "mahavir-jayanti",
    "good-friday",
    "eid-ul-fitr",
    "eid-ul-adha",
    "buddha-purnima",
    "muharram",
    "janmashtami",
    "ganesh-chaturthi",
    "dussehra",
    "diwali",
    "guru-nanak-jayanti",
    "christmas"
]);

const normalizeHolidayDate = (date) => String(date).slice(0, 10);

const getIndianHolidayDefinitions = (year) => getPublicHolidays(Number(year))
    .filter((holiday) => REQUIRED_SLUGS.has(holiday.slug) && holiday.dates?.[year])
    .map((holiday) => ({
        title: holiday.name,
        holiday_date: normalizeHolidayDate(holiday.dates[year]),
        holiday_type: NATIONAL_NAMES.has(holiday.name) ? "National" : "Festival",
        is_national: NATIONAL_NAMES.has(holiday.name) ? 1 : 0,
        is_company: 0,
        description: `${GENERATED_MARKER} Calculated Indian ${holiday.category || "festival"} holiday.${holiday.type === "LUNAR" ? " Date calculated from the package lunar calendar." : ""}${holiday.requiresConfirmation ? " Islamic date may require local moon-sighting confirmation." : ""}`
    }));

const generateIndianHolidays = async (db, year) => {
    const normalizedYear = Number(year);
    if (!Number.isInteger(normalizedYear) || normalizedYear < 1900 || normalizedYear > 2200) {
        throw new Error("Holiday year must be between 1900 and 2200");
    }

    const definitions = getIndianHolidayDefinitions(normalizedYear);
    if (!definitions.length) return { year: normalizedYear, inserted: 0, holidays: [] };

    const dates = definitions.map((holiday) => holiday.holiday_date);
    const [existingRows] = await db.promise().query(
        "SELECT title, holiday_date FROM holidays WHERE holiday_date IN (?)",
        [dates]
    );
    const existing = new Set(existingRows.map((row) => `${row.holiday_date instanceof Date ? row.holiday_date.toISOString().slice(0, 10) : String(row.holiday_date).slice(0, 10)}:${row.title}`));
    const missing = definitions.filter((holiday) => !existing.has(`${holiday.holiday_date}:${holiday.title}`));

    if (missing.length) {
        await db.promise().query(
            `INSERT IGNORE INTO holidays
                (title, holiday_date, holiday_type, is_national, is_company, description, is_active)
             VALUES ?`,
            [missing.map((holiday) => [
                holiday.title,
                holiday.holiday_date,
                holiday.holiday_type,
                holiday.is_national,
                holiday.is_company,
                holiday.description,
                1
            ])]
        );
    }

    return { year: normalizedYear, inserted: missing.length, holidays: definitions };
};

module.exports = {
    GENERATED_MARKER,
    getIndianHolidayDefinitions,
    generateIndianHolidays
};
