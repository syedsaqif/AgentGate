import type { CSSProperties } from "react";

export function AnimatedText({
  text,
  className = "",
  staggerMs = 55,
}: {
  text: string;
  className?: string;
  staggerMs?: number;
}) {
  const words = text.split(" ");
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className={`animated-text ${className}`.trim()}>
        {words.map((word, index) => (
          <span key={`${index}-${word}`}>
            <span className="word-mask">
              <span
                className="word-rise"
                style={{ "--word-index": index, "--word-stagger": `${staggerMs}ms` } as CSSProperties}
              >
                {word}
              </span>
            </span>
            {index < words.length - 1 ? " " : null}
          </span>
        ))}
      </span>
    </>
  );
}
