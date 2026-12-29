const MONTHS: Record<string, number> = {
  jan: 0,
  januar: 0,
  january: 0,
  feb: 1,
  februar: 1,
  february: 1,
  mar: 2,
  mär: 2,
  maerz: 2,
  märz: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  mai: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  okt: 9,
  oktober: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  dez: 11,
  dezember: 11,
  december: 11,
};

/** Zeitzonen-Kürzel aus RFC 822 und deutschen Feeds, in Minuten Abweichung von UTC. */
const ZONES: Record<string, number> = {
  z: 0,
  utc: 0,
  ut: 0,
  gmt: 0,
  est: -300,
  edt: -240,
  cst: -360,
  cdt: -300,
  mst: -420,
  mdt: -360,
  pst: -480,
  pdt: -420,
  cet: 60,
  mez: 60,
  cest: 120,
  mesz: 120,
  bst: 60,
  eet: 120,
  eest: 180,
};

function build(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  offsetMinutes: number,
): number | null {
  if (month < 0 || month > 11 || day < 1 || day > 31 || hour > 24 || minute > 59 || second > 60) {
    return null;
  }
  const time = Date.UTC(year, month, day, hour, minute, second) - offsetMinutes * 60_000;
  const check = new Date(time + offsetMinutes * 60_000);
  // Date.UTC rollt „31. Februar“ stillschweigend weiter; das ist ein Fehler im Feed.
  return check.getUTCDate() === day || hour === 24 ? time : null;
}

function offsetOf(zone: string | undefined): number {
  if (!zone) return 0;
  const numeric = /^([+-])(\d{2}):?(\d{2})?$/.exec(zone);
  if (numeric) {
    const minutes = Number(numeric[2]) * 60 + Number(numeric[3] ?? 0);
    return numeric[1] === '-' ? -minutes : minutes;
  }
  return ZONES[zone.toLowerCase()] ?? 0;
}

const ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(Z|[+-]\d{2}:?\d{2}|[+-]\d{2})?)?$/i;
const RFC822 =
  /^(?:[a-zäö]+\.?,?\s+)?(\d{1,2})\.?\s+([a-zäö]+)\.?\s+(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*([+-]\d{2}:?\d{2}|[a-z]{1,4})?$/i;

/**
 * Liest Datumsangaben aus Feeds: ISO 8601, RFC 822 (auch mit deutschen Monaten und
 * Zeitzonen wie „MEZ“) und die üblichen Abweichungen. Gibt bei Unbrauchbarem null zurück.
 */
export function parseFeedDate(input: string | null | undefined): number | null {
  const text = (input ?? '').trim().replace(/\s+/g, ' ');
  if (text === '') return null;

  const iso = ISO.exec(text);
  if (iso) {
    const [, year, month, day, hour = '0', minute = '0', second = '0', zone] = iso;
    return build(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
      offsetOf(zone),
    );
  }

  const rfc = RFC822.exec(text);
  if (rfc) {
    const [, day, monthName, rawYear, hour = '0', minute = '0', second = '0', zone] = rfc;
    const month = MONTHS[(monthName ?? '').toLowerCase()];
    if (month === undefined) return null;
    let year = Number(rawYear);
    if ((rawYear ?? '').length === 2) year += year < 70 ? 2000 : 1900;
    return build(
      year,
      month,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
      offsetOf(zone),
    );
  }
  return null;
}
