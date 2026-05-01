import { useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * クリップ下部に表示する大きめのキャプション（TikTok / YouTube Shorts 風）。
 *
 * シーン (Sequence) のローカルフレームが渡されるので、必要なら
 * useCurrentFrame() で 0..durationInFrames-1 の値を使ってアニメーション可能。
 */
export const Caption: React.FC<{ text: string }> = ({ text }) => {
  // Remotion フックを呼び出しておくとアニメーション化しやすい (未使用のままでもOK)
  useCurrentFrame();
  useVideoConfig();

  // TODO(あなた): 下部キャプションの見た目を決める。
  //   - 背景: 半透明黒 / 黄色帯 / 縁取りのみ など
  //   - 配置: 画面下から何px? safe area として 120px 程度を空けるのが定番
  //   - 文字: フォントサイズ / 太字 / 影 (textShadow) で映像から浮かせる
  //   - 任意で frame を使って fadeIn / pop / 1文字ずつ表示などの演出
  // 5-10行で書ける小さな決定だが、チャンネル全体の見た目を左右する。
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        textAlign: 'center',
        color: '#fff',
        fontSize: 48,
        padding: 24,
      }}
    >
      {text}
    </div>
  );
};
