export const SPEEDS = [0.5, 1, 2, 4];

export function Timeline(props: {
  index: number;
  count: number;
  playing: boolean;
  speed: number;
  onSeek: (index: number) => void;
  onTogglePlay: () => void;
  onSpeed: (speed: number) => void;
}) {
  const { index, count, playing, speed, onSeek, onTogglePlay, onSpeed } = props;
  const last = Math.max(0, count - 1);
  const disabled = count === 0;
  return (
    <div className="timeline" role="group" aria-label="Step controls">
      <button onClick={() => onSeek(0)} disabled={disabled || index === 0} title="First step (Home)">
        ⏮
      </button>
      <button onClick={() => onSeek(index - 1)} disabled={disabled || index === 0} title="Step back (←)">
        ◀
      </button>
      <button className="play" onClick={onTogglePlay} disabled={disabled} title="Play / pause (Space)">
        {playing ? "❚❚ Pause" : "▶ Play"}
      </button>
      <button onClick={() => onSeek(index + 1)} disabled={disabled || index >= last} title="Step forward (→)">
        ▶
      </button>
      <button onClick={() => onSeek(last)} disabled={disabled || index >= last} title="Last step (End)">
        ⏭
      </button>
      <input
        type="range"
        min={0}
        max={last}
        value={index}
        disabled={disabled}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Step"
      />
      <span className="step-count">
        {disabled ? "no steps" : `step ${index + 1} / ${count}`}
      </span>
      <select value={speed} onChange={(e) => onSpeed(Number(e.target.value))} aria-label="Speed">
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}x
          </option>
        ))}
      </select>
    </div>
  );
}
