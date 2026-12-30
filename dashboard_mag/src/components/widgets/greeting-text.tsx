"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { greetingFontSize, greetingText, GREETING_DEFAULT_WIDTH, type GreetingColor } from "@/lib/greeting";
import { msUntilNextMinute } from "@/lib/header-clock";

/** Scritta grande con il saluto del momento («Buonasera, Antony»); si aggiorna da sola. */
export function GreetingText({ name, width, color = "auto" }: { name?: string; width?: number; color?: GreetingColor }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const now = new Date();
      setText(greetingText(now, name));
      timer = setTimeout(update, msUntilNextMinute(now));
    };
    update();
    return () => clearTimeout(timer);
  }, [name]);

  return (
    <h2
      data-greeting
      className={cn(
        "whitespace-nowrap font-bold leading-tight tracking-tight",
        color === "white" && "text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.35)]",
        color === "dark" && "text-gray-900",
        color === "auto" && "text-gray-900 dark:text-white"
      )}
      style={{ fontSize: greetingFontSize(text, (width ?? GREETING_DEFAULT_WIDTH) - 32) }}
    >
      {text || "\u00a0"}
    </h2>
  );
}
