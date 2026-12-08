"use client";

import React, { useEffect } from "react";
import Link from "next/link";

/**
 * Last-resort boundary. It replaces the root layout, so it must render its own
 * <html> and <body> and cannot rely on the app's global stylesheet.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1.5rem",
          background:
            "radial-gradient(40rem 26rem at 20% 0%, rgba(123,127,218,0.18), transparent 60%), radial-gradient(34rem 24rem at 90% 100%, rgba(104,188,152,0.12), transparent 62%), #F2F2FB",
          color: "#301446",
          fontFamily:
            'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "28rem",
            border: "1px solid rgba(234,112,82,0.32)",
            borderRadius: "1rem",
            background: "rgba(255,255,255,0.96)",
            padding: "2rem",
            textAlign: "center",
            boxShadow: "0 30px 90px -40px rgba(123,127,218,0.4)",
          }}
        >
          <div
            style={{
              margin: "0 auto",
              display: "flex",
              height: "3.5rem",
              width: "3.5rem",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "0.9rem",
              background: "rgba(234,112,82,0.12)",
              border: "1px solid rgba(234,112,82,0.32)",
              fontSize: "1.5rem",
              color: "#B14630",
            }}
            aria-hidden="true"
          >
            !
          </div>
          <p
            style={{
              margin: "1.25rem 0 0",
              fontSize: "0.6rem",
              fontWeight: 800,
              letterSpacing: "0.24em",
              textTransform: "uppercase",
              color: "#B14630",
            }}
          >
            NIVORA could not start
          </p>
          <h1
            style={{
              margin: "0.4rem 0 0",
              fontSize: "1.35rem",
              fontWeight: 600,
              letterSpacing: "-0.02em",
            }}
          >
            A critical error occurred
          </h1>
          <p
            style={{
              margin: "0.6rem 0 0",
              fontSize: "0.875rem",
              lineHeight: 1.6,
              color: "#6F6880",
            }}
          >
            Reload the app to try again. If this keeps happening, check that
            your environment variables and database migrations are configured.
          </p>
          <div
            style={{
              marginTop: "1.5rem",
              display: "flex",
              justifyContent: "center",
              gap: "0.5rem",
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                cursor: "pointer",
                border: "none",
                borderRadius: "0.5rem",
                padding: "0.55rem 1rem",
                fontSize: "0.8rem",
                fontWeight: 600,
                color: "#fff",
                background:
                  "linear-gradient(135deg, #7B7FDA, #6367C9)",
              }}
            >
              Try again
            </button>
            <Link
              href="/"
              style={{
                borderRadius: "0.5rem",
                padding: "0.55rem 1rem",
                fontSize: "0.8rem",
                fontWeight: 600,
                color: "#301446",
                textDecoration: "none",
                border: "1px solid #DCDCE1",
                background: "#FFFFFF",
              }}
            >
              Reload NIVORA
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
