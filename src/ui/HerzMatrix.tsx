const HERZ = [
  [0, 1, 0, 1, 0],
  [1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [0, 1, 1, 1, 0],
  [0, 0, 1, 0, 0],
];

export function HerzMatrix() {
  return (
    <svg className="logo" viewBox="0 0 50 50" aria-hidden="true">
      {HERZ.map((row, y) =>
        row.map((lit, x) =>
          lit ? (
            <circle key={`${x}-${y}`} cx={x * 10 + 5} cy={y * 10 + 5} r={3.4} />
          ) : (
            <circle key={`${x}-${y}`} cx={x * 10 + 5} cy={y * 10 + 5} r={1.4} className="dim" />
          ),
        ),
      )}
    </svg>
  );
}
