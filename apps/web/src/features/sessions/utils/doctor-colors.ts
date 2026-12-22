import type { ConsultationSession } from '@/lib/clinic-types';

const DOCTOR_CHIP_PALETTE = [
  'border-sky-300/70 border-l-[3px] border-l-sky-500 bg-sky-50/90 text-sky-950 hover:bg-sky-100/80 dark:border-sky-500/40 dark:border-l-sky-400 dark:bg-sky-500/15 dark:text-sky-100',
  'border-emerald-300/70 border-l-[3px] border-l-emerald-500 bg-emerald-50/90 text-emerald-950 hover:bg-emerald-100/80 dark:border-emerald-500/40 dark:border-l-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-100',
  'border-amber-300/70 border-l-[3px] border-l-amber-500 bg-amber-50/90 text-amber-950 hover:bg-amber-100/80 dark:border-amber-500/40 dark:border-l-amber-400 dark:bg-amber-500/15 dark:text-amber-100',
  'border-violet-300/70 border-l-[3px] border-l-violet-500 bg-violet-50/90 text-violet-950 hover:bg-violet-100/80 dark:border-violet-500/40 dark:border-l-violet-400 dark:bg-violet-500/15 dark:text-violet-100',
  'border-rose-300/70 border-l-[3px] border-l-rose-500 bg-rose-50/90 text-rose-950 hover:bg-rose-100/80 dark:border-rose-500/40 dark:border-l-rose-400 dark:bg-rose-500/15 dark:text-rose-100',
  'border-indigo-300/70 border-l-[3px] border-l-indigo-500 bg-indigo-50/90 text-indigo-950 hover:bg-indigo-100/80 dark:border-indigo-500/40 dark:border-l-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-100',
  'border-teal-300/70 border-l-[3px] border-l-teal-500 bg-teal-50/90 text-teal-950 hover:bg-teal-100/80 dark:border-teal-500/40 dark:border-l-teal-400 dark:bg-teal-500/15 dark:text-teal-100',
  'border-orange-300/70 border-l-[3px] border-l-orange-500 bg-orange-50/90 text-orange-950 hover:bg-orange-100/80 dark:border-orange-500/40 dark:border-l-orange-400 dark:bg-orange-500/15 dark:text-orange-100',
  'border-fuchsia-300/70 border-l-[3px] border-l-fuchsia-500 bg-fuchsia-50/90 text-fuchsia-950 hover:bg-fuchsia-100/80 dark:border-fuchsia-500/40 dark:border-l-fuchsia-400 dark:bg-fuchsia-500/15 dark:text-fuchsia-100',
  'border-cyan-300/70 border-l-[3px] border-l-cyan-500 bg-cyan-50/90 text-cyan-950 hover:bg-cyan-100/80 dark:border-cyan-500/40 dark:border-l-cyan-400 dark:bg-cyan-500/15 dark:text-cyan-100',
] as const;

function hashDoctorKey(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** Assigns a unique, consistent color class to each doctorId in the session list. */
export function buildDoctorColorMap(sessions: ConsultationSession[]): Map<string, string> {
  const uniqueIds = Array.from(
    new Set(sessions.map((s) => s.doctorId).filter((id): id is string => Boolean(id))),
  ).sort();

  const map = new Map<string, string>();
  uniqueIds.forEach((doctorId, index) => {
    map.set(doctorId, DOCTOR_CHIP_PALETTE[index % DOCTOR_CHIP_PALETTE.length]!);
  });
  return map;
}

export function getSessionDoctorTone(
  session: ConsultationSession,
  doctorColorMap: Map<string, string>,
): string {
  if (session.status === 'CANCELLED') {
    return 'border-destructive/25 bg-destructive/10 text-destructive opacity-80';
  }
  if (session.doctorId && doctorColorMap.has(session.doctorId)) {
    return doctorColorMap.get(session.doctorId)!;
  }
  const fallbackKey = session.doctorId || session.doctorDisplayName || session.id;
  return DOCTOR_CHIP_PALETTE[hashDoctorKey(fallbackKey) % DOCTOR_CHIP_PALETTE.length]!;
}
