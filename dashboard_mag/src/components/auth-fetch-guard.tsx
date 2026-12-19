"use client";

import { useEffect } from "react";
import {
  SESSION_AUTH_HEADER,
  SESSION_AUTH_VALUE,
  isSessionExpiredResponse,
  redirectToLoginOnce,
  sessionRedirectStarted,
} from "@/lib/session-redirect";
import { getOwnerToken, refreshOwnerState } from "@/lib/owner-client";
import { OWNER_TOKEN_HEADER } from "@/lib/owner-header";

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function pathnameOf(url: string): string {
  try {
    return new URL(url, "http://local").pathname;
  } catch {
    return url;
  }
}

function isAppApi(url: string): boolean {
  return pathnameOf(url).includes("/api/");
}

/** Pagine del telefono (QR): foto e musica. Non portano alla password della dashboard. */
function isGuestPage(path: string): boolean {
  return path.endsWith("/carica") || path.endsWith("/musica");
}

function isLoginRequest(url: string): boolean {
  return pathnameOf(url).endsWith("/api/auth/login");
}

/**
 * One redirect to the login page when a dashboard API says the session is gone.
 * Later API calls on this page resolve immediately so polling does not keep running.
 */
export function AuthFetchGuard() {
  useEffect(() => {
    const original = window.fetch.bind(window);
    const baked = process.env.NEXT_PUBLIC_BASE_PATH || "";
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = requestUrl(input);
      if (sessionRedirectStarted() && isAppApi(url) && !isLoginRequest(url)) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: {
            "content-type": "application/json",
            [SESSION_AUTH_HEADER]: SESSION_AUTH_VALUE,
          },
        });
      }
      let outgoing = init;
      if (isAppApi(url) && !isLoginRequest(url)) {
        const ownerToken = getOwnerToken();
        if (ownerToken) {
          const headers = new Headers(init?.headers ?? (typeof input === "object" && "headers" in input ? input.headers : undefined));
          headers.set(OWNER_TOKEN_HEADER, ownerToken);
          outgoing = { ...init, headers };
        }
      }
      const response = await original(input, outgoing);
      if (isSessionExpiredResponse(response.status, response.headers.get(SESSION_AUTH_HEADER))) {
        // Pagina del telefono: si ricarica e chiede di nuovo il codice, senza portare alla dashboard.
        if (isGuestPage(window.location.pathname)) {
          window.location.reload();
          return response;
        }
        redirectToLoginOnce(
          {
            pathname: window.location.pathname,
            search: window.location.search,
            assign: (href) => window.location.assign(href),
          },
          baked
        );
      }
      return response;
    };
    const path = window.location.pathname;
    if (!(path === "/login" || path.endsWith("/login") || isGuestPage(path))) void refreshOwnerState();
    return () => {
      window.fetch = original;
    };
  }, []);
  return null;
}
