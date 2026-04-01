import { useState } from 'react';

interface WeatherFormProps {
  initial: {
    city?: string;
    date?: string;
    period?: string;
  };
  onSubmit: (data: Record<string, string>) => void;
}

const periodOptions = [
  { value: 'morning', label: 'Morning', icon: '🌅', hours: '6am – 12pm' },
  { value: 'afternoon', label: 'Afternoon', icon: '☀️', hours: '12pm – 6pm' },
  { value: 'evening', label: 'Evening', icon: '🌇', hours: '6pm – 12am' },
  { value: 'night', label: 'Night', icon: '🌙', hours: '12am – 6am' },
];

export function WeatherForm({ initial, onSubmit }: WeatherFormProps) {
  const [city, setCity] = useState(initial.city ?? '');
  const [date, setDate] = useState(initial.date ?? '');
  const [period, setPeriod] = useState(initial.period ?? '');

  const canSubmit = city.trim() !== '' && date !== '' && period !== '';

  return (
    <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-blue-50 to-sky-100 p-4 shadow-sm max-w-xs space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-gray-800">Weather Details</h4>
        <span className="text-2xl">🔍</span>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">City *</label>
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="e.g. Kuala Lumpur"
          className={
            'w-full rounded-lg border border-sky-200 bg-white/80 px-3 py-2.5 text-sm text-gray-800 ' +
            'placeholder:text-gray-400 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-300 transition-colors'
          }
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">Date *</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={
            'w-full rounded-lg border border-sky-200 bg-white/80 px-3 py-2.5 text-sm text-gray-800 ' +
            'focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-300 transition-colors'
          }
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">Time of day *</label>
        <div className="grid grid-cols-2 gap-2">
          {periodOptions.map((opt) => {
            const selected = period === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={
                  'flex flex-col items-center gap-1 rounded-lg px-2 py-2.5 transition-all ' +
                  (selected
                    ? 'bg-sky-600 text-white shadow-md scale-[1.02]'
                    : 'bg-white/80 border border-sky-200 text-gray-600 hover:bg-sky-50 hover:border-sky-300')
                }
              >
                <span className="text-lg leading-none">{opt.icon}</span>
                <span className="text-xs font-medium">{opt.label}</span>
                <span className={`text-[10px] ${selected ? 'text-sky-200' : 'text-gray-400'}`}>
                  {opt.hours}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        disabled={!canSubmit}
        onClick={() => onSubmit({ city, date, period })}
        className={
          'w-full rounded-lg px-3 py-2.5 text-sm font-medium transition-all ' +
          (canSubmit
            ? 'bg-sky-600 text-white hover:bg-sky-700 active:bg-sky-800 shadow-sm'
            : 'bg-gray-200 text-gray-400 cursor-not-allowed')
        }
      >
        Get Weather
      </button>
    </div>
  );
}
