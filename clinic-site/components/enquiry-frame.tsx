"use client";
import { useEffect, useRef, useState } from "react";

export function EnquiryFrame({ baseUrl }: { baseUrl: string }) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(700);
  useEffect(() => {
    const origin = new URL(baseUrl).origin;
    function onMessage(event: MessageEvent) {
      if (
        event.origin !== origin ||
        event.source !== iframe.current?.contentWindow
      )
        return;
      const data = event.data;
      if (
        data?.type !== "clinicpilot-height" ||
        typeof data.height !== "number" ||
        !Number.isFinite(data.height) ||
        data.height <= 0
      )
        return;
      setHeight(Math.max(380, Math.min(3000, Math.ceil(data.height))));
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [baseUrl]);
  return (
    <iframe
      ref={iframe}
      title="Mintleaf Dental enquiry form"
      src={`${baseUrl}/embed`}
      style={{ height }}
      className="enquiry-frame"
    />
  );
}
