import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalStorage } from "./useLocalStorage";
import {
  DEFAULT_ALERT_SETTINGS,
  buildBrowserNotificationPayload,
  getThresholdHours,
  getUpcomingAlertCards,
  mergeNotifiedKeys,
  sanitizeAlertDays,
  selectUnnotifiedAlerts,
} from "../utils/deadlineAlerts";

function readNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return window.Notification.permission;
}

/**
 * D-Day 기준 설정 + 2단계 자동 마감 알림(앱 내 배너/센터 + 브라우저 OS 알림) 훅
 */
export function useDeadlineAlerts(cards, nowMs, onSelectCard) {
  const [settings, setSettings] = useLocalStorage(
    "lms-kanban-alert-settings-v2",
    DEFAULT_ALERT_SETTINGS
  );
  const [notifiedMap, setNotifiedMap] = useLocalStorage("lms-kanban-notified-alerts-v1", {});
  const [permission, setPermission] = useState(readNotificationPermission);
  const requestedRef = useRef(false);

  const thresholdDays = sanitizeAlertDays(settings?.thresholdDays);
  const urgentThresholdHours = getThresholdHours(thresholdDays);
  const browserEnabled = Boolean(settings?.browserEnabled);
  const isSupported = permission !== "unsupported";

  const alertCards = useMemo(
    () => getUpcomingAlertCards(cards, urgentThresholdHours, nowMs),
    [cards, urgentThresholdHours, nowMs]
  );

  // 기본 자동 켜짐: 권한이 미설정(default)이면 최초 1회(또는 첫 클릭 시) 자동 요청
  useEffect(() => {
    if (!browserEnabled || !isSupported) return undefined;
    if (window.Notification.permission !== "default") {
      setPermission(window.Notification.permission);
      return undefined;
    }

    let cancelled = false;
    const askPermission = async () => {
      if (cancelled || requestedRef.current || window.Notification.permission !== "default") return;
      requestedRef.current = true;
      try {
        const result = await window.Notification.requestPermission();
        if (!cancelled) setPermission(result);
      } catch {
        requestedRef.current = false;
      }
    };

    askPermission();
    const onFirstClick = () => {
      if (window.Notification.permission === "default") {
        requestedRef.current = false;
        askPermission();
      }
    };

    window.addEventListener("pointerdown", onFirstClick, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", onFirstClick);
    };
  }, [browserEnabled, isSupported]);

  // 미알림 임박 과제가 있으면 OS 데스크톱 알림 발송 (새로고침 중복 방지)
  useEffect(() => {
    if (!browserEnabled || !isSupported || window.Notification.permission !== "granted") return;

    const newAlerts = selectUnnotifiedAlerts(alertCards, notifiedMap, thresholdDays);
    const payload = buildBrowserNotificationPayload(newAlerts, thresholdDays, nowMs);
    if (!payload) return;

    try {
      const popup = new window.Notification(payload.title, {
        body: payload.body,
        tag: payload.tag,
      });
      popup.onclick = () => {
        window.focus();
        onSelectCard?.(newAlerts[0]);
        popup.close();
      };
      setNotifiedMap((prev) => mergeNotifiedKeys(prev, newAlerts, thresholdDays));
    } catch {
      // 브라우저 정책상 생성 실패 시 앱 내 알림 센터로 유지
    }
  }, [browserEnabled, isSupported, alertCards, notifiedMap, thresholdDays, nowMs, setNotifiedMap, onSelectCard]);

  const setThresholdDays = useCallback(
    (days) => {
      setSettings((prev) => ({
        ...DEFAULT_ALERT_SETTINGS,
        ...prev,
        thresholdDays: sanitizeAlertDays(days),
      }));
    },
    [setSettings]
  );

  const toggleBrowserAlerts = useCallback(async () => {
    if (!isSupported) return;

    if (browserEnabled && window.Notification.permission === "granted") {
      setSettings((prev) => ({ ...DEFAULT_ALERT_SETTINGS, ...prev, browserEnabled: false }));
      return;
    }

    let nextPerm = window.Notification.permission;
    if (nextPerm === "default") {
      try {
        nextPerm = await window.Notification.requestPermission();
      } catch {
        return;
      }
    }
    setPermission(nextPerm);
    setSettings((prev) => ({
      ...DEFAULT_ALERT_SETTINGS,
      ...prev,
      browserEnabled: nextPerm === "granted",
    }));
  }, [browserEnabled, isSupported, setSettings]);

  const resetNotified = useCallback(() => setNotifiedMap({}), [setNotifiedMap]);

  return {
    thresholdDays,
    urgentThresholdHours,
    browserEnabled,
    permission,
    isSupported,
    alertCards,
    setThresholdDays,
    toggleBrowserAlerts,
    resetNotified,
  };
}
