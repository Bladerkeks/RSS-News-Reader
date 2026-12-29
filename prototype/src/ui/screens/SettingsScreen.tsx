import { DEFAULT_THRESHOLD, learningProgress } from '../../domain/preferences.ts';
import type { BackgroundRefresh, Network, Settings } from '../../domain/types.ts';
import type { AppState } from '../../state/appState.ts';
import { PROTOTYPE_THRESHOLD } from '../config.ts';
import { formatAge } from '../format.ts';

const REFRESH_OPTIONS: [BackgroundRefresh, string][] = [
  ['wifi', 'Nur mit WLAN'],
  ['any', 'Mit jeder Verbindung'],
  ['off', 'Aus, nur beim Öffnen'],
];
const NETWORK_OPTIONS: [Network, string][] = [
  ['wifi', 'WLAN'],
  ['mobile', 'Mobil'],
  ['none', 'Offline'],
];
const INTERVALS = [1, 3, 6, 12];

interface Props {
  state: AppState;
  now: number;
  onChange: (settings: Partial<Settings>) => void;
  onResetPreferences: () => void;
  onNetwork: (network: Network) => void;
  onAdvanceHour: () => void;
  onReopen: () => void;
  onRestart: () => void;
}

export function SettingsScreen(props: Props) {
  const { state, now } = props;
  const { settings, simulation } = state;
  const progress = learningProgress(state.ratings, PROTOTYPE_THRESHOLD);
  const percent = Math.min(100, (progress.swipes / PROTOTYPE_THRESHOLD.minSwipes) * 100);

  return (
    <>
      <header className="bar">
        <h1>Einstellungen</h1>
      </header>
      <main className="scroll-area padded">
        <section className="panel">
          <h2>Aktualisieren im Hintergrund</h2>
          <Options
            name="refresh"
            options={REFRESH_OPTIONS}
            value={settings.backgroundRefresh}
            onChange={(backgroundRefresh) => props.onChange({ backgroundRefresh })}
          />
          <div className="field">
            <label htmlFor="interval">Abstand</label>
            <select
              id="interval"
              value={settings.intervalHours}
              disabled={settings.backgroundRefresh === 'off'}
              onChange={(event) => props.onChange({ intervalHours: Number(event.target.value) })}
            >
              {INTERVALS.map((hours) => (
                <option key={hours} value={hours}>
                  {hours === 1 ? 'Jede Stunde' : `Alle ${hours} Stunden`}
                </option>
              ))}
            </select>
          </div>
          <p className="note">
            Beim Öffnen lädt die App immer, auch über mobile Daten. Zuletzt aktualisiert{' '}
            {formatAge(state.lastRefreshAt, now)}.
          </p>
        </section>

        <section className="panel">
          <h2>Deine Präferenzen</h2>
          <p>
            {progress.ready
              ? 'Das Ranking „Für dich“ ist aktiv.'
              : `${progress.swipes} von ${PROTOTYPE_THRESHOLD.minSwipes} Swipes, davon mindestens ${PROTOTYPE_THRESHOLD.minPerDirection} je Richtung.`}
          </p>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>
          <dl className="counts">
            <div>
              <dt>Interessant</dt>
              <dd id="likes">{progress.likes}</dd>
            </div>
            <div>
              <dt>Nicht interessant</dt>
              <dd id="dislikes">{progress.dislikes}</dd>
            </div>
          </dl>
          <p className="note">
            In der fertigen App startet das Ranking ab {DEFAULT_THRESHOLD.minSwipes} Swipes.
          </p>
          <button
            type="button"
            className="button danger wide"
            disabled={state.ratings.length === 0}
            onClick={props.onResetPreferences}
          >
            Präferenzen löschen
          </button>
        </section>

        <section className="panel simulation">
          <h2>Nur im Prototyp</h2>
          <p>Hier probierst du aus, wann die App neue News lädt.</p>
          <Options
            name="network"
            options={NETWORK_OPTIONS}
            value={simulation.network}
            onChange={props.onNetwork}
          />
          <button type="button" className="button quiet wide" onClick={props.onAdvanceHour}>
            1 Stunde vergehen lassen
          </button>
          <button type="button" className="button quiet wide" onClick={props.onReopen}>
            App neu öffnen
          </button>
          <button type="button" className="button quiet wide" onClick={props.onRestart}>
            Prototyp zurücksetzen
          </button>
        </section>
      </main>
    </>
  );
}

interface OptionsProps<T extends string> {
  name: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}

function Options<T extends string>({ name, options, value, onChange }: OptionsProps<T>) {
  return (
    <div className="options">
      {options.map(([option, label]) => (
        <label key={option} className="option">
          <input
            type="radio"
            id={`${name}-${option}`}
            name={name}
            checked={option === value}
            onChange={() => onChange(option)}
          />
          {label}
        </label>
      ))}
    </div>
  );
}
