// Shared by the week view and Today. Keep the existing boundaries of work and breaks.
export function calendarSlots(week, day, dailyEnglish = true) {
  const codes = week?.[day] || ''
  const slots = []
  const add = (code, minutes) => slots.push([code, minutes])
  for (const [i, code] of [...codes].entries()) {
    const minutes = day === 5 && i === 2 ? 30 : 60
    const last = i === codes.length - 1
    if (last && dailyEnglish && !codes.includes('a')) {
      // All four schedules end in a standalone activity or a full English lesson.
      add(code, minutes - 10)
      add('a', 10)
    } else add(code, minutes)
    if (!last) i === 2 ? add('o', 60) : add('t', 15)
  }
  if (!codes && day === 6 && dailyEnglish) add('a', 10)
  return slots
}
