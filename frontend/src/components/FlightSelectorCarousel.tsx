import type { FlightFare, FlightGroup } from '../lib/flightSelector';

interface FlightSelectorCarouselProps {
  boundKind: 'outbound' | 'inbound';
  groups: FlightGroup[];
  currency: string;
  disabled: boolean;
  selectedAirBoundId?: string;
  onSelect: (airBoundId: string) => void;
}

// Backend converted prices to major units already (per-currency
// decimalPlaces from the DSP dictionary), so we just format with 2
// decimals. Good enough for our markets (MYR/SGD/USD); JPY/KRW would
// look like "350.00" instead of "350" — minor cosmetic issue.
function formatPrice(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export function FlightSelectorCarousel({
  boundKind,
  groups,
  currency,
  disabled,
  selectedAirBoundId,
  onSelect,
}: FlightSelectorCarouselProps) {
  const headerLabel = boundKind === 'outbound' ? 'Outbound flights' : 'Return flights';
  const headerIcon = boundKind === 'outbound' ? '✈️' : '🔄';
  const tintBorder = boundKind === 'outbound' ? 'border-sky-200' : 'border-purple-200';
  const tintBg = boundKind === 'outbound' ? 'bg-sky-50' : 'bg-purple-50';

  // Belt-and-braces: defend against `groups` arriving as undefined when
  // upstream tool args were partially streamed. Callers should also
  // pre-validate, but a UI crash here breaks the entire chat surface.
  const safeGroups = Array.isArray(groups) ? groups : [];

  if (safeGroups.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-500">
        No flights found.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className={`flex items-center justify-between rounded-lg border ${tintBorder} ${tintBg} px-3 py-2`}>
        <span className="text-xs font-semibold text-gray-700">
          {headerIcon}
          {' '}
          {headerLabel}
          {' '}
          ·
          {' '}
          {safeGroups.length}
          {' '}
          option
          {safeGroups.length > 1 ? 's' : ''}
        </span>
        {disabled && selectedAirBoundId && (
          <span className="text-xs font-medium text-green-700">
            ✓ Selection saved
          </span>
        )}
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
        {safeGroups.map((group, idx) => (
          <FlightCard
            key={`${group.airline}${group.flightNumber}-${idx}`}
            group={group}
            currency={currency}
            disabled={disabled}
            selectedAirBoundId={selectedAirBoundId}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

function FlightCard({
  group,
  currency,
  disabled,
  selectedAirBoundId,
  onSelect,
}: {
  group: FlightGroup;
  currency: string;
  disabled: boolean;
  selectedAirBoundId?: string;
  onSelect: (airBoundId: string) => void;
}) {
  const hasSelectedFare = group.fares.some((f) => f.id === selectedAirBoundId);

  return (
    <div
      className={
        'flex-shrink-0 w-80 rounded-xl border bg-white p-3 shadow-sm space-y-2 '
        + (hasSelectedFare ? 'border-green-300 ring-1 ring-green-200' : 'border-gray-200')
      }
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-800">
          {group.airline}
          {group.flightNumber}
        </span>
        {group.isFastest && (
          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-600">
            🏆 Fastest
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-gray-600">
        <div className="min-w-0">
          <div className="text-base font-semibold text-gray-900">{formatTime(group.departureTime)}</div>
          <div className="truncate">
            {group.origin.code}
            {group.origin.city ? ` · ${group.origin.city}` : ''}
          </div>
          <div className="text-[10px] text-gray-400">{formatDate(group.departureTime)}</div>
        </div>
        <div className="flex flex-col items-center px-1">
          <div className="text-[10px] text-gray-400">{formatDuration(group.durationMinutes)}</div>
          <div className="my-1 h-px w-12 bg-gray-300" />
          <div className="text-[10px] text-gray-400">
            {group.stops === 0 ? 'Direct' : `${group.stops} stop${group.stops > 1 ? 's' : ''}`}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-base font-semibold text-gray-900">{formatTime(group.arrivalTime)}</div>
          <div className="truncate">
            {group.destination.code}
            {group.destination.city ? ` · ${group.destination.city}` : ''}
          </div>
          <div className="text-[10px] text-gray-400">{formatDate(group.arrivalTime)}</div>
        </div>
      </div>

      <div className="space-y-1 border-t border-gray-100 pt-2">
        {group.fares.map((fare) => (
          <FareRow
            key={fare.id}
            fare={fare}
            currency={currency}
            disabled={disabled}
            selected={fare.id === selectedAirBoundId}
            onSelect={() => onSelect(fare.id)}
          />
        ))}
      </div>
    </div>
  );
}

function FareRow({
  fare,
  currency,
  disabled,
  selected,
  onSelect,
}: {
  fare: FlightFare;
  currency: string;
  disabled: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-gray-700">
          <span className="capitalize">{fare.cabin}</span>
          {' '}
          ·
          {' '}
          {fare.fareFamily}
        </div>
        <div className="text-[10px] text-gray-500">
          Class
          {' '}
          {fare.bookingClass}
          {fare.seatsLeft !== undefined ? ` · ${fare.seatsLeft} seats left` : ''}
          {fare.isRecommended && <span className="ml-1 text-amber-600">★ Recommended</span>}
          {fare.isCheapest && <span className="ml-1 text-green-600">$ Cheapest</span>}
        </div>
      </div>
      <div className="whitespace-nowrap text-right text-xs font-semibold text-gray-900">
        {formatPrice(fare.price, fare.currency || currency)}
      </div>
      {selected
        ? (
          <span className="rounded bg-green-50 px-2 py-1 text-[10px] font-medium text-green-700">
            ✓ Selected
          </span>
        )
        : (
          <button
            type="button"
            onClick={onSelect}
            disabled={disabled}
            className={
              'rounded px-2 py-1 text-[10px] font-medium transition-colors '
                + (disabled
                  ? 'cursor-not-allowed bg-gray-100 text-gray-400'
                  : 'bg-sky-600 text-white hover:bg-sky-700 active:bg-sky-800')
            }
          >
            Select
          </button>
        )}
    </div>
  );
}
