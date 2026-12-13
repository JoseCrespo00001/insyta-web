"use client";

import { motion, useReducedMotion } from "framer-motion";

export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  const animate = !reduce && typeof IntersectionObserver !== "undefined";
  return (
    <motion.div
      className={className}
      initial={false}
      whileInView={
        animate
          ? { opacity: [0.7, 1], y: [18, 0], scale: [0.98, 1] }
          : undefined
      }
      viewport={{ once: true, margin: "-24px" }}
      transition={{ duration: 0.58, ease: [0.2, 0.78, 0.21, 1], delay }}
    >
      {children}
    </motion.div>
  );
}
