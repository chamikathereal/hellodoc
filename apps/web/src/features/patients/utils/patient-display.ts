export function displayPatientAge(
  input: {
    dateOfBirth: string | null;
    approximateAgeYears: number | null;
    ageRecordedOn: string | null;
  },
  options?: { includeDob?: boolean; dobMonthFormat?: 'numeric' | 'short' },
): string {
  const includeDob = options?.includeDob ?? true;
  const dobMonthFormat = options?.dobMonthFormat ?? 'numeric';
  if (input.dateOfBirth) {
    const dob = new Date(`${input.dateOfBirth}T12:00:00`);
    if (Number.isNaN(dob.getTime())) return '—';
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
    const formattedDob =
      dobMonthFormat === 'short'
        ? dob
            .toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
            .replace(/ /g, '-')
        : input.dateOfBirth;
    const dobLabel = dobMonthFormat === 'short' ? 'Born on' : 'DOB';
    return includeDob ? `${age} yrs (${dobLabel} ${formattedDob})` : `${age} yrs`;
  }
  if (input.approximateAgeYears != null) {
    const recorded = includeDob && input.ageRecordedOn ? ` · recorded ${input.ageRecordedOn}` : '';
    return `~${input.approximateAgeYears} yrs${recorded}`;
  }
  return '—';
}

export function formatRegisteredDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
