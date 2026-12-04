import { useMemo, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { IconAlertTriangle, IconPlus, IconUserPlus } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import type { Schichten } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { countOf } from '@/config/plan';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import {
  CalendarWidget,
  useCalendar,
  type CalendarEvent,
  type CalendarTone,
} from '@/components/widgets/CalendarWidget';

type Filter = 'all' | 'open' | 'waitlist' | 'parking';

interface ShiftStat {
  rec: Schichten;
  name: string;
  need: number;
  confirmed: number;
  waiting: number;
  free: number;
  parkTotal: number;
  parkUsed: number;
  parkDemand: number;
  parkOver: boolean;
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { schichten, helferanmeldungen } = data;
  const crud = useEntityCrud(data);
  const enrichedHelferanmeldungen = crud.enriched.helferanmeldungen;
  const clock = useClock();
  const cal = useCalendar({ initialView: 'month' });
  const [filter, setFilter] = useState<Filter>('all');

  const stats = useMemo<ShiftStat[]>(() => {
    return schichten.map(s => {
      const regs = helferanmeldungen.filter(h => extractRecordId(h.fields.schicht) === s.record_id);
      const confirmedRegs = regs.filter(h => h.fields.status?.key !== 'warteliste');
      const waiting = regs.length - confirmedRegs.length;
      const need = s.fields.benoetigte_helfer ?? 0;
      const parkTotal = s.fields.verfuegbare_parkplaetze ?? 0;
      const parkUsed = confirmedRegs.filter(h => h.fields.parkplatz_erhalten).length;
      const parkDemand = confirmedRegs.filter(h => h.fields.parkplatz_benoetigt).length;
      return {
        rec: s,
        name: s.fields.bezeichnung?.label ?? '—',
        need,
        confirmed: confirmedRegs.length,
        waiting,
        free: Math.max(0, need - confirmedRegs.length),
        parkTotal,
        parkUsed,
        parkDemand,
        parkOver: parkUsed > parkTotal || parkDemand > parkTotal,
      };
    }).sort((a, b) => (a.rec.fields.beginn ?? '').localeCompare(b.rec.fields.beginn ?? ''));
  }, [schichten, helferanmeldungen]);

  const todayKey = format(clock, 'yyyy-MM-dd');
  const upcoming = stats.filter(s => (s.rec.fields.beginn ?? '').slice(0, 10) >= todayKey);
  const withFree = stats.filter(s => s.free > 0);
  const withWaiting = stats.filter(s => s.waiting > 0);
  const overParking = stats.filter(s => s.parkOver);
  const totalWaiting = withWaiting.reduce((n, s) => n + s.waiting, 0);
  const totalFree = withFree.reduce((n, s) => n + s.free, 0);
  const parkTotal = stats.reduce((n, s) => n + s.parkTotal, 0);
  const parkUsed = stats.reduce((n, s) => n + s.parkUsed, 0);

  const shown = stats.filter(s =>
    filter === 'open' ? s.free > 0
      : filter === 'waitlist' ? s.waiting > 0
      : filter === 'parking' ? s.parkOver
      : true);

  const events: CalendarEvent[] = shown
    .filter(s => s.rec.fields.beginn)
    .map(s => {
      let tone: CalendarTone = 'primary';
      if (s.parkOver) tone = 'destructive';
      else if (s.waiting > 0) tone = 'warning';
      else if (s.free === 0 && s.need > 0) tone = 'default';
      return {
        id: `schicht:${s.rec.record_id}`,
        start: s.rec.fields.beginn!,
        end: s.rec.fields.ende,
        title: `${s.name} ${s.confirmed}/${s.need}`,
        subtitle: s.waiting > 0 ? tx`${s.waiting} auf der Warteliste` : tx`${s.free} Plätze frei`,
        tone,
      };
    });

  const waitlistRecs = enrichedHelferanmeldungen.filter(h => h.fields.status?.key === 'warteliste');
  const newest = [...enrichedHelferanmeldungen]
    .sort((a, b) => (b.fields.eintragungsdatum ?? b.createdat).localeCompare(a.fields.eintragungsdatum ?? a.createdat))
    .slice(0, 6);

  const fullName = (h: { fields: { vorname?: string; nachname?: string } }) =>
    `${h.fields.vorname ?? ''} ${h.fields.nachname ?? ''}`.trim() || '—';
  const fmtTime = (iso?: string) => {
    if (!iso) return '';
    const d = parseISO(iso);
    return isValid(d) ? format(d, 'EEE d. MMM, HH:mm', { locale: dateFnsLocale() }) : '';
  };
  const goSignup = () => { window.location.hash = '#/intents/helfer-anmelden'; };

  const next = upcoming[0];
  let context: string;
  if (stats.length === 0) {
    context = tx`Lege die erste Schicht für das Sommerfest an.`;
  } else if (totalWaiting > 0) {
    context = tx`${namen(waitlistRecs.map(h => h.fields.vorname ?? ''))} warten auf einen Platz — ${countOf('helferanmeldungen', totalWaiting, appLabel('helferanmeldungen'))} auf der Warteliste.`;
  } else if (next) {
    context = tx`Als Nächstes: ${next.name} am ${formatDate(next.rec.fields.beginn)} — noch ${next.free} Plätze frei.`;
  } else {
    context = tx`Alle Schichten sind besetzt, die Warteliste ist leer.`;
  }

  const openShift = (id: string) => {
    const r = schichten.find(s => s.record_id === id);
    if (r) crud.schichten.openDetail(r);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{tx('Sommerfest-Helfer')}</h1>
          <p className="text-sm text-muted-foreground">{gruss(clock)} {context}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={goSignup}>
            <IconUserPlus size={16} className="shrink-0" />
            {tx('Für Schicht anmelden')}
          </Button>
          {crud.schichten.canWrite && (
            <Button onClick={() => crud.schichten.openCreate({})}>
              <IconPlus size={16} className="shrink-0" />
              {tx('Schicht anlegen')}
            </Button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        hero={overParking.length > 0 ? (
          <HeroBanner
            icon={<IconAlertTriangle size={18} />}
            action={{
              label: filter === 'parking' ? tx('Alle Schichten zeigen') : tx('Betroffene Schichten zeigen'),
              onClick: () => setFilter(f => (f === 'parking' ? 'all' : 'parking')),
            }}
          >
            <b>{namen(overParking.map(s => s.name))}</b> {tx('— mehr Parkplatzwünsche als Parkplätze am Platz.')}
          </HeroBanner>
        ) : undefined}
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Offene Helferplätze')}
              value={totalFree}
              tone={totalFree > 0 ? 'primary' : 'default'}
              onClick={() => setFilter(f => (f === 'open' ? 'all' : 'open'))}
              active={filter === 'open'}
            />
            <StatStripItem
              title={tx('Auf der Warteliste')}
              value={totalWaiting}
              tone={totalWaiting > 0 ? 'warning' : 'default'}
              onClick={() => setFilter(f => (f === 'waitlist' ? 'all' : 'waitlist'))}
              active={filter === 'waitlist'}
            />
            <StatStripItem
              title={tx('Parkplätze vergeben')}
              value={`${parkUsed}/${parkTotal}`}
            />
          </StatStrip>
        }
        primary={
          <CalendarWidget
            events={events}
            view={cal.view}
            referenceDate={cal.cursor}
            locale={dateFnsLocale()}
            onViewChange={cal.setView}
            onCursorChange={cal.setCursor}
            onEventClick={ev => openShift(ev.id.split(':')[1] ?? '')}
            onEmptyClick={crud.schichten.canWrite
              ? date => crud.schichten.openCreate({ beginn: format(date, "yyyy-MM-dd'T'HH:mm") })
              : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Warteliste')}
              items={waitlistRecs.map(h => ({
                id: h.record_id,
                title: fullName(h),
                secondLine: (
                  <>
                    <span className="font-medium text-amber-600">{tx('Warteliste')}</span>
                    <span className="text-muted-foreground"> · {h.schichtName}</span>
                  </>
                ),
                action: crud.helferanmeldungen.canWrite
                  ? { label: tx('Nachrücken'), onClick: () => crud.helferanmeldungen.openEdit(h) }
                  : undefined,
              }))}
              max={5}
              onItemClick={id => {
                const r = helferanmeldungen.find(h => h.record_id === id);
                if (r) crud.helferanmeldungen.openDetail(r);
              }}
              empty={{ text: tx('Niemand auf der Warteliste.') }}
            />
            <WorkList
              title={tx('Belegung je Schicht')}
              items={[...stats]
                .sort((a, b) => b.free - a.free)
                .map(s => ({
                  id: s.rec.record_id,
                  title: `${s.name} · ${fmtTime(s.rec.fields.beginn)}`,
                  secondLine: (
                    <>
                      <span className={s.free > 0 ? 'font-medium text-primary' : 'font-medium text-muted-foreground'}>
                        {tx`${s.confirmed} von ${s.need} Helfern`}
                      </span>
                      <span className={s.parkOver ? 'text-destructive' : 'text-muted-foreground'}>
                        {' · '}{tx`Parkplätze ${s.parkUsed}/${s.parkTotal}`}
                      </span>
                    </>
                  ),
                  action: s.free > 0 ? { label: tx('Anmelden'), onClick: goSignup } : undefined,
                }))}
              max={6}
              onItemClick={openShift}
              empty={{ text: tx('Noch keine Schichten angelegt.') }}
            />
            <WorkList
              title={tx('Neueste Anmeldungen')}
              items={newest.map(h => ({
                id: h.record_id,
                title: fullName(h),
                secondLine: (
                  <>
                    <span className={h.fields.status?.key === 'warteliste' ? 'font-medium text-amber-600' : 'font-medium text-emerald-600'}>
                      {h.fields.status?.label ?? tx('Fest dabei')}
                    </span>
                    <span className="text-muted-foreground"> · {h.schichtName}</span>
                  </>
                ),
                action: { label: tx('Öffnen'), onClick: () => crud.helferanmeldungen.openDetail(h) },
              }))}
              max={6}
              onItemClick={id => {
                const r = helferanmeldungen.find(h => h.record_id === id);
                if (r) crud.helferanmeldungen.openDetail(r);
              }}
              empty={{ text: tx('Noch keine Anmeldungen — teile den Anmelde-Link.'), action: { label: tx('Zur Anmeldung'), onClick: goSignup } }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
