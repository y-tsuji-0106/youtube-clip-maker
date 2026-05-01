import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

const SHOW_DURATION_SEC = 2.5;
const FADE_SEC = 0.4;

export const ChapterTitle: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const showFrames = SHOW_DURATION_SEC * fps;
  const fadeFrames = FADE_SEC * fps;

  const opacity = interpolate(
    frame,
    [0, fadeFrames, showFrames - fadeFrames, showFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  if (frame > showFrames) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 60,
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        opacity,
      }}
    >
      <div
        style={{
          padding: '14px 32px',
          background: 'rgba(0, 0, 0, 0.7)',
          color: '#fff',
          fontSize: 44,
          fontWeight: 700,
          borderLeft: '6px solid #facc15',
          fontFamily: 'sans-serif',
        }}
      >
        {text}
      </div>
    </div>
  );
};
