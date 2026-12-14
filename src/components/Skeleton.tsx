import styles from "./Skeleton.module.css";

interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  radius?: "sm" | "md" | "full";
  className?: string;
}

export function Skeleton({
  width = "100%",
  height = 14,
  radius = "sm",
  className = "",
}: SkeletonProps) {
  const radiusClass =
    radius === "full"
      ? styles.radiusFull
      : radius === "md"
        ? styles.radiusMd
        : styles.radiusSm;

  return (
    <span
      aria-hidden="true"
      className={`${styles.skeleton} ${radiusClass} ${className}`}
      style={{
        width: typeof width === "number" ? `${width}px` : width,
        height: typeof height === "number" ? `${height}px` : height,
      }}
    />
  );
}
