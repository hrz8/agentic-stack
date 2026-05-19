import { createFileRoute, useRouter } from '@tanstack/react-router';
import { CheckIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { m } from '#/paraglide/messages.js';

export const Route = createFileRoute('/sign-in/callback')({
  component: CallbackPage,
});

function CallbackPage() {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const [step, setStep] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const tick = (n: number, after: number) =>
      window.setTimeout(() => {
        if (!cancelled) {
          setStep(n);
        }
      }, after);

    const t1 = tick(1, 600);
    const t2 = tick(2, 1200);
    const t3 = tick(3, 1700);
    const t4 = window.setTimeout(() => {
      if (cancelled) {
        return;
      }
      routerRef.current.invalidate().then(() => {
        if (!cancelled) {
          routerRef.current.navigate({ to: '/console', replace: true });
        }
      });
    }, 2200);

    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, []);

  const steps = [
    m.sign_in_callback_step_provider(),
    m.sign_in_callback_step_operator(),
    m.sign_in_callback_step_memberships(),
  ];

  return (
    <div
      data-theme="twai-amber"
      className="min-h-screen w-full grid place-items-center bg-background text-foreground p-6"
    >
      <div className="text-center">
        <div className="console-spinner mx-auto mb-5 size-9" />
        <h2 className="m-0 mb-3 text-base font-semibold">
          {m.sign_in_callback_title()}
        </h2>
        <ol className="m-0 inline-flex list-none flex-col gap-1 p-0 text-left">
          {steps.map((label, i) => {
            const done = step > i;
            const active = step === i;
            return (
              <li
                key={i}
                className={`flex items-center gap-2.5 py-1 text-[13px] transition-colors ${
                  done
                    ? 'text-success'
                    : active
                      ? 'text-foreground'
                      : 'text-muted-foreground'
                }`}
              >
                <span
                  className={`grid size-[18px] place-items-center rounded-full text-[11px] ${
                    done ? 'bg-success-soft text-success' : 'bg-muted'
                  }`}
                >
                  {done ? <CheckIcon className="size-3" /> : i + 1}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
