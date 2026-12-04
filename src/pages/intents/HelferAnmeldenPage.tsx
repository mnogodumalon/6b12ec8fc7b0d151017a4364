/**
 * Für Schicht anmelden — 6-Schritt-Wizard.
 * Steps: 1) Schicht wählen → 2) Frühere Anmeldung übernehmen (optional) → 3) Kontaktdaten prüfen
 *        → 4) Parkplatz-Lage → 5) Hinweis bei weiterer Schicht am selben Tag → 6) Prüfen & absenden.
 * Reads: schichten, helferanmeldungen. Writes: helferanmeldungen (über den Flow-Hook).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, BudgetTracker, StatusBadge, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconAlertTriangle, IconCar, IconInfoCircle } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { BudgetTracker } from '@/components/blocks/BudgetTracker';
import { StatusBadge } from '@/components/blocks/StatusBadge';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldNumber, fieldDate, fieldRef, fieldLookup, useLiveList } from '@/lib/journey';
import { useHelferAnmeldenFlow } from '@/lib/journey/flows/HelferAnmelden';
import { tx } from '@/i18n';

function when(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return iso;
  }
}

export default function HelferAnmeldenPage() {
  const [step, setStep] = useState(1);

  const flow = useHelferAnmeldenFlow({
    steps: { schicht: 1, fruehere_anmeldung: 2, email: 3 },
    items: {
      schicht: r => ({
        id: r.id,
        title: fieldLookup(r, 'bezeichnung')?.label ?? fieldText(r, 'beschreibung'),
        subtitle: tx`${when(fieldDate(r, 'beginn'))} – ${when(fieldDate(r, 'ende'))}`,
        stats: [
          { label: tx('Benötigte Helfer'), value: fieldNumber(r, 'benoetigte_helfer') ?? 0 },
          { label: tx('Parkplätze'), value: fieldNumber(r, 'verfuegbare_parkplaetze') ?? 0 },
        ],
      }),
      fruehere_anmeldung: r => ({
        id: r.id,
        title: `${fieldText(r, 'vorname')} ${fieldText(r, 'nachname')}`.trim(),
        subtitle: fieldText(r, 'email'),
      }),
    },
    where: {
      fruehere_anmeldung: r => fieldText(r, 'email') !== '',
    },
    check: async ({ port }) => {
      const schichtId = flow.forms.helferanmeldungen.get('schicht') as string | undefined;
      const mail = String(flow.forms.helferanmeldungen.get('email') ?? '').trim().toLowerCase();
      if (!schichtId || !mail) return null;
      const all = await port.list('helferanmeldungen', { limit: 1000 });
      const dup = all.some(r => fieldRef(r, 'schicht') === schichtId && fieldText(r, 'email').trim().toLowerCase() === mail);
      return dup ? tx('Diese E-Mail-Adresse ist für diese Schicht schon angemeldet.') : null;
    },
  });

  const form = flow.forms.helferanmeldungen;
  const schichtId = (form.get('schicht') as string | undefined) || '';
  const fruehereId = (form.get('fruehere_anmeldung') as string | undefined) || '';
  const email = String(form.get('email') ?? '').trim().toLowerCase();

  const schicht = schichtId ? flow.picks.schicht.recordOf(schichtId) : undefined;
  const fruehere = fruehereId ? flow.picks.fruehere_anmeldung.recordOf(fruehereId) : undefined;

  const regs = useLiveList(flow.port, 'helferanmeldungen', { intervalMs: 0, enabled: Boolean(schichtId), list: { limit: 1000 } });
  const schichten = useLiveList(flow.port, 'schichten', { intervalMs: 0, enabled: Boolean(schichtId), list: { limit: 1000 } });

  const forShift = regs.records.filter(r => fieldRef(r, 'schicht') === schichtId);
  const needed = schicht ? fieldNumber(schicht, 'benoetigte_helfer') ?? 0 : 0;
  const parkTotal = schicht ? fieldNumber(schicht, 'verfuegbare_parkplaetze') ?? 0 : 0;
  const parkTaken = forShift.filter(r => r.fields.parkplatz_erhalten === true).length;
  const parkFree = Math.max(0, parkTotal - parkTaken);
  const booked = forShift.length;
  const isFirm = booked < needed;
  const statusKey = isFirm ? 'fest_dabei' : 'warteliste';
  const statusText = isFirm ? tx('Fest dabei') : tx('Warteliste');

  const day = (fieldDate(schicht ?? ({ id: '', fields: {}, createdAt: null }), 'beginn') ?? '').slice(0, 10);
  const sameDay = email && day
    ? regs.records.filter(r => {
        if (fieldText(r, 'email').trim().toLowerCase() !== email) return false;
        const sid = fieldRef(r, 'schicht');
        if (!sid || sid === schichtId) return false;
        const other = schichten.records.find(s => s.id === sid);
        return other ? (fieldDate(other, 'beginn') ?? '').slice(0, 10) === day : false;
      })
    : [];
  const sameDayNames = sameDay
    .map(r => {
      const other = schichten.records.find(s => s.id === fieldRef(r, 'schicht'));
      return other ? `${fieldLookup(other, 'bezeichnung')?.label ?? ''} (${when(fieldDate(other, 'beginn'))})` : '';
    })
    .filter(Boolean)
    .join(', ');

  const parkLine = parkFree > 0 ? tx`Ja — ${parkFree} Parkplätze frei` : tx('Nein — keine Parkplätze mehr frei');

  return (
    <IntentWizardShell
      title={tx('Für Schicht anmelden')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Trage dich für eine Schicht ein und sieh vorher, ob du fest dabei bist.'),
        needs: [tx('Deine E-Mail-Adresse')],
      }}
    >
      <WizardStep label={tx('Schicht')} description={tx('Wähle die Schicht, bei der du helfen möchtest.')}>
        <div className="space-y-4">
          <EntitySelectStep
            {...flow.picks.schicht.select}
            {...flow.pick('schicht')}
            avatar="none"
            create={false}
            searchPlaceholder={tx('Schicht suchen …')}
          />
          {schicht && (
            <div className="space-y-3">
              <BudgetTracker
                format="count"
                unit={tx('Helfer')}
                budget={needed}
                booked={booked}
                label={tx('Besetzung der Schicht')}
              />
              <BudgetTracker
                format="count"
                unit={tx('Parkplätze')}
                budget={parkTotal}
                booked={parkTaken}
                label={tx('Parkplätze am Platz')}
              />
            </div>
          )}
          <StepNav hideBack onNext={() => flow.validateStep(1)} nextStepLabel={tx('Frühere Anmeldung')} />
        </div>
      </WizardStep>

      <WizardStep
        label={tx('Frühere Anmeldung')}
        description={tx('Optional: Übernimm deine Daten aus einer früheren Anmeldung.')}
        needs={['schicht']}
      >
        <div className="space-y-4">
          <EntitySelectStep
            {...flow.picks.fruehere_anmeldung.select}
            {...flow.pick('fruehere_anmeldung')}
            avatar="initials"
            create={false}
            searchPlaceholder={tx('Name oder E-Mail …')}
          />
          <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('Kontaktdaten')} />
        </div>
      </WizardStep>

      <WizardStep
        label={tx('Kontaktdaten')}
        description={tx('Prüfe deine E-Mail-Adresse oder trage sie ein.')}
        needs={['schicht']}
      >
        <div className="space-y-4">
          {fruehere && (
            <div className="rounded-xl border border-border bg-muted p-3 text-sm">
              <p className="font-medium text-foreground">
                {`${fieldText(fruehere, 'vorname')} ${fieldText(fruehere, 'nachname')}`.trim()}
              </p>
              <p className="text-muted-foreground">{fieldText(fruehere, 'handy')}</p>
            </div>
          )}
          <Bound form={form} name="email" />
          <StepNav onBack={() => setStep(2)} onNext={() => flow.validateStep(3)} nextStepLabel={tx('Parkplatz')} />
        </div>
      </WizardStep>

      <WizardStep
        label={tx('Parkplatz')}
        description={tx('So sieht die Parkplatzlage für deine Schicht aus.')}
        needs={['schicht']}
      >
        <div className="space-y-4">
          <div
            className={
              parkFree > 0
                ? 'flex items-start gap-3 rounded-xl border border-border bg-emerald-100 p-4 text-emerald-800'
                : 'flex items-start gap-3 rounded-xl border border-border bg-amber-100 p-4 text-amber-800'
            }
          >
            <IconCar size={20} className="mt-0.5 shrink-0" />
            <p className="min-w-0 text-sm">
              {parkFree > 0
                ? tx`Noch ${parkFree} von ${parkTotal} Parkplätzen am Platz frei.`
                : tx('Die Parkplätze sind weg — deine Anmeldung geht ohne Parkplatz weiter.')}
            </p>
          </div>
          <StepNav onBack={() => setStep(3)} nextStepLabel={tx('Hinweise')} />
        </div>
      </WizardStep>

      <WizardStep
        label={tx('Hinweise')}
        description={tx('Wir prüfen, ob du am selben Tag schon eine andere Schicht hast.')}
        needs={['schicht']}
      >
        <div className="space-y-4">
          {sameDay.length > 0 ? (
            <div className="flex items-start gap-3 rounded-xl border border-border bg-amber-100 p-4 text-amber-800">
              <IconAlertTriangle size={20} className="mt-0.5 shrink-0" />
              <p className="min-w-0 text-sm">
                {tx`Mit dieser E-Mail bist du am selben Tag schon angemeldet: ${sameDayNames}. Du kannst dich trotzdem anmelden.`}
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-border bg-muted p-4 text-foreground">
              <IconInfoCircle size={20} className="mt-0.5 shrink-0" />
              <p className="min-w-0 text-sm">{tx('Du hast an diesem Tag keine weitere Schicht.')}</p>
            </div>
          )}
          <StepNav onBack={() => setStep(4)} nextStepLabel={tx('Prüfen')} />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[
              { key: 'status-vorschau', label: tx('Status'), value: statusText },
              { key: 'parkplatz-vorschau', label: tx('Parkplatz'), value: parkLine },
            ]}
            whatHappensNext={tx('Status und Parkplatz werden beim Absenden endgültig vergeben.')}
          >
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{tx('Voraussichtlich:')}</span>
              <StatusBadge statusKey={statusKey} label={statusText} tone={isFirm ? 'positive' : 'warning'} />
            </div>
          </SummaryStep>
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[{ label: tx('Zum Dashboard'), href: '#/' }]}
          whatHappensNext={tx('Du bekommst Bescheid, falls sich an deinem Status etwas ändert.')}
        />
      )}
    </IntentWizardShell>
  );
}
