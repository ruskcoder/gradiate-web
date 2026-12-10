// Getting tasks and due dates into Google Calendar (or any calendar app)
// without OAuth: a prefilled "create event" link for one item, and an .ics file
// for many. Both run entirely in the browser.

const pad = (n) => String(n).padStart(2, '0')

/** 20261209T153000Z */
function utcStamp(d) {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
}

/** 20261209 — an all-day date in local time. */
function dayStamp(d) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

function nextDay(d) {
  const n = new Date(d)
  n.setDate(n.getDate() + 1)
  return n
}

/**
 * A Google Calendar "new event" link. `allDay` events span the whole day;
 * otherwise the event lasts 30 minutes from `start`.
 */
export function googleCalendarUrl({ title, start, details = '', allDay = false }) {
  const s = new Date(start)
  const dates = allDay
    ? `${dayStamp(s)}/${dayStamp(nextDay(s))}`
    : `${utcStamp(s)}/${utcStamp(new Date(s.getTime() + 30 * 60000))}`
  const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates })
  if (details) params.set('details', details)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

// RFC 5545 text escaping.
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/**
 * An .ics calendar from `events` ({ id, title, start, allDay, details }).
 * Stable UIDs mean re-importing updates events instead of duplicating them in
 * most calendar apps.
 */
export function buildIcs(events, calendarName = 'Gradexis') {
  const now = utcStamp(new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gradexis//Calendar//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc(calendarName)}`,
  ]
  for (const e of events) {
    const s = new Date(e.start)
    if (isNaN(s)) continue
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${esc(e.id)}@gradexis`)
    lines.push(`DTSTAMP:${now}`)
    if (e.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dayStamp(s)}`)
      lines.push(`DTEND;VALUE=DATE:${dayStamp(nextDay(s))}`)
    } else {
      lines.push(`DTSTART:${utcStamp(s)}`)
      lines.push(`DTEND:${utcStamp(new Date(s.getTime() + 30 * 60000))}`)
    }
    lines.push(`SUMMARY:${esc(e.title)}`)
    if (e.details) lines.push(`DESCRIPTION:${esc(e.details)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function downloadIcs(events, filename = 'gradexis.ics') {
  const blob = new Blob([buildIcs(events)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
