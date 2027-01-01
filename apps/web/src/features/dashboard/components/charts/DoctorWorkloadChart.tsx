import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Stethoscope } from 'lucide-react';
import { DoctorAvatar } from '@/components/doctor-avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { GLASS_ICON_CIRCLE, LIQUID_GLASS_CARD } from '../../glass';
import type { DoctorProductivityItem } from '../../types';

const PAGE_SIZE = 5;

interface DoctorWorkloadChartProps {
  doctors: DoctorProductivityItem[];
}

export function DoctorWorkloadChart({ doctors }: DoctorWorkloadChartProps) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [doctors]);

  if (!doctors || doctors.length === 0) {
    return (
      <Card className={`flex h-full flex-col ${LIQUID_GLASS_CARD}`}>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Doctor Workload</CardTitle>
          <CardDescription>Consultations completed per clinician</CardDescription>
        </CardHeader>
        <CardContent className="flex h-56 flex-1 items-center justify-center text-sm text-muted-foreground">
          No doctor activity recorded for this period.
        </CardContent>
      </Card>
    );
  }

  const totalPages = Math.max(1, Math.ceil(doctors.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleDoctors = doctors.slice(startIndex, startIndex + PAGE_SIZE);
  const maxVal = Math.max(...doctors.map((d) => d.patientCount), 1);

  return (
    <Card className={`flex h-full flex-col ${LIQUID_GLASS_CARD}`}>
      <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className={GLASS_ICON_CIRCLE}>
            <Stethoscope className="size-4 text-[var(--doctor-accent-text,#2563EB)]" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold">Doctor Workload & Consultations</CardTitle>
            <CardDescription>Patient throughput across clinic practitioners</CardDescription>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--doctor-accent-hover,#1D4ED8)]" />
            <span className="text-muted-foreground">Completed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--doctor-accent-2,#0EA5E9)]/35" />
            <span className="text-muted-foreground">Booked</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-1">
        <div className="space-y-2.5">
          {visibleDoctors.map((doc) => {
            const completedPct = Math.round((doc.completedCount / maxVal) * 100);
            const totalPct = Math.round((doc.patientCount / maxVal) * 100);
            const completionShare =
              doc.patientCount > 0 ? Math.round((doc.completedCount / doc.patientCount) * 100) : 0;

            return (
              <div
                key={doc.doctorId}
                className="-mx-2 space-y-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <DoctorAvatar
                      doctorId={doc.doctorId}
                      displayName={doc.doctorName}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-foreground">{doc.doctorName}</span>
                      {doc.specialization ? (
                        <span className="ml-1.5 text-[11px] text-muted-foreground">· {doc.specialization}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-right">
                    <span className="rounded-full bg-muted/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                      {doc.sessionCount} session{doc.sessionCount !== 1 ? 's' : ''}
                    </span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {doc.completedCount} / {doc.patientCount}
                    </span>
                    <span className="w-8 text-right text-[11px] font-medium text-muted-foreground tabular-nums">
                      {completionShare}%
                    </span>
                  </div>
                </div>

                {/* Two-tone Capsule Progress Bar */}
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted/70 dark:bg-white/10">
                  <div
                    className="absolute h-full rounded-full bg-[var(--doctor-accent-2,#0EA5E9)]/30 transition-all duration-500"
                    style={{ width: `${totalPct}%` }}
                  />
                  <div
                    className="absolute h-full rounded-full bg-[var(--doctor-accent-hover,#1D4ED8)] transition-all duration-500"
                    style={{ width: `${completedPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Showing {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, doctors.length)} of {doctors.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <span className="px-1.5 font-medium text-foreground tabular-nums">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
