from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
FEATURES = ['deviation', 'deviationSeconds', 'speed', 'speedChange', 'headingChange',
            'stopSeconds', 'progress', 'accuracy', 'destinationDistance']
# Window means in metres, seconds, metres per second, and degrees.
SCENARIOS = {
    'normal': ('normal', [20, 5, 9, 1, 12, 3, 45]),
    'gps_noise': ('normal', [49, 12, 8, 2, 20, 4, 38]),
    'traffic': ('normal', [24, 6, 2, 3, 14, 43, 11]),
    'diversion': ('benign', [125, 32, 6, 2, 33, 11, 23]),
    'detour': ('benign', [173, 42, 7, 2, 44, 16, 16]),
    'shortcut': ('benign', [114, 23, 10, 3, 39, 5, 61]),
    'significant': ('suspicious', [235, 44, 9, 3, 59, 10, -20]),
    'persistent': ('suspicious', [305, 84, 10, 2, 30, 14, -45]),
    'u_turn': ('suspicious', [110, 31, 7, 4, 112, 8, -39]),
    'prolonged_stop': ('suspicious', [82, 38, 1, 2, 15, 104, 2]),
    'abrupt_speed': ('suspicious', [70, 25, 12, 8, 36, 7, 31]),
}

def generate():
    rng = np.random.default_rng(42)
    rows = []
    for trip in range(330):
        scenario = list(SCENARIOS)[trip % len(SCENARIOS)]
        label, means = SCENARIOS[scenario]
        spread = np.array([66, 23, 3, 2.5, 30, 27, 27])
        trip_shift = rng.normal(0, spread * .48)
        remaining = rng.uniform(2300, 9500)
        accuracy = rng.uniform(8, 33) + (24 if scenario == 'gps_noise' else 0)
        for window in range(20):
            activity = min(1, window / 5)
            base = np.array(SCENARIOS['normal'][1]) * (1-activity) + np.array(means) * activity
            values = base + trip_shift + rng.normal(0, spread * .7)
            values[:6] = np.maximum(0, values[:6])
            values[4] = min(180, values[4])
            remaining = max(0, remaining-values[6])
            record = dict(zip(FEATURES, [*values, max(2,accuracy+rng.normal(0,7)), remaining]))
            rows.append(dict(recordId=f'{trip}-{window}', tripId=f'T{trip:03}', window=window,
                             scenario=scenario,label=label,source='synthetic',**record))
    data = pd.DataFrame(rows)
    (ROOT/'data').mkdir(exist_ok=True)
    data.to_csv(ROOT/'data'/'synthetic_movement.csv', index=False, float_format='%.4f')
    return data

if __name__ == '__main__':
    print(f'Generated {len(generate())} synthetic records')
