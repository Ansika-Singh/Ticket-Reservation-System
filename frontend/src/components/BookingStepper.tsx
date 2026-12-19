import React from 'react';
import { Link } from 'react-router-dom';

interface BookingStepperProps {
  currentStep: 1 | 2 | 3;
  eventId?: string;
}

export const BookingStepper: React.FC<BookingStepperProps> = ({ currentStep, eventId }) => {
  const steps = [
    { number: 1 as const, label: 'CHOOSE YOUR SEATS', to: eventId ? `/event/${eventId}` : '/' },
    { number: 2 as const, label: 'PAYMENT', to: '/checkout' },
    { number: 3 as const, label: 'TICKET', to: undefined },
  ];

  return (
    <div className="border-b border-white/[0.10] mb-8">
      <div className="grid grid-cols-3 gap-2 sm:gap-6">
        {steps.map((step) => {
          const isActive = step.number === currentStep;
          const isCompleted = step.number < currentStep;

          const inner = (
            <div
              className={`relative flex items-center gap-2.5 sm:gap-3 pb-4 transition-colors ${
                isActive
                  ? 'text-white'
                  : isCompleted
                  ? 'text-zinc-300 hover:text-white'
                  : 'text-zinc-500'
              }`}
            >
              <span
                className={`font-mono-num inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] text-[11px] font-semibold border ${
                  isActive
                    ? 'border-white/25 bg-[#23232A] text-white'
                    : isCompleted
                    ? 'border-[#EF231A]/50 bg-[#EF231A]/15 text-[#EF231A]'
                    : 'border-white/10 bg-[#18181D] text-zinc-500'
                }`}
              >
                {step.number}
              </span>
              <span className="text-[11px] sm:text-xs font-medium tracking-[0.1em] whitespace-nowrap truncate">
                {step.label}
              </span>

              {isActive && (
                <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[#EF231A]" />
              )}
            </div>
          );

          if (isCompleted && step.to) {
            return (
              <Link key={step.number} to={step.to} className="block focus-visible:outline-none">
                {inner}
              </Link>
            );
          }

          return <div key={step.number}>{inner}</div>;
        })}
      </div>
    </div>
  );
};
