/** Function signature for optional i18n translators resolving calendar copy keys. */
export type CalendarCopyTranslator = (key: CalendarLabelKey) => string | undefined;

/** Canonical i18n keys for `/calendar` release schedule placeholder titles and day labels. */
export const CALENDAR_LABEL_KEY = Object.freeze({
  DAY_MON: 'calendar.day.mon',
  ENTRY_1_TITLE: 'calendar.demo.entry1Title',
  ENTRY_2_TITLE: 'calendar.demo.entry2Title',
});

/** Union of all valid calendar UI copy keys. */
export type CalendarLabelKey = (typeof CALENDAR_LABEL_KEY)[keyof typeof CALENDAR_LABEL_KEY];

const CALENDAR_LABEL_KEY_SET = new Set<string>(Object.values(CALENDAR_LABEL_KEY));

/** Runtime type guard validating whether an unknown value is a `CalendarLabelKey`. */
export const isCalendarLabelKey = (value: unknown): value is CalendarLabelKey =>
  typeof value === 'string' && CALENDAR_LABEL_KEY_SET.has(value);

/** Default English copy catalog for `/calendar` release schedule placeholders. */
export const DEFAULT_CALENDAR_LABELS: Readonly<Record<CalendarLabelKey, string>> = Object.freeze({
  [CALENDAR_LABEL_KEY.DAY_MON]: 'Mon',
  [CALENDAR_LABEL_KEY.ENTRY_1_TITLE]: 'Star Drifters',
  [CALENDAR_LABEL_KEY.ENTRY_2_TITLE]: 'Orbital Express',
});

/** Resolves a calendar copy key via an optional translator, falling back to English defaults. */
export const resolveCalendarLabel = (key: CalendarLabelKey, t?: CalendarCopyTranslator): string =>
  t?.(key) ?? DEFAULT_CALENDAR_LABELS[key];
