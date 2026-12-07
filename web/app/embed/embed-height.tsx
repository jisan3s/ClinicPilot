"use client";
import { useEffect } from "react";

export function EmbedHeight({ targetOrigin }: { targetOrigin: string }) {
  useEffect(() => {
    if (window.parent === window) return;
    const content = document.querySelector("main");
    if (!content) return;
    let frame = 0;
    const sendHeight = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        window.parent.postMessage(
          {
            type: "clinicpilot-height",
            height: Math.ceil(content.getBoundingClientRect().height),
          },
          targetOrigin,
        );
      });
    };
    const observer = new ResizeObserver(sendHeight);
    observer.observe(content);
    window.addEventListener("load", sendHeight);
    sendHeight();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("load", sendHeight);
    };
  }, [targetOrigin]);
  return null;
}
