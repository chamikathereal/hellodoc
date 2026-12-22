import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { LIQUID_GLASS_CARD } from '../../glass';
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
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">Doctor Workload & Consultations</CardTitle>
        <CardDescription>Patient throughput across clinic practitioners</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-1">
        <div className="space-y-4">
          {visibleDoctors.map((doc) => {
            const completedPct = Math.round((doc.completedCount / maxVal) * 100);
            const totalPct = Math.round((doc.patientCount / maxVal) * 100);

            return (
              <div key={doc.doctorId} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="flex size-6 items-center justify-center rounded bg-primary/10 text-primary font-medium">
                      <Stethoscope className="size-3" />
                    </div>
                    <div>
                      <span className="font-semibold text-foreground">{doc.doctorName}</span>
                      {doc.specialization ? (
                        <span className="ml-1.5 text-[11px] text-muted-foreground">· {doc.specialization}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-right">
                    <span className="text-[11px] text-muted-foreground">
                      {doc.sessionCount} session{doc.sessionCount !== 1 ? 's' : ''}
                    </span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {doc.completedCount} / {doc.patientCount}
                    </span>
                  </div>
                </div>

                {/* Stacked Progress Bar */}
                <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
                  {/* Total booked capacity bar */}
                  <div
                    className="absolute h-full rounded-full bg-teal-500/20"
                    style={{ width: `${totalPct}%` }}
                  />
                  {/* Completed consultations bar */}
                  <div
                    className="absolute h-full rounded-full bg-primary transition-all duration-500"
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
                className="h-7 px-2 text-xs"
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
                className="h-7 px-2 text-xs"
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
