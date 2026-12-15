'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import Script from 'next/script';
import { TURNSTILE_SITE_KEY } from '@/lib/turnstileVerify';
import { useJournal } from './JournalProvider';

type TurnstileWidgetId = string;

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme?: 'light' | 'dark' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => TurnstileWidgetId;
  reset: (widgetId: TurnstileWidgetId) => void;
  remove?: (widgetId: TurnstileWidgetId) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetHandle {
  reset: () => void;
}

interface TurnstileWidgetProps {
  action: string;
  siteKey?: string;
  onTokenChange: (token: string) => void;
  className?: string;
}

export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget({ action, siteKey = TURNSTILE_SITE_KEY, onTokenChange, className }, ref) {
    const { theme } = useJournal();
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<TurnstileWidgetId | null>(null);
    const onTokenChangeRef = useRef(onTokenChange);

    useEffect(() => {
      onTokenChangeRef.current = onTokenChange;
    }, [onTokenChange]);

    const renderWidget = useCallback(() => {
      if (
        typeof window === 'undefined' ||
        !window.turnstile ||
        !containerRef.current ||
        widgetIdRef.current !== null
      ) {
        return;
      }

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        theme: theme === 'dark' ? 'dark' : 'light',
        callback: (token: string) => onTokenChangeRef.current(token),
        'expired-callback': () => onTokenChangeRef.current(''),
        'error-callback': () => onTokenChangeRef.current(''),
      });
    }, [action, siteKey, theme]);

    useEffect(() => {
      renderWidget();
    }, [renderWidget]);

    useEffect(() => {
      return () => {
        if (typeof window !== 'undefined' && widgetIdRef.current !== null) {
          try {
            window.turnstile?.remove?.(widgetIdRef.current);
          } catch {
            // Ignore cleanup failure
          }
          widgetIdRef.current = null;
        }
      };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        reset: () => {
          if (typeof window !== 'undefined' && window.turnstile && widgetIdRef.current !== null) {
            try {
              window.turnstile.reset(widgetIdRef.current);
            } catch {
              // Ignore reset failure
            }
          }
          onTokenChangeRef.current('');
        },
      }),
      [],
    );

    return (
      <div className={className}>
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onReady={renderWidget}
        />
        <div ref={containerRef} />
      </div>
    );
  },
);
