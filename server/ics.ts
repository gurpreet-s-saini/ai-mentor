import type { StudyPlan } from '../src/types/mentor.ts';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatLocalDateTime(dateStr: string, minutesFromMidnight: number): string {
  const cleanDate = dateStr.replace(/-/g, '');
  const hours = Math.floor(minutesFromMidnight / 60) % 24;
  const mins = minutesFromMidnight % 60;
  return `${cleanDate}T${String(hours).padStart(2, '0')}${String(mins).padStart(2, '0')}00`;
}

function formatUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildIcsCalendar(plan: StudyPlan): string {
  const stamp = formatUtcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AI Mentor//Study Planner//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(`AI Mentor - ${plan.topic}`)}`,
  ];

  for (const day of plan.days) {
    let cursorMinutes = 9 * 60;
    for (const task of day.tasks) {
      const durationMinutes = Math.max(30, Math.round((task.estimated_hours || 1) * 60));
      const startStr = formatLocalDateTime(day.scheduled_date, cursorMinutes);
      const endStr = formatLocalDateTime(day.scheduled_date, cursorMinutes + durationMinutes);

      const descriptionParts = [
        task.description,
        task.key_concepts.length ? `Concepts: ${task.key_concepts.join(', ')}` : '',
        task.practice_exercise ? `Exercise: ${task.practice_exercise}` : '',
      ].filter(Boolean);

      lines.push(
        'BEGIN:VEVENT',
        `UID:${plan.id}-${task.id}@ai-mentor.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${startStr}`,
        `DTEND:${endStr}`,
        `SUMMARY:${escapeIcsText(`[AI Mentor - ${plan.topic}] ${task.title}`)}`,
        `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`,
        'END:VEVENT'
      );

      cursorMinutes += durationMinutes + 15;
    }
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function sanitizeFilename(topic: string, planId: string): string {
  const slug = topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${slug || 'study_plan'}_${planId}.ics`;
}
